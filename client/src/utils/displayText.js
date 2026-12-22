/**
 * Converts technical backend text into clean, user-friendly security terminology
 * without modifying backend security logic, encryption, or database records.
 */
export function sanitizeSecurityText(text = '') {
  if (!text || typeof text !== 'string') return '';

  return text
    .replace(/AES-256-GCM\s+authentication\s+tag\s+verification/gi, 'File integrity verification')
    .replace(/authentication\s+tag\s+verification/gi, 'file integrity verification')
    .replace(/AES-256-GCM\s+key\s+and\s+nonce/gi, 'protected security key')
    .replace(/AES-256-GCM\s+encryption/gi, 'advanced file encryption')
    .replace(/AES-256-GCM/gi, 'advanced file encryption')
    .replace(/aes-256-gcm/gi, 'advanced file encryption')
    .replace(/unique\s+key\s+and\s+nonce/gi, 'unique protected security key')
    .replace(/fresh\s+key\s+and\s+nonce/gi, 'fresh protected security key')
    .replace(/new\s+key\s+&\s+nonce/gi, 'protected security key')
    .replace(/DEK\s*&\s*nonce/gi, 'protected security key')
    .replace(/wrapped\s+key/gi, 'protected security key')
    .replace(/\bnonce\b/gi, 'security token')
    .replace(/\bDEK\b/g, 'security key')
    .replace(/\bKEK\b/g, 'master protection key')
    .replace(/\bbcrypt\b/gi, 'secure password hashing')
    .replace(/Google\s+Identity\s+Services\s+token/gi, 'Google Sign-In')
    .replace(/OAuth\s*2\.0/gi, 'Google Sign-In');
}

export function getProtectionLabel(isEncrypted) {
  return isEncrypted ? 'Protected' : 'Standard';
}

export function formatPermissionSummary(permissions = {}) {
  const labels = [];
  if (permissions.canRead) labels.push('View');
  if (permissions.canDownload) labels.push('Download');
  if (permissions.canWrite) labels.push('Edit');
  return labels.length > 0 ? labels.join(', ') : 'None';
}

