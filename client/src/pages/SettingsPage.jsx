import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Avatar,
  Chip,
  Stack,
  Divider,
  Tabs,
  Tab,
  TextField,
  Button,
  Switch,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  CircularProgress,
  Skeleton,
  IconButton,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import StorageOutlinedIcon from '@mui/icons-material/StorageOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import DevicesOutlinedIcon from '@mui/icons-material/DevicesOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import SettingsBrightnessOutlinedIcon from '@mui/icons-material/SettingsBrightnessOutlined';
import { useNavigate } from 'react-router-dom';
import useAuth from '../hooks/useAuth.js';
import { useThemeMode } from '../context/ThemeModeContext.jsx';
import settingsService from '../services/settingsService.js';
import { formatBytes, formatDateTime, formatRelativeTime } from '../utils/formatters.js';

const MAX_AVATAR_FILE_BYTES = 500 * 1024; // 500 KB

const NOTIFICATION_ITEMS = [
  {
    key: 'fileSharedWithMe',
    label: 'File shared with me',
    description: 'In-app alerts when someone shares a protected file with your account.',
  },
  {
    key: 'sharedFileAccessed',
    label: 'Someone accessed my shared file',
    description: 'In-app alerts when a collaborator views or opens your shared document.',
  },
  {
    key: 'fileDownloaded',
    label: 'File downloaded',
    description: 'In-app alerts when a file is downloaded from your workspace.',
  },
  {
    key: 'permissionChanged',
    label: 'Permission changed',
    description: 'In-app alerts when access permissions are updated or revoked.',
  },
  {
    key: 'securityAlerts',
    label: 'Security alerts',
    description: 'In-app alerts for failed sign-ins, blocked access attempts, and integrity warnings.',
  },
  {
    key: 'accountActivity',
    label: 'Account activity',
    description: 'In-app alerts for sign-ins, password updates, and session changes.',
  },
];

function SettingsPage() {
  const navigate = useNavigate();
  const { user, updateUser, replaceSessionToken, logout } = useAuth();
  const { setThemeMode } = useThemeMode();
  const avatarInputRef = useRef(null);

  const [section, setSection] = useState('profile');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Profile form state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [avatarDraft, setAvatarDraft] = useState(user?.avatar || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Notifications & preferences state
  const [notifPrefs, setNotifPrefs] = useState({
    fileSharedWithMe: true,
    sharedFileAccessed: true,
    fileDownloaded: true,
    permissionChanged: true,
    securityAlerts: true,
    accountActivity: true,
    emailNotifications: false,
  });
  const [savingNotif, setSavingNotif] = useState(false);

  const [appPrefs, setAppPrefs] = useState({
    themeMode: 'light',
    defaultFileView: 'list',
    defaultSortBy: 'date',
    defaultSortOrder: 'desc',
    confirmBeforeDelete: true,
    defaultViewerZoom: 100,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);

  // Session & danger dialogs
  const [revokingSessionId, setRevokingSessionId] = useState(null);
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [logoutAllIncludeCurrent, setLogoutAllIncludeCurrent] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteEmail, setDeleteEmail] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await settingsService.getOverview();
      setOverview(res);
      setFullName(res.user.fullName || '');
      setAvatarDraft(res.user.avatar || '');
      setNotifPrefs(res.user.notificationPreferences);
      setAppPrefs(res.user.preferences);
      updateUser(res.user);
    } catch (err) {
      setError(err.message || 'Failed to load account settings.');
    } finally {
      setLoading(false);
    }
  }, [updateUser]);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const res = await settingsService.listSessions();
      setSessions(res.sessions || []);
    } catch (err) {
      setError(err.message || 'Failed to load active sessions.');
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (section === 'security') {
      loadSessions();
    }
  }, [section, loadSessions]);

  const profileUser = overview?.user || user;
  const hasPassword = Boolean(overview?.user?.hasPassword);
  const googleConnected = Boolean(
    overview?.user?.googleConnected || profileUser?.authProvider === 'google'
  );
  const storage = overview?.storage || {
    totalFiles: 0,
    storageUsedBytes: 0,
    sharedByMe: 0,
    sharedWithMe: 0,
  };
  const systemStatus = overview?.systemStatus || {};
  const protectionFeatures = overview?.protectionFeatures || [
    { key: 'encryption', label: 'Advanced File Encryption', active: true },
    { key: 'keys', label: 'Protected Security Keys', active: true },
    { key: 'integrity', label: 'File Integrity Verification', active: true },
    { key: 'sharing', label: 'Permission-Based Sharing', active: true },
    { key: 'audit', label: 'Read-Only Activity History', active: true },
  ];

  const handleAvatarSelected = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setSuccess('');

    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setError('Please choose a PNG, JPEG, or WebP image for your profile picture.');
      return;
    }
    if (file.size > MAX_AVATAR_FILE_BYTES) {
      setError('Profile picture must be 500 KB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarDraft(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setError('');
    setSuccess('');
    try {
      const res = await settingsService.updateProfile({
        fullName: fullName.trim(),
        avatar: avatarDraft,
      });
      setOverview((prev) => ({ ...(prev || {}), user: res.user }));
      updateUser(res.user);
      setSuccess(res.message || 'Profile updated successfully.');
    } catch (err) {
      setError(err.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSavingPassword(true);
    setError('');
    setSuccess('');
    try {
      const res = await settingsService.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (res.token) {
        replaceSessionToken(res.token);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess(res.message || 'Password updated successfully.');
      await loadSessions();
    } catch (err) {
      setError(err.message || 'Failed to change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    setRevokingSessionId(sessionId);
    setError('');
    setSuccess('');
    try {
      const res = await settingsService.revokeSession(sessionId);
      if (res.wasCurrent) {
        logout();
        navigate('/login', { replace: true });
        return;
      }
      setSuccess(res.message || 'Session revoked.');
      await loadSessions();
    } catch (err) {
      setError(err.message || 'Failed to sign out session.');
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleConfirmLogoutAll = async () => {
    setLoggingOutAll(true);
    setError('');
    setSuccess('');
    try {
      const res = await settingsService.revokeOtherSessions({
        includeCurrent: logoutAllIncludeCurrent,
      });
      setLogoutAllOpen(false);
      if (res.loggedOutCurrent) {
        logout();
        navigate('/login', { replace: true });
        return;
      }
      setSuccess(res.message || 'Other sessions signed out.');
      await loadSessions();
    } catch (err) {
      setError(err.message || 'Failed to revoke sessions.');
    } finally {
      setLoggingOutAll(false);
    }
  };

  const handleSaveNotifications = async () => {
    setSavingNotif(true);
    setError('');
    setSuccess('');
    try {
      const res = await settingsService.updateNotifications(notifPrefs);
      setNotifPrefs(res.notificationPreferences);
      updateUser({ notificationPreferences: res.notificationPreferences });
      setSuccess(res.message || 'Notification preferences saved.');
    } catch (err) {
      setError(err.message || 'Failed to save notification preferences.');
    } finally {
      setSavingNotif(false);
    }
  };

  const handleThemeModeChange = async (_e, next) => {
    if (!next || next === appPrefs.themeMode) return;
    const prevMode = appPrefs.themeMode;
    setAppPrefs((prev) => ({ ...prev, themeMode: next }));
    setThemeMode(next);
    setSavingTheme(true);
    setError('');
    try {
      const res = await settingsService.updatePreferences({ themeMode: next });
      setAppPrefs(res.preferences);
      setThemeMode(res.preferences.themeMode);
      updateUser({ preferences: res.preferences });
    } catch (err) {
      // Revert cleanly if backend save fails
      setAppPrefs((prev) => ({ ...prev, themeMode: prevMode }));
      setThemeMode(prevMode);
      setError(err.message || 'Failed to save theme preference.');
    } finally {
      setSavingTheme(false);
    }
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    setError('');
    setSuccess('');
    try {
      const res = await settingsService.updatePreferences(appPrefs);
      setAppPrefs(res.preferences);
      setThemeMode(res.preferences.themeMode);
      updateUser({ preferences: res.preferences });
      setSuccess(res.message || 'Application preferences saved.');
    } catch (err) {
      setError(err.message || 'Failed to save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    setDeletingAccount(true);
    setError('');
    try {
      await settingsService.deleteAccount({
        password: hasPassword ? deletePassword : undefined,
        confirmEmail: !hasPassword ? deleteEmail : undefined,
        confirmationText: deleteConfirmText,
      });
      setDeleteDialogOpen(false);
      logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to delete account.');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <Box>
      <Box sx={{ mb: 2.5 }}>
        <Typography variant="h4">Settings</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
          Manage your profile, security controls, notifications, preferences, and storage details.
        </Typography>
      </Box>

      {/* Section Navigation */}
      <Card sx={{ mb: 2.5 }}>
        <Tabs
          value={section}
          onChange={(_e, next) => {
            setSection(next);
            setError('');
            setSuccess('');
          }}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ px: 1 }}
        >
          <Tab
            value="profile"
            icon={<PersonOutlineOutlinedIcon sx={{ fontSize: 17 }} />}
            iconPosition="start"
            label="Profile"
          />
          <Tab
            value="security"
            icon={<SecurityOutlinedIcon sx={{ fontSize: 17 }} />}
            iconPosition="start"
            label="Security"
          />
          <Tab
            value="notifications"
            icon={<NotificationsNoneOutlinedIcon sx={{ fontSize: 17 }} />}
            iconPosition="start"
            label="Notifications"
          />
          <Tab
            value="preferences"
            icon={<TuneOutlinedIcon sx={{ fontSize: 17 }} />}
            iconPosition="start"
            label="Preferences"
          />
          <Tab
            value="storage"
            icon={<StorageOutlinedIcon sx={{ fontSize: 17 }} />}
            iconPosition="start"
            label="Storage"
          />
          <Tab
            value="danger"
            icon={<WarningAmberOutlinedIcon sx={{ fontSize: 17, color: section === 'danger' ? 'error.main' : undefined }} />}
            iconPosition="start"
            label="Danger Zone"
            sx={{ color: section === 'danger' ? 'error.main' : undefined }}
          />
        </Tabs>
      </Card>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')}>
          {success}
        </Alert>
      )}

      {loading ? (
        <Card>
          <CardContent sx={{ p: 3 }}>
            <Skeleton height={48} sx={{ mb: 1.5 }} />
            <Skeleton height={48} sx={{ mb: 1.5 }} />
            <Skeleton height={48} />
          </CardContent>
        </Card>
      ) : section === 'profile' ? (
        <Grid container spacing={2.5} alignItems="stretch">
          <Grid size={{ xs: 12, md: 7 }} sx={{ display: 'flex', minWidth: 0 }}>
            <Card sx={{ width: '100%', height: '100%' }}>
              <CardContent component="form" onSubmit={handleSaveProfile} sx={{ p: 3 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.25 }}>
                  Profile Information
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2.5 }}>
                  Update your display name and profile picture. Email and role are managed by your account.
                </Typography>

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ xs: 'flex-start', sm: 'center' }} sx={{ mb: 2.5 }}>
                  <Avatar
                    src={avatarDraft || undefined}
                    alt={fullName}
                    sx={{
                      width: 64,
                      height: 64,
                      bgcolor: (t) => (t.palette.mode === 'dark' ? 'primary.main' : '#101828'),
                      fontSize: '1.35rem',
                      fontWeight: 700,
                    }}
                  >
                    {(fullName || profileUser?.fullName || 'U')[0].toUpperCase()}
                  </Avatar>
                  <Box>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      hidden
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAvatarSelected}
                    />
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<PhotoCameraOutlinedIcon sx={{ fontSize: 15 }} />}
                        onClick={() => avatarInputRef.current?.click()}
                      >
                        Change Photo
                      </Button>
                      {avatarDraft && (
                        <Button
                          size="small"
                          color="error"
                          startIcon={<DeleteOutlineOutlinedIcon sx={{ fontSize: 15 }} />}
                          onClick={() => setAvatarDraft('')}
                        >
                          Remove
                        </Button>
                      )}
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                      PNG, JPEG, or WebP up to 500 KB.
                    </Typography>
                  </Box>
                </Stack>

                <Stack spacing={2}>
                  <TextField
                    size="small"
                    fullWidth
                    label="Full Name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    inputProps={{ minLength: 2, maxLength: 100 }}
                  />
                  <TextField
                    size="small"
                    fullWidth
                    label="Registered Email Address"
                    value={profileUser?.email || ''}
                    disabled
                    helperText="Email address cannot be changed."
                  />

                  <Divider />

                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', sm: '176px minmax(0, 1fr)' },
                      columnGap: 2,
                      rowGap: { xs: 1.5, sm: 1.35 },
                      alignItems: 'center',
                    }}
                  >
                    <Typography variant="caption" color="text.secondary">
                      Authentication Method
                    </Typography>
                    <Box sx={{ justifySelf: 'start' }}>
                      <Chip
                        icon={<VerifiedUserOutlinedIcon sx={{ fontSize: '13px !important' }} />}
                        label={profileUser?.authProvider === 'google' ? 'Google Sign-In' : 'Email & Password'}
                        size="small"
                        color="primary"
                        variant="outlined"
                      />
                    </Box>

                    <Typography variant="caption" color="text.secondary">
                      Google Account
                    </Typography>
                    <Box sx={{ justifySelf: 'start' }}>
                      <Chip
                        size="small"
                        label={googleConnected ? 'Connected' : 'Not Connected'}
                        color={googleConnected ? 'success' : 'default'}
                        variant="outlined"
                      />
                    </Box>

                    <Typography variant="caption" color="text.secondary">
                      Account Role
                    </Typography>
                    <Box sx={{ justifySelf: 'start' }}>
                      <Chip label={(profileUser?.role || 'user').toUpperCase()} size="small" />
                    </Box>

                    <Typography variant="caption" color="text.secondary">
                      Account Created
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {formatDateTime(profileUser?.createdAt)}
                    </Typography>
                  </Box>

                  <Box sx={{ pt: 1, display: 'flex', justifyContent: 'flex-end' }}>
                    <Button
                      type="submit"
                      size="small"
                      variant="contained"
                      disabled={savingProfile || !fullName.trim()}
                      startIcon={savingProfile ? <CircularProgress size={13} color="inherit" /> : null}
                    >
                      {savingProfile ? 'Saving...' : 'Save Profile'}
                    </Button>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>

          {/* Preserved Existing Account Protection Card */}
          <Grid size={{ xs: 12, md: 5 }} sx={{ display: 'flex', minWidth: 0 }}>
            <Card sx={{ width: '100%', height: '100%' }}>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.25 }}>
                  Account Protection
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                  Safeguards automatically enabled for your workspace
                </Typography>

                <Stack spacing={1.25}>
                  {protectionFeatures.map((item) => (
                    <Stack
                      key={item.key || item.label}
                      direction="row"
                      spacing={1.5}
                      sx={{
                        width: '100%',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        px: 1.5,
                        py: 1,
                        borderRadius: 1.5,
                        bgcolor: (t) => (t.palette.mode === 'dark' ? '#0F172A' : '#F8FAFC'),
                        border: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
                        <CheckCircleOutlinedIcon sx={{ fontSize: 16, color: item.active ? 'success.main' : 'warning.main', flexShrink: 0 }} />
                        <Typography variant="body2" sx={{ fontSize: '0.82rem', fontWeight: 500 }}>
                          {item.label}
                        </Typography>
                      </Stack>
                      <Chip
                        size="small"
                        label={item.active ? 'Active' : 'Check Config'}
                        color={item.active ? 'success' : 'warning'}
                        variant="outlined"
                        sx={{ height: 22, fontSize: '0.68rem', flexShrink: 0, ml: 'auto' }}
                      />
                    </Stack>
                  ))}
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      ) : section === 'security' ? (
        <Stack spacing={2.5}>
          <Grid container spacing={2.5} alignItems="stretch">
            {/* Password Management */}
            <Grid size={{ xs: 12, md: 7 }} sx={{ display: 'flex', minWidth: 0 }}>
              <Card sx={{ width: '100%' }}>
                <CardContent sx={{ p: 3 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.25 }}>
                    Password Management
                  </Typography>
                  {hasPassword ? (
                    <Box component="form" onSubmit={handleChangePassword} sx={{ mt: 2 }}>
                      <Stack spacing={2}>
                        <TextField
                          size="small"
                          fullWidth
                          type={showPasswords ? 'text' : 'password'}
                          label="Current Password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          required
                          InputProps={{
                            endAdornment: (
                              <InputAdornment position="end">
                                <IconButton
                                  size="small"
                                  onClick={() => setShowPasswords((v) => !v)}
                                  aria-label="toggle password visibility"
                                >
                                  {showPasswords ? <VisibilityOffOutlinedIcon fontSize="small" /> : <VisibilityOutlinedIcon fontSize="small" />}
                                </IconButton>
                              </InputAdornment>
                            ),
                          }}
                        />
                        <TextField
                          size="small"
                          fullWidth
                          type={showPasswords ? 'text' : 'password'}
                          label="New Password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          required
                          helperText="At least 8 characters with uppercase, lowercase, number, and symbol."
                        />
                        <TextField
                          size="small"
                          fullWidth
                          type={showPasswords ? 'text' : 'password'}
                          label="Confirm New Password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          required
                        />
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <Button
                            type="submit"
                            size="small"
                            variant="contained"
                            disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword}
                            startIcon={savingPassword ? <CircularProgress size={13} color="inherit" /> : null}
                          >
                            {savingPassword ? 'Updating...' : 'Update Password'}
                          </Button>
                        </Box>
                      </Stack>
                    </Box>
                  ) : (
                    <Alert severity="info" sx={{ mt: 2 }}>
                      Your account signs in using <strong>Google Sign-In</strong> and does not store a local password.
                      Manage your password directly in your Google Account security settings.
                    </Alert>
                  )}
                </CardContent>
              </Card>
            </Grid>

            {/* Google Account + 2FA transparency */}
            <Grid size={{ xs: 12, md: 5 }} sx={{ display: 'flex', minWidth: 0 }}>
              <Stack spacing={2.5} sx={{ width: '100%' }}>
                <Card>
                  <CardContent sx={{ p: 3 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.25 }}>
                      Google Account
                    </Typography>
                    <Stack
                      direction="row"
                      spacing={1.5}
                      sx={{
                        width: '100%',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        mt: 1.5,
                      }}
                    >
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                          {googleConnected ? profileUser?.email : 'Not linked'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {googleConnected
                            ? 'Verified Google Sign-In identity.'
                            : 'Signed in with email and password.'}
                        </Typography>
                      </Box>
                      <Chip
                        size="small"
                        label={googleConnected ? 'Connected' : 'Inactive'}
                        color={googleConnected ? 'success' : 'default'}
                        variant="outlined"
                        sx={{ flexShrink: 0, ml: 'auto' }}
                      />
                    </Stack>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent sx={{ p: 3 }}>
                    <Stack
                      direction="row"
                      spacing={1.5}
                      sx={{
                        width: '100%',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        mb: 1,
                      }}
                    >
                      <Typography variant="subtitle1" sx={{ fontWeight: 600, minWidth: 0 }}>
                        Two-Factor Authentication
                      </Typography>
                      <Chip
                        size="small"
                        label="Not Enabled"
                        variant="outlined"
                        sx={{ flexShrink: 0, ml: 'auto' }}
                      />
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      App-based verification codes (TOTP) and recovery codes require additional backend enrollment
                      infrastructure and are not shown as an active toggle until fully implemented.
                    </Typography>
                  </CardContent>
                </Card>
              </Stack>
            </Grid>
          </Grid>

          {/* Active Sessions */}
          <Card>
            <CardContent sx={{ p: 3 }}>
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={1}
                      sx={{
                        width: '100%',
                        justifyContent: 'space-between',
                        alignItems: { xs: 'flex-start', sm: 'center' },
                        mb: 2,
                      }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                          Active Sessions
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Devices currently signed in to your CryptoVault account.
                        </Typography>
                      </Box>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<LogoutOutlinedIcon sx={{ fontSize: 15 }} />}
                        disabled={sessions.length <= 1}
                        sx={{ flexShrink: 0 }}
                        onClick={() => {
                          setLogoutAllIncludeCurrent(false);
                          setLogoutAllOpen(true);
                        }}
                      >
                        Log Out Other Devices
                      </Button>
                    </Stack>

              {sessionsLoading ? (
                <Stack spacing={1}>
                  <Skeleton height={48} />
                  <Skeleton height={48} />
                </Stack>
              ) : sessions.length === 0 ? (
                <Alert severity="info" icon={<InfoOutlinedIcon fontSize="small" />}>
                  No tracked sessions found. Sign out and sign back in to register this browser session.
                </Alert>
              ) : (
                <Stack spacing={1.25}>
                  {sessions.map((sess) => (
                    <Stack
                      key={sess.sessionId}
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={1.25}
                      sx={{
                        width: '100%',
                        justifyContent: 'space-between',
                        alignItems: { xs: 'flex-start', sm: 'center' },
                        p: 1.5,
                        borderRadius: 1.5,
                        border: '1px solid',
                        borderColor: sess.isCurrent ? 'primary.main' : 'divider',
                        bgcolor: (t) => (t.palette.mode === 'dark' ? '#0F172A' : '#F8FAFC'),
                      }}
                    >
                      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
                        <DevicesOutlinedIcon sx={{ fontSize: 20, color: sess.isCurrent ? 'primary.main' : 'text.secondary', flexShrink: 0 }} />
                        <Box sx={{ minWidth: 0 }}>
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {sess.deviceLabel}
                            </Typography>
                            {sess.isCurrent && (
                              <Chip size="small" label="Current" color="primary" sx={{ height: 19, fontSize: '0.66rem' }} />
                            )}
                          </Stack>
                          <Typography variant="caption" color="text.secondary">
                            {sess.ipAddress ? `IP: ${sess.ipAddress} · ` : ''}
                            Last active {formatRelativeTime(sess.lastActiveAt)} · Signed in {formatDateTime(sess.createdAt)}
                          </Typography>
                        </Box>
                      </Stack>
                      <Button
                        size="small"
                        color="error"
                        variant="outlined"
                        disabled={revokingSessionId === sess.sessionId}
                        sx={{ flexShrink: 0, ml: { sm: 'auto' } }}
                        onClick={() => handleRevokeSession(sess.sessionId)}
                      >
                        {revokingSessionId === sess.sessionId ? 'Signing out...' : sess.isCurrent ? 'Sign Out' : 'Revoke'}
                      </Button>
                    </Stack>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Stack>
      ) : section === 'notifications' ? (
        <Card>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.25 }}>
              Notification Preferences
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
              Control which real account and file events appear in your in-app notifications bell.
            </Typography>

            <Stack spacing={0.5} divider={<Divider />}>
              {NOTIFICATION_ITEMS.map((item) => (
                <Stack
                  key={item.key}
                  direction="row"
                  spacing={2}
                  sx={{
                    width: '100%',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    py: 1.25,
                  }}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {item.label}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {item.description}
                    </Typography>
                  </Box>
                  <Switch
                    sx={{ flexShrink: 0, ml: 'auto' }}
                    checked={Boolean(notifPrefs[item.key])}
                    onChange={(e) =>
                      setNotifPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                  />
                </Stack>
              ))}

              <Stack
                direction="row"
                spacing={2}
                sx={{
                  width: '100%',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  py: 1.25,
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      Email notifications
                    </Typography>
                    <Chip size="small" label="Delivery Not Configured" variant="outlined" sx={{ height: 19, fontSize: '0.66rem' }} />
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    Preference is saved to your account. Outbound SMTP/email delivery requires server configuration.
                  </Typography>
                </Box>
                <Switch
                  sx={{ flexShrink: 0, ml: 'auto' }}
                  checked={Boolean(notifPrefs.emailNotifications)}
                  onChange={(e) =>
                    setNotifPrefs((prev) => ({ ...prev, emailNotifications: e.target.checked }))
                  }
                />
              </Stack>
            </Stack>

            <Alert severity="info" sx={{ mt: 2 }}>
              In-app notifications take effect immediately in the top navigation bar. Email alerts are stored as a preference only until an email provider is configured.
            </Alert>

            <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                size="small"
                variant="contained"
                disabled={savingNotif}
                startIcon={savingNotif ? <CircularProgress size={13} color="inherit" /> : null}
                onClick={handleSaveNotifications}
              >
                {savingNotif ? 'Saving...' : 'Save Preferences'}
              </Button>
            </Box>
          </CardContent>
        </Card>
      ) : section === 'preferences' ? (
        <Card>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.25 }}>
              Application Preferences
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2.5 }}>
              Preferences are stored in your account and applied automatically across sessions.
            </Typography>

            <Stack spacing={3}>
              <Box>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                    Appearance
                  </Typography>
                  {savingTheme && <CircularProgress size={12} />}
                </Stack>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={appPrefs.themeMode}
                  onChange={handleThemeModeChange}
                  disabled={savingTheme}
                  sx={{
                    '& .MuiToggleButton-root': {
                      px: 2,
                      gap: 0.75,
                      '&.Mui-selected': {
                        bgcolor: 'primary.main',
                        color: '#FFFFFF',
                        borderColor: 'primary.main',
                        '&:hover': { bgcolor: 'primary.dark' },
                      },
                    },
                  }}
                >
                  <ToggleButton value="light">
                    <LightModeOutlinedIcon sx={{ fontSize: 16 }} /> Light
                  </ToggleButton>
                  <ToggleButton value="dark">
                    <DarkModeOutlinedIcon sx={{ fontSize: 16 }} /> Dark
                  </ToggleButton>
                  <ToggleButton value="system">
                    <SettingsBrightnessOutlinedIcon sx={{ fontSize: 16 }} /> System
                  </ToggleButton>
                </ToggleButtonGroup>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                  Theme changes apply immediately and save automatically to your account.
                </Typography>
              </Box>

              <Divider />

              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5 }}>
                  File Management Defaults
                </Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Default Display</InputLabel>
                      <Select
                        label="Default Display"
                        value={appPrefs.defaultFileView}
                        onChange={(e) =>
                          setAppPrefs((prev) => ({ ...prev, defaultFileView: e.target.value }))
                        }
                      >
                        <MenuItem value="list">List View</MenuItem>
                        <MenuItem value="grid">Grid View</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Default Sort By</InputLabel>
                      <Select
                        label="Default Sort By"
                        value={appPrefs.defaultSortBy}
                        onChange={(e) =>
                          setAppPrefs((prev) => ({ ...prev, defaultSortBy: e.target.value }))
                        }
                      >
                        <MenuItem value="date">Date Modified</MenuItem>
                        <MenuItem value="name">File Name</MenuItem>
                        <MenuItem value="size">File Size</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Sort Order</InputLabel>
                      <Select
                        label="Sort Order"
                        value={appPrefs.defaultSortOrder}
                        onChange={(e) =>
                          setAppPrefs((prev) => ({ ...prev, defaultSortOrder: e.target.value }))
                        }
                      >
                        <MenuItem value="desc">Descending</MenuItem>
                        <MenuItem value="asc">Ascending</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                </Grid>

                <Stack
                  direction="row"
                  spacing={2}
                  sx={{
                    width: '100%',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    mt: 2,
                  }}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      Ask for confirmation before deleting files
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Recommended to prevent accidental permanent file deletion.
                    </Typography>
                  </Box>
                  <Switch
                    sx={{ flexShrink: 0, ml: 'auto' }}
                    checked={Boolean(appPrefs.confirmBeforeDelete)}
                    onChange={(e) =>
                      setAppPrefs((prev) => ({ ...prev, confirmBeforeDelete: e.target.checked }))
                    }
                  />
                </Stack>
              </Box>

              <Divider />

              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5 }}>
                  Viewer Preferences
                </Typography>
                <FormControl size="small" sx={{ minWidth: 200 }}>
                  <InputLabel>Default Viewer Zoom</InputLabel>
                  <Select
                    label="Default Viewer Zoom"
                    value={appPrefs.defaultViewerZoom}
                    onChange={(e) =>
                      setAppPrefs((prev) => ({ ...prev, defaultViewerZoom: Number(e.target.value) }))
                    }
                  >
                    {[50, 75, 100, 125, 150, 200].map((pct) => (
                      <MenuItem key={pct} value={pct}>
                        {pct}%
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Box>

              <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button
                  size="small"
                  variant="contained"
                  disabled={savingPrefs}
                  startIcon={savingPrefs ? <CircularProgress size={13} color="inherit" /> : null}
                  onClick={handleSavePreferences}
                >
                  {savingPrefs ? 'Saving...' : 'Save Preferences'}
                </Button>
              </Box>
            </Stack>
          </CardContent>
        </Card>
      ) : section === 'storage' ? (
        <Grid container spacing={2.5} alignItems="stretch">
          <Grid size={{ xs: 12, md: 6 }} sx={{ display: 'flex', minWidth: 0 }}>
            <Card sx={{ width: '100%' }}>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.25 }}>
                  Storage Usage
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                  Calculated directly from your stored encrypted file metadata.
                </Typography>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '164px 12px minmax(0, 1fr)' },
                    columnGap: 1.5,
                    rowGap: { xs: 1.25, sm: 1.35 },
                    alignItems: 'center',
                  }}
                >
                  <Typography variant="caption" color="text.secondary">
                    Total Uploaded Files
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'inline' }, textAlign: 'center' }}>
                    :
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700, justifySelf: 'start' }}>
                    {storage.totalFiles}
                  </Typography>

                  <Typography variant="caption" color="text.secondary">
                    Total Storage Used
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'inline' }, textAlign: 'center' }}>
                    :
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700, justifySelf: 'start' }}>
                    {formatBytes(storage.storageUsedBytes)}
                  </Typography>

                  <Typography variant="caption" color="text.secondary">
                    Files Shared By You
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'inline' }, textAlign: 'center' }}>
                    :
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, justifySelf: 'start' }}>
                    {storage.sharedByMe}
                  </Typography>

                  <Typography variant="caption" color="text.secondary">
                    Files Shared With You
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'inline' }, textAlign: 'center' }}>
                    :
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, justifySelf: 'start' }}>
                    {storage.sharedWithMe}
                  </Typography>
                </Box>
                <Alert severity="info" sx={{ mt: 2 }}>
                  Actual usage is reported without an artificial quota cap.
                </Alert>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }} sx={{ display: 'flex', minWidth: 0 }}>
            <Card sx={{ width: '100%' }}>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.25 }}>
                  Account &amp; Service Status
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                  Live connection and environment readiness.
                </Typography>
                <Stack spacing={1.5}>
                  <Stack direction="row" spacing={2} sx={{ width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Account Created</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600, flexShrink: 0 }}>{formatDateTime(profileUser?.createdAt)}</Typography>
                  </Stack>
                  <Stack direction="row" spacing={2} sx={{ width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Account Role</Typography>
                    <Chip size="small" label={(profileUser?.role || 'user').toUpperCase()} sx={{ flexShrink: 0 }} />
                  </Stack>
                  <Stack direction="row" spacing={2} sx={{ width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Cloud Storage</Typography>
                    <Chip
                      size="small"
                      label={systemStatus.cloudStorageConnected ? 'Connected' : 'Not Configured'}
                      color={systemStatus.cloudStorageConnected ? 'success' : 'warning'}
                      variant="outlined"
                      sx={{ flexShrink: 0 }}
                    />
                  </Stack>
                  <Stack direction="row" spacing={2} sx={{ width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Database</Typography>
                    <Chip
                      size="small"
                      label={(systemStatus.databaseStatus || 'unknown').toUpperCase()}
                      color={systemStatus.databaseStatus === 'connected' ? 'success' : 'warning'}
                      variant="outlined"
                      sx={{ flexShrink: 0 }}
                    />
                  </Stack>
                  <Stack direction="row" spacing={2} sx={{ width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">File Protection Key</Typography>
                    <Chip
                      size="small"
                      label={systemStatus.encryptionReady ? 'Configured' : 'Missing'}
                      color={systemStatus.encryptionReady ? 'success' : 'error'}
                      variant="outlined"
                      sx={{ flexShrink: 0 }}
                    />
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      ) : (
        <Card sx={{ borderColor: 'error.light' }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600, color: 'error.main', mb: 0.25 }}>
              Danger Zone
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2.5 }}>
              Irreversible or security-sensitive account actions.
            </Typography>

            <Stack spacing={2} divider={<Divider />}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.5}
                sx={{
                  width: '100%',
                  justifyContent: 'space-between',
                  alignItems: { xs: 'flex-start', sm: 'center' },
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Log Out From All Devices
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Immediately invalidate all active session tokens across browsers and devices.
                  </Typography>
                </Box>
                <Button
                  size="small"
                  variant="outlined"
                  color="warning"
                  sx={{ flexShrink: 0, ml: { sm: 'auto' } }}
                  onClick={() => {
                    setLogoutAllIncludeCurrent(true);
                    setLogoutAllOpen(true);
                  }}
                >
                  Log Out Everywhere
                </Button>
              </Stack>

              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.5}
                sx={{
                  width: '100%',
                  justifyContent: 'space-between',
                  alignItems: { xs: 'flex-start', sm: 'center' },
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: 'error.main' }}>
                    Delete Account
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Permanently deletes your account, all {storage.totalFiles} owned encrypted file(s), and sharing
                    policies you created. Files owned by other users that were shared with you remain intact.
                  </Typography>
                </Box>
                <Button
                  size="small"
                  variant="contained"
                  color="error"
                  sx={{ flexShrink: 0, ml: { sm: 'auto' } }}
                  onClick={() => {
                    setDeletePassword('');
                    setDeleteEmail('');
                    setDeleteConfirmText('');
                    setDeleteDialogOpen(true);
                  }}
                >
                  Delete Account
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      )}

      {/* Logout Sessions Confirmation */}
      <Dialog open={logoutAllOpen} onClose={() => !loggingOutAll && setLogoutAllOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
          {logoutAllIncludeCurrent ? 'Log Out From All Devices?' : 'Log Out Other Devices?'}
        </DialogTitle>
        <DialogContent sx={{ pt: '16px !important' }}>
          <Typography variant="body2" color="text.secondary">
            {logoutAllIncludeCurrent
              ? 'All active tokens and sessions — including this browser — will be invalidated immediately.'
              : 'All other active browser sessions will be signed out. This current session will stay active.'}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
          <Button size="small" onClick={() => setLogoutAllOpen(false)} disabled={loggingOutAll}>
            Cancel
          </Button>
          <Button
            size="small"
            variant="contained"
            color={logoutAllIncludeCurrent ? 'error' : 'primary'}
            disabled={loggingOutAll}
            onClick={handleConfirmLogoutAll}
          >
            {loggingOutAll ? 'Signing out...' : 'Confirm'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Permanent Account Deletion Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => !deletingAccount && setDeleteDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ color: 'error.main', borderBottom: '1px solid', borderColor: 'divider' }}>
          Permanently Delete Account
        </DialogTitle>
        <DialogContent sx={{ pt: '16px !important' }}>
          <Alert severity="error" sx={{ mb: 2 }}>
            This cannot be undone. All <strong>{storage.totalFiles}</strong> owned file(s) and their cloud-stored
            encrypted objects will be permanently removed.
          </Alert>
          <Stack spacing={2}>
            {hasPassword ? (
              <TextField
                size="small"
                fullWidth
                type="password"
                label="Verify Current Password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                required
              />
            ) : (
              <TextField
                size="small"
                fullWidth
                label="Confirm Account Email"
                placeholder={profileUser?.email}
                value={deleteEmail}
                onChange={(e) => setDeleteEmail(e.target.value)}
                required
              />
            )}
            <TextField
              size="small"
              fullWidth
              label='Type "DELETE" to confirm'
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              required
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
          <Button size="small" onClick={() => setDeleteDialogOpen(false)} disabled={deletingAccount}>
            Cancel
          </Button>
          <Button
            size="small"
            variant="contained"
            color="error"
            disabled={
              deletingAccount ||
              deleteConfirmText !== 'DELETE' ||
              (hasPassword ? !deletePassword : !deleteEmail.trim())
            }
            onClick={handleConfirmDeleteAccount}
          >
            {deletingAccount ? 'Deleting...' : 'Delete Permanently'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default SettingsPage;
