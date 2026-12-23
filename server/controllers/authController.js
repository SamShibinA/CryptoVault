import User from '../models/User.js';
import {
  generateAccessToken,
  createPasswordResetToken,
  hashResetToken,
} from '../utils/token.js';
import {
  isValidEmail,
  validatePassword,
  validateRegisterInput,
  validateLoginInput,
} from '../utils/validators.js';
import { verifyGoogleIdToken } from '../services/googleAuthService.js';
import { recordAuditLog } from '../services/auditLogService.js';
import { createUserSession } from '../services/sessionService.js';
import UserSession from '../models/UserSession.js';

export const register = async (req, res, next) => {
  try {
    const { fullName, email, password, confirmPassword, termsAccepted } = req.body;

    const errors = validateRegisterInput({ fullName, email, password, confirmPassword, termsAccepted });
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Please fix the validation errors.',
        errors,
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(409).json({
        status: 'error',
        message: 'An account with this email address already exists.',
        errors: { email: 'Email address is already registered.' },
      });
    }

    const user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      password,
      authProvider: 'local',
      termsAccepted: Boolean(termsAccepted),
    });

    const sessionId = await createUserSession(user, req, false);
    const token = generateAccessToken(user, false, sessionId);

    await recordAuditLog({
      userId: user._id,
      actorEmail: user.email,
      action: 'User registration',
      category: 'auth',
      status: 'success',
      description: `Account registered using email (${user.email}).`,
      metadata: { authProvider: 'local' },
      req,
    });

    return res.status(201).json({
      status: 'success',
      message: 'Account created successfully.',
      token,
      user: user.toSafeObject(),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        status: 'error',
        message: 'An account with this email address already exists.',
      });
    }
    return next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password, rememberMe = false } = req.body;

    const errors = validateLoginInput({ email, password });
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Please enter a valid email and password.',
        errors,
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!user) {
      await recordAuditLog({
        actorEmail: normalizedEmail,
        action: 'Failed login attempt',
        category: 'security',
        status: 'failure',
        description: `Failed login attempt for unregistered email (${normalizedEmail}).`,
        metadata: { reason: 'user_not_found' },
        req,
      });
      return res.status(401).json({
        status: 'error',
        message: 'Invalid email or password.',
      });
    }

    if (!user.password && user.authProvider === 'google') {
      await recordAuditLog({
        userId: user._id,
        actorEmail: user.email,
        action: 'Failed login attempt',
        category: 'security',
        status: 'failure',
        description: 'Attempted password login on a Google Sign-In account.',
        metadata: { reason: 'google_account_password_attempt' },
        req,
      });
      return res.status(400).json({
        status: 'error',
        message: 'This account uses Google Sign-In. Please continue with Google.',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      await recordAuditLog({
        userId: user._id,
        actorEmail: user.email,
        action: 'Failed login attempt',
        category: 'security',
        status: 'failure',
        description: `Invalid password entered for ${user.email}.`,
        metadata: { reason: 'invalid_password' },
        req,
      });
      return res.status(401).json({
        status: 'error',
        message: 'Invalid email or password.',
      });
    }

    const sessionId = await createUserSession(user, req, Boolean(rememberMe));
    const token = generateAccessToken(user, Boolean(rememberMe), sessionId);

    await recordAuditLog({
      userId: user._id,
      actorEmail: user.email,
      action: 'Email/password login',
      category: 'auth',
      status: 'success',
      description: 'Authenticated with email and password.',
      metadata: { rememberMe: Boolean(rememberMe) },
      req,
    });

    return res.status(200).json({
      status: 'success',
      message: 'Logged in successfully.',
      token,
      user: user.toSafeObject(),
    });
  } catch (error) {
    return next(error);
  }
};

export const googleAuth = async (req, res, next) => {
  try {
    const { credential } = req.body;

    const verifiedProfile = await verifyGoogleIdToken(credential);

    let user = await User.findOne({
      $or: [{ googleId: verifiedProfile.googleId }, { email: verifiedProfile.email }],
    });

    if (user) {
      let updated = false;
      if (!user.googleId) {
        user.googleId = verifiedProfile.googleId;
        updated = true;
      }
      if (!user.avatar && verifiedProfile.avatar) {
        user.avatar = verifiedProfile.avatar;
        updated = true;
      }
      if (updated) {
        await user.save();
      }
    } else {
      user = await User.create({
        fullName: verifiedProfile.fullName,
        email: verifiedProfile.email,
        googleId: verifiedProfile.googleId,
        avatar: verifiedProfile.avatar,
        authProvider: 'google',
        termsAccepted: true,
      });
    }

    const sessionId = await createUserSession(user, req, true);
    const token = generateAccessToken(user, true, sessionId);

    await recordAuditLog({
      userId: user._id,
      actorEmail: user.email,
      action: 'Google Sign-In',
      category: 'auth',
      status: 'success',
      description: 'Authenticated via server-verified Google Identity Services token.',
      metadata: { authProvider: 'google' },
      req,
    });

    return res.status(200).json({
      status: 'success',
      message: 'Google authentication successful.',
      token,
      user: user.toSafeObject(),
    });
  } catch (error) {
    return next(error);
  }
};

export const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!isValidEmail(email)) {
      return res.status(400).json({
        status: 'error',
        message: 'Please enter a valid email address.',
        errors: { email: 'Please enter a valid email address.' },
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    const genericMessage =
      'If an account exists for that email address, a password reset link has been generated.';

    if (!user) {
      return res.status(200).json({
        status: 'success',
        message: genericMessage,
      });
    }

    const { rawToken, hashedToken, expiresAt } = createPasswordResetToken();
    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = expiresAt;
    await user.save({ validateBeforeSave: false });

    const clientUrl =
      (process.env.CLIENT_URL || 'http://localhost:5173')
        .split(',')[0]
        .trim()
        .replace(/\/+$/, '') || 'http://localhost:5173';
    const resetUrl = `${clientUrl}/reset-password/${rawToken}`;

    const responsePayload = {
      status: 'success',
      message: genericMessage,
    };

    if ((process.env.NODE_ENV || 'development') !== 'production') {
      responsePayload.devResetUrl = resetUrl;
      responsePayload.devResetToken = rawToken;
    }

    return res.status(200).json(responsePayload);
  } catch (error) {
    return next(error);
  }
};

export const resetPassword = async (req, res, next) => {
  try {
    const { token } = req.params;
    const { password, confirmPassword } = req.body;

    if (!token) {
      return res.status(400).json({
        status: 'error',
        message: 'Reset token is missing.',
      });
    }

    const errors = {};
    const passwordError = validatePassword(password);
    if (passwordError) {
      errors.password = passwordError;
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Please fix the validation errors.',
        errors,
      });
    }

    const hashedToken = hashResetToken(token);
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
    }).select('+resetPasswordToken +resetPasswordExpires');

    if (!user) {
      return res.status(400).json({
        status: 'error',
        message: 'Password reset link is invalid or has expired.',
      });
    }

    user.password = password;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    await UserSession.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await recordAuditLog({
      userId: user._id,
      actorEmail: user.email,
      action: 'Password reset completed',
      category: 'security',
      status: 'success',
      description: 'Account password was updated via reset token.',
      req,
    });

    return res.status(200).json({
      status: 'success',
      message: 'Your password has been reset successfully. You can now log in.',
    });
  } catch (error) {
    return next(error);
  }
};

export const getMe = async (req, res) => {
  return res.status(200).json({
    status: 'success',
    user: req.user.toSafeObject(),
  });
};

