import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Button,
  Stack,
  Checkbox,
  FormControlLabel,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Avatar,
  Chip,
  Alert,
  Skeleton,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  InputAdornment,
  IconButton,
  Paper,
} from '@mui/material';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import PersonAddOutlinedIcon from '@mui/icons-material/PersonAddOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import FolderSharedOutlinedIcon from '@mui/icons-material/FolderSharedOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import CloseIcon from '@mui/icons-material/Close';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import { useNavigate } from 'react-router-dom';
import { listFiles } from '../services/fileService.js';
import dashboardService from '../services/dashboardService.js';
import accessService from '../services/accessService.js';
import StatCard from '../components/dashboard/StatCard.jsx';
import EmptyState from '../components/dashboard/EmptyState.jsx';
import PrimaryActionButton from '../components/dashboard/PrimaryActionButton.jsx';
import FileTypeBadge from '../components/dashboard/FileTypeBadge.jsx';
import useAuth from '../hooks/useAuth.js';
import { formatDateTime } from '../utils/formatters.js';

function PermissionChips({ canRead, canDownload, canWrite }) {
  return (
    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
      {canRead && <Chip size="small" label="View" color="primary" variant="outlined" />}
      {canDownload && <Chip size="small" label="Download" variant="outlined" />}
      {canWrite && <Chip size="small" label="Edit" color="success" variant="outlined" />}
    </Stack>
  );
}

function AccessManagementPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [ownedFiles, setOwnedFiles] = useState([]);
  const [sharedEntries, setSharedEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Search & filter
  const [search, setSearch] = useState('');
  const [permissionFilter, setPermissionFilter] = useState('all');

  // Share File Dialog state
  const [shareOpen, setShareOpen] = useState(false);
  const [shareFileId, setShareFileId] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [canRead, setCanRead] = useState(true);
  const [canDownload, setCanDownload] = useState(false);
  const [canWrite, setCanWrite] = useState(false);
  const [shareError, setShareError] = useState('');
  const [sharing, setSharing] = useState(false);

  // Manage Access Dialog state
  const [manageOpen, setManageOpen] = useState(false);
  const [manageFileMeta, setManageFileMeta] = useState(null);
  const [managePolicies, setManagePolicies] = useState([]);
  const [manageLoading, setManageLoading] = useState(false);
  const [manageError, setManageError] = useState('');
  const [updatingPolicyId, setUpdatingPolicyId] = useState(null);

  // Revoke confirmation dialog
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [filesRes, sharedRes] = await Promise.all([
        listFiles({ limit: 100, sortBy: 'date', sortOrder: 'desc' }),
        dashboardService.getSharedFiles(),
      ]);
      const filesList = filesRes.files || [];
      setOwnedFiles(filesList);
      setSharedEntries(sharedRes.sharedByMe || []);
      if (filesList.length > 0) {
        setShareFileId((prev) => prev || filesList[0]._id);
      }
    } catch (err) {
      setError(err.message || 'Failed to load access management data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Derived summary metrics from live DB policies
  const summary = useMemo(() => {
    const fileIds = new Set();
    const recipientIds = new Set();
    sharedEntries.forEach((entry) => {
      if (entry.file?._id) fileIds.add(entry.file._id);
      if (entry.recipient?._id) recipientIds.add(entry.recipient._id);
    });
    return {
      totalSharedFiles: fileIds.size,
      totalSharedUsers: recipientIds.size,
      activePermissions: sharedEntries.length,
    };
  }, [sharedEntries]);

  // Filtered table entries
  const filteredEntries = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sharedEntries.filter((entry) => {
      if (permissionFilter === 'read' && !entry.canRead) return false;
      if (permissionFilter === 'download' && !entry.canDownload) return false;
      if (permissionFilter === 'write' && !entry.canWrite) return false;

      if (!term) return true;
      const fileName = (entry.file?.originalName || '').toLowerCase();
      const recipientName = (entry.recipient?.fullName || '').toLowerCase();
      const email = (entry.recipient?.email || '').toLowerCase();
      return fileName.includes(term) || recipientName.includes(term) || email.includes(term);
    });
  }, [sharedEntries, search, permissionFilter]);

  const openShareDialog = (preselectedFileId = '') => {
    setShareError('');
    setRecipientEmail('');
    setCanRead(true);
    setCanDownload(false);
    setCanWrite(false);
    if (preselectedFileId) {
      setShareFileId(preselectedFileId);
    } else if (ownedFiles.length > 0 && !shareFileId) {
      setShareFileId(ownedFiles[0]._id);
    }
    setShareOpen(true);
  };

  const openManageDialog = async (fileId) => {
    setManageOpen(true);
    setManageLoading(true);
    setManageError('');
    try {
      const res = await accessService.getFilePolicies(fileId);
      setManageFileMeta(res.file);
      setManagePolicies(res.policies || []);
    } catch (err) {
      setManageError(err.message || 'Unable to load sharing permissions for this file.');
      setManagePolicies([]);
    } finally {
      setManageLoading(false);
    }
  };

  const handleShareSubmit = async (e) => {
    e.preventDefault();
    setShareError('');
    setError('');
    setSuccess('');

    if (!shareFileId) {
      setShareError('Please select a file to share.');
      return;
    }
    if (!recipientEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())) {
      setShareError('Please enter a valid registered user email address.');
      return;
    }
    if (!canRead && !canDownload && !canWrite) {
      setShareError('Select at least one permission (View, Download, or Edit).');
      return;
    }

    setSharing(true);
    try {
      const res = await accessService.shareFile({
        fileId: shareFileId,
        recipientEmail: recipientEmail.trim(),
        canRead,
        canDownload,
        canWrite,
      });
      setSuccess(res.message || 'File shared successfully.');
      setShareOpen(false);
      await loadData();
      if (manageOpen && manageFileMeta?._id === shareFileId) {
        await openManageDialog(shareFileId);
      }
    } catch (err) {
      setShareError(err.message || 'Failed to share file.');
    } finally {
      setSharing(false);
    }
  };

  const handleTogglePermission = async (policy, field) => {
    setManageError('');
    setError('');
    setSuccess('');

    const nextPermissions = {
      canRead: policy.canRead,
      canDownload: policy.canDownload,
      canWrite: policy.canWrite,
      [field]: !policy[field],
    };

    if (!nextPermissions.canRead && !nextPermissions.canDownload && !nextPermissions.canWrite) {
      setManageError('At least one permission must remain enabled. Use Revoke to remove access.');
      return;
    }

    setUpdatingPolicyId(policy._id);
    try {
      const res = await accessService.updatePolicy(policy._id, nextPermissions);
      setManagePolicies((prev) => prev.map((p) => (p._id === policy._id ? res.policy : p)));
      setSharedEntries((prev) =>
        prev.map((entry) =>
          entry._id === policy._id
            ? {
                ...entry,
                canRead: res.policy.canRead,
                canDownload: res.policy.canDownload,
                canWrite: res.policy.canWrite,
              }
            : entry
        )
      );
      setSuccess(res.message || 'Permissions updated.');
    } catch (err) {
      setManageError(err.message || 'Failed to update permissions.');
    } finally {
      setUpdatingPolicyId(null);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    setManageError('');
    setError('');
    setSuccess('');
    try {
      const res = await accessService.revokePolicy(revokeTarget._id);
      setManagePolicies((prev) => prev.filter((p) => p._id !== revokeTarget._id));
      setSharedEntries((prev) => prev.filter((entry) => entry._id !== revokeTarget._id));
      setSuccess(res.message || 'Access revoked.');
      setRevokeTarget(null);
    } catch (err) {
      setManageError(err.message || 'Failed to revoke access.');
      setError(err.message || 'Failed to revoke access.');
    } finally {
      setRevoking(false);
    }
  };

  return (
    <Box>
      {/* Page Header */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{
          width: '100%',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', sm: 'center' },
          mb: 2.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h4">Access Management</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Manage file sharing and control who can access your files.
          </Typography>
        </Box>
        <PrimaryActionButton
          startIcon={<ShareOutlinedIcon />}
          disabled={ownedFiles.length === 0}
          onClick={() => openShareDialog()}
        >
          Share File
        </PrimaryActionButton>
      </Stack>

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

      {/* Compact Summary Cards */}
      <Grid container spacing={2} alignItems="stretch" sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, sm: 4 }} sx={{ display: 'flex', minWidth: 0 }}>
          <StatCard
            title="Total Shared Files"
            value={summary.totalSharedFiles}
            subtitle="Files with active access"
            icon={<FolderSharedOutlinedIcon sx={{ fontSize: 18, color: '#4F6BED' }} />}
            loading={loading}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }} sx={{ display: 'flex', minWidth: 0 }}>
          <StatCard
            title="Total Shared Users"
            value={summary.totalSharedUsers}
            subtitle="Unique collaborators"
            icon={<GroupOutlinedIcon sx={{ fontSize: 18, color: '#4F6BED' }} />}
            loading={loading}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }} sx={{ display: 'flex', minWidth: 0 }}>
          <StatCard
            title="Active Permissions"
            value={summary.activePermissions}
            subtitle="Assigned sharing rules"
            icon={<AdminPanelSettingsOutlinedIcon sx={{ fontSize: 18, color: '#059669' }} />}
            iconBg="rgba(5, 150, 105, 0.08)"
            loading={loading}
          />
        </Grid>
      </Grid>

      {/* Search & Filter Toolbar */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.25}
        alignItems={{ xs: 'stretch', sm: 'center' }}
        justifyContent="space-between"
        sx={{ mb: 2 }}
      >
        <TextField
          size="small"
          placeholder="Search by file name, user, or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ maxWidth: { sm: 340 }, flexGrow: 1 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchOutlinedIcon sx={{ fontSize: 17, color: 'text.secondary' }} />
              </InputAdornment>
            ),
          }}
        />
        <FormControl size="small" sx={{ minWidth: 160 }}>
          <InputLabel>Permission Filter</InputLabel>
          <Select
            label="Permission Filter"
            value={permissionFilter}
            onChange={(e) => setPermissionFilter(e.target.value)}
          >
            <MenuItem value="all">All Permissions</MenuItem>
            <MenuItem value="read">View</MenuItem>
            <MenuItem value="download">Download</MenuItem>
            <MenuItem value="write">Edit</MenuItem>
          </Select>
        </FormControl>
      </Stack>

      {/* Shared Files Table */}
      <Card>
        <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
          {loading ? (
            <Box sx={{ p: 2.5 }}>
              <Skeleton height={42} />
              <Skeleton height={42} />
              <Skeleton height={42} />
            </Box>
          ) : ownedFiles.length === 0 ? (
            <EmptyState
              icon={<FolderSharedOutlinedIcon />}
              title="No files uploaded yet"
              description="Upload a file in My Files first to share it and manage user permissions."
              actionLabel="Go to My Files"
              onAction={() => navigate('/dashboard/files')}
            />
          ) : filteredEntries.length === 0 ? (
            <EmptyState
              icon={<AdminPanelSettingsOutlinedIcon />}
              title={search || permissionFilter !== 'all' ? 'No matching shared permissions' : 'No files are shared yet'}
              description={
                search || permissionFilter !== 'all'
                  ? 'Try clearing your search or changing the permission filter.'
                  : 'Share one of your protected files with a registered CryptoVault user to get started.'
              }
              actionLabel={search || permissionFilter !== 'all' ? 'Clear Filters' : 'Share a File'}
              onAction={() => {
                if (search || permissionFilter !== 'all') {
                  setSearch('');
                  setPermissionFilter('all');
                } else {
                  openShareDialog();
                }
              }}
            />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>File Name</TableCell>
                    <TableCell>File Type</TableCell>
                    <TableCell>Shared With</TableCell>
                    <TableCell>Permission</TableCell>
                    <TableCell>Shared Date</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredEntries.map((entry) => (
                    <TableRow key={entry._id} hover>
                      <TableCell sx={{ maxWidth: 230 }}>
                        <Stack direction="row" spacing={1.25} alignItems="center">
                          <FileTypeBadge
                            extension={entry.file?.fileExtension}
                            fileName={entry.file?.originalName}
                            size={30}
                          />
                          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                            {entry.file?.originalName || '—'}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={(entry.file?.fileExtension || 'file').toUpperCase()}
                          sx={{
                            bgcolor: (t) => (t.palette.mode === 'dark' ? 'rgba(148, 163, 184, 0.14)' : '#F1F5F9'),
                            color: 'text.secondary',
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Avatar
                            src={entry.recipient?.avatar || undefined}
                            sx={{ width: 24, height: 24, fontSize: '0.68rem', bgcolor: '#101828' }}
                          >
                            {(entry.recipient?.fullName || 'U')[0].toUpperCase()}
                          </Avatar>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 500, lineHeight: 1.2 }} noWrap>
                              {entry.recipient?.fullName || 'User'}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" noWrap display="block">
                              {entry.recipient?.email}
                            </Typography>
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <PermissionChips
                          canRead={entry.canRead}
                          canDownload={entry.canDownload}
                          canWrite={entry.canWrite}
                        />
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Typography variant="caption" color="text.secondary">
                          {formatDateTime(entry.createdAt)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label="Active"
                          color="success"
                          variant="outlined"
                          sx={{ bgcolor: '#ECFDF5' }}
                        />
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<SettingsOutlinedIcon sx={{ fontSize: 14 }} />}
                          onClick={() => openManageDialog(entry.file?._id)}
                        >
                          Manage Access
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* Share File Dialog */}
      <Dialog open={shareOpen} onClose={sharing ? undefined : () => setShareOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid', borderColor: 'divider' }}>
          Share File
          <IconButton size="small" onClick={() => setShareOpen(false)} disabled={sharing} aria-label="close">
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <Box component="form" onSubmit={handleShareSubmit} noValidate>
          <DialogContent>
            {shareError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {shareError}
              </Alert>
            )}

            <Stack spacing={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Select File</InputLabel>
                <Select
                  label="Select File"
                  value={shareFileId}
                  onChange={(e) => setShareFileId(e.target.value)}
                  disabled={sharing}
                >
                  {ownedFiles.map((f) => (
                    <MenuItem key={f._id} value={f._id}>
                      {f.originalName}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              <TextField
                fullWidth
                size="small"
                label="Recipient Email"
                type="email"
                placeholder="Search registered user by email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                disabled={sharing}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <EmailOutlinedIcon sx={{ fontSize: 17, color: 'text.secondary' }} />
                    </InputAdornment>
                  ),
                }}
              />

              <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, bgcolor: (t) => (t.palette.mode === 'dark' ? '#0F172A' : '#F8FAFC') }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block', mb: 0.75 }}>
                  Permissions
                </Typography>
                <Stack spacing={0.25}>
                  <FormControlLabel
                    control={<Checkbox size="small" checked={canRead} onChange={(e) => setCanRead(e.target.checked)} disabled={sharing} />}
                    label={
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.2 }}>View</Typography>
                        <Typography variant="caption" color="text.secondary">Preview the file securely</Typography>
                      </Box>
                    }
                  />
                  <FormControlLabel
                    control={<Checkbox size="small" checked={canDownload} onChange={(e) => setCanDownload(e.target.checked)} disabled={sharing} />}
                    label={
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.2 }}>Download</Typography>
                        <Typography variant="caption" color="text.secondary">Download the original file</Typography>
                      </Box>
                    }
                  />
                  <FormControlLabel
                    control={<Checkbox size="small" checked={canWrite} onChange={(e) => setCanWrite(e.target.checked)} disabled={sharing} />}
                    label={
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.2 }}>Edit</Typography>
                        <Typography variant="caption" color="text.secondary">Modify and save updated versions</Typography>
                      </Box>
                    }
                  />
                </Stack>
              </Paper>
            </Stack>
          </DialogContent>

          <DialogActions sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
            <Button size="small" onClick={() => setShareOpen(false)} disabled={sharing}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="small"
              variant="contained"
              disabled={sharing}
              startIcon={sharing ? <CircularProgress size={14} color="inherit" /> : null}
            >
              {sharing ? 'Sharing...' : 'Share'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Manage Access Dialog */}
      <Dialog open={manageOpen} onClose={() => setManageOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid', borderColor: 'divider' }}>
          <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
            {manageFileMeta && (
              <FileTypeBadge
                extension={manageFileMeta.fileExtension}
                fileName={manageFileMeta.originalName}
                size={32}
              />
            )}
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, lineHeight: 1.2 }} noWrap>
                Manage Access
              </Typography>
              {manageFileMeta && (
                <Typography variant="caption" color="text.secondary" noWrap display="block">
                  {manageFileMeta.originalName} • {(manageFileMeta.fileExtension || 'file').toUpperCase()}
                </Typography>
              )}
            </Box>
          </Stack>
          <IconButton size="small" onClick={() => setManageOpen(false)} aria-label="close">
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent>
          {manageError && (
            <Alert severity="error" sx={{ mb: 2 }} onClose={() => setManageError('')}>
              {manageError}
            </Alert>
          )}

          {manageLoading ? (
            <Box sx={{ py: 4, display: 'flex', justifyContent: 'center' }}>
              <CircularProgress size={26} />
            </Box>
          ) : (
            <Stack spacing={2}>
              {/* Distinct Owner Row */}
              <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, bgcolor: (t) => (t.palette.mode === 'dark' ? '#0F172A' : '#F8FAFC') }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
                    <Avatar
                      src={manageFileMeta?.owner?.avatar || user?.avatar || undefined}
                      sx={{ width: 30, height: 30, bgcolor: '#101828', fontSize: '0.78rem' }}
                    >
                      {(manageFileMeta?.owner?.fullName || user?.fullName || 'O')[0].toUpperCase()}
                    </Avatar>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                        {manageFileMeta?.owner?.fullName || user?.fullName}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" noWrap display="block">
                        {manageFileMeta?.owner?.email || user?.email}
                      </Typography>
                    </Box>
                  </Stack>
                  <Chip size="small" label="Owner • Full Control" color="secondary" />
                </Stack>
              </Paper>

              <Divider />

              {/* Shared Users List */}
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Shared Users ({managePolicies.length})
                </Typography>
                {manageFileMeta && (
                  <Button
                    size="small"
                    startIcon={<PersonAddOutlinedIcon sx={{ fontSize: 15 }} />}
                    onClick={() => openShareDialog(manageFileMeta._id)}
                  >
                    Add User
                  </Button>
                )}
              </Stack>

              {managePolicies.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                  This file is not currently shared with anyone.
                </Typography>
              ) : (
                <Stack divider={<Divider />} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
                  {managePolicies.map((policy) => {
                    const isBusy = updatingPolicyId === policy._id;
                    return (
                      <Box key={policy._id} sx={{ p: 1.75 }}>
                        <Stack
                          direction={{ xs: 'column', sm: 'row' }}
                          justifyContent="space-between"
                          alignItems={{ xs: 'flex-start', sm: 'center' }}
                          spacing={1.25}
                        >
                          <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
                            <Avatar
                              src={policy.recipient?.avatar || undefined}
                              sx={{ width: 28, height: 28, bgcolor: '#4F6BED', fontSize: '0.72rem' }}
                            >
                              {(policy.recipient?.fullName || 'U')[0].toUpperCase()}
                            </Avatar>
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.2 }} noWrap>
                                {policy.recipient?.fullName || 'User'}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" noWrap display="block">
                                {policy.recipient?.email}
                              </Typography>
                            </Box>
                          </Stack>

                          <Button
                            size="small"
                            color="error"
                            startIcon={<DeleteOutlineOutlinedIcon sx={{ fontSize: 15 }} />}
                            disabled={isBusy}
                            onClick={() => setRevokeTarget({ ...policy, fileName: manageFileMeta?.originalName })}
                          >
                            Revoke
                          </Button>
                        </Stack>

                        {/* Aligned permission switches */}
                        <Grid container spacing={1} alignItems="stretch" sx={{ mt: 1 }}>
                          {[
                            { field: 'canRead', label: 'View', desc: 'Open preview' },
                            { field: 'canDownload', label: 'Download', desc: 'Save locally' },
                            { field: 'canWrite', label: 'Edit', desc: 'Update file' },
                          ].map((perm) => (
                            <Grid size={{ xs: 4 }} key={perm.field} sx={{ minWidth: 0 }}>
                              <Stack
                                direction="row"
                                alignItems="center"
                                justifyContent="space-between"
                                sx={{
                                  px: 1.25,
                                  py: 0.6,
                                  borderRadius: 1.5,
                                  bgcolor: (t) => (t.palette.mode === 'dark' ? '#0F172A' : '#F8FAFC'),
                                  border: '1px solid',
                                  borderColor: 'divider',
                                }}
                              >
                                <Box>
                                  <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', lineHeight: 1.2 }}>
                                    {perm.label}
                                  </Typography>
                                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.66rem', display: { xs: 'none', sm: 'block' } }}>
                                    {perm.desc}
                                  </Typography>
                                </Box>
                                <Switch
                                  size="small"
                                  checked={Boolean(policy[perm.field])}
                                  disabled={isBusy}
                                  onChange={() => handleTogglePermission(policy, perm.field)}
                                  inputProps={{ 'aria-label': `toggle ${perm.label} permission` }}
                                />
                              </Stack>
                            </Grid>
                          ))}
                        </Grid>
                      </Box>
                    );
                  })}
                </Stack>
              )}
            </Stack>
          )}
        </DialogContent>

        <DialogActions sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
          <Button size="small" variant="contained" onClick={() => setManageOpen(false)}>
            Done
          </Button>
        </DialogActions>
      </Dialog>

      {/* Revoke Confirmation Dialog */}
      <Dialog open={Boolean(revokeTarget)} onClose={revoking ? undefined : () => setRevokeTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'error.main' }}>
          <WarningAmberOutlinedIcon fontSize="small" />
          Revoke Access
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Remove <strong>{revokeTarget?.recipient?.email}</strong>&apos;s access to{' '}
            <strong>{revokeTarget?.fileName || manageFileMeta?.originalName}</strong>? They will immediately lose
            permission to view, download, or edit this file.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button size="small" onClick={() => setRevokeTarget(null)} disabled={revoking}>
            Cancel
          </Button>
          <Button
            size="small"
            variant="contained"
            color="error"
            onClick={handleConfirmRevoke}
            disabled={revoking}
            startIcon={revoking ? <CircularProgress size={14} color="inherit" /> : null}
          >
            {revoking ? 'Revoking...' : 'Revoke Access'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default AccessManagementPage;
