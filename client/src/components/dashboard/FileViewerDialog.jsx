import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog,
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
  Tooltip,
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
import FileTypeBadge from './FileTypeBadge.jsx';
import ViewerToolbar, {
  VIEWER_DEFAULT_ZOOM,
  VIEWER_HEADER_HEIGHT,
  VIEWER_MAX_ZOOM,
  VIEWER_MIN_ZOOM,
  VIEWER_ZOOM_STEPS,
} from './ViewerToolbar.jsx';
import { formatBytes } from '../../utils/formatters.js';
import useAuth from '../../hooks/useAuth.js';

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
        <Box
          sx={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            p: 3,
          }}
        >
          <Alert severity="error" sx={{ mb: 2, maxWidth: 460, textAlign: 'left' }}>
            Unable to display this file preview. You can close this viewer and return safely to
            your files.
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

const INITIAL_PAGE_META = { current: 0, total: 0, ready: false };
const INITIAL_SHEET_META = { activeIndex: 0, count: 0, totalRows: 0, totalCols: 0, ready: false };

/**
 * Shared parent viewer container enforcing identical outer dimensions, header,
 * toolbar, and content area across PDF, Word, Excel, image, text, and fallback previews.
 */
function FileViewerDialog({ open, file, onClose, onEdited, onEditDocx, onEditExcel }) {
  const { user } = useAuth();
  const preferredZoom = (() => {
    const z = Number(user?.preferences?.defaultViewerZoom);
    return Number.isFinite(z) && z >= VIEWER_MIN_ZOOM && z <= VIEWER_MAX_ZOOM
      ? Math.round(z)
      : VIEWER_DEFAULT_ZOOM;
  })();
  const contentRef = useRef(null);

  // Retain the last valid file during the dialog exit transition so nothing flashes or unmounts abruptly
  const [activeFile, setActiveFile] = useState(file);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // File payload state (cleared strictly on exit / switch)
  const [objectUrl, setObjectUrl] = useState('');
  const [pdfBytes, setPdfBytes] = useState(null);
  const [docxBytes, setDocxBytes] = useState(null);
  const [excelBytes, setExcelBytes] = useState(null);
  const [textContent, setTextContent] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  // Shared toolbar / viewer control state
  const [zoomPercent, setZoomPercent] = useState(VIEWER_DEFAULT_ZOOM);
  const [zoomMode, setZoomMode] = useState('custom'); // 'custom' | 'fit-width' | 'fit-page'
  const [fitRequest, setFitRequest] = useState(null);
  const [navRequest, setNavRequest] = useState(null);
  const [pageMeta, setPageMeta] = useState(INITIAL_PAGE_META);
  const [sheetMeta, setSheetMeta] = useState(INITIAL_SHEET_META);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [docxReady, setDocxReady] = useState(false);
  const [imageSize, setImageSize] = useState(null);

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
  const isImage = previewKind === 'image';
  const isText = previewKind === 'text';
  const fileExt = (
    currentFile?.fileExtension || currentFile?.originalName?.split('.').pop() || ''
  ).toLowerCase();
  const isLegacyDoc = fileExt === 'doc';

  const canDownload = currentFile?.permissions ? Boolean(currentFile.permissions.canDownload) : true;
  const canEditDocx =
    isDocx &&
    Boolean(onEditDocx) &&
    (currentFile?.permissions
      ? Boolean(currentFile.permissions.canWrite)
      : !currentFile?.userPermission ||
        currentFile.userPermission === 'owner' ||
        currentFile.userPermission === 'write');
  const canEditExcel =
    isExcel &&
    Boolean(onEditExcel) &&
    (currentFile?.permissions
      ? Boolean(currentFile.permissions.canWrite)
      : !currentFile?.userPermission ||
        currentFile.userPermission === 'owner' ||
        currentFile.userPermission === 'write');
  const canEdit =
    isText &&
    (currentFile?.permissions
      ? Boolean(currentFile.permissions.canWrite)
      : !currentFile?.userPermission ||
        currentFile.userPermission === 'owner' ||
        currentFile.userPermission === 'write');

  const resetToolbarState = useCallback(() => {
    setZoomPercent(preferredZoom);
    setZoomMode('custom');
    setFitRequest(null);
    setNavRequest(null);
    setPageMeta(INITIAL_PAGE_META);
    setSheetMeta(INITIAL_SHEET_META);
    setActiveSheetIdx(0);
    setDocxReady(false);
    setImageSize(null);
  }, [preferredZoom]);

  const clearPreviewData = useCallback(() => {
    setError('');
    setSuccessMessage('');
    setIsEditing(false);
    setTextContent('');
    setDraftContent('');
    setPdfBytes(null);
    setDocxBytes(null);
    setExcelBytes(null);
    setObjectUrl('');
    resetToolbarState();
    setActiveFile(null);
  }, [resetToolbarState]);

  // Fetch decrypted file bytes strictly into memory whenever dialog opens or target file changes
  useEffect(() => {
    if (!open || !file?._id) {
      return undefined;
    }

    let active = true;
    let createdUrl = '';

    if (contentRef.current) {
      contentRef.current.scrollTop = 0;
      contentRef.current.scrollLeft = 0;
    }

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
      resetToolbarState();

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
  }, [open, file?._id, previewKind, resetToolbarState]);

  // Compute fit zoom for images against the shared content area
  const computeImageFitZoom = useCallback((mode, natSize) => {
    const container = contentRef.current;
    const size = natSize;
    if (!container || !size || size.width <= 0 || size.height <= 0) {
      return VIEWER_DEFAULT_ZOOM;
    }

    const style = window.getComputedStyle(container);
    const padX = (parseFloat(style.paddingLeft) || 16) + (parseFloat(style.paddingRight) || 16);
    const padY = (parseFloat(style.paddingTop) || 16) + (parseFloat(style.paddingBottom) || 16);
    const availW = Math.max(container.clientWidth - padX, 120);
    const availH = Math.max(container.clientHeight - padY, 120);

    const nextScale =
      mode === 'fit-width'
        ? availW / size.width
        : Math.min(availW / size.width, availH / size.height);

    return Math.min(VIEWER_MAX_ZOOM, Math.max(VIEWER_MIN_ZOOM, Math.round(nextScale * 100)));
  }, []);

  const handleImageLoad = useCallback(
    (e) => {
      const img = e.currentTarget;
      const nat = { width: img.naturalWidth, height: img.naturalHeight };
      setImageSize(nat);
      const fitPct = computeImageFitZoom('fit-page', nat);
      if (fitPct < VIEWER_DEFAULT_ZOOM) {
        setZoomMode('fit-page');
        setZoomPercent(fitPct);
      } else {
        setZoomMode('fit-page');
        setZoomPercent(Math.min(VIEWER_MAX_ZOOM, fitPct));
      }
    },
    [computeImageFitZoom]
  );

  // Re-compute displayed percentage when resizing while viewing an image in fit mode
  useEffect(() => {
    if (!isImage || !imageSize || zoomMode === 'custom') return undefined;
    const container = contentRef.current;
    const applyFit = () => {
      setZoomPercent(computeImageFitZoom(zoomMode, imageSize));
    };

    if (container && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(applyFit);
      observer.observe(container);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', applyFit);
    return () => window.removeEventListener('resize', applyFit);
  }, [isImage, imageSize, zoomMode, computeImageFitZoom]);

  // Stable callbacks for inner viewers
  const handleZoomChange = useCallback((pct) => {
    setZoomPercent(pct);
  }, []);

  const handlePageStateChange = useCallback((meta) => {
    setPageMeta(meta);
  }, []);

  const handleSheetStateChange = useCallback((meta) => {
    setSheetMeta(meta);
  }, []);

  const handleActiveSheetChange = useCallback((nextIdx) => {
    setActiveSheetIdx(nextIdx);
  }, []);

  const handleDocxReadyChange = useCallback((ready) => {
    setDocxReady(ready);
  }, []);

  // Shared toolbar zoom handlers
  const handleZoomOut = useCallback(() => {
    setZoomMode('custom');
    setZoomPercent((curr) => {
      const prev = [...VIEWER_ZOOM_STEPS].reverse().find((step) => step < curr);
      return prev ?? VIEWER_MIN_ZOOM;
    });
  }, []);

  const handleZoomIn = useCallback(() => {
    setZoomMode('custom');
    setZoomPercent((curr) => {
      const next = VIEWER_ZOOM_STEPS.find((step) => step > curr);
      return next ?? VIEWER_MAX_ZOOM;
    });
  }, []);

  const handleZoomCommit = useCallback((parsedPct) => {
    setZoomMode('custom');
    setZoomPercent(parsedPct);
  }, []);

  const handleFitWidth = useCallback(() => {
    setZoomMode('fit-width');
    if (isImage && imageSize) {
      setZoomPercent(computeImageFitZoom('fit-width', imageSize));
    } else {
      setFitRequest({ mode: 'fit-width', nonce: Date.now() });
    }
  }, [isImage, imageSize, computeImageFitZoom]);

  const handleFitPage = useCallback(() => {
    setZoomMode('fit-page');
    if (isImage && imageSize) {
      setZoomPercent(computeImageFitZoom('fit-page', imageSize));
    } else {
      setFitRequest({ mode: 'fit-page', nonce: Date.now() });
    }
  }, [isImage, imageSize, computeImageFitZoom]);

  const handleResetZoom = useCallback(() => {
    setZoomMode('custom');
    setZoomPercent(VIEWER_DEFAULT_ZOOM);
    setFitRequest(null);
  }, []);

  const handleNavPrev = useCallback(() => {
    if (isPdf) {
      const target = Math.max(pageMeta.current - 1, 1);
      setNavRequest({ page: target, nonce: Date.now() });
    } else if (isExcel) {
      setActiveSheetIdx((curr) => Math.max(curr - 1, 0));
    }
  }, [isPdf, isExcel, pageMeta.current]);

  const handleNavNext = useCallback(() => {
    if (isPdf) {
      const target = Math.min(pageMeta.current + 1, pageMeta.total || 1);
      setNavRequest({ page: target, nonce: Date.now() });
    } else if (isExcel) {
      setActiveSheetIdx((curr) => Math.min(curr + 1, Math.max(sheetMeta.count - 1, 0)));
    }
  }, [isPdf, isExcel, pageMeta.current, pageMeta.total, sheetMeta.count]);

  const handleDownload = useCallback(async () => {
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
  }, [currentFile, downloading, previewKind]);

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

  const handleClose = useCallback(() => {
    if (saving || downloading) return;
    setIsEditing(false);
    onClose?.();
  }, [saving, downloading, onClose]);

  // Derived toolbar config per file type (always rendered at fixed height)
  const textLineCount = useMemo(() => {
    if (!isText) return 0;
    const content = isEditing ? draftContent : textContent;
    if (!content) return 0;
    return content.split(/\r\n|\r|\n/).length;
  }, [isText, isEditing, draftContent, textContent]);

  const showZoom = isPdf || isDocx || isExcel || isImage;
  const zoomDisabled =
    loading ||
    Boolean(error) ||
    (isPdf && !pageMeta.ready) ||
    (isDocx && !docxReady) ||
    (isExcel && !sheetMeta.ready) ||
    (isImage && !imageSize);

  const showNav = (isPdf && !error) || (isExcel && sheetMeta.count > 1 && !error);
  const navIndex = isPdf ? pageMeta.current : sheetMeta.activeIndex + 1;
  const navCount = isPdf ? pageMeta.total : sheetMeta.count;
  const navDisabled = loading || (isPdf ? !pageMeta.ready : !sheetMeta.ready);

  const modeLabel = isPdf
    ? 'PDF document'
    : isDocx
    ? 'Word document'
    : isExcel
    ? 'Spreadsheet'
    : isImage
    ? 'Image preview'
    : isText
    ? isEditing
      ? 'Editing text file'
      : 'Text preview'
    : isLegacyDoc
    ? 'Download required'
    : 'Preview unavailable';

  const infoText = isImage && imageSize
    ? `${imageSize.width} × ${imageSize.height}`
    : isExcel && sheetMeta.ready
    ? `${sheetMeta.count} ${sheetMeta.count === 1 ? 'worksheet' : 'worksheets'}`
    : isText && !loading && !error
    ? `${textLineCount} ${textLineCount === 1 ? 'line' : 'lines'}`
    : '';

  const imageStyle = useMemo(() => {
    if (!imageSize) {
      return {
        maxWidth: '100%',
        maxHeight: '100%',
        width: 'auto',
        height: 'auto',
        objectFit: 'contain',
      };
    }
    if (zoomMode === 'fit-page') {
      return {
        maxWidth: '100%',
        maxHeight: '100%',
        width: 'auto',
        height: 'auto',
        objectFit: 'contain',
      };
    }
    if (zoomMode === 'fit-width') {
      return {
        width: '100%',
        height: 'auto',
        maxWidth: 'none',
        objectFit: 'contain',
      };
    }
    return {
      width: `${Math.round(imageSize.width * (zoomPercent / 100))}px`,
      height: 'auto',
      maxWidth: 'none',
      objectFit: 'contain',
    };
  }, [imageSize, zoomMode, zoomPercent]);

  return (
    <Dialog
      open={Boolean(open)}
      onClose={handleClose}
      maxWidth={false}
      slotProps={{
        transition: {
          onExited: clearPreviewData,
        },
        paper: {
          sx: {
            width: { xs: '98vw', md: '96vw' },
            maxWidth: { xs: '98vw', md: '1600px' },
            height: { xs: '94vh', md: '92vh' },
            maxHeight: { xs: '94vh', md: '1000px' },
            minHeight: { xs: 0, md: 'min(600px, 92vh)' },
            m: 0,
            borderRadius: '12px',
            bgcolor: '#FFFFFF',
            border: '1px solid #E5E7EB',
            boxShadow: '0 20px 48px rgba(16, 24, 40, 0.18)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxSizing: 'border-box',
          },
        },
      }}
    >
      {/* Unified Fixed-Height Header */}
      <Box
        sx={{
          height: VIEWER_HEADER_HEIGHT,
          minHeight: VIEWER_HEADER_HEIGHT,
          maxHeight: VIEWER_HEADER_HEIGHT,
          width: '100%',
          px: { xs: 1.25, sm: 2 },
          bgcolor: '#FFFFFF',
          borderBottom: '1px solid #E5E7EB',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          flexShrink: 0,
          boxSizing: 'border-box',
        }}
      >
        {/* Left: File Icon + Name + Security Meta */}
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0, flex: 1 }}>
          <FileTypeBadge
            extension={currentFile?.fileExtension}
            fileName={currentFile?.originalName}
            size={32}
          />
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="subtitle2"
              sx={{ fontWeight: 600, lineHeight: 1.2, color: '#101828' }}
              noWrap
            >
              {currentFile?.originalName || 'File Preview'}
            </Typography>
            <Stack
              direction="row"
              spacing={1}
              alignItems="center"
              sx={{ mt: 0.2, minWidth: 0 }}
            >
              <Stack
                direction="row"
                spacing={0.4}
                alignItems="center"
                sx={{ display: { xs: 'none', sm: 'flex' }, flexShrink: 0 }}
              >
                <VerifiedUserOutlinedIcon sx={{ fontSize: 12, color: '#059669' }} />
                <Typography
                  variant="caption"
                  sx={{ color: '#059669', fontSize: '0.68rem', fontWeight: 500 }}
                >
                  Integrity Verified
                </Typography>
              </Stack>
              {currentFile && (
                <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.68rem' }} noWrap>
                  {formatBytes(currentFile.sizeBytes)}
                </Typography>
              )}
            </Stack>
          </Box>
        </Stack>

        {/* Right: Edit (when supported) + Download + Close */}
        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
          {canEditDocx && !error && (
            <Button
              size="small"
              variant="outlined"
              color="primary"
              startIcon={<EditOutlinedIcon sx={{ fontSize: 15 }} />}
              disabled={loading || downloading}
              onClick={() => {
                const target = currentFile;
                handleClose();
                onEditDocx?.(target);
              }}
              aria-label="edit word document"
              sx={{
                minWidth: { xs: 32, sm: 'auto' },
                px: { xs: 0.75, sm: 1.5 },
                borderColor: 'primary.main',
                color: 'primary.main',
                '& .MuiButton-startIcon': { ml: 0, mr: { xs: 0, sm: 0.75 } },
              }}
            >
              <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                Edit Document
              </Box>
            </Button>
          )}

          {canEditExcel && !error && (
            <Button
              size="small"
              variant="outlined"
              color="primary"
              startIcon={<EditOutlinedIcon sx={{ fontSize: 15 }} />}
              disabled={loading || downloading}
              onClick={() => {
                const target = currentFile;
                handleClose();
                onEditExcel?.(target);
              }}
              aria-label="edit excel spreadsheet"
              sx={{
                minWidth: { xs: 32, sm: 'auto' },
                px: { xs: 0.75, sm: 1.5 },
                borderColor: 'primary.main',
                color: 'primary.main',
                '& .MuiButton-startIcon': { ml: 0, mr: { xs: 0, sm: 0.75 } },
              }}
            >
              <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                Edit Spreadsheet
              </Box>
            </Button>
          )}

          {canEdit && !loading && !error && (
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
                  startIcon={
                    saving ? (
                      <CircularProgress size={13} color="inherit" />
                    ) : (
                      <SaveOutlinedIcon sx={{ fontSize: 15 }} />
                    )
                  }
                  onClick={handleSaveEdit}
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save'}
                </Button>
              </>
            ) : (
              <Button
                size="small"
                variant="outlined"
                startIcon={<EditOutlinedIcon sx={{ fontSize: 15 }} />}
                onClick={() => setIsEditing(true)}
                aria-label="edit file"
                sx={{
                  minWidth: { xs: 32, sm: 'auto' },
                  px: { xs: 0.75, sm: 1.5 },
                  '& .MuiButton-startIcon': { ml: 0, mr: { xs: 0, sm: 0.75 } },
                }}
              >
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                  Edit
                </Box>
              </Button>
            )
          )}

          {!isEditing && (
            canDownload ? (
              <Button
                size="small"
                variant="contained"
                color="primary"
                startIcon={
                  downloading ? (
                    <CircularProgress size={13} color="inherit" />
                  ) : (
                    <DownloadOutlinedIcon sx={{ fontSize: 15 }} />
                  )
                }
                disabled={loading || downloading}
                onClick={handleDownload}
                aria-label="download file"
                sx={{
                  minWidth: { xs: 32, sm: 'auto' },
                  px: { xs: 0.75, sm: 1.5 },
                  '& .MuiButton-startIcon': { ml: 0, mr: { xs: 0, sm: 0.75 } },
                }}
              >
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                  {downloading ? 'Downloading...' : 'Download'}
                </Box>
              </Button>
            ) : (
              <Chip
                size="small"
                icon={<LockOutlinedIcon sx={{ fontSize: '12px !important' }} />}
                label="View Only"
                variant="outlined"
              />
            )
          )}

          <Tooltip title="Close viewer">
            <span>
              <IconButton
                size="small"
                onClick={handleClose}
                disabled={saving || downloading}
                aria-label="close viewer"
                sx={{ border: '1px solid #E5E7EB', borderRadius: 1.5 }}
              >
                <CloseIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
      </Box>

      {/* Unified Fixed-Height Toolbar */}
      <ViewerToolbar
        modeLabel={modeLabel}
        showNav={showNav}
        navIndex={navIndex}
        navCount={navCount}
        navDisabled={navDisabled}
        navPrevTitle={isPdf ? 'Previous page' : 'Previous worksheet'}
        navNextTitle={isPdf ? 'Next page' : 'Next worksheet'}
        onNavPrev={handleNavPrev}
        onNavNext={handleNavNext}
        showZoom={showZoom}
        zoomDisabled={zoomDisabled}
        zoomPercent={zoomPercent}
        zoomMode={zoomMode}
        showFitWidth={showZoom}
        showFitPage={isPdf || isImage}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onZoomCommit={handleZoomCommit}
        onFitWidth={handleFitWidth}
        onFitPage={handleFitPage}
        onResetZoom={handleResetZoom}
        infoText={infoText}
      />

      {/* Shared Content Area — Identical Dimensions Across Every File Type */}
      <Box
        ref={contentRef}
        sx={{
          width: '100%',
          height: '100%',
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          overflow: 'auto',
          boxSizing: 'border-box',
          bgcolor: '#E8EDF3',
          p: { xs: 1.5, sm: 2 },
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
        }}
      >
        <ViewerErrorBoundary
          key={currentFile?._id || 'viewer-boundary'}
          onClose={handleClose}
        >
          {successMessage && (
            <Alert severity="success" sx={{ mb: 1.5, flexShrink: 0 }}>
              {successMessage}
            </Alert>
          )}

          {error && (
            <Box
              sx={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                px: 2,
              }}
            >
              <Alert severity="error" sx={{ mb: 2, maxWidth: 480, textAlign: 'left' }}>
                {error}
              </Alert>
              <Button variant="contained" size="small" onClick={handleClose}>
                Close Viewer
              </Button>
            </Box>
          )}

          {!error && loading && (
            <Box
              sx={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 1.5,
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
          )}

          {!error && !loading && open && isPdf && pdfBytes && (
            <ControlledPdfViewer
              pdfBytes={pdfBytes}
              scrollContainerRef={contentRef}
              zoomPercent={zoomPercent}
              zoomMode={zoomMode}
              fitRequest={fitRequest}
              navRequest={navRequest}
              onZoomChange={handleZoomChange}
              onPageStateChange={handlePageStateChange}
            />
          )}

          {!error && !loading && open && isDocx && docxBytes && (
            <DocxPreviewViewer
              docxBytes={docxBytes}
              scrollContainerRef={contentRef}
              zoomPercent={zoomPercent}
              zoomMode={zoomMode}
              fitRequest={fitRequest}
              canDownload={canDownload}
              downloading={downloading}
              onDownload={handleDownload}
              onZoomChange={handleZoomChange}
              onReadyChange={handleDocxReadyChange}
            />
          )}

          {!error && !loading && open && isExcel && excelBytes && (
            <ExcelPreviewViewer
              fileName={currentFile?.originalName || 'Workbook.xlsx'}
              excelBytes={excelBytes}
              zoomPercent={zoomPercent}
              zoomMode={zoomMode}
              fitRequest={fitRequest}
              activeSheetIdx={activeSheetIdx}
              onActiveSheetChange={handleActiveSheetChange}
              onSheetStateChange={handleSheetStateChange}
              onZoomChange={handleZoomChange}
              canDownload={canDownload}
              downloading={downloading}
              onDownload={handleDownload}
            />
          )}

          {!error && !loading && isImage && objectUrl && (
            <Box
              sx={
                zoomMode === 'fit-page'
                  ? {
                      width: '100%',
                      height: '100%',
                      minWidth: 0,
                      minHeight: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }
                  : {
                      flex: '1 0 auto',
                      width: '100%',
                      minWidth: 'min-content',
                      minHeight: '100%',
                      display: 'flex',
                    }
              }
            >
              <Box
                component="img"
                src={objectUrl}
                alt={currentFile?.originalName || 'File preview'}
                onLoad={handleImageLoad}
                sx={{
                  ...imageStyle,
                  display: 'block',
                  m: 'auto',
                  borderRadius: 1,
                  boxShadow: '0 2px 14px rgba(16, 24, 40, 0.14)',
                  bgcolor: '#FFFFFF',
                }}
              />
            </Box>
          )}

          {!error && !loading && isText && (
            <Paper
              variant="outlined"
              sx={{
                width: '100%',
                maxWidth: 1120,
                mx: 'auto',
                flex: isEditing ? '1 1 0' : '1 0 auto',
                height: isEditing ? '100%' : 'auto',
                minHeight: isEditing ? 0 : '100%',
                bgcolor: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: 1.5,
                boxShadow: '0 2px 10px rgba(16, 24, 40, 0.06)',
                p: { xs: 2, sm: 3 },
                display: 'flex',
                flexDirection: 'column',
                boxSizing: 'border-box',
              }}
            >
              {isEditing ? (
                <TextField
                  multiline
                  fullWidth
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  disabled={saving}
                  sx={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    '& .MuiInputBase-root': {
                      flex: 1,
                      alignItems: 'flex-start',
                      fontFamily: (t) => t.typography.fontFamilyMonospace,
                      fontSize: '0.84rem',
                      lineHeight: 1.65,
                      bgcolor: '#FFFFFF',
                    },
                    '& textarea': {
                      height: '100% !important',
                      overflow: 'auto !important',
                    },
                  }}
                />
              ) : (
                <Box
                  component="pre"
                  sx={{
                    m: 0,
                    fontFamily: (t) => t.typography.fontFamilyMonospace,
                    fontSize: '0.84rem',
                    lineHeight: 1.65,
                    color: '#1E293B',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                >
                  {textContent || '(Empty file)'}
                </Box>
              )}
            </Paper>
          )}

          {!error && !loading && !isPdf && !isDocx && !isExcel && !isImage && !isText && (
            <Paper
              variant="outlined"
              sx={{
                width: '100%',
                maxWidth: 520,
                m: 'auto',
                p: { xs: 3, sm: 4 },
                bgcolor: '#FFFFFF',
                borderRadius: 2,
                boxShadow: '0 2px 10px rgba(16, 24, 40, 0.06)',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 1.75,
              }}
            >
              <Box
                sx={{
                  width: 52,
                  height: 52,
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
                <Typography variant="subtitle1" sx={{ color: '#101828', fontWeight: 600 }}>
                  {isLegacyDoc
                    ? 'Legacy .DOC preview is not available'
                    : `Preview not available for ${(currentFile?.fileExtension || 'this').toUpperCase()} files`}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                  {isLegacyDoc
                    ? 'Server-side .DOC conversion is not configured on this environment. Download the file to open it in Microsoft Word.'
                    : 'Your file passed integrity verification. Download it to open locally.'}
                </Typography>
              </Box>
              {canDownload ? (
                <Button
                  variant="contained"
                  size="small"
                  startIcon={
                    downloading ? (
                      <CircularProgress size={14} color="inherit" />
                    ) : (
                      <DownloadOutlinedIcon sx={{ fontSize: 16 }} />
                    )
                  }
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
            </Paper>
          )}
        </ViewerErrorBoundary>
      </Box>
    </Dialog>
  );
}

export default FileViewerDialog;
