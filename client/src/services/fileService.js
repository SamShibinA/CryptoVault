import { API_BASE_URL, apiRequest, getStoredToken } from './api.js';

export const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.doc', '.xlsx', '.xls', '.jpg', '.jpeg', '.png', '.txt', '.csv'];
export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const EXTENSION_MIME_FALLBACK = {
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

function parseContentDispositionFilename(headerValue) {
  if (!headerValue) return '';
  const utf8Match = headerValue.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      // Fallback to standard filename param
    }
  }
  const plainMatch = headerValue.match(/filename="?([^";]+)"?/i);
  return plainMatch?.[1]?.trim() || '';
}

export function uploadEncryptedFile(file, { onUploadProgress, onEncrypting, source } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('file', file);
    if (source) {
      formData.append('source', source);
    }

    xhr.open('POST', `${API_BASE_URL}/files/upload`);
    xhr.withCredentials = true;

    const token = getStoredToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onUploadProgress?.(percent);
        if (percent >= 100) {
          onEncrypting?.();
        }
      }
    });

    xhr.addEventListener('load', () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        reject(new Error(data?.message || `Upload failed with status ${xhr.status}`));
      }
    });

    xhr.addEventListener('error', () => {
      reject(new Error('Network error during file upload. Please check your connection.'));
    });

    xhr.send(formData);
  });
}

export function listFiles({
  search = '',
  type = 'all',
  sortBy = 'date',
  sortOrder = 'desc',
  page = 1,
  limit = 10,
} = {}) {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (type && type !== 'all') params.set('type', type);
  if (sortBy) params.set('sortBy', sortBy);
  if (sortOrder) params.set('sortOrder', sortOrder);
  params.set('page', String(page));
  params.set('limit', String(limit));

  return apiRequest(`/files?${params.toString()}`);
}

export function getFileDetails(fileId) {
  return apiRequest(`/files/${fileId}`);
}

export async function fetchDecryptedFileBlob(fileId, mode = 'view', source = null) {
  const token = getStoredToken();
  let endpoint = mode === 'download' ? `/files/${fileId}/download` : `/files/${fileId}/view`;
  if (mode === 'download' && source) {
    endpoint += `?source=${encodeURIComponent(source)}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'GET',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch (err) {
    const networkError = new Error(
      'Unable to connect to the CryptoVault server while retrieving this file.'
    );
    networkError.isNetworkError = true;
    networkError.cause = err;
    throw networkError;
  }

  if (!response.ok) {
    let message = `Unable to retrieve file (status ${response.status}).`;
    try {
      const errorData = await response.json();
      if (errorData?.message) message = errorData.message;
    } catch {
      // Response wasn't JSON
    }
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  const blob = await response.blob();
  const contentType = (response.headers.get('Content-Type') || blob.type || 'application/octet-stream').split(';')[0].trim();
  const serverFilename = parseContentDispositionFilename(response.headers.get('Content-Disposition'));

  if (!blob || blob.size === 0) {
    throw new Error('The retrieved file is empty or unavailable.');
  }

  return { blob, contentType, serverFilename };
}

export async function fetchFileForEditing(fileId) {
  const token = getStoredToken();
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/files/${fileId}/view?purpose=edit`, {
      method: 'GET',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch (err) {
    const networkError = new Error(
      'Unable to connect to the CryptoVault server to open this document.'
    );
    networkError.isNetworkError = true;
    networkError.cause = err;
    throw networkError;
  }

  if (!response.ok) {
    let message = `Unable to open document for editing (status ${response.status}).`;
    try {
      const errorData = await response.json();
      if (errorData?.message) message = errorData.message;
    } catch {
      // Response wasn't JSON
    }
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  const blob = await response.blob();
  if (!blob || blob.size === 0) {
    throw new Error('The retrieved document is empty or unavailable.');
  }

  const rawVersion = Number(response.headers.get('X-File-Version'));
  const version = Number.isInteger(rawVersion) && rawVersion > 0 ? rawVersion : 1;
  const updatedAt = response.headers.get('X-File-Updated-At') || null;
  const serverFilename = parseContentDispositionFilename(response.headers.get('Content-Disposition'));

  return { blob, version, updatedAt, serverFilename };
}

export function saveDocxDocument(fileId, docxBlob, fileName, { expectedVersion, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    const safeName = fileName && fileName.toLowerCase().endsWith('.docx')
      ? fileName
      : `${fileName || 'document'}.docx`;

    formData.append('file', docxBlob, safeName);
    formData.append('source', 'DOCX_EDITOR');
    if (expectedVersion !== undefined && expectedVersion !== null) {
      formData.append('expectedVersion', String(expectedVersion));
    }

    xhr.open('PUT', `${API_BASE_URL}/files/${fileId}/replace`);
    xhr.withCredentials = true;

    const token = getStoredToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener('load', () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        const err = new Error(data?.message || `Save failed with status ${xhr.status}.`);
        err.status = xhr.status;
        err.code = data?.code || null;
        err.currentVersion = data?.currentVersion || null;
        reject(err);
      }
    });

    xhr.addEventListener('error', () => {
      const err = new Error('Network error while saving document. Your edits remain open.');
      err.isNetworkError = true;
      reject(err);
    });

    xhr.send(formData);
  });
}

export async function triggerFileDownload(file, source = 'FILE_LIST') {
  const { blob, contentType, serverFilename } = await fetchDecryptedFileBlob(
    file._id || file.id,
    'download',
    source
  );

  const fileName = serverFilename || file.originalName || 'download';
  const ext = (file.fileExtension || fileName.split('.').pop() || '').toLowerCase();

  // Guard against accidentally saving JSON or HTML error payloads as a document
  if (
    (ext === 'docx' || ext === 'doc' || ext === 'xlsx' || ext === 'xls' || ext === 'pdf') &&
    (contentType === 'application/json' || contentType === 'text/html')
  ) {
    throw new Error('Received an invalid response while downloading this document. Please try again.');
  }

  const resolvedMime = EXTENSION_MIME_FALLBACK[ext] || contentType || 'application/octet-stream';
  const typedBlob = blob.type === resolvedMime ? blob : new Blob([blob], { type: resolvedMime });

  const url = URL.createObjectURL(typedBlob);
  const anchor = document.createElement('a');
  anchor.style.display = 'none';
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 5000);
}

export function saveExcelWorkbook(fileId, workbookBlob, fileName, { expectedVersion, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    const safeName = fileName || 'workbook.xlsx';

    formData.append('file', workbookBlob, safeName);
    formData.append('source', 'EXCEL_EDITOR');
    if (expectedVersion !== undefined && expectedVersion !== null) {
      formData.append('expectedVersion', String(expectedVersion));
    }

    xhr.open('PUT', `${API_BASE_URL}/files/${fileId}/replace`);
    xhr.withCredentials = true;

    const token = getStoredToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener('load', () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        const err = new Error(data?.message || `Save failed with status ${xhr.status}.`);
        err.status = xhr.status;
        err.code = data?.code || null;
        err.currentVersion = data?.currentVersion || null;
        reject(err);
      }
    });

    xhr.addEventListener('error', () => {
      const err = new Error('Network error while saving workbook. Your edits remain open.');
      err.isNetworkError = true;
      reject(err);
    });

    xhr.send(formData);
  });
}

export function updateFileContent(fileId, content) {
  return apiRequest(`/files/${fileId}/edit`, {
    method: 'PUT',
    body: JSON.stringify({ content }),
  });
}

export function replaceEncryptedFile(fileId, file, { onUploadProgress, onEncrypting, expectedVersion } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('file', file);
    if (expectedVersion !== undefined && expectedVersion !== null) {
      formData.append('expectedVersion', String(expectedVersion));
    }

    xhr.open('PUT', `${API_BASE_URL}/files/${fileId}/replace`);
    xhr.withCredentials = true;

    const token = getStoredToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onUploadProgress?.(percent);
        if (percent >= 100) {
          onEncrypting?.();
        }
      }
    });

    xhr.addEventListener('load', () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        reject(new Error(data?.message || `Replace failed with status ${xhr.status}`));
      }
    });

    xhr.addEventListener('error', () => {
      reject(new Error('Network error while uploading replacement file.'));
    });

    xhr.send(formData);
  });
}

export function deleteFile(fileId) {
  return apiRequest(`/files/${fileId}`, {
    method: 'DELETE',
  });
}

export function bulkDeleteFiles(fileIds) {
  return apiRequest('/files/bulk-delete', {
    method: 'POST',
    body: JSON.stringify({ fileIds }),
  });
}

export default {
  uploadEncryptedFile,
  listFiles,
  getFileDetails,
  fetchDecryptedFileBlob,
  fetchFileForEditing,
  saveDocxDocument,
  saveExcelWorkbook,
  triggerFileDownload,
  updateFileContent,
  replaceEncryptedFile,
  deleteFile,
  bulkDeleteFiles,
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
};
