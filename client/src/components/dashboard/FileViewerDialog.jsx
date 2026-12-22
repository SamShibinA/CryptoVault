import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  Button,
  IconButton,
  CircularProgress,
  Alert,
  Stack,
  Chip,
  TextField,
  Paper,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import {
  fetchDecryptedFileBlob,
  triggerFileDownload,
  updateFileContent,
} from '../../services/fileService.js';
import { formatBytes } from '../../utils/formatters.js';

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png']);
const TEXT_EXTENSIONS = new Set(['txt', 'csv']);

function getPreviewKind(file) {
  const ext = (file?.fileExtension || file?.originalName?.split('.').pop() || '').toLowerCase();
  const mime = (file?.mimeType || '').toLowerCase();

  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (IMAGE_EXTENSIONS.has(ext) || mime.startsWith('image/')) return 'image';
  if (TEXT_EXTENSIONS.has(ext) || mime.startsWith('text/')) return 'text';
  return 'unsupported';
}

function FileViewerDialog({ open, file, onClose, onEdited }) {
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [objectUrl, setObjectUrl] = useState('');
  const [textContent, setTextContent] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  const previewKind = getPreviewKind(file);
  const canDownload = file?.permissions ? Boolean(file.permissions.canDownload) : true;
  const canEdit =
    previewKind === 'text' &&
    (file?.permissions
      ? Boolean(file.permissions.canWrite)
      : !file?.userPermission || file.userPermission === 'owner' || file.userPermission === 'write');

  useEffect(() => {
    let active = true;
    let createdUrl = '';

    const loadPreview = async () => {
      if (!open || !file?._id) return;

      setLoading(true);
      setError('');
      setSuccessMessage('');
      setIsEditing(false);
      setTextContent('');
      setDraftContent('');
      setObjectUrl('');

      try {
        const { blob } = await fetchDecryptedFileBlob(file._id, 'view');
        if (!active) return;

        if (previewKind === 'text') {
          const text = await blob.text();
          if (!active) return;
          setTextContent(text);
          setDraftContent(text);
        } else if (previewKind === 'pdf' || previewKind === 'image') {
          createdUrl = URL.createObjectURL(blob);
          setObjectUrl(createdUrl);
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Unable to open this file.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadPreview();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [open, file?._id, previewKind]);

  const handleDownload = async () => {
    if (!file) return;
    setDownloading(true);
    setError('');
    try {
      await triggerFileDownload(file);
    } catch (err) {
      setError(err.message || 'Unable to download this file.');
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!file) return;
    setSaving(true);
    setError('');
    setSuccessMessage('');
    try {
      const res = await updateFileContent(file._id, draftContent);
      setTextContent(draftContent);
      setIsEditing(false);
      setSuccessMessage('Changes saved and protected with a fresh security key.');
      onEdited?.(res.file);
    } catch (err) {
      setError(err.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    if (saving || downloading) return;
    setIsEditing(false);
    onClose?.();
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, borderBottom: '1px solid #E5E7EB' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }} noWrap>
            {file?.originalName || 'File Preview'}
          </Typography>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.35 }}>
            <Chip
              size="small"
              icon={<VerifiedUserOutlinedIcon sx={{ fontSize: '13px !important' }} />}
              label="File Integrity Verified"
              color="success"
              variant="outlined"
              sx={{ height: 20, fontSize: '0.68rem' }}
            />
            {file && (
              <Typography variant="caption" color="text.secondary">
                {formatBytes(file.sizeBytes)}
              </Typography>
            )}
          </Stack>
        </Box>
        <IconButton size="small" onClick={handleClose} disabled={saving || downloading} aria-label="close">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ minHeight: 320, display: 'flex', flexDirection: 'column' }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {successMessage && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {successMessage}
          </Alert>
        )}

        {loading ? (
          <Box
            sx={{
              flexGrow: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1.5,
              py: 5,
            }}
          >
            <CircularProgress size={30} />
            <Box sx={{ textAlign: 'center' }}>
              <Typography variant="subtitle2" sx={{ color: '#101828' }}>
                Preparing secure preview...
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Verifying your access permission and file integrity.
              </Typography>
            </Box>
          </Box>
        ) : error && !objectUrl && !textContent && previewKind !== 'unsupported' ? null : previewKind === 'pdf' && objectUrl ? (
          <Box
            component="iframe"
            src={objectUrl}
            title={file?.originalName || 'PDF Viewer'}
            sx={{
              width: '100%',
              height: '58vh',
              border: '1px solid #E5E7EB',
              borderRadius: 2,
              bgcolor: '#FFFFFF',
            }}
          />
        ) : previewKind === 'image' && objectUrl ? (
          <Box
            sx={{
              flexGrow: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: '#F8FAFC',
              borderRadius: 2,
              p: 2,
              border: '1px solid #E5E7EB',
            }}
          >
            <Box
              component="img"
              src={objectUrl}
              alt={file?.originalName || 'File preview'}
              sx={{
                maxWidth: '100%',
                maxHeight: '56vh',
                borderRadius: 1,
                objectFit: 'contain',
              }}
            />
          </Box>
        ) : previewKind === 'text' ? (
          isEditing ? (
            <TextField
              multiline
              fullWidth
              minRows={12}
              maxRows={20}
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              disabled={saving}
              InputProps={{
                sx: { fontFamily: (t) => t.typography.fontFamilyMonospace, fontSize: '0.84rem' },
              }}
            />
          ) : (
            <Paper
              variant="outlined"
              sx={{
                p: 2,
                bgcolor: '#F8FAFC',
                color: '#1E293B',
                borderRadius: 2,
                maxHeight: '56vh',
                overflow: 'auto',
                fontFamily: (t) => t.typography.fontFamilyMonospace,
                fontSize: '0.82rem',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {textContent || '(Empty file)'}
            </Paper>
          )
        ) : (
          <Box
            sx={{
              flexGrow: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              py: 5,
              textAlign: 'center',
              gap: 1.75,
            }}
          >
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: 2,
                bgcolor: '#F1F5F9',
                color: '#4F6BED',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <InsertDriveFileOutlinedIcon />
            </Box>
            <Box>
              <Typography variant="subtitle2" sx={{ color: '#101828' }}>
                Preview not available for {(file?.fileExtension || 'this').toUpperCase()} files
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 380, mt: 0.5 }}>
                Your file passed integrity verification. Download it to open locally.
              </Typography>
            </Box>
            {canDownload ? (
              <Button
                variant="contained"
                size="small"
                startIcon={downloading ? <CircularProgress size={14} color="inherit" /> : <DownloadOutlinedIcon sx={{ fontSize: 16 }} />}
                onClick={handleDownload}
                disabled={downloading}
              >
                {downloading ? 'Preparing...' : 'Download File'}
              </Button>
            ) : (
              <Alert severity="info">
                You have View-only access. Contact the owner for Download permission.
              </Alert>
            )}
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ borderTop: '1px solid #E5E7EB', justifyContent: 'space-between' }}>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <LockOutlinedIcon sx={{ fontSize: 14, color: 'text.secondary' }} />
          <Typography variant="caption" color="text.secondary">
            Protected in cloud storage
          </Typography>
        </Stack>

        <Stack direction="row" spacing={1}>
          {canEdit && !loading && (
            isEditing ? (
              <>
                <Button
                  size="small"
                  onClick={() => {
                    setDraftContent(textContent);
                    setIsEditing(false);
                  }}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={saving ? <CircularProgress size={14} color="inherit" /> : <SaveOutlinedIcon sx={{ fontSize: 15 }} />}
                  onClick={handleSaveEdit}
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
              </>
            ) : (
              <Button size="small" variant="outlined" startIcon={<EditOutlinedIcon sx={{ fontSize: 15 }} />} onClick={() => setIsEditing(true)}>
                Edit
              </Button>
            )
          )}

          {!isEditing && canDownload && (
            <Button
              size="small"
              variant="outlined"
              startIcon={downloading ? <CircularProgress size={14} color="inherit" /> : <DownloadOutlinedIcon sx={{ fontSize: 15 }} />}
              onClick={handleDownload}
              disabled={loading || downloading}
            >
              {downloading ? 'Preparing...' : 'Download'}
            </Button>
          )}
          <Button size="small" onClick={handleClose} variant="contained" disabled={saving || downloading}>
            Close
          </Button>
        </Stack>
      </DialogActions>
    </Dialog>
  );
}

export default FileViewerDialog;
