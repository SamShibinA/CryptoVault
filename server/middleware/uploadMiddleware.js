import multer from 'multer';
import path from 'path';

export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.doc',
  '.xlsx',
  '.xls',
  '.jpg',
  '.jpeg',
  '.png',
  '.txt',
  '.csv',
]);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'image/jpeg',
  'image/png',
  'text/plain',
  'text/csv',
]);

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    const err = new Error(
      `Unsupported file type (${ext || 'unknown'}). Allowed: PDF, DOCX, DOC, XLSX, XLS, JPG, PNG, TXT, CSV.`
    );
    err.status = 400;
    return cb(err, false);
  }

  if (file.mimetype && !ALLOWED_MIME_TYPES.has(file.mimetype)) {
    const err = new Error(`Unsupported MIME type (${file.mimetype}).`);
    err.status = 400;
    return cb(err, false);
  }

  return cb(null, true);
};

// Keep uploaded file strictly in memory so plaintext is never written to server disk
const storage = multer.memoryStorage();

export const uploadSingleFile = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
  fileFilter,
}).single('file');

