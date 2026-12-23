import crypto from 'crypto';
import UserSession from '../models/UserSession.js';
import { getTokenExpiryMs } from '../utils/token.js';

function parseDeviceLabel(userAgent = '') {
  const ua = String(userAgent);
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Chromium\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/node|fetch|curl/i.test(ua)) browser = 'API Client';

  let os = '';
  if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad/i.test(ua)) os = 'iOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return os ? `${browser} on ${os}` : browser;
}

export async function createUserSession(user, req, rememberMe = false) {
  const sessionId = crypto.randomBytes(24).toString('hex');
  const userAgent = String(req?.headers?.['user-agent'] || '').slice(0, 500);
  const ipAddress = String(req?.ip || req?.socket?.remoteAddress || '').slice(0, 64);
  const expiresAt = new Date(Date.now() + getTokenExpiryMs(rememberMe));

  await UserSession.create({
    user: user._id,
    sessionId,
    deviceLabel: parseDeviceLabel(userAgent),
    userAgent,
    ipAddress,
    rememberMe: Boolean(rememberMe),
    createdAt: new Date(),
    lastActiveAt: new Date(),
    expiresAt,
  });

  return sessionId;
}

