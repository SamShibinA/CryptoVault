import path from 'path';
import mongoose from 'mongoose';
import FileRecord from '../models/FileRecord.js';
import AccessPolicy from '../models/AccessPolicy.js';
import { encryptBuffer, decryptBuffer } from '../services/encryptionService.js';
import {
  uploadEncryptedBuffer,
  downloadEncryptedBuffer,
  deleteEncryptedAsset,
} from '../services/cloudinaryService.js';
import { recordAuditLog } from '../services/auditLogService.js';
import { checkFileAccess, OWNER_PERMISSIONS } from '../utils/filePermissions.js';

const escapeRegex = (str = '') => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SORT_FIELD_MAP = {
  name: 'originalName',
  date: 'uploadedAt',
  size: 'sizeBytes',
};

const EDITABLE_EXTENSIONS = new Set(['txt', 'csv']);
const ALLOWED_DOWNLOAD_SOURCES = new Set([
  'PDF_VIEWER',
  'DOCX_VIEWER',
  'DOCX_EDITOR',
  'EXCEL_VIEWER',
  'EXCEL_EDITOR',
  'FILE_LIST',
]);

const EXTENSION_MIME_MAP = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  txt: 'text/plain',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

const resolveFileMimeType = (file) => {
  const ext = (file?.fileExtension || path.extname(file?.originalName || '').replace('.', '')).toLowerCase();
  if (ext && EXTENSION_MIME_MAP[ext]) {
    return EXTENSION_MIME_MAP[ext];
  }
  return file?.mimeType || 'application/octet-stream';
};

const resolveDownloadSource = (rawSource) => {
  const normalized = typeof rawSource === 'string' ? rawSource.trim().toUpperCase() : '';
  return ALLOWED_DOWNLOAD_SOURCES.has(normalized) ? normalized : 'FILE_LIST';
};

const sanitizeFilename = (name = 'file') => {
  return name.replace(/["\\\r\n]/g, '_').trim() || 'file';
};

const setSecureFileHeaders = (res, file, bufferLength, disposition = 'inline') => {
  const safeName = sanitizeFilename(file.originalName);
  const encodedName = encodeURIComponent(file.originalName || safeName);

  res.setHeader('Content-Type', resolveFileMimeType(file));
  res.setHeader('Content-Length', String(bufferLength));
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${safeName}"; filename*=UTF-8''${encodedName}`
  );
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-File-Version', String(file.version || 1));
  if (file.lastEditedAt || file.updatedAt) {
    res.setHeader('X-File-Updated-At', new Date(file.lastEditedAt || file.updatedAt).toISOString());
  }
};

const isZipContainerBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  return (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    ((buffer[2] === 0x03 && buffer[3] === 0x04) ||
      (buffer[2] === 0x05 && buffer[3] === 0x06) ||
      (buffer[2] === 0x07 && buffer[3] === 0x08))
  );
};

const isCfbOrBiffBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  const isCfb =
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 &&
    buffer[5] === 0xb1 &&
    buffer[6] === 0x1a &&
    buffer[7] === 0xe1;
  const isLegacyBiff =
    buffer[0] === 0x09 &&
    (buffer[1] === 0x00 || buffer[1] === 0x02 || buffer[1] === 0x04 || buffer[1] === 0x08);
  return isCfb || isLegacyBiff;
};

const isValidExcelBuffer = (buffer, ext) => {
  if (ext === 'xlsx') return isZipContainerBuffer(buffer);
  if (ext === 'xls') return isCfbOrBiffBuffer(buffer);
  return true;
};

/**
 * Shared internal helper: validates existence, checks live AccessPolicy permission,
 * fetches encrypted blob from Cloudinary, unwraps DEK using master key,
 * decrypts with AES-256-GCM, and verifies authentication tag.
 */
const retrieveAndDecryptFile = async ({ fileId, user, requiredAction, source = null, req }) => {
  if (!mongoose.Types.ObjectId.isValid(fileId)) {
    const err = new Error('Invalid file ID.');
    err.status = 400;
    throw err;
  }

  const file = await FileRecord.findById(fileId).select('+nonce +authTag +wrappedKey');
  if (!file) {
    const err = new Error('File not found.');
    err.status = 404;
    throw err;
  }

  const access = await checkFileAccess(file, user._id, requiredAction);
  if (!access.allowed) {
    await recordAuditLog({
      userId: user._id,
      actorEmail: user.email,
      action: 'Unauthorized access attempt',
      category: 'security',
      status: 'failure',
      fileId: file._id,
      fileOwnerId: file.owner,
      fileName: file.originalName,
      description: `Blocked unauthorized ${requiredAction} attempt on ${file.originalName}.`,
      metadata: source ? { attemptedAction: requiredAction, source } : { attemptedAction: requiredAction },
      req,
    });
    const err = new Error(`You do not have ${requiredAction} permission for this file.`);
    err.status = 403;
    err.auditLogged = true;
    throw err;
  }

  if (!file.isEncrypted || !file.nonce || !file.authTag || !file.wrappedKey?.ciphertext) {
    const err = new Error('File cryptographic metadata is incomplete or corrupted.');
    err.status = 422;
    err.fileMeta = { id: file._id, owner: file.owner, name: file.originalName };
    throw err;
  }

  if (!file.cloudinaryPublicId && !file.cloudinaryUrl) {
    const err = new Error('Encrypted file reference is missing from cloud storage.');
    err.status = 404;
    err.fileMeta = { id: file._id, owner: file.owner, name: file.originalName };
    throw err;
  }

  let encryptedBuffer;
  try {
    encryptedBuffer = await downloadEncryptedBuffer(
      file.cloudinaryPublicId,
      file.cloudinaryUrl
    );
  } catch (err) {
    err.fileMeta = { id: file._id, owner: file.owner, name: file.originalName };
    throw err;
  }

  let decryptedBuffer;
  try {
    decryptedBuffer = decryptBuffer(encryptedBuffer, {
      algorithm: file.encryptionAlgorithm,
      nonce: file.nonce,
      authTag: file.authTag,
      wrappedKey: file.wrappedKey,
    });
  } catch {
    await recordAuditLog({
      userId: user._id,
      actorEmail: user.email,
      action: 'Unauthorized access attempt',
      category: 'security',
      status: 'failure',
      fileId: file._id,
      fileOwnerId: file.owner,
      fileName: file.originalName,
      description: `AES-256-GCM integrity verification failed for ${file.originalName}.`,
      metadata: source ? { reason: 'auth_tag_mismatch', source } : { reason: 'auth_tag_mismatch' },
      req,
    });
    const err = new Error(
      'Integrity verification failed: the encrypted file may be corrupted or tampered with.'
    );
    err.status = 422;
    err.auditLogged = true;
    throw err;
  }

  return { file, decryptedBuffer, access };
};

export const uploadEncryptedFile = async (req, res, next) => {
  let uploadedPublicId = null;

  try {
    if (!req.file) {
      return res.status(400).json({
        status: 'error',
        message: 'No file provided. Please select a file to upload.',
      });
    }

    const originalName = req.file.originalname;
    const fileExtension = path.extname(originalName).replace('.', '').toLowerCase();
    const mimeType = req.file.mimetype;
    const originalSize = req.file.size;
    const rawUploadSource = typeof req.body?.source === 'string' ? req.body.source.trim().toUpperCase() : '';
    const uploadSource =
      rawUploadSource === 'DOCX_EDITOR_NEW' || rawUploadSource === 'DOCX_EDITOR_UPLOAD'
        ? rawUploadSource
        : null;

    // Ensure uploaded .docx / .xlsx / .xls files match real binary container signatures
    if (fileExtension === 'docx' && !isZipContainerBuffer(req.file.buffer)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid Word document data. Please upload a valid .DOCX file.',
      });
    }
    if ((fileExtension === 'xlsx' || fileExtension === 'xls') && !isValidExcelBuffer(req.file.buffer, fileExtension)) {
      return res.status(400).json({
        status: 'error',
        message: `Invalid Excel workbook data. Please upload a valid .${fileExtension.toUpperCase()} file.`,
      });
    }

    const {
      encryptedBuffer,
      algorithm,
      nonce,
      authTag,
      wrappedKey,
    } = encryptBuffer(req.file.buffer);

    const cloudResult = await uploadEncryptedBuffer(encryptedBuffer, fileExtension);
    uploadedPublicId = cloudResult.publicId;

    const fileRecord = await FileRecord.create({
      owner: req.user._id,
      originalName,
      fileExtension,
      mimeType,
      sizeBytes: originalSize,
      encryptedSizeBytes: encryptedBuffer.length,
      isEncrypted: true,
      encryptionAlgorithm: algorithm,
      nonce,
      authTag,
      wrappedKey,
      cloudinaryPublicId: cloudResult.publicId,
      cloudinaryUrl: cloudResult.secureUrl,
      uploadedAt: new Date(),
    });

    await recordAuditLog({
      userId: req.user._id,
      actorEmail: req.user.email,
      action: 'File encrypted',
      category: 'encryption',
      status: 'success',
      fileId: fileRecord._id,
      fileOwnerId: req.user._id,
      fileName: originalName,
      description: `${originalName} encrypted using ${algorithm.toUpperCase()} with a unique key and nonce.`,
      metadata: { algorithm, originalSize, encryptedSize: encryptedBuffer.length },
      req,
    });

    await recordAuditLog({
      userId: req.user._id,
      actorEmail: req.user.email,
      action:
        uploadSource === 'DOCX_EDITOR_NEW'
          ? 'Document created'
          : uploadSource === 'DOCX_EDITOR_UPLOAD'
          ? 'Document uploaded and saved'
          : 'File upload',
      category: 'file',
      status: 'success',
      fileId: fileRecord._id,
      fileOwnerId: req.user._id,
      fileName: originalName,
      description:
        uploadSource === 'DOCX_EDITOR_NEW'
          ? `${originalName} created in the online Word editor and encrypted in Cloudinary.`
          : uploadSource === 'DOCX_EDITOR_UPLOAD'
          ? `${originalName} edited before initial save and stored encrypted in Cloudinary.`
          : `Encrypted payload for ${originalName} stored in Cloudinary.`,
      metadata: {
        fileExtension,
        sizeBytes: originalSize,
        version: 1,
        ...(uploadSource ? { source: uploadSource } : {}),
      },
      req,
    });

    return res.status(201).json({
      status: 'success',
      message: 'File encrypted with AES-256-GCM and uploaded securely.',
      file: {
        ...fileRecord.toSafeObject(),
        isOwner: true,
        userPermission: 'owner',
        permissions: { ...OWNER_PERMISSIONS },
        sharedCount: 0,
      },
    });
  } catch (error) {
    if (uploadedPublicId) {
      deleteEncryptedAsset(uploadedPublicId).catch(() => {});
    }
    return next(error);
  } finally {
    if (req.file?.buffer) {
      req.file.buffer.fill(0);
    }
  }
};

/**
 * GET /api/files
 * Returns paginated, searchable, filterable, sortable metadata for files owned by the authenticated user.
 */
export const listMyFiles = async (req, res, next) => {
  try {
    const {
      search = '',
      type = 'all',
      sortBy = 'date',
      sortOrder = 'desc',
      page = 1,
      limit = 10,
    } = req.query;

    const query = { owner: req.user._id };

    if (typeof search === 'string' && search.trim()) {
      query.originalName = { $regex: escapeRegex(search.trim()), $options: 'i' };
    }

    if (typeof type === 'string' && type !== 'all') {
      const normalized = type.toLowerCase().trim();
      if (normalized === 'image') {
        query.fileExtension = { $in: ['jpg', 'jpeg', 'png'] };
      } else if (normalized === 'document') {
        query.fileExtension = { $in: ['pdf', 'docx', 'xlsx', 'txt', 'csv'] };
      } else {
        query.fileExtension = normalized;
      }
    }

    const sortField = SORT_FIELD_MAP[sortBy] || 'uploadedAt';
    const sortDir = sortOrder === 'asc' ? 1 : -1;

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (pageNum - 1) * limitNum;

    const [files, total, availableTypes] = await Promise.all([
      FileRecord.find(query)
        .sort({ [sortField]: sortDir, _id: -1 })
        .skip(skip)
        .limit(limitNum)
        .populate('owner', 'fullName email')
        .populate('lastEditedBy', 'fullName email')
        .select(
          'owner originalName fileExtension mimeType sizeBytes encryptedSizeBytes isEncrypted encryptionAlgorithm cloudinaryPublicId sharedWith uploadedAt version lastEditedBy lastEditedAt createdAt updatedAt'
        ),
      FileRecord.countDocuments(query),
      FileRecord.distinct('fileExtension', { owner: req.user._id }),
    ]);

    const fileIds = files.map((f) => f._id);
    const countsAgg = fileIds.length
      ? await AccessPolicy.aggregate([
          { $match: { file: { $in: fileIds } } },
          { $group: { _id: '$file', count: { $sum: 1 } } },
        ])
      : [];
    const countMap = new Map(countsAgg.map((row) => [row._id.toString(), row.count]));

    return res.status(200).json({
      status: 'success',
      files: files.map((file) => ({
        ...file.toSafeObject(),
        isOwner: true,
        userPermission: 'owner',
        permissions: { ...OWNER_PERMISSIONS },
        sharedCount: countMap.get(file._id.toString()) || 0,
      })),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(Math.ceil(total / limitNum), 1),
      },
      availableTypes: availableTypes.filter(Boolean).sort(),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/files/:id
 * Returns metadata for a single file (owner or user with active Read/Download/Write policy).
 */
export const getFileDetails = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid file ID.',
      });
    }

    const file = await FileRecord.findById(id)
      .populate('owner', 'fullName email')
      .populate('lastEditedBy', 'fullName email')
      .select(
        'owner originalName fileExtension mimeType sizeBytes encryptedSizeBytes isEncrypted encryptionAlgorithm cloudinaryPublicId sharedWith uploadedAt version lastEditedBy lastEditedAt createdAt updatedAt'
      );

    if (!file) {
      return res.status(404).json({
        status: 'error',
        message: 'File not found.',
      });
    }

    const access = await checkFileAccess(file, req.user._id, 'read');
    if (!access.allowed && !access.permissions.canDownload && !access.permissions.canWrite) {
      return res.status(403).json({
        status: 'error',
        message: 'You do not have permission to access this file.',
      });
    }

    const sharedCount = await AccessPolicy.countDocuments({ file: file._id });

    return res.status(200).json({
      status: 'success',
      file: {
        ...file.toSafeObject(),
        isOwner: access.isOwner,
        userPermission: access.role,
        permissions: access.permissions,
        sharedCount,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/files/:id/view
 * Requires owner or active AccessPolicy with canRead = true.
 */
export const viewFile = async (req, res, next) => {
  let decryptedBuffer = null;
  const purpose = typeof req.query.purpose === 'string' ? req.query.purpose.trim().toLowerCase() : 'view';
  const isEditOpen = purpose === 'edit';
  try {
    const result = await retrieveAndDecryptFile({
      fileId: req.params.id,
      user: req.user,
      requiredAction: isEditOpen ? 'write' : 'read',
      source: isEditOpen ? 'ONLINE_EDITOR' : null,
      req,
    });
    decryptedBuffer = result.decryptedBuffer;

    const ext = (result.file.fileExtension || path.extname(result.file.originalName || '').replace('.', '')).toLowerCase();
    const isExcelFile = ext === 'xlsx' || ext === 'xls';
    const editSource = isExcelFile ? 'EXCEL_EDITOR' : ext === 'docx' ? 'DOCX_EDITOR' : 'ONLINE_EDITOR';

    await recordAuditLog({
      userId: req.user._id,
      actorEmail: req.user.email,
      action: isEditOpen
        ? isExcelFile
          ? 'Spreadsheet opened for editing'
          : 'Document opened for editing'
        : 'File view',
      category: 'file',
      status: 'success',
      fileId: result.file._id,
      fileOwnerId: result.file.owner,
      fileName: result.file.originalName,
      description: isEditOpen
        ? `${result.file.originalName} (v${result.file.version || 1}) opened in the online ${
            isExcelFile ? 'spreadsheet' : 'document'
          } editor.`
        : `${result.file.originalName} decrypted and verified for authorized preview.`,
      metadata: isEditOpen
        ? { version: result.file.version || 1, source: editSource }
        : { version: result.file.version || 1 },
      req,
    });

    setSecureFileHeaders(res, result.file, decryptedBuffer.length, 'inline');
    res.status(200).end(decryptedBuffer);
  } catch (error) {
    return next(error);
  } finally {
    if (decryptedBuffer) {
      decryptedBuffer.fill(0);
    }
  }
};

/**
 * GET /api/files/:id/download
 * Requires owner or active AccessPolicy with canDownload = true.
 */
export const downloadFile = async (req, res, next) => {
  let decryptedBuffer = null;
  const source = resolveDownloadSource(req.query.source);
  try {
    const result = await retrieveAndDecryptFile({
      fileId: req.params.id,
      user: req.user,
      requiredAction: 'download',
      source,
      req,
    });
    decryptedBuffer = result.decryptedBuffer;

    await recordAuditLog({
      userId: req.user._id,
      actorEmail: req.user.email,
      action: 'File download',
      category: 'file',
      status: 'success',
      fileId: result.file._id,
      fileOwnerId: result.file.owner,
      fileName: result.file.originalName,
      description: `${result.file.originalName} downloaded (${
        source === 'PDF_VIEWER'
          ? 'PDF viewer'
          : source === 'DOCX_VIEWER'
          ? 'document viewer'
          : source === 'DOCX_EDITOR'
          ? 'Word editor'
          : source === 'EXCEL_VIEWER'
          ? 'Excel viewer'
          : source === 'EXCEL_EDITOR'
          ? 'Excel editor'
          : 'file list'
      }).`,
      metadata: { source, version: result.file.version || 1 },
      req,
    });

    setSecureFileHeaders(res, result.file, decryptedBuffer.length, 'attachment');
    res.status(200).end(decryptedBuffer);
  } catch (error) {
    if (!error.auditLogged && error.fileMeta) {
      await recordAuditLog({
        userId: req.user._id,
        actorEmail: req.user.email,
        action: 'File download',
        category: 'file',
        status: 'failure',
        fileId: error.fileMeta.id,
        fileOwnerId: error.fileMeta.owner,
        fileName: error.fileMeta.name,
        description: `Failed to download ${error.fileMeta.name}: ${error.message}`,
        metadata: { source, reason: error.status === 404 ? 'file_unavailable' : 'download_failed' },
        req,
      });
    }
    return next(error);
  } finally {
    if (decryptedBuffer) {
      decryptedBuffer.fill(0);
    }
  }
};

/**
 * PUT /api/files/:id/edit
 * Requires owner or active AccessPolicy with canWrite = true.
 * Re-encrypts updated content with a fresh 256-bit DEK and fresh 12-byte nonce.
 */
export const editFile = async (req, res, next) => {
  let newUploadedPublicId = null;

  try {
    const { id } = req.params;
    const { content } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid file ID.',
      });
    }

    if (typeof content !== 'string') {
      return res.status(400).json({
        status: 'error',
        message: 'Updated file content must be provided as text.',
      });
    }

    const file = await FileRecord.findById(id).select('+nonce +authTag +wrappedKey');
    if (!file) {
      return res.status(404).json({
        status: 'error',
        message: 'File not found.',
      });
    }

    const access = await checkFileAccess(file, req.user._id, 'write');
    if (!access.allowed) {
      await recordAuditLog({
        userId: req.user._id,
        actorEmail: req.user.email,
        action: 'Unauthorized access attempt',
        category: 'security',
        status: 'failure',
        fileId: file._id,
        fileOwnerId: file.owner,
        fileName: file.originalName,
        description: `Blocked unauthorized edit attempt on ${file.originalName}.`,
        metadata: { attemptedAction: 'edit' },
        req,
      });
      return res.status(403).json({
        status: 'error',
        message: 'You do not have write permission to edit this file.',
      });
    }

    const ext = (file.fileExtension || path.extname(file.originalName).replace('.', '')).toLowerCase();
    if (!EDITABLE_EXTENSIONS.has(ext)) {
      return res.status(400).json({
        status: 'error',
        message: `In-app editing is not supported for .${ext || 'unknown'} files. Only TXT and CSV files can be edited.`,
      });
    }

    const newPlainBuffer = Buffer.from(content, 'utf8');
    const oldPublicId = file.cloudinaryPublicId;

    const {
      encryptedBuffer,
      algorithm,
      nonce,
      authTag,
      wrappedKey,
    } = encryptBuffer(newPlainBuffer);

    const cloudResult = await uploadEncryptedBuffer(encryptedBuffer, ext);
    newUploadedPublicId = cloudResult.publicId;

    file.sizeBytes = newPlainBuffer.length;
    file.encryptedSizeBytes = encryptedBuffer.length;
    file.encryptionAlgorithm = algorithm;
    file.nonce = nonce;
    file.authTag = authTag;
    file.wrappedKey = wrappedKey;
    file.cloudinaryPublicId = cloudResult.publicId;
    file.cloudinaryUrl = cloudResult.secureUrl;
    file.version = (file.version || 1) + 1;
    file.lastEditedBy = req.user._id;
    file.lastEditedAt = new Date();
    await file.save();

    if (oldPublicId && oldPublicId !== cloudResult.publicId) {
      deleteEncryptedAsset(oldPublicId).catch(() => {});
    }

    await recordAuditLog({
      userId: req.user._id,
      actorEmail: req.user.email,
      action: 'File edit',
      category: 'file',
      status: 'success',
      fileId: file._id,
      fileOwnerId: file.owner,
      fileName: file.originalName,
      description: `${file.originalName} updated to v${file.version} and re-encrypted with a fresh AES-256-GCM key and nonce.`,
      metadata: { version: file.version, algorithm },
      req,
    });

    return res.status(200).json({
      status: 'success',
      message: `${file.originalName} updated (v${file.version}) and re-encrypted securely.`,
      file: {
        ...file.toSafeObject(),
        isOwner: access.isOwner,
        userPermission: access.role,
        permissions: access.permissions,
      },
    });
  } catch (error) {
    if (newUploadedPublicId) {
      deleteEncryptedAsset(newUploadedPublicId).catch(() => {});
    }
    return next(error);
  }
};

/**
 * PUT /api/files/:id/replace
 * Upload-and-replace workflow for ANY supported file format (PDF, DOCX, XLSX, JPG, PNG, TXT, CSV).
 * Strictly requires owner or AccessPolicy with canWrite = true.
 * Preserves the previous encrypted version if validation, encryption, upload, or DB update fails.
 */
export const replaceFile = async (req, res, next) => {
  let newUploadedPublicId = null;
  let auditFileMeta = null;
  const rawSaveSource = typeof req.body?.source === 'string' ? req.body.source.trim().toUpperCase() : '';
  const saveSource =
    rawSaveSource === 'DOCX_EDITOR' || rawSaveSource === 'EXCEL_EDITOR'
      ? rawSaveSource
      : 'FILE_REPLACE';

  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ status: 'error', message: 'Invalid file ID.' });
    }

    if (!req.file) {
      return res.status(400).json({
        status: 'error',
        message: 'No replacement file provided. Please select a file to upload.',
      });
    }

    const file = await FileRecord.findById(id).select('+nonce +authTag +wrappedKey');
    if (!file) {
      return res.status(404).json({ status: 'error', message: 'File not found.' });
    }

    auditFileMeta = { id: file._id, owner: file.owner, name: file.originalName };

    const access = await checkFileAccess(file, req.user._id, 'write');
    if (!access.allowed) {
      await recordAuditLog({
        userId: req.user._id,
        actorEmail: req.user.email,
        action: 'Unauthorized access attempt',
        category: 'security',
        status: 'failure',
        fileId: file._id,
        fileOwnerId: file.owner,
        fileName: file.originalName,
        description: `Blocked unauthorized ${
          saveSource === 'DOCX_EDITOR'
            ? 'document save'
            : saveSource === 'EXCEL_EDITOR'
            ? 'spreadsheet save'
            : 'replace'
        } attempt on ${file.originalName}.`,
        metadata: { attemptedAction: 'write', source: saveSource },
        req,
      });
      return res.status(403).json({
        status: 'error',
        message: 'You do not have write permission to edit this file.',
      });
    }

    const uploadedExt = path.extname(req.file.originalname || '').replace('.', '').toLowerCase();
    const existingExt = (file.fileExtension || path.extname(file.originalName).replace('.', '')).toLowerCase();

    if (existingExt && uploadedExt && existingExt !== uploadedExt) {
      return res.status(400).json({
        status: 'error',
        message: `File type mismatch: expected a .${existingExt.toUpperCase()} file to replace ${file.originalName}.`,
      });
    }

    // Ensure DOCX and Excel saves/replacements contain valid binary containers
    if (existingExt === 'docx' && !isZipContainerBuffer(req.file.buffer)) {
      await recordAuditLog({
        userId: req.user._id,
        actorEmail: req.user.email,
        action: 'File edit',
        category: 'file',
        status: 'failure',
        fileId: file._id,
        fileOwnerId: file.owner,
        fileName: file.originalName,
        description: `Rejected invalid DOCX payload while saving ${file.originalName}.`,
        metadata: { source: saveSource, reason: 'invalid_docx_signature' },
        req,
      });
      return res.status(400).json({
        status: 'error',
        message: 'Invalid Word document data. The file was not overwritten.',
      });
    }

    if ((existingExt === 'xlsx' || existingExt === 'xls') && !isValidExcelBuffer(req.file.buffer, existingExt)) {
      await recordAuditLog({
        userId: req.user._id,
        actorEmail: req.user.email,
        action: 'File edit',
        category: 'file',
        status: 'failure',
        fileId: file._id,
        fileOwnerId: file.owner,
        fileName: file.originalName,
        description: `Rejected invalid .${existingExt.toUpperCase()} payload while saving ${file.originalName}.`,
        metadata: { source: saveSource, reason: 'invalid_excel_signature' },
        req,
      });
      return res.status(400).json({
        status: 'error',
        message: `Invalid Excel workbook data. Expected a valid .${existingExt.toUpperCase()} file.`,
      });
    }

    // Optimistic version check to prevent overwriting newer document versions
    const currentVersion = file.version || 1;
    const rawExpectedVersion = req.body?.expectedVersion ?? req.headers['x-expected-version'];
    const hasExpectedVersion =
      rawExpectedVersion !== undefined && rawExpectedVersion !== null && String(rawExpectedVersion).trim() !== '';
    if (hasExpectedVersion) {
      const expectedVersion = Number(rawExpectedVersion);
      if (!Number.isInteger(expectedVersion) || expectedVersion !== currentVersion) {
        await recordAuditLog({
          userId: req.user._id,
          actorEmail: req.user.email,
          action: 'File edit',
          category: 'file',
          status: 'failure',
          fileId: file._id,
          fileOwnerId: file.owner,
          fileName: file.originalName,
          description: `Save conflict prevented overwriting v${currentVersion} of ${file.originalName}.`,
          metadata: {
            source: saveSource,
            reason: 'version_conflict',
            expectedVersion: Number.isFinite(expectedVersion) ? expectedVersion : null,
            currentVersion,
          },
          req,
        });
        return res.status(409).json({
          status: 'error',
          code: 'VERSION_CONFLICT',
          message:
            'A newer version of this document was saved elsewhere. Please reload the latest version before saving.',
          currentVersion,
          lastEditedAt: file.lastEditedAt || file.updatedAt,
        });
      }
    }

    // Encrypt replacement strictly in memory with a brand-new 256-bit DEK and unique 12-byte nonce
    const {
      encryptedBuffer,
      algorithm,
      nonce,
      authTag,
      wrappedKey,
    } = encryptBuffer(req.file.buffer);

    // Upload the newly encrypted version BEFORE modifying the DB pointer
    const cloudResult = await uploadEncryptedBuffer(encryptedBuffer, existingExt || uploadedExt);
    newUploadedPublicId = cloudResult.publicId;

    const oldPublicId = file.cloudinaryPublicId;
    const versionFilter =
      currentVersion === 1
        ? { _id: file._id, $or: [{ version: 1 }, { version: { $exists: false } }] }
        : { _id: file._id, version: currentVersion };

    const updatedFile = await FileRecord.findOneAndUpdate(
      versionFilter,
      {
        $set: {
          sizeBytes: req.file.size,
          encryptedSizeBytes: encryptedBuffer.length,
          mimeType: req.file.mimetype || resolveFileMimeType(file),
          encryptionAlgorithm: algorithm,
          nonce,
          authTag,
          wrappedKey,
          cloudinaryPublicId: cloudResult.publicId,
          cloudinaryUrl: cloudResult.secureUrl,
          version: currentVersion + 1,
          lastEditedBy: req.user._id,
          lastEditedAt: new Date(),
        },
      },
      { returnDocument: 'after' }
    );

    if (!updatedFile) {
      // Another save won the race: clean up orphaned encrypted upload and return 409
      deleteEncryptedAsset(newUploadedPublicId).catch(() => {});
      newUploadedPublicId = null;
      const latest = await FileRecord.findById(file._id).select('version lastEditedAt updatedAt');
      return res.status(409).json({
        status: 'error',
        code: 'VERSION_CONFLICT',
        message:
          'A newer version of this document was saved while your edit was in progress. Please reload before saving.',
        currentVersion: latest?.version || currentVersion + 1,
        lastEditedAt: latest?.lastEditedAt || latest?.updatedAt || null,
      });
    }

    // Remove previous encrypted version ONLY after atomic MongoDB update succeeds
    if (oldPublicId && oldPublicId !== cloudResult.publicId) {
      deleteEncryptedAsset(oldPublicId).catch(() => {});
    }

    await recordAuditLog({
      userId: req.user._id,
      actorEmail: req.user.email,
      action:
        saveSource === 'DOCX_EDITOR'
          ? 'Document saved'
          : saveSource === 'EXCEL_EDITOR'
          ? 'Spreadsheet saved'
          : 'File edit',
      category: 'file',
      status: 'success',
      fileId: updatedFile._id,
      fileOwnerId: updatedFile.owner,
      fileName: updatedFile.originalName,
      description:
        saveSource === 'DOCX_EDITOR'
          ? `${updatedFile.originalName} edited online, saved as v${updatedFile.version}, and re-encrypted with a fresh security key.`
          : saveSource === 'EXCEL_EDITOR'
          ? `${updatedFile.originalName} edited online in the spreadsheet editor, saved as v${updatedFile.version}, and re-encrypted with a fresh security key.`
          : `${updatedFile.originalName} replaced with v${updatedFile.version} and re-encrypted with a fresh AES-256-GCM key and nonce.`,
      metadata: {
        version: updatedFile.version,
        algorithm,
        source: saveSource,
        mode:
          saveSource === 'DOCX_EDITOR' || saveSource === 'EXCEL_EDITOR'
            ? 'online_editor'
            : 'replace',
      },
      req,
    });

    return res.status(200).json({
      status: 'success',
      message: `${updatedFile.originalName} saved (v${updatedFile.version}) and protected securely.`,
      file: {
        ...updatedFile.toSafeObject(),
        isOwner: access.isOwner,
        userPermission: access.role,
        permissions: access.permissions,
      },
    });
  } catch (error) {
    // If anything fails after new Cloudinary upload, remove the orphan and keep previous version intact
    if (newUploadedPublicId) {
      deleteEncryptedAsset(newUploadedPublicId).catch(() => {});
    }
    if (auditFileMeta) {
      await recordAuditLog({
        userId: req.user._id,
        actorEmail: req.user.email,
        action:
          saveSource === 'DOCX_EDITOR'
            ? 'Document save failed'
            : saveSource === 'EXCEL_EDITOR'
            ? 'Spreadsheet save failed'
            : 'File edit',
        category: 'file',
        status: 'failure',
        fileId: auditFileMeta.id,
        fileOwnerId: auditFileMeta.owner,
        fileName: auditFileMeta.name,
        description: `Failed to save ${auditFileMeta.name}: ${error.message || 'Unexpected error'}`,
        metadata: { source: saveSource, reason: 'save_error' },
        req,
      }).catch(() => {});
    }
    return next(error);
  } finally {
    if (req.file?.buffer) {
      req.file.buffer.fill(0);
    }
  }
};

/**
 * DELETE /api/files/:id
 * Owner only: deletes encrypted object from Cloudinary, AccessPolicy rows, and FileRecord metadata.
 */
export const deleteFile = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid file ID.',
      });
    }

    const file = await FileRecord.findById(id);
    if (!file) {
      return res.status(404).json({
        status: 'error',
        message: 'File not found.',
      });
    }

    const access = await checkFileAccess(file, req.user._id, 'delete');
    if (!access.allowed) {
      return res.status(403).json({
        status: 'error',
        message: 'Only the file owner can delete this file.',
      });
    }

    if (file.cloudinaryPublicId) {
      const result = await deleteEncryptedAsset(file.cloudinaryPublicId);
      if (result?.result && result.result !== 'ok' && result.result !== 'not found') {
        throw new Error(`Failed to remove encrypted asset from Cloudinary (${result.result}).`);
      }
    }

    const fileName = file.originalName;
    await AccessPolicy.deleteMany({ file: file._id });
    await file.deleteOne();

    await recordAuditLog({
      userId: req.user._id,
      actorEmail: req.user.email,
      action: 'File deletion',
      category: 'file',
      status: 'success',
      fileId: file._id,
      fileOwnerId: file.owner,
      fileName,
      description: `${fileName}, its encrypted cloud object, and sharing policies were permanently deleted.`,
      req,
    });

    return res.status(200).json({
      status: 'success',
      message: `${fileName} deleted successfully.`,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/files/bulk-delete
 * Owner only: deletes multiple files, their Cloudinary objects, and their AccessPolicy records.
 */
export const bulkDeleteFiles = async (req, res, next) => {
  try {
    const { fileIds } = req.body;

    if (!Array.isArray(fileIds) || fileIds.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Please provide at least one file ID to delete.',
      });
    }

    const validIds = fileIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'No valid file IDs provided.',
      });
    }

    const files = await FileRecord.find({
      _id: { $in: validIds },
      owner: req.user._id,
    });

    if (files.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'No matching files found for your account.',
      });
    }

    let deletedCount = 0;
    const errors = [];

    for (const file of files) {
      try {
        if (file.cloudinaryPublicId) {
          await deleteEncryptedAsset(file.cloudinaryPublicId);
        }
        await AccessPolicy.deleteMany({ file: file._id });
        await file.deleteOne();
        deletedCount += 1;
      } catch (err) {
        errors.push({ id: file._id, name: file.originalName, message: err.message });
      }
    }

    if (deletedCount > 0) {
      await recordAuditLog({
        userId: req.user._id,
        actorEmail: req.user.email,
        action: 'File deletion',
        category: 'file',
        status: 'success',
        description: `${deletedCount} encrypted file(s) permanently deleted via bulk action.`,
        metadata: { deletedCount },
        req,
      });
    }

    return res.status(200).json({
      status: 'success',
      message: `Deleted ${deletedCount} file(s).`,
      deletedCount,
      errors,
    });
  } catch (error) {
    return next(error);
  }
};
