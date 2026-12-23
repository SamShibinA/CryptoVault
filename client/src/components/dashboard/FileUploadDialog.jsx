import React, { useRef, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  Button,
  Stack,
  LinearProgress,
  Alert,
  Chip,
  Paper,
  IconButton,
} from '@mui/material';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import CloseIcon from '@mui/icons-material/Close';
import FileTypeBadge from './FileTypeBadge.jsx';
import {
  uploadEncryptedFile,
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
} from '../../services/fileService.js';
import { formatBytes } from '../../utils/formatters.js';

function getFileExtension(name = '') {
  const parts = name.split('.');
  return parts.length > 1 ? `.${parts.pop().toLowerCase()}` : '';
}

function FileUploadDialog({ open, onClose, onUploaded }) {
  const inputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [stage, setStage] = useState('idle'); // idle | uploading | encrypting | success | error
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState('');
  const [uploadedFile, setUploadedFile] = useState(null);

  const resetState = () => {
    setSelectedFile(null);
    setDragActive(false);
    setStage('idle');
    setUploadProgress(0);
    setError('');
    setUploadedFile(null);
  };

  const handleClose = () => {
    if (stage === 'uploading' || stage === 'encrypting') return;
    resetState();
    onClose?.();
  };

  const validateAndSelect = (file) => {
    if (!file) return;
    setError('');
    setUploadedFile(null);
    setStage('idle');
    setUploadProgress(0);

    const ext = getFileExtension(file.name);
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError(`Unsupported file type (${ext || 'unknown'}). Allowed: ${ALLOWED_EXTENSIONS.join(', ').toUpperCase()}`);
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError(`File exceeds the maximum allowed size of ${formatBytes(MAX_FILE_SIZE_BYTES)}.`);
      return;
    }

    setSelectedFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    validateAndSelect(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    setError('');
    setStage('uploading');
    setUploadProgress(0);

    try {
      const res = await uploadEncryptedFile(selectedFile, {
        onUploadProgress: (pct) => setUploadProgress(pct),
        onEncrypting: () => setStage('encrypting'),
      });
      setStage('success');
      setUploadedFile(res.file);
      onUploaded?.(res.file);
    } catch (err) {
      setStage('error');
      setError(err.message || 'Failed to upload file. Please try again.');
    }
  };

  const isBusy = stage === 'uploading' || stage === 'encrypting';
  const ext = selectedFile ? getFileExtension(selectedFile.name).replace('.', '').toUpperCase() : '';

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid', borderColor: 'divider' }}>
        Upload File
        <IconButton size="small" onClick={handleClose} disabled={isBusy} aria-label="close">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {stage === 'success' && uploadedFile && (
          <Alert severity="success" icon={<CheckCircleOutlinedIcon fontSize="small" />} sx={{ mb: 2 }}>
            <strong>{uploadedFile.originalName}</strong> was protected with advanced file encryption and stored securely.
          </Alert>
        )}

        {/* Drag and drop zone */}
        <Box
          onDragOver={(e) => {
            e.preventDefault();
            if (!isBusy) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => !isBusy && inputRef.current?.click()}
          sx={(theme) => ({
            border: '1.5px dashed',
            borderColor: dragActive
              ? 'primary.main'
              : theme.palette.mode === 'dark'
              ? '#334155'
              : '#CBD5E1',
            bgcolor: dragActive
              ? 'rgba(79, 107, 237, 0.08)'
              : theme.palette.mode === 'dark'
              ? '#0F172A'
              : '#F8FAFC',
            borderRadius: 2,
            p: 3,
            textAlign: 'center',
            cursor: isBusy ? 'default' : 'pointer',
            transition: 'all 0.15s ease',
            '&:hover': !isBusy ? { borderColor: 'primary.main', bgcolor: 'rgba(79, 107, 237, 0.06)' } : undefined,
          })}
        >
          <input
            ref={inputRef}
            type="file"
            hidden
            accept={ALLOWED_EXTENSIONS.join(',')}
            onChange={(e) => {
              validateAndSelect(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <Box
            sx={{
              width: 40,
              height: 40,
              borderRadius: 2,
              bgcolor: 'rgba(79, 107, 237, 0.1)',
              color: '#4F6BED',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              mb: 1,
            }}
          >
            <CloudUploadOutlinedIcon sx={{ fontSize: 22 }} />
          </Box>
          <Typography variant="subtitle2" sx={{ color: 'text.primary' }}>
            Drop a file here or click to browse
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.4 }}>
            PDF, DOCX, XLSX, JPG, PNG, TXT, CSV • Max {formatBytes(MAX_FILE_SIZE_BYTES)}
          </Typography>
          <Button
            variant="outlined"
            size="small"
            sx={{ mt: 1.5 }}
            disabled={isBusy}
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
          >
            Select File
          </Button>
        </Box>

        {/* Selected file details */}
        {selectedFile && (
          <Paper variant="outlined" sx={{ mt: 2, p: 1.5, borderRadius: 2 }}>
            <Stack direction="row" spacing={1.25} alignItems="center" justifyContent="space-between">
              <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
                <FileTypeBadge extension={ext} fileName={selectedFile.name} size={34} />
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                    {selectedFile.name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {ext || 'FILE'} • {formatBytes(selectedFile.size)}
                  </Typography>
                </Box>
              </Stack>
              <Chip
                icon={<LockOutlinedIcon sx={{ fontSize: '12px !important' }} />}
                label="Protected"
                size="small"
                color="primary"
                variant="outlined"
              />
            </Stack>
          </Paper>
        )}

        {/* Progress indicators */}
        {(stage === 'uploading' || stage === 'encrypting') && (
          <Stack spacing={1.5} sx={{ mt: 2 }}>
            <Box>
              <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
                <Typography variant="caption" sx={{ fontWeight: 600 }}>
                  1. Uploading file
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {uploadProgress}%
                </Typography>
              </Stack>
              <LinearProgress variant="determinate" value={uploadProgress} sx={{ height: 6, borderRadius: 3 }} />
            </Box>

            <Box>
              <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
                <Typography variant="caption" sx={{ fontWeight: 600 }}>
                  2. Applying file protection &amp; saving securely
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {stage === 'encrypting' ? 'In progress...' : 'Waiting'}
                </Typography>
              </Stack>
              <LinearProgress
                variant={stage === 'encrypting' ? 'indeterminate' : 'determinate'}
                value={0}
                sx={{ height: 6, borderRadius: 3 }}
              />
            </Box>
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
        <Button onClick={handleClose} size="small" disabled={isBusy}>
          {stage === 'success' ? 'Close' : 'Cancel'}
        </Button>
        {stage === 'success' ? (
          <Button variant="contained" size="small" onClick={resetState}>
            Upload Another
          </Button>
        ) : (
          <Button
            variant="contained"
            size="small"
            startIcon={<LockOutlinedIcon sx={{ fontSize: 15 }} />}
            onClick={handleUpload}
            disabled={!selectedFile || isBusy}
          >
            {isBusy ? 'Processing...' : 'Protect & Upload'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

export default FileUploadDialog;
