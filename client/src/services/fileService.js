import { apiRequest, getStoredToken } from './api.js';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.xlsx', '.jpg', '.jpeg', '.png', '.txt', '.csv'];
export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export function uploadEncryptedFile(file, { onUploadProgress, onEncrypting } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('file', file);

    xhr.open('POST', `${API_BASE_URL}/files/upload`);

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

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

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
  const contentType = response.headers.get('Content-Type') || blob.type || 'application/octet-stream';
  return { blob, contentType };
}

export async function triggerFileDownload(file, source = 'FILE_LIST') {
  const { blob } = await fetchDecryptedFileBlob(file._id || file.id, 'download', source);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.originalName || 'download';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function updateFileContent(fileId, content) {
  return apiRequest(`/files/${fileId}/edit`, {
    method: 'PUT',
    body: JSON.stringify({ content }),
  });
}

export function replaceEncryptedFile(fileId, file, { onUploadProgress, onEncrypting } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('file', file);

    xhr.open('PUT', `${API_BASE_URL}/files/${fileId}/replace`);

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
  triggerFileDownload,
  updateFileContent,
  replaceEncryptedFile,
  deleteFile,
  bulkDeleteFiles,
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
};
