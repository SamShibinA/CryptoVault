import React, { Component, useEffect, useState } from 'react';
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
import ControlledPdfViewer from './ControlledPdfViewer.jsx';
import DocxPreviewViewer from './DocxPreviewViewer.jsx';
import ExcelPreviewViewer from './ExcelPreviewViewer.jsx';
import { formatBytes } from '../../utils/formatters.js';

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png']);
const TEXT_EXTENSIONS = new Set(['txt', 'csv']);
const EXCEL_EXTENSIONS = new Set(['xlsx', 'xls']);
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const XLS_MIME = 'application/vnd.ms-excel';

function getPreviewKind(file) {
  const ext = (file?.fileExtension || file?.originalName?.split('.').pop() || '').toLowerCase();
  const mime = (file?.mimeType || '').toLowerCase();

  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (ext === 'docx' || mime === DOCX_MIME) return 'docx';
  if (EXCEL_EXTENSIONS.has(ext) || mime === XLSX_MIME || mime === XLS_MIME) return 'excel';
  if (IMAGE_EXTENSIONS.has(ext) || mime.startsWith('image/')) return 'image';
  if (TEXT_EXTENSIONS.has(ext) || mime.startsWith('text/')) return 'text';
  return 'unsupported';
}

class ViewerErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(err) {
    console.error('File viewer error boundary caught:', err);
  }

  render() {
    if (this.state.hasError) {
      return (
        <Box sx={{ p: 4, textAlign: 'center' }}>
          <Alert severity="error" sx={{ mb: 2, textAlign: 'left' }}>
            Unable to display this file preview. You can close this viewer and return safely to your files.
          </Alert>
          <Button variant="contained" size="small" onClick={this.props.onClose}>
            Close Viewer
          </Button>
        </Box>
      );
    }
    return this.props.children;
  }
}

function FileViewerDialog({ open, file, onClose, onEdited }) {
  // Retain the last valid file during the dialog exit transition so nothing flashes or unmounts abruptly
  const [activeFile, setActiveFile] = useState(file);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [objectUrl, setObjectUrl] = useState('');
  const [pdfBytes, setPdfBytes] = useState(null);
  const [docxBytes, setDocxBytes] = useState(null);
  const [excelBytes, setExcelBytes] = useState(null);
  const [textContent, setTextContent] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    if (file) {
      setActiveFile(file);
    }
  }, [file]);

  const currentFile = file || activeFile;
  const previewKind = getPreviewKind(currentFile);
  const isPdf = previewKind === 'pdf';
  const isDocx = previewKind === 'docx';
  const isExcel = previewKind === 'excel';
  const isFullViewer = isPdf || isDocx || isExcel;
  const isLegacyDoc =
    (currentFile?.fileExtension || currentFile?.originalName?.split('.').pop() || '').toLowerCase() === 'doc';
  const canDownload = currentFile?.permissions ? Boolean(currentFile.permissions.canDownload) : true;
  const canEdit =
    previewKind === 'text' &&
    (currentFile?.permissions
      ? Boolean(currentFile.permissions.canWrite)
      : !currentFile?.userPermission || currentFile.userPermission === 'owner' || currentFile.userPermission === 'write');

  const clearPreviewData = () => {
    setError('');
    setSuccessMessage('');
    setIsEditing(false);
    setTextContent('');
    setDraftContent('');
    setPdfBytes(null);
    setDocxBytes(null);
    setExcelBytes(null);
    setObjectUrl('');
    setActiveFile(null);
  };

  useEffect(() => {
    if (!open || !file?._id) {
      return undefined;
    }

    let active = true;
    let createdUrl = '';

    const loadPreview = async () => {
      setLoading(true);
      setError('');
      setSuccessMessage('');
      setIsEditing(false);
      setTextContent('');
      setDraftContent('');
      setObjectUrl('');
      setPdfBytes(null);
      setDocxBytes(null);
      setExcelBytes(null);

      try {
        const { blob } = await fetchDecryptedFileBlob(file._id, 'view');
        if (!active) return;

        if (previewKind === 'text') {
          const text = await blob.text();
          if (!active) return;
          setTextContent(text);
          setDraftContent(text);
        } else if (previewKind === 'pdf') {
          const arrayBuffer = await blob.arrayBuffer();
          if (!active) return;
          setPdfBytes(new Uint8Array(arrayBuffer));
        } else if (previewKind === 'docx') {
          const arrayBuffer = await blob.arrayBuffer();
          if (!active) return;
          setDocxBytes(new Uint8Array(arrayBuffer));
        } else if (previewKind === 'excel') {
          const arrayBuffer = await blob.arrayBuffer();
          if (!active) return;
          setExcelBytes(new Uint8Array(arrayBuffer));
        } else if (previewKind === 'image') {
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
    if (!currentFile || downloading) return;
    setDownloading(true);
    setError('');
    try {
      const source =
        previewKind === 'pdf'
          ? 'PDF_VIEWER'
          : previewKind === 'docx'
          ? 'DOCX_VIEWER'
          : previewKind === 'excel'
          ? 'EXCEL_VIEWER'
          : 'FILE_LIST';
      await triggerFileDownload(currentFile, source);
    } catch (err) {
      setError(err.message || 'Unable to download this file.');
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!currentFile) return;
    setSaving(true);
    setError('');
    setSuccessMessage('');
    try {
      const res = await updateFileContent(currentFile._id, draftContent);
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
    <Dialog
      open={Boolean(open)}
      onClose={handleClose}
      maxWidth={isFullViewer ? false : 'md'}
      fullWidth={!isFullViewer}
      slotProps={{
        transition: {
          onExited: clearPreviewData,
        },
        paper: isFullViewer
          ? {
              sx: {
                width: { xs: '100vw', sm: '96vw', md: '95vw' },
                maxWidth: { xs: '100vw', sm: '96vw', md: '95vw' },
                height: { xs: '100dvh', sm: '94vh', md: '92vh' },
                maxHeight: { xs: '100dvh', sm: '94vh', md: '92vh' },
                m: { xs: 0, sm: 2 },
                borderRadius: { xs: 0, sm: 2.5 },
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              },
            }
          : undefined,
      }}
    >
      {/* For PDFs and DOCX, render dedicated near full-screen viewers with compact top toolbar */}
      {isFullViewer ? (
        <ViewerErrorBoundary key={currentFile?._id || 'full-viewer-boundary'} onClose={handleClose}>
          <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, height: '100%' }}>
            {error && (
              <Alert
                severity="error"
                sx={{ m: 2 }}
                action={
                  <Button color="inherit" size="small" onClick={handleClose}>
                    Close
                  </Button>
                }
              >
                {error}
              </Alert>
            )}

            {loading ? (
              <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  sx={{ px: 2, py: 1, borderBottom: '1px solid #E5E7EB', bgcolor: '#FFFFFF' }}
                >
                  <Stack direction="row" spacing={1} alignItems="center">
                    <IconButton size="small" onClick={handleClose} aria-label="close">
                      <CloseIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                    <Typography variant="subtitle2" sx={{ fontWeight: 600 }} noWrap>
                      {currentFile?.originalName || 'Document Preview'}
                    </Typography>
                  </Stack>
                </Stack>
                <Box
                  sx={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 1.5,
                    bgcolor: '#F8FAFC',
                  }}
                >
                  <CircularProgress size={30} />
                  <Typography variant="subtitle2" sx={{ color: '#101828' }}>
                    Preparing secure preview...
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Verifying your access permission and file integrity.
                  </Typography>
                </Box>
              </Box>
            ) : !error && isPdf && pdfBytes && open ? (
              <ControlledPdfViewer
                fileName={currentFile?.originalName || 'Document.pdf'}
                pdfBytes={pdfBytes}
                canDownload={canDownload}
                downloading={downloading}
                onDownload={handleDownload}
                onClose={handleClose}
              />
            ) : !error && isDocx && docxBytes && open ? (
              <DocxPreviewViewer
                fileName={currentFile?.originalName || 'Document.docx'}
                docxBytes={docxBytes}
                canDownload={canDownload}
                downloading={downloading}
                onDownload={handleDownload}
                onClose={handleClose}
              />
            ) : !error && isExcel && excelBytes && open ? (
              <ExcelPreviewViewer
                fileName={currentFile?.originalName || 'Workbook.xlsx'}
                excelBytes={excelBytes}
                canDownload={canDownload}
                downloading={downloading}
                onDownload={handleDownload}
                onClose={handleClose}
              />
            ) : null}
          </Box>
        </ViewerErrorBoundary>
      ) : (
        <>
          <DialogTitle
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 2,
              borderBottom: '1px solid #E5E7EB',
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }} noWrap>
                {currentFile?.originalName || 'File Preview'}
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
                {currentFile && (
                  <Typography variant="caption" color="text.secondary">
                    {formatBytes(currentFile.sizeBytes)}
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
                  alt={currentFile?.originalName || 'File preview'}
                  sx={{
                    maxWidth: '100%',
                    maxHeight: '60vh',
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
                    maxHeight: '60vh',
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
                    {isLegacyDoc
                      ? 'Legacy .DOC preview is not available'
                      : `Preview not available for ${(currentFile?.fileExtension || 'this').toUpperCase()} files`}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 400, mt: 0.5 }}>
                    {isLegacyDoc
                      ? 'Server-side .DOC conversion is not configured on this environment. Download the file to open it in Microsoft Word.'
                      : 'Your file passed integrity verification. Download it to open locally.'}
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
        </>
      )}
    </Dialog>
  );
}

export default FileViewerDialog;
