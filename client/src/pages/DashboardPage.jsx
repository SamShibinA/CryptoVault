import React, { useEffect, useState } from 'react';
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  Button,
  Stack,
  Chip,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Divider,
  Skeleton,
  IconButton,
  Tooltip,
  CircularProgress,
} from '@mui/material';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import CloudQueueOutlinedIcon from '@mui/icons-material/CloudQueueOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import { useNavigate } from 'react-router-dom';
import useAuth from '../hooks/useAuth.js';
import dashboardService from '../services/dashboardService.js';
import { triggerFileDownload } from '../services/fileService.js';
import StatCard from '../components/dashboard/StatCard.jsx';
import StorageCard from '../components/dashboard/StorageCard.jsx';
import EmptyState from '../components/dashboard/EmptyState.jsx';
import PrimaryActionButton from '../components/dashboard/PrimaryActionButton.jsx';
import FileTypeBadge from '../components/dashboard/FileTypeBadge.jsx';
import FileUploadDialog from '../components/dashboard/FileUploadDialog.jsx';
import FileViewerDialog from '../components/dashboard/FileViewerDialog.jsx';
import FileEditDialog from '../components/dashboard/FileEditDialog.jsx';
import { formatBytes, formatRelativeTime } from '../utils/formatters.js';
import { getProtectionLabel, sanitizeSecurityText } from '../utils/displayText.js';

function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [viewerFile, setViewerFile] = useState(null);
  const [editFileTarget, setEditFileTarget] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const isDocxFile = (file) =>
    (file?.fileExtension || file?.originalName?.split('.').pop() || '').toLowerCase() === 'docx';

  const isExcelFile = (file) => {
    const ext = (file?.fileExtension || file?.originalName?.split('.').pop() || '').toLowerCase();
    return ext === 'xlsx' || ext === 'xls';
  };

  const handleDownload = async (file) => {
    setDownloadingId(file._id);
    setError('');
    try {
      await triggerFileDownload(file);
    } catch (err) {
      setError(err.message || 'Unable to download file.');
    } finally {
      setDownloadingId(null);
    }
  };

  const loadSummary = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await dashboardService.getSummary();
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  const stats = data?.stats || {
    totalFiles: 0,
    encryptedFiles: 0,
    sharedFiles: 0,
    storageUsedBytes: 0,
    storageQuotaBytes: 1024 * 1024 * 1024,
  };
  const recentFiles = data?.recentFiles || [];
  const recentActivity = data?.recentActivity || [];
  const security = data?.securityOverview || {};

  return (
    <Box>
      {/* Compact Header Row */}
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
          <Typography variant="h4">
            Welcome back, {user?.fullName?.split(' ')[0] || 'User'}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            {user?.email} • Overview of your files, sharing, and account activity.
          </Typography>
        </Box>
        <PrimaryActionButton
          startIcon={<CloudUploadOutlinedIcon />}
          onClick={() => setUploadDialogOpen(true)}
        >
          Quick Upload
        </PrimaryActionButton>
      </Stack>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" onClick={loadSummary}>
              Retry
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      {/* Summary Cards */}
      <Grid container spacing={2} alignItems="stretch" sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }} sx={{ display: 'flex', minWidth: 0 }}>
          <StatCard
            title="Total Files"
            value={stats.totalFiles}
            subtitle={stats.totalFiles === 0 ? 'No files yet' : 'In your workspace'}
            icon={<FolderOutlinedIcon sx={{ fontSize: 18, color: '#4F6BED' }} />}
            loading={loading}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }} sx={{ display: 'flex', minWidth: 0 }}>
          <StatCard
            title="Protected Files"
            value={stats.encryptedFiles}
            subtitle="Advanced file encryption"
            icon={<LockOutlinedIcon sx={{ fontSize: 18, color: '#4F6BED' }} />}
            loading={loading}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }} sx={{ display: 'flex', minWidth: 0 }}>
          <StatCard
            title="Shared Files"
            value={stats.sharedFiles}
            subtitle="Managed by permissions"
            icon={<GroupOutlinedIcon sx={{ fontSize: 18, color: '#0284C7' }} />}
            iconBg="rgba(2, 132, 199, 0.08)"
            loading={loading}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }} sx={{ display: 'flex', minWidth: 0 }}>
          <StatCard
            title="Storage Used"
            value={formatBytes(stats.storageUsedBytes)}
            subtitle={`of ${formatBytes(stats.storageQuotaBytes)}`}
            icon={<CloudQueueOutlinedIcon sx={{ fontSize: 18, color: '#059669' }} />}
            iconBg="rgba(5, 150, 105, 0.08)"
            loading={loading}
          />
        </Grid>
      </Grid>

      {/* Recent Files + Storage Usage */}
      <Grid container spacing={2} alignItems="stretch" sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, lg: 8 }} sx={{ display: 'flex', minWidth: 0 }}>
          <Card sx={{ width: '100%', height: '100%', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <CardContent sx={{ p: 0, flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, '&:last-child': { pb: 0 } }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ px: 2.5, py: 1.75, borderBottom: '1px solid', borderColor: 'divider' }}
              >
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  Recent Files
                </Typography>
                <Button size="small" onClick={() => navigate('/dashboard/files')}>
                  View All
                </Button>
              </Stack>

              {loading ? (
                <Box sx={{ p: 2.5 }}>
                  <Skeleton height={40} />
                  <Skeleton height={40} />
                  <Skeleton height={40} />
                </Box>
              ) : recentFiles.length === 0 ? (
                <EmptyState
                  icon={<InsertDriveFileOutlinedIcon />}
                  title="No files uploaded yet"
                  description="Upload a file to store it securely with advanced file protection."
                  actionLabel="Quick Upload"
                  onAction={() => setUploadDialogOpen(true)}
                />
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>File Name</TableCell>
                        <TableCell>Size</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell>Updated</TableCell>
                        <TableCell align="right">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {recentFiles.map((file) => (
                        <TableRow key={file._id} hover>
                          <TableCell>
                            <Stack direction="row" spacing={1.25} alignItems="center">
                              <FileTypeBadge extension={file.fileExtension} fileName={file.originalName} size={30} />
                              <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                                {file.originalName}
                              </Typography>
                            </Stack>
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatBytes(file.sizeBytes)}</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              icon={<LockOutlinedIcon sx={{ fontSize: '12px !important' }} />}
                              label={getProtectionLabel(file.isEncrypted)}
                              color={file.isEncrypted ? 'primary' : 'default'}
                              variant="outlined"
                            />
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Typography variant="caption" color="text.secondary">
                              {formatRelativeTime(file.updatedAt)}
                            </Typography>
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Tooltip title="View">
                              <IconButton size="small" color="primary" onClick={() => setViewerFile(file)}>
                                <VisibilityOutlinedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                            {(isDocxFile(file) || isExcelFile(file)) && (
                              <Tooltip title={isExcelFile(file) ? 'Edit Spreadsheet' : 'Edit Document'}>
                                <IconButton
                                  size="small"
                                  color="primary"
                                  onClick={() => setEditFileTarget(file)}
                                  aria-label={`edit ${file.originalName}`}
                                >
                                  <EditOutlinedIcon sx={{ fontSize: 17 }} />
                                </IconButton>
                              </Tooltip>
                            )}
                            <Tooltip title="Download">
                              <IconButton
                                size="small"
                                disabled={downloadingId === file._id}
                                onClick={() => handleDownload(file)}
                              >
                                {downloadingId === file._id ? (
                                  <CircularProgress size={14} />
                                ) : (
                                  <DownloadOutlinedIcon sx={{ fontSize: 17 }} />
                                )}
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }} sx={{ display: 'flex', minWidth: 0 }}>
          <StorageCard
            usedBytes={stats.storageUsedBytes}
            quotaBytes={stats.storageQuotaBytes}
            encryptedCount={stats.encryptedFiles}
            totalCount={stats.totalFiles}
            loading={loading}
          />
        </Grid>
      </Grid>

      {/* Recent Activity + Security Overview */}
      <Grid container spacing={2} alignItems="stretch">
        <Grid size={{ xs: 12, lg: 7 }} sx={{ display: 'flex', minWidth: 0 }}>
          <Card sx={{ width: '100%', height: '100%', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <CardContent sx={{ p: 0, flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, '&:last-child': { pb: 0 } }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ px: 2.5, py: 1.75, borderBottom: '1px solid', borderColor: 'divider' }}
              >
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  Recent Activity
                </Typography>
                <Button size="small" onClick={() => navigate('/dashboard/activity')}>
                  View Logs
                </Button>
              </Stack>

              {loading ? (
                <Box sx={{ p: 2.5 }}>
                  <Skeleton height={40} />
                  <Skeleton height={40} />
                </Box>
              ) : recentActivity.length === 0 ? (
                <EmptyState
                  icon={<HistoryOutlinedIcon />}
                  title="No activity recorded yet"
                  description="Sign-ins, uploads, and sharing events will appear here."
                />
              ) : (
                <Box>
                  {recentActivity.map((item, idx) => {
                    const isFailure = item.status === 'failure';
                    return (
                      <Box key={item._id}>
                        <Stack
                          direction="row"
                          justifyContent="space-between"
                          alignItems="flex-start"
                          spacing={2}
                          sx={{ px: 2.5, py: 1.5 }}
                        >
                          <Stack direction="row" spacing={1.25} alignItems="flex-start" sx={{ minWidth: 0 }}>
                            <Box
                              sx={{
                                width: 7,
                                height: 7,
                                borderRadius: '50%',
                                mt: 0.85,
                                bgcolor: isFailure ? 'error.main' : 'success.main',
                                flexShrink: 0,
                              }}
                            />
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.82rem' }}>
                                {sanitizeSecurityText(item.action)}
                                {item.fileName ? ` • ${item.fileName}` : ''}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" display="block">
                                {sanitizeSecurityText(item.details || 'Account event recorded.')}
                              </Typography>
                            </Box>
                          </Stack>
                          <Stack alignItems="flex-end" spacing={0.25} sx={{ flexShrink: 0 }}>
                            <Chip
                              size="small"
                              label={isFailure ? 'Failed' : 'Success'}
                              color={isFailure ? 'error' : 'success'}
                              variant="outlined"
                              sx={{ height: 20, fontSize: '0.68rem' }}
                            />
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
                              {formatRelativeTime(item.createdAt)}
                            </Typography>
                          </Stack>
                        </Stack>
                        {idx < recentActivity.length - 1 && <Divider />}
                      </Box>
                    );
                  })}
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 5 }} sx={{ display: 'flex', minWidth: 0 }}>
          <Card sx={{ width: '100%', height: '100%', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <CardContent sx={{ p: 2.5, flex: 1, display: 'flex', flexDirection: 'column' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.25 }}>
                Security Overview
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                Account protection status
              </Typography>

              {loading ? (
                <Stack spacing={1.25}>
                  <Skeleton height={40} />
                  <Skeleton height={40} />
                  <Skeleton height={40} />
                </Stack>
              ) : (
                <Stack spacing={1.25}>
                  {[
                    {
                      label: 'Sign-In Method',
                      value: security.authProvider === 'google' ? 'Google Sign-In' : 'Email & Password',
                      ok: true,
                    },
                    {
                      label: 'File Protection',
                      value: security.encryptionReady ? 'Active' : 'Pending',
                      ok: Boolean(security.encryptionReady),
                    },
                    {
                      label: 'Cloud Storage',
                      value: security.cloudStorageConfigured ? 'Connected' : 'Pending',
                      ok: Boolean(security.cloudStorageConfigured),
                    },
                    {
                      label: 'Account Role',
                      value: (security.activeRole || user?.role || 'user').toUpperCase(),
                      ok: true,
                    },
                  ].map((row) => (
                    <Box
                      key={row.label}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        columnGap: 1.5,
                        rowGap: 1,
                        minHeight: 44,
                        px: 1.75,
                        py: 1,
                        borderRadius: 1.75,
                        bgcolor: (t) => (t.palette.mode === 'dark' ? '#0F172A' : '#F8FAFC'),
                        border: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1.25,
                          minWidth: 0,
                          flex: '1 1 auto',
                        }}
                      >
                        {row.ok ? (
                          <CheckCircleOutlinedIcon sx={{ fontSize: 16, color: 'success.main', flexShrink: 0 }} />
                        ) : (
                          <InfoOutlinedIcon sx={{ fontSize: 16, color: 'warning.main', flexShrink: 0 }} />
                        )}
                        <Typography
                          variant="body2"
                          sx={{ fontSize: '0.82rem', fontWeight: 500, lineHeight: 1.3 }}
                        >
                          {row.label}
                        </Typography>
                      </Box>
                      <Chip
                        size="small"
                        label={row.value}
                        color={row.ok ? 'success' : 'warning'}
                        variant="outlined"
                        sx={{
                          flexShrink: 0,
                          height: 24,
                          '& .MuiChip-label': {
                            px: 1.25,
                          },
                        }}
                      />
                    </Box>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <FileUploadDialog
        open={uploadDialogOpen}
        onClose={() => setUploadDialogOpen(false)}
        onUploaded={() => loadSummary()}
      />

      <FileViewerDialog
        open={Boolean(viewerFile)}
        file={viewerFile}
        onClose={() => setViewerFile(null)}
        onEdited={() => loadSummary()}
        onEditDocx={(file) => setEditFileTarget(file)}
        onEditExcel={(file) => setEditFileTarget(file)}
      />

      <FileEditDialog
        open={Boolean(editFileTarget)}
        file={editFileTarget}
        onClose={() => setEditFileTarget(null)}
        onUpdated={(updated) => {
          if (updated) {
            setEditFileTarget((prev) => ({ ...(prev || {}), ...updated }));
          }
          loadSummary();
        }}
      />
    </Box>
  );
}

export default DashboardPage;
