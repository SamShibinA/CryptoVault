import User from '../models/User.js';
import UserSession from '../models/UserSession.js';
import { verifyAccessToken } from '../utils/token.js';

export const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        status: 'error',
        message: 'Authentication required. No token provided.',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);

    const user = await User.findById(decoded.sub);
    if (!user) {
      return res.status(401).json({
        status: 'error',
        message: 'User account no longer exists.',
      });
    }

    // Check tokenVersion so password changes & "logout all devices" invalidate older JWTs immediately
    const tokenVersion = decoded.tv ?? 0;
    if (tokenVersion !== (user.tokenVersion || 0)) {
      return res.status(401).json({
        status: 'error',
        message: 'Your session has been invalidated. Please log in again.',
      });
    }

    // Verify tracked session record when token carries a session ID
    if (decoded.sid) {
      const session = await UserSession.findOne({
        sessionId: decoded.sid,
        user: user._id,
        revokedAt: null,
      });
      if (!session) {
        return res.status(401).json({
          status: 'error',
          message: 'This session has been logged out. Please sign in again.',
        });
      }
      // Throttle lastActiveAt writes to avoid DB churn on rapid requests
      if (Date.now() - new Date(session.lastActiveAt).getTime() > 5 * 60 * 1000) {
        UserSession.updateOne(
          { _id: session._id },
          { $set: { lastActiveAt: new Date() } }
        ).catch(() => {});
      }
      req.sessionId = decoded.sid;
    } else {
      req.sessionId = null;
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        status: 'error',
        message: 'Session expired. Please log in again.',
      });
    }
    return res.status(401).json({
      status: 'error',
      message: 'Invalid authentication token.',
    });
  }
};
