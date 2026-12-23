import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Alert,
  Skeleton,
  Stack,
  IconButton,
  Tooltip,
  CircularProgress,
  Button,
  Avatar,
} from '@mui/material';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import accessService from '../services/accessService.js';
import { triggerFileDownload } from '../services/fileService.js';
import EmptyState from '../components/dashboard/EmptyState.jsx';
import FileTypeBadge from '../components/dashboard/FileTypeBadge.jsx';
import FileViewerDialog from '../components/dashboard/FileViewerDialog.jsx';
import FileEditDialog from '../components/dashboard/FileEditDialog.jsx';
import { formatBytes, formatDateTime } from '../utils/formatters.js';

function SharedFilesPage() {
  const [sharedFiles, setSharedFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [viewerFile, setViewerFile] = useState(null);
  const [editFileTarget, setEditFileTarget] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const isDocxFile = (file) =>
    (file?.fileExtension || file?.originalName?.split('.').pop() || '').toLowerCase() === 'docx';

  const isExcelFile = (file) => {
    const ext = (file?.fileExtension || file?.originalName?.split('.').pop() || '').toLowerCase();
    return ext === 'xlsx' || ext === 'xls';
  };

  const handleOpenEdit = (file, permissions) => {
    if (!file || !permissions?.canWrite) return;
    setEditFileTarget({ ...file, permissions });
  };

  const loadShared = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await accessService.getSharedWithMe();
      setSharedFiles(res.sharedFiles || []);
    } catch (err) {
      setError(err.message || 'Failed to load shared files.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShared();
  }, [loadShared]);

  const handleDownload = async (file) => {
    setDownloadingId(file._id);
    setError('');
    try {
      await triggerFileDownload(file);
    } catch (err) {
      setError(err.message || 'Unable to download shared file.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={1.25}
        sx={{ mb: 2.5 }}
      >
        <Box>
          <Typography variant="h4">Shared Files</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Protected files shared with you based on your granted permissions.
          </Typography>
        </Box>
        {sharedFiles.length > 0 && (
          <Chip size="small" label={`${sharedFiles.length} file(s)`} variant="outlined" />
        )}
      </Stack>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          onClose={() => setError('')}
          action={<Button color="inherit" size="small" onClick={loadShared}>Retry</Button>}
        >
          {error}
        </Alert>
      )}
      {feedback && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setFeedback('')}>
          {feedback}
        </Alert>
      )}

      <Card>
        <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
          {loading ? (
            <Box sx={{ p: 2.5 }}>
              <Skeleton height={42} />
              <Skeleton height={42} />
            </Box>
          ) : sharedFiles.length === 0 ? (
            <EmptyState
              icon={<GroupOutlinedIcon />}
              title="No files shared with you yet"
              description="When another CryptoVault user shares a file with your email, it will appear here."
            />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>File Name</TableCell>
                    <TableCell>Owner</TableCell>
                    <TableCell>Size</TableCell>
                    <TableCell>Permissions</TableCell>
                    <TableCell>Shared On</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sharedFiles.map((item) => {
                    const { file, owner, permissions, sharedAt } = item;
                    return (
                      <TableRow key={item.policyId} hover>
                        <TableCell>
                          <Stack direction="row" spacing={1.25} alignItems="center">
                            <FileTypeBadge extension={file.fileExtension} fileName={file.originalName} size={30} />
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {file.originalName}
                            </Typography>
                          </Stack>
                        </TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <Avatar
                              src={owner?.avatar || undefined}
                              sx={{ width: 24, height: 24, bgcolor: '#101828', fontSize: '0.68rem' }}
                            >
                              {(owner?.fullName || 'O')[0].toUpperCase()}
                            </Avatar>
                            <Box>
                              <Typography variant="body2" sx={{ fontWeight: 500, lineHeight: 1.2 }}>
                                {owner?.fullName || '—'}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {owner?.email || ''}
                              </Typography>
                            </Box>
                          </Stack>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatBytes(file.sizeBytes)}</TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                            {permissions.canRead && <Chip size="small" label="View" color="primary" variant="outlined" />}
                            {permissions.canDownload && <Chip size="small" label="Download" variant="outlined" />}
                            {permissions.canWrite && <Chip size="small" label="Edit" color="success" variant="outlined" />}
                          </Stack>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="caption" color="text.secondary">
                            {formatDateTime(sharedAt)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Tooltip title={permissions.canRead ? 'View' : 'View permission not granted'}>
                            <span>
                              <IconButton size="small" color="primary" disabled={!permissions.canRead} onClick={() => setViewerFile({ ...file, permissions })}>
                                <VisibilityOutlinedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title={permissions.canDownload ? 'Download' : 'Download permission not granted'}>
                            <span>
                              <IconButton
                                size="small"
                                disabled={!permissions.canDownload || downloadingId === file._id}
                                onClick={() => handleDownload(file)}
                              >
                                {downloadingId === file._id ? (
                                  <CircularProgress size={14} />
                                ) : (
                                  <DownloadOutlinedIcon sx={{ fontSize: 17 }} />
                                )}
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip
                            title={
                              permissions.canWrite
                                ? isDocxFile(file)
                                  ? 'Edit Document'
                                  : isExcelFile(file)
                                  ? 'Edit Spreadsheet'
                                  : 'Edit / Update'
                                : 'Edit permission not granted'
                            }
                          >
                            <span>
                              <IconButton size="small" disabled={!permissions.canWrite} onClick={() => handleOpenEdit(file, permissions)}>
                                <EditOutlinedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      <FileViewerDialog
        open={Boolean(viewerFile)}
        file={viewerFile}
        onClose={() => setViewerFile(null)}
        onEdited={() => loadShared()}
        onEditDocx={(file) => setEditFileTarget(file)}
        onEditExcel={(file) => setEditFileTarget(file)}
      />

      <FileEditDialog
        open={Boolean(editFileTarget)}
        file={editFileTarget}
        onClose={() => setEditFileTarget(null)}
        onUpdated={(updated) => {
          setFeedback(`${updated?.originalName || 'File'} updated (v${updated?.version || 2}) successfully.`);
          if (updated) {
            setEditFileTarget((prev) => ({ ...(prev || {}), ...updated }));
          }
          loadShared();
        }}
      />
    </Box>
  );
}

export default SharedFilesPage;
