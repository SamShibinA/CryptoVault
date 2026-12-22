import crypto from 'crypto';
import { wrapDataKey, unwrapDataKey } from './kmsService.js';

export const FILE_ENCRYPTION_ALGORITHM = 'aes-256-gcm';

/**
 * Encrypts a plaintext file buffer using envelope encryption:
 * 1. Generate a unique 256-bit DEK per file.
 * 2. Generate a unique 12-byte nonce (IV).
 * 3. Encrypt payload using AES-256-GCM and capture the auth tag.
 * 4. Wrap the DEK with the master key via kmsService.
 * 5. Zero out the plaintext DEK from memory.
 */
export const encryptBuffer = (plainBuffer) => {
  if (!Buffer.isBuffer(plainBuffer)) {
    throw new Error('Input payload must be a Buffer.');
  }

  const dek = crypto.randomBytes(32); // 256-bit per-file key
  const nonce = crypto.randomBytes(12); // 96-bit GCM nonce

  try {
    const cipher = crypto.createCipheriv(FILE_ENCRYPTION_ALGORITHM, dek, nonce);
    const encryptedBuffer = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const wrappedKey = wrapDataKey(dek);

    return {
      encryptedBuffer,
      algorithm: FILE_ENCRYPTION_ALGORITHM,
      nonce: nonce.toString('hex'),
      authTag: authTag.toString('hex'),
      wrappedKey,
    };
  } finally {
    dek.fill(0);
  }
};

/**
 * Decrypts an encrypted file buffer using the stored nonce, authTag, and wrapped DEK.
 * Verifies integrity automatically via GCM authentication tag.
 */
export const decryptBuffer = (encryptedBuffer, { algorithm, nonce, authTag, wrappedKey }) => {
  if (!Buffer.isBuffer(encryptedBuffer)) {
    throw new Error('Encrypted payload must be a Buffer.');
  }

  const dek = unwrapDataKey(wrappedKey);
  try {
    const decipher = crypto.createDecipheriv(
      algorithm || FILE_ENCRYPTION_ALGORITHM,
      dek,
      Buffer.from(nonce, 'hex')
    );
    decipher.setAuthTag(Buffer.from(authTag, 'hex'));

    return Buffer.concat([decipher.update(encryptedBuffer), decipher.final()]);
  } finally {
    dek.fill(0);
  }
};

