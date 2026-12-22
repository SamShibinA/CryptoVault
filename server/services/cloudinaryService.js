import { v2 as cloudinary } from 'cloudinary';
import crypto from 'crypto';

const ensureCloudinaryConfigured = () => {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    const error = new Error('Cloudinary storage is not configured on the server.');
    error.status = 500;
    throw error;
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
};

/**
 * Uploads an encrypted binary buffer directly to Cloudinary as a raw resource.
 * Never writes plaintext or ciphertext to the server filesystem.
 */
export const uploadEncryptedBuffer = (encryptedBuffer, originalExtension = '') => {
  ensureCloudinaryConfigured();

  const randomId = crypto.randomBytes(16).toString('hex');
  const safeExt = originalExtension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const publicId = `${randomId}${safeExt ? `_${safeExt}` : ''}.enc`;

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: 'cryptovault/encrypted',
        public_id: publicId,
        resource_type: 'raw',
        type: 'upload',
        overwrite: false,
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }
        return resolve({
          publicId: result.public_id,
          secureUrl: result.secure_url,
          bytes: result.bytes,
        });
      }
    );

    uploadStream.end(encryptedBuffer);
  });
};

/**
 * Downloads an encrypted binary buffer directly from Cloudinary into memory.
 * Never saves the downloaded payload to the server filesystem.
 */
export const downloadEncryptedBuffer = async (publicId, secureUrl = '') => {
  ensureCloudinaryConfigured();

  const assetUrl =
    secureUrl ||
    cloudinary.url(publicId, {
      resource_type: 'raw',
      type: 'upload',
      secure: true,
    });

  if (!assetUrl) {
    const error = new Error('Encrypted asset URL could not be resolved.');
    error.status = 404;
    throw error;
  }

  let response;
  try {
    response = await fetch(assetUrl);
  } catch (err) {
    const error = new Error('Failed to reach cloud storage while retrieving encrypted file.');
    error.status = 502;
    error.cause = err;
    throw error;
  }

  if (response.status === 404) {
    const error = new Error('Encrypted file object is missing from cloud storage.');
    error.status = 404;
    throw error;
  }

  if (!response.ok) {
    const error = new Error(`Cloud storage returned status ${response.status} while retrieving file.`);
    error.status = 502;
    throw error;
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
};

export const deleteEncryptedAsset = async (publicId) => {
  ensureCloudinaryConfigured();
  return cloudinary.uploader.destroy(publicId, { resource_type: 'raw' });
};
