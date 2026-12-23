import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const notificationPreferencesSchema = new mongoose.Schema(
  {
    fileSharedWithMe: { type: Boolean, default: true },
    sharedFileAccessed: { type: Boolean, default: true },
    fileDownloaded: { type: Boolean, default: true },
    permissionChanged: { type: Boolean, default: true },
    securityAlerts: { type: Boolean, default: true },
    accountActivity: { type: Boolean, default: true },
    emailNotifications: { type: Boolean, default: false },
  },
  { _id: false }
);

const appPreferencesSchema = new mongoose.Schema(
  {
    themeMode: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'light',
    },
    defaultFileView: {
      type: String,
      enum: ['list', 'grid'],
      default: 'list',
    },
    defaultSortBy: {
      type: String,
      enum: ['name', 'date', 'size'],
      default: 'date',
    },
    defaultSortOrder: {
      type: String,
      enum: ['asc', 'desc'],
      default: 'desc',
    },
    confirmBeforeDelete: {
      type: Boolean,
      default: true,
    },
    defaultViewerZoom: {
      type: Number,
      min: 25,
      max: 400,
      default: 100,
    },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Full name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local',
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
    },
    avatar: {
      type: String,
      default: '',
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    termsAccepted: {
      type: Boolean,
      default: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    notificationPreferences: {
      type: notificationPreferencesSchema,
      default: () => ({}),
    },
    notificationsReadAt: {
      type: Date,
      default: null,
    },
    readNotificationIds: {
      type: [mongoose.Schema.Types.ObjectId],
      default: [],
    },
    preferences: {
      type: appPreferencesSchema,
      default: () => ({}),
    },
    resetPasswordToken: {
      type: String,
      select: false,
    },
    resetPasswordExpires: {
      type: Date,
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password') || !this.password) {
    return;
  }

  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  if (!this.password) {
    return false;
  }
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toSafeObject = function toSafeObject() {
  const notif = this.notificationPreferences || {};
  const prefs = this.preferences || {};

  return {
    id: this._id,
    fullName: this.fullName,
    email: this.email,
    authProvider: this.authProvider,
    avatar: this.avatar,
    role: this.role,
    createdAt: this.createdAt,
    notificationPreferences: {
      fileSharedWithMe: notif.fileSharedWithMe ?? true,
      sharedFileAccessed: notif.sharedFileAccessed ?? true,
      fileDownloaded: notif.fileDownloaded ?? true,
      permissionChanged: notif.permissionChanged ?? true,
      securityAlerts: notif.securityAlerts ?? true,
      accountActivity: notif.accountActivity ?? true,
      emailNotifications: notif.emailNotifications ?? false,
    },
    preferences: {
      themeMode: prefs.themeMode || 'light',
      defaultFileView: prefs.defaultFileView || 'list',
      defaultSortBy: prefs.defaultSortBy || 'date',
      defaultSortOrder: prefs.defaultSortOrder || 'desc',
      confirmBeforeDelete: prefs.confirmBeforeDelete ?? true,
      defaultViewerZoom: Number.isFinite(prefs.defaultViewerZoom) ? prefs.defaultViewerZoom : 100,
    },
  };
};

const User = mongoose.model('User', userSchema);

export default User;
