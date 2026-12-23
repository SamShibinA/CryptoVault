import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import FileTypeBadge from './FileTypeBadge.jsx';
import DocxRichEditor from './DocxRichEditor.jsx';
import SpreadsheetEditor from './SpreadsheetEditor.jsx';
import {
  fetchDecryptedFileBlob,
  updateFileContent,
  replaceEncryptedFile,
  MAX_FILE_SIZE_BYTES,
} from '../../services/fileService.js';
import { DOCX_MIME } from '../../utils/docxConverter.js';
import { XLSX_MIME, XLS_MIME } from '../../utils/excelConverter.js';
import { formatBytes } from '../../utils/formatters.js';

const TEXT_EXTENSIONS = new Set(['txt', 'csv']);
const EXCEL_EXTENSIONS = new Set(['xlsx', 'xls']);

function getExt(name = '') {
  const parts = name.split('.');
  return parts.length > 1 ? parts.pop().toLowerCase() : '';
}

function FileEditDialog({ open, file, onClose, onUpdated }) {
  const fileInputRef = useRef(null);
  const docxEditorRef = useRef(null);
  const excelEditorRef = useRef(null);

  const fileExt = (file?.fileExtension || getExt(file?.originalName)).toLowerCase();
  const isDocx = fileExt === 'docx';
  const isExcel = EXCEL_EXTENSIONS.has(fileExt);
  const isText = TEXT_EXTENSIONS.has(fileExt);
  const isLargeEditor = isDocx || isExcel;
  const supportsInlineEdit = isText || isDocx || isExcel;

  const [tab, setTab] = useState(supportsInlineEdit ? 'inline' : 'replace');
  const [displayVersion, setDisplayVersion] = useState(file?.version || 1);

  // TXT / CSV inline editor state (preserved unchanged)
  const [loadingText, setLoadingText] = useState(false);
  const [originalText, setOriginalText] = useState('');
  const [draftText, setDraftText] = useState('');
  const [savingText, setSavingText] = useState(false);

  // DOCX rich-text editor state
  const [docxReloadNonce, setDocxReloadNonce] = useState(0);
  const [docxState, setDocxState] = useState({
    loading: false,
    isDirty: false,
    saveStatus: 'idle',
    version: file?.version || 1,
    error: '',
  });

  // Excel spreadsheet editor state
  const [excelReloadNonce, setExcelReloadNonce] = useState(0);
  const [excelState, setExcelState] = useState({
    loading: false,
    isDirty: false,
    saveStatus: 'idle',
    version: file?.version || 1,
    error: '',
  });

  // Upload & Replace state (shared by TXT, DOCX, and other formats)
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
    setDisplayVersion(file.version || 1);
    setTab(isText || isDocx || isExcel ? 'inline' : 'replace');

    if (isDocx) {
      setDocxState({
        loading: true,
        isDirty: false,
        saveStatus: 'idle',
        version: file.version || 1,
        error: '',
      });
      return;
    }

    if (isExcel) {
      setExcelState({
        loading: true,
        isDirty: false,
        saveStatus: 'idle',
        version: file.version || 1,
        error: '',
      });
      return;
    }

    if (!isText) {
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
  }, [open, file?._id, isText, isDocx, isExcel]);

  const handleDocxStateChange = useCallback((next) => {
    setDocxState(next);
    if (next?.version) {
      setDisplayVersion(next.version);
    }
  }, []);

  const handleDocxSaved = useCallback(
    (updatedFile) => {
      const nextVersion = updatedFile?.version || displayVersion + 1;
      setDisplayVersion(nextVersion);
      setError('');
      setSuccess(`Saved version v${nextVersion} with a fresh protected security key.`);
      onUpdated?.(updatedFile);
    },
    [displayVersion, onUpdated]
  );

  const handleExcelStateChange = useCallback((next) => {
    setExcelState(next);
    if (next?.version) {
      setDisplayVersion(next.version);
    }
  }, []);

  const handleExcelSaved = useCallback(
    (updatedFile) => {
      const nextVersion = updatedFile?.version || displayVersion + 1;
      setDisplayVersion(nextVersion);
      setError('');
      setSuccess(`Saved version v${nextVersion} with a fresh protected security key.`);
      onUpdated?.(updatedFile);
    },
    [displayVersion, onUpdated]
  );

  const isDocxSaving = isDocx && docxState.saveStatus === 'saving';
  const isExcelSaving = isExcel && excelState.saveStatus === 'saving';
  const isBusy =
    savingText ||
    isDocxSaving ||
    isExcelSaving ||
    replaceStage === 'uploading' ||
    replaceStage === 'encrypting';
  const hasUnsavedChanges = isText && draftText !== originalText;

  const handleClose = () => {
    if (isBusy) return;
    onClose?.();
  };

  const handleSaveInline = async () => {
    if (!file) return;
    if (isDocx) {
      setError('');
      setSuccess('');
      await docxEditorRef.current?.save();
      return;
    }
    if (isExcel) {
      setError('');
      setSuccess('');
      await excelEditorRef.current?.save();
      return;
    }
    setSavingText(true);
    setError('');
    setSuccess('');
    try {
      const res = await updateFileContent(file._id, draftText);
      setOriginalText(draftText);
      setDisplayVersion(res.file?.version || displayVersion + 1);
      setSuccess(
        `Saved version v${res.file?.version || displayVersion + 1} with a fresh protected security key.`
      );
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

    if (fileExt === 'docx' && selected.type && selected.type !== DOCX_MIME) {
      setError('Invalid file format. Please select a valid Microsoft Word (.DOCX) file.');
      return;
    }

    if (fileExt === 'xlsx' && selected.type && selected.type !== XLSX_MIME) {
      setError('Invalid file format. Please select a valid Excel (.XLSX) workbook.');
      return;
    }

    if (
      fileExt === 'xls' &&
      selected.type &&
      selected.type !== XLS_MIME &&
      selected.type !== 'application/excel' &&
      selected.type !== 'application/x-excel' &&
      selected.type !== 'application/x-msexcel'
    ) {
      setError('Invalid file format. Please select a valid Excel (.XLS) workbook.');
      return;
    }

    if (selected.size > MAX_FILE_SIZE_BYTES) {
      setError(`Replacement file exceeds the ${formatBytes(MAX_FILE_SIZE_BYTES)} limit.`);
      return;
    }

    setReplacementFile(selected);
  };

  const handleCancelReplacement = () => {
    if (isBusy) return;
    setReplacementFile(null);
    setReplaceStage('idle');
    setUploadProgress(0);
    setError('');
  };

  const handleReplaceSubmit = async () => {
    if (!file || !replacementFile) return;
    setError('');
    setSuccess('');
    setReplaceStage('uploading');
    setUploadProgress(0);

    try {
      const res = await replaceEncryptedFile(file._id, replacementFile, {
        expectedVersion: displayVersion,
        onUploadProgress: (pct) => setUploadProgress(pct),
        onEncrypting: () => setReplaceStage('encrypting'),
      });
      const nextVersion = res.file?.version || displayVersion + 1;
      setDisplayVersion(nextVersion);
      setReplaceStage('success');
      setReplacementFile(null);
      setSuccess(`Updated to version v${nextVersion} securely.`);
      // Refresh Tab 1 editor content strictly after an actual successful replacement
      if (isDocx) {
        setDocxReloadNonce((n) => n + 1);
      }
      if (isExcel) {
        setExcelReloadNonce((n) => n + 1);
      }
      onUpdated?.(res.file);
    } catch (err) {
      setReplaceStage('error');
      setError(err.message || 'Update failed. Your previous version remains unchanged.');
    }
  };

  const activeRichState = isDocx ? docxState : isExcel ? excelState : null;
  const richStatusChip = activeRichState ? (() => {
    if (activeRichState.loading) {
      return <Chip size="small" label="Loading..." variant="outlined" sx={{ height: 20, fontSize: '0.68rem' }} />;
    }
    if (activeRichState.saveStatus === 'saving') {
      return (
        <Chip
          size="small"
          icon={<CircularProgress size={10} />}
          label="Saving..."
          color="primary"
          variant="outlined"
          sx={{ height: 20, fontSize: '0.68rem' }}
        />
      );
    }
    if (
      activeRichState.isDirty &&
      activeRichState.saveStatus !== 'error' &&
      activeRichState.saveStatus !== 'conflict' &&
      activeRichState.saveStatus !== 'revoked'
    ) {
      return (
        <Chip
          size="small"
          label="Unsaved changes"
          color="warning"
          variant="outlined"
          sx={{ height: 20, fontSize: '0.68rem' }}
        />
      );
    }
    if (activeRichState.saveStatus === 'error') {
      return (
        <Chip
          size="small"
          icon={<ErrorOutlineOutlinedIcon sx={{ fontSize: '12px !important' }} />}
          label="Save failed"
          color="error"
          sx={{ height: 20, fontSize: '0.68rem' }}
        />
      );
    }
    if (activeRichState.saveStatus === 'saved') {
      return (
        <Chip
          size="small"
          icon={<CheckCircleOutlinedIcon sx={{ fontSize: '12px !important' }} />}
          label="Saved"
          color="success"
          variant="outlined"
          sx={{ height: 20, fontSize: '0.68rem' }}
        />
      );
    }
    return null;
  })() : null;

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth={isLargeEditor ? false : 'sm'}
      fullWidth={!isLargeEditor}
      slotProps={
        isLargeEditor
          ? {
              paper: {
                sx: {
                  width: { xs: '98vw', md: isExcel ? '96vw' : '94vw' },
                  maxWidth: { xs: '98vw', md: isExcel ? '1520px' : '1240px' },
                  height: { xs: '94vh', md: isExcel ? '92vh' : '90vh' },
                  maxHeight: { xs: '94vh', md: isExcel ? '980px' : '940px' },
                  m: 0,
                  borderRadius: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                },
              },
            }
          : undefined
      }
    >
      <DialogTitle
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 2,
          borderBottom: '1px solid',
          borderColor: 'divider',
          flexShrink: 0,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }} noWrap>
            Update File: {file?.originalName}
          </Typography>
          <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" sx={{ mt: 0.35 }}>
            <Chip size="small" label={`Current: v${displayVersion}`} sx={{ height: 20, fontSize: '0.68rem' }} />
            <Chip
              size="small"
              icon={<LockOutlinedIcon sx={{ fontSize: '12px !important' }} />}
              label="Protected Security Key"
              variant="outlined"
              sx={{ height: 20, fontSize: '0.68rem' }}
            />
            {richStatusChip}
          </Stack>
        </Box>
        <IconButton size="small" onClick={handleClose} disabled={isBusy} aria-label="close">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent
        sx={{
          display: 'flex',
          flexDirection: 'column',
          flex: isLargeEditor ? 1 : undefined,
          minHeight: isLargeEditor ? 0 : undefined,
          overflow: isLargeEditor ? 'hidden' : 'auto',
          pt: isLargeEditor ? 1.5 : undefined,
        }}
      >
        {error && (
          <Alert severity="error" sx={{ mb: 1.5, flexShrink: 0 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}
        {success && (
          <Alert
            severity="success"
            icon={<CheckCircleOutlinedIcon fontSize="small" />}
            sx={{ mb: 1.5, flexShrink: 0 }}
            onClose={() => setSuccess('')}
          >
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
            sx={{ mb: 2, borderBottom: '1px solid', borderColor: 'divider', flexShrink: 0 }}
          >
            <Tab value="inline" label={isDocx ? 'Word Editor' : isExcel ? 'Spreadsheet Editor' : 'Text Editor'} />
            <Tab value="replace" label="Upload & Replace" />
          </Tabs>
        )}

        {/* Keep DocxRichEditor and SpreadsheetEditor mounted across tab switches so switching tabs never reloads or loses edits */}
        {isDocx && open && file?._id && (
          <DocxRichEditor
            ref={docxEditorRef}
            file={file}
            reloadNonce={docxReloadNonce}
            visible={tab === 'inline'}
            onStateChange={handleDocxStateChange}
            onSaved={handleDocxSaved}
          />
        )}

        {isExcel && open && file?._id && (
          <SpreadsheetEditor
            ref={excelEditorRef}
            file={file}
            reloadNonce={excelReloadNonce}
            visible={tab === 'inline'}
            onStateChange={handleExcelStateChange}
            onSaved={handleExcelSaved}
          />
        )}

        {tab === 'inline' && isText && (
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
        )}

        {tab === 'replace' && (
          <Box sx={{ maxWidth: isLargeEditor ? 620 : '100%', width: '100%', mx: isLargeEditor ? 'auto' : 0, py: isLargeEditor ? 1 : 0 }}>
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
              sx={(theme) => ({
                border: '1.5px dashed',
                borderColor: dragActive
                  ? 'primary.main'
                  : theme.palette.mode === 'dark'
                  ? '#334155'
                  : '#CBD5E1',
                bgcolor: dragActive
                  ? 'rgba(79,107,237,0.08)'
                  : theme.palette.mode === 'dark'
                  ? '#0F172A'
                  : '#F8FAFC',
                borderRadius: 2,
                p: 3,
                textAlign: 'center',
                cursor: isBusy ? 'default' : 'pointer',
              })}
            >
              <input
                ref={fileInputRef}
                type="file"
                hidden
                accept={
                  isDocx
                    ? '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                    : fileExt === 'xlsx'
                    ? '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                    : fileExt === 'xls'
                    ? '.xls,application/vnd.ms-excel'
                    : fileExt
                    ? `.${fileExt}`
                    : undefined
                }
                onChange={(e) => {
                  validateAndPickReplacement(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <CloudUploadOutlinedIcon sx={{ fontSize: 30, color: '#4F6BED', mb: 0.75 }} />
              <Typography variant="subtitle2" sx={{ color: 'text.primary' }}>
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
                  <Stack direction="row" spacing={0.75} alignItems="center" sx={{ flexShrink: 0 }}>
                    <Chip label={`New: v${displayVersion + 1}`} size="small" color="primary" variant="outlined" />
                    <Button size="small" color="inherit" disabled={isBusy} onClick={handleCancelReplacement}>
                      Cancel
                    </Button>
                  </Stack>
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

      <DialogActions sx={{ borderTop: '1px solid #E5E7EB', flexShrink: 0 }}>
        <Button size="small" onClick={handleClose} disabled={isBusy}>
          Close
        </Button>
        {tab === 'inline' && supportsInlineEdit ? (
          isDocx || isExcel ? (
            <Button
              size="small"
              variant="contained"
              startIcon={
                isDocxSaving || isExcelSaving ? (
                  <CircularProgress size={14} color="inherit" />
                ) : (
                  <SaveOutlinedIcon sx={{ fontSize: 15 }} />
                )
              }
              onClick={handleSaveInline}
              disabled={
                activeRichState.loading ||
                isDocxSaving ||
                isExcelSaving ||
                activeRichState.saveStatus === 'conflict' ||
                activeRichState.saveStatus === 'revoked' ||
                (!activeRichState.isDirty && activeRichState.saveStatus !== 'error')
              }
            >
              {isDocxSaving || isExcelSaving ? 'Saving...' : 'Save Changes'}
            </Button>
          ) : (
            <Button
              size="small"
              variant="contained"
              startIcon={
                savingText ? (
                  <CircularProgress size={14} color="inherit" />
                ) : (
                  <SaveOutlinedIcon sx={{ fontSize: 15 }} />
                )
              }
              onClick={handleSaveInline}
              disabled={loadingText || savingText || !hasUnsavedChanges}
            >
              {savingText ? 'Saving...' : 'Save Changes'}
            </Button>
          )
        ) : (
          <Button
            size="small"
            variant="contained"
            startIcon={
              isBusy ? (
                <CircularProgress size={14} color="inherit" />
              ) : (
                <LockOutlinedIcon sx={{ fontSize: 15 }} />
              )
            }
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
