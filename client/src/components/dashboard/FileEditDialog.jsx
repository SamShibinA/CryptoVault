import React, { useEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  Button,
  IconButton,
  Stack,
  Chip,
  Alert,
  Tabs,
  Tab,
  TextField,
  CircularProgress,
  LinearProgress,
  Paper,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import FileTypeBadge from './FileTypeBadge.jsx';
import {
  fetchDecryptedFileBlob,
  updateFileContent,
  replaceEncryptedFile,
  MAX_FILE_SIZE_BYTES,
} from '../../services/fileService.js';
import { formatBytes } from '../../utils/formatters.js';

const TEXT_EXTENSIONS = new Set(['txt', 'csv']);

function getExt(name = '') {
  const parts = name.split('.');
  return parts.length > 1 ? parts.pop().toLowerCase() : '';
}

function FileEditDialog({ open, file, onClose, onUpdated }) {
  const fileInputRef = useRef(null);

  const fileExt = (file?.fileExtension || getExt(file?.originalName)).toLowerCase();
  const supportsInlineEdit = TEXT_EXTENSIONS.has(fileExt);

  const [tab, setTab] = useState(supportsInlineEdit ? 'inline' : 'replace');

  const [loadingText, setLoadingText] = useState(false);
  const [originalText, setOriginalText] = useState('');
  const [draftText, setDraftText] = useState('');
  const [savingText, setSavingText] = useState(false);

  const [replacementFile, setReplacementFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [replaceStage, setReplaceStage] = useState('idle');
  const [uploadProgress, setUploadProgress] = useState(0);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!open || !file?._id) return;

    setError('');
    setSuccess('');
    setReplacementFile(null);
    setReplaceStage('idle');
    setUploadProgress(0);
    setTab(TEXT_EXTENSIONS.has(fileExt) ? 'inline' : 'replace');

    if (!TEXT_EXTENSIONS.has(fileExt)) {
      return;
    }

    let active = true;
    setLoadingText(true);
    setOriginalText('');
    setDraftText('');

    fetchDecryptedFileBlob(file._id, 'view')
      .then(({ blob }) => blob.text())
      .then((text) => {
        if (!active) return;
        setOriginalText(text);
        setDraftText(text);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to open file for editing.');
      })
      .finally(() => {
        if (active) setLoadingText(false);
      });

    return () => {
      active = false;
    };
  }, [open, file?._id, fileExt]);

  const isBusy = savingText || replaceStage === 'uploading' || replaceStage === 'encrypting';
  const hasUnsavedChanges = supportsInlineEdit && draftText !== originalText;

  const handleClose = () => {
    if (isBusy) return;
    onClose?.();
  };

  const handleSaveInline = async () => {
    if (!file) return;
    setSavingText(true);
    setError('');
    setSuccess('');
    try {
      const res = await updateFileContent(file._id, draftText);
      setOriginalText(draftText);
      setSuccess(`Saved version v${res.file?.version || (file.version || 1) + 1} with a fresh protected security key.`);
      onUpdated?.(res.file);
    } catch (err) {
      setError(err.message || 'Update failed. Your previous version remains unchanged.');
    } finally {
      setSavingText(false);
    }
  };

  const validateAndPickReplacement = (selected) => {
    if (!selected) return;
    setError('');
    setSuccess('');
    setReplaceStage('idle');
    setUploadProgress(0);

    const pickedExt = getExt(selected.name);
    if (fileExt && pickedExt !== fileExt) {
      setError(`Please select a .${fileExt.toUpperCase()} file to replace ${file.originalName}.`);
      return;
    }

    if (selected.size > MAX_FILE_SIZE_BYTES) {
      setError(`Replacement file exceeds the ${formatBytes(MAX_FILE_SIZE_BYTES)} limit.`);
      return;
    }

    setReplacementFile(selected);
  };

  const handleReplaceSubmit = async () => {
    if (!file || !replacementFile) return;
    setError('');
    setSuccess('');
    setReplaceStage('uploading');
    setUploadProgress(0);

    try {
      const res = await replaceEncryptedFile(file._id, replacementFile, {
        onUploadProgress: (pct) => setUploadProgress(pct),
        onEncrypting: () => setReplaceStage('encrypting'),
      });
      setReplaceStage('success');
      setSuccess(`Updated to version v${res.file?.version || (file.version || 1) + 1} securely.`);
      onUpdated?.(res.file);
    } catch (err) {
      setReplaceStage('error');
      setError(err.message || 'Update failed. Your previous version remains unchanged.');
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, borderBottom: '1px solid #E5E7EB' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }} noWrap>
            Update File: {file?.originalName}
          </Typography>
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 0.35 }}>
            <Chip size="small" label={`Current: v${file?.version || 1}`} sx={{ height: 20, fontSize: '0.68rem' }} />
            <Chip
              size="small"
              icon={<LockOutlinedIcon sx={{ fontSize: '12px !important' }} />}
              label="Protected Security Key"
              variant="outlined"
              sx={{ height: 20, fontSize: '0.68rem' }}
            />
          </Stack>
        </Box>
        <IconButton size="small" onClick={handleClose} disabled={isBusy} aria-label="close">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}
        {success && (
          <Alert severity="success" icon={<CheckCircleOutlinedIcon fontSize="small" />} sx={{ mb: 2 }}>
            {success}
          </Alert>
        )}

        {supportsInlineEdit && (
          <Tabs
            value={tab}
            onChange={(_e, nextTab) => {
              if (!isBusy) {
                setTab(nextTab);
                setError('');
              }
            }}
            sx={{ mb: 2, borderBottom: '1px solid #E5E7EB' }}
          >
            <Tab value="inline" label="Text Editor" />
            <Tab value="replace" label="Upload & Replace" />
          </Tabs>
        )}

        {tab === 'inline' && supportsInlineEdit ? (
          loadingText ? (
            <Box sx={{ py: 5, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.25 }}>
              <CircularProgress size={26} />
              <Typography variant="caption" color="text.secondary">
                Loading current version...
              </Typography>
            </Box>
          ) : (
            <Box>
              <TextField
                multiline
                fullWidth
                minRows={10}
                maxRows={18}
                value={draftText}
                onChange={(e) => {
                  setDraftText(e.target.value);
                  setSuccess('');
                }}
                disabled={savingText}
                InputProps={{
                  sx: {
                    fontFamily: (t) => t.typography.fontFamilyMonospace,
                    fontSize: '0.83rem',
                  },
                }}
              />
              <Stack direction="row" justifyContent="space-between" sx={{ mt: 0.75 }}>
                <Typography variant="caption" color="text.secondary">
                  {draftText.length} characters • {draftText.split('\n').length} line(s)
                </Typography>
                <Typography
                  variant="caption"
                  color={hasUnsavedChanges ? 'warning.main' : 'text.secondary'}
                  sx={{ fontWeight: hasUnsavedChanges ? 600 : 400 }}
                >
                  {hasUnsavedChanges ? 'Unsaved changes' : 'Up to date'}
                </Typography>
              </Stack>
            </Box>
          )
        ) : (
          <Box>
            {!supportsInlineEdit && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Upload an updated <strong>.{(fileExt || 'file').toUpperCase()}</strong> file to replace the current
                version. If the update fails, your previous file stays safe.
              </Alert>
            )}

            <Box
              onDragOver={(e) => {
                e.preventDefault();
                if (!isBusy) setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                if (!isBusy) validateAndPickReplacement(e.dataTransfer?.files?.[0]);
              }}
              onClick={() => !isBusy && fileInputRef.current?.click()}
              sx={{
                border: '1.5px dashed',
                borderColor: dragActive ? '#4F6BED' : '#CBD5E1',
                bgcolor: dragActive ? 'rgba(79,107,237,0.05)' : '#F8FAFC',
                borderRadius: 2,
                p: 3,
                textAlign: 'center',
                cursor: isBusy ? 'default' : 'pointer',
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                hidden
                accept={fileExt ? `.${fileExt}` : undefined}
                onChange={(e) => {
                  validateAndPickReplacement(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <CloudUploadOutlinedIcon sx={{ fontSize: 30, color: '#4F6BED', mb: 0.75 }} />
              <Typography variant="subtitle2" sx={{ color: '#101828' }}>
                Drop updated .{(fileExt || 'file').toUpperCase()} file here
              </Typography>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.4 }}>
                Max size: {formatBytes(MAX_FILE_SIZE_BYTES)}
              </Typography>
              <Button
                variant="outlined"
                size="small"
                sx={{ mt: 1.5 }}
                disabled={isBusy}
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                Choose File
              </Button>
            </Box>

            {replacementFile && (
              <Paper variant="outlined" sx={{ mt: 2, p: 1.5, borderRadius: 2 }}>
                <Stack direction="row" spacing={1.25} alignItems="center" justifyContent="space-between">
                  <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
                    <FileTypeBadge extension={fileExt} fileName={replacementFile.name} size={34} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                        {replacementFile.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {formatBytes(replacementFile.size)}
                      </Typography>
                    </Box>
                  </Stack>
                  <Chip label={`New: v${(file?.version || 1) + 1}`} size="small" color="primary" variant="outlined" />
                </Stack>
              </Paper>
            )}

            {(replaceStage === 'uploading' || replaceStage === 'encrypting') && (
              <Stack spacing={1.25} sx={{ mt: 2 }}>
                <Box>
                  <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.4 }}>
                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                      1. Uploading replacement
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {uploadProgress}%
                    </Typography>
                  </Stack>
                  <LinearProgress variant="determinate" value={uploadProgress} sx={{ height: 6, borderRadius: 3 }} />
                </Box>
                <Box>
                  <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.4 }}>
                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                      2. Protecting &amp; saving new version
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {replaceStage === 'encrypting' ? 'In progress...' : 'Waiting'}
                    </Typography>
                  </Stack>
                  <LinearProgress
                    variant={replaceStage === 'encrypting' ? 'indeterminate' : 'determinate'}
                    value={0}
                    sx={{ height: 6, borderRadius: 3 }}
                  />
                </Box>
              </Stack>
            )}
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ borderTop: '1px solid #E5E7EB' }}>
        <Button size="small" onClick={handleClose} disabled={isBusy}>
          Close
        </Button>
        {tab === 'inline' && supportsInlineEdit ? (
          <Button
            size="small"
            variant="contained"
            startIcon={savingText ? <CircularProgress size={14} color="inherit" /> : <SaveOutlinedIcon sx={{ fontSize: 15 }} />}
            onClick={handleSaveInline}
            disabled={loadingText || savingText || !hasUnsavedChanges}
          >
            {savingText ? 'Saving...' : 'Save Changes'}
          </Button>
        ) : (
          <Button
            size="small"
            variant="contained"
            startIcon={isBusy ? <CircularProgress size={14} color="inherit" /> : <LockOutlinedIcon sx={{ fontSize: 15 }} />}
            onClick={handleReplaceSubmit}
            disabled={!replacementFile || isBusy || replaceStage === 'success'}
          >
            {isBusy ? 'Updating...' : 'Update File'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

export default FileEditDialog;
