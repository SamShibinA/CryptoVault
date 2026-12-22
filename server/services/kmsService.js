import crypto from 'crypto';

const KEY_ALGORITHM = 'aes-256-gcm';
const KEY_VERSION = 'env-v1';

/**
 * Loads the 256-bit master key (KEK) from environment configuration.
 * Structured as a provider so it can be replaced with AWS KMS, GCP KMS,
 * or Azure Key Vault in production without changing callers.
 */
const getMasterKey = () => {
  const hexKey = process.env.ENCRYPTION_MASTER_KEY;
  if (!hexKey || typeof hexKey !== 'string') {
    throw new Error('ENCRYPTION_MASTER_KEY is not configured on the server.');
  }
  const keyBuffer = Buffer.from(hexKey.trim(), 'hex');
  if (keyBuffer.length !== 32) {
    throw new Error('ENCRYPTION_MASTER_KEY must be a 64-character hex string (32 bytes / 256 bits).');
  }
  return keyBuffer;
};

/**
 * Wraps (encrypts) a per-file Data Encryption Key (DEK) using the master key (KEK)
 * with authenticated AES-256-GCM encryption and a unique 12-byte nonce.
 */
export const wrapDataKey = (dekBuffer) => {
  if (!Buffer.isBuffer(dekBuffer) || dekBuffer.length !== 32) {
    throw new Error('Data encryption key must be a 32-byte Buffer.');
  }

  const kek = getMasterKey();
  const nonce = crypto.randomBytes(12);
  try {
    const cipher = crypto.createCipheriv(KEY_ALGORITHM, kek, nonce);
    const ciphertext = Buffer.concat([cipher.update(dekBuffer), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return {
      ciphertext: ciphertext.toString('hex'),
      nonce: nonce.toString('hex'),
      authTag: authTag.toString('hex'),
      algorithm: KEY_ALGORITHM,
      keyVersion: KEY_VERSION,
    };
  } finally {
    kek.fill(0);
  }
};

/**
 * Unwraps (decrypts) a wrapped Data Encryption Key using the master key (KEK).
 */
export const unwrapDataKey = (wrappedKey) => {
  if (!wrappedKey?.ciphertext || !wrappedKey?.nonce || !wrappedKey?.authTag) {
    throw new Error('Invalid wrapped key structure.');
  }

  const kek = getMasterKey();
  try {
    const decipher = crypto.createDecipheriv(
      wrappedKey.algorithm || KEY_ALGORITHM,
      kek,
      Buffer.from(wrappedKey.nonce, 'hex')
    );
    decipher.setAuthTag(Buffer.from(wrappedKey.authTag, 'hex'));

    return Buffer.concat([
      decipher.update(Buffer.from(wrappedKey.ciphertext, 'hex')),
      decipher.final(),
    ]);
  } finally {
    kek.fill(0);
  }
};

