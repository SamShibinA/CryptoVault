import jwt from 'jsonwebtoken';
import crypto from 'crypto';

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured in environment variables.');
  }
  return secret;
};

export const getTokenExpiryMs = (rememberMe = false) => {
  const raw = rememberMe
    ? process.env.JWT_REMEMBER_EXPIRES_IN || '30d'
    : process.env.JWT_EXPIRES_IN || '1d';
  const match = String(raw).trim().match(/^(\d+)([smhd])$/i);
  if (!match) {
    return rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const mult =
    unit === 's' ? 1000 : unit === 'm' ? 60 * 1000 : unit === 'h' ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  return value * mult;
};

export const generateAccessToken = (user, rememberMe = false, sessionId = null) => {
  const expiresIn = rememberMe
    ? process.env.JWT_REMEMBER_EXPIRES_IN || '30d'
    : process.env.JWT_EXPIRES_IN || '1d';

  const payload = {
    sub: user._id.toString(),
    email: user.email,
    role: user.role,
    tv: user.tokenVersion || 0,
  };
  if (sessionId) {
    payload.sid = sessionId;
  }

  return jwt.sign(payload, getJwtSecret(), { expiresIn });
};

export const verifyAccessToken = (token) => {
  return jwt.verify(token, getJwtSecret());
};

export const createPasswordResetToken = () => {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  return { rawToken, hashedToken, expiresAt };
};

export const hashResetToken = (rawToken) => {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
};
