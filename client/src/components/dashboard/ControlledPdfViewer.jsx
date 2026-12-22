import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Stack,
  IconButton,
  Typography,
  Button,
  Tooltip,
  CircularProgress,
  Alert,
  Chip,
  TextField,
  Divider,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import NavigateBeforeIcon from '@mui/icons-material/NavigateBefore';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import FitScreenOutlinedIcon from '@mui/icons-material/FitScreenOutlined';
import WidthNormalOutlinedIcon from '@mui/icons-material/WidthNormalOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MIN_ZOOM = 25;
const MAX_ZOOM = 400;
const DEFAULT_ZOOM = 100;
const ZOOM_STEPS = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 350, 400];

/**
 * Renders a single PDF page cleanly onto a DPR-scaled canvas with safe cancellation.
 */
function PdfPageCanvas({ pdfDoc, pageNumber, scale, onRef }) {
  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return undefined;

    let cancelled = false;

    const renderPage = async () => {
      setRendering(true);
      try {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // Safe ignore if task already finished
          }
          renderTaskRef.current = null;
        }

        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const dpr = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
        renderTaskRef.current = null;
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException' && err?.name !== 'AbortException' && !cancelled) {
          console.error(`Failed to render PDF page ${pageNumber}:`, err);
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // Safe ignore on unmount
        }
        renderTaskRef.current = null;
      }
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <Box
      ref={onRef}
      data-page-number={pageNumber}
      sx={{
        position: 'relative',
        flexShrink: 0,
        bgcolor: '#FFFFFF',
        borderRadius: 1,
        boxShadow: '0 2px 12px rgba(16, 24, 40, 0.14)',
        overflow: 'hidden',
        mx: 'auto',
      }}
    >
      <canvas ref={canvasRef} style={{ display: 'block' }} />
      {rendering && (
        <Box
          sx={{
            position: 'absolute',
            top: 8,
            right: 8,
            bgcolor: 'rgba(255,255,255,0.88)',
            borderRadius: 99,
            p: 0.5,
            display: 'flex',
          }}
        >
          <CircularProgress size={14} />
        </Box>
      )}
    </Box>
  );
}

function ControlledPdfViewer({
  fileName = 'Document.pdf',
  pdfBytes,
  canDownload = false,
  downloading = false,
  onDownload,
  onClose,
}) {
  const scrollContainerRef = useRef(null);
  const pageRefs = useRef(new Map());
  const basePageSizeRef = useRef(null); // page 1 dimensions at scale = 1

  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);

  // Zoom state (integer percentage in [25, 400])
  const [zoomPercent, setZoomPercent] = useState(DEFAULT_ZOOM);
  const [zoomMode, setZoomMode] = useState('custom'); // 'custom' | 'fit-width' | 'fit-page'
  const [editingZoom, setEditingZoom] = useState(false);
  const [zoomInput, setZoomInput] = useState(String(DEFAULT_ZOOM));
  const [zoomError, setZoomError] = useState('');

  const [docError, setDocError] = useState('');
  const [loadingDoc, setLoadingDoc] = useState(true);

  const scale = zoomPercent / 100;

  // Load PDF document strictly from an isolated in-memory byte copy.
  // Safe cleanup destroys ONLY loadingTask (which cascades cleanly to doc).
  useEffect(() => {
    if (!pdfBytes || pdfBytes.length === 0) return undefined;

    let cancelled = false;
    let destroyed = false;
    const dataCopy = new Uint8Array(pdfBytes.length);
    dataCopy.set(pdfBytes);

    setDocError('');
    setLoadingDoc(true);
    setPdfDoc(null);
    setNumPages(0);
    setCurrentPage(1);
    setZoomPercent(DEFAULT_ZOOM);
    setZoomInput(String(DEFAULT_ZOOM));
    setZoomMode('custom');
    basePageSizeRef.current = null;
    pageRefs.current.clear();

    let loadingTask = null;

    try {
      loadingTask = pdfjsLib.getDocument({ data: dataCopy });
      loadingTask.promise
        .then(async (doc) => {
          if (cancelled) {
            return;
          }
          try {
            const firstPage = await doc.getPage(1);
            if (cancelled) return;
            const vp = firstPage.getViewport({ scale: 1 });
            basePageSizeRef.current = { width: vp.width, height: vp.height };
          } catch {
            // Non-fatal; fit buttons will fall back gracefully
          }
          if (cancelled) return;
          setPdfDoc(doc);
          setNumPages(doc.numPages);
          setLoadingDoc(false);
        })
        .catch(() => {
          if (!cancelled) {
            setDocError('Unable to render this PDF document. It may be damaged or unsupported.');
            setLoadingDoc(false);
          }
        });
    } catch {
      if (!cancelled) {
        setDocError('Unable to initialize the PDF viewer.');
        setLoadingDoc(false);
      }
    }

    return () => {
      cancelled = true;
      if (loadingTask && !destroyed) {
        destroyed = true;
        try {
          const destroyPromise = loadingTask.destroy();
          if (destroyPromise && typeof destroyPromise.catch === 'function') {
            destroyPromise.catch(() => {});
          }
        } catch {
          // Never throw during unmount cleanup
        }
      }
    };
  }, [pdfBytes]);

  // Fit calculations against actual scroll container dimensions
  const computeFitZoom = useCallback((mode) => {
    const container = scrollContainerRef.current;
    const base = basePageSizeRef.current;
    if (!container || !base || base.width <= 0 || base.height <= 0) {
      return DEFAULT_ZOOM;
    }

    const style = window.getComputedStyle(container);
    const padX = (parseFloat(style.paddingLeft) || 16) + (parseFloat(style.paddingRight) || 16) + 16;
    const padY = (parseFloat(style.paddingTop) || 16) + (parseFloat(style.paddingBottom) || 16) + 16;
    const availW = Math.max(container.clientWidth - padX, 120);
    const availH = Math.max(container.clientHeight - padY, 120);

    let nextScale = 1;
    if (mode === 'fit-width') {
      nextScale = availW / base.width;
    } else if (mode === 'fit-page') {
      nextScale = Math.min(availW / base.width, availH / base.height);
    }

    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(nextScale * 100)));
  }, []);

  const handleFitWidth = useCallback(() => {
    const pct = computeFitZoom('fit-width');
    setZoomMode('fit-width');
    setZoomPercent(pct);
    setZoomInput(String(pct));
    setZoomError('');
  }, [computeFitZoom]);

  const handleFitPage = useCallback(() => {
    const pct = computeFitZoom('fit-page');
    setZoomMode('fit-page');
    setZoomPercent(pct);
    setZoomInput(String(pct));
    setZoomError('');
  }, [computeFitZoom]);

  const handleResetZoom = useCallback(() => {
    setZoomMode('custom');
    setZoomPercent(DEFAULT_ZOOM);
    setZoomInput(String(DEFAULT_ZOOM));
    setZoomError('');
    setEditingZoom(false);
  }, []);

  // Re-fit smoothly on viewport resize while in fit mode
  useEffect(() => {
    if (zoomMode === 'custom' || !pdfDoc) return undefined;
    const onResize = () => {
      const pct = computeFitZoom(zoomMode);
      setZoomPercent(pct);
      setZoomInput(String(pct));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [zoomMode, pdfDoc, computeFitZoom]);

  const handleZoomOut = () => {
    setZoomMode('custom');
    setZoomError('');
    const prev = [...ZOOM_STEPS].reverse().find((step) => step < zoomPercent);
    const next = prev ?? MIN_ZOOM;
    setZoomPercent(next);
    setZoomInput(String(next));
  };

  const handleZoomIn = () => {
    setZoomMode('custom');
    setZoomError('');
    const next = ZOOM_STEPS.find((step) => step > zoomPercent) ?? MAX_ZOOM;
    setZoomPercent(next);
    setZoomInput(String(next));
  };

  const commitZoomInput = () => {
    const cleaned = zoomInput.replace(/%/g, '').trim();
    if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) {
      setZoomError(`Enter a number between ${MIN_ZOOM} and ${MAX_ZOOM}`);
      setZoomInput(String(zoomPercent));
      setEditingZoom(false);
      return;
    }

    const parsed = Math.round(Number(cleaned));
    if (!Number.isFinite(parsed) || parsed < MIN_ZOOM || parsed > MAX_ZOOM) {
      setZoomError(`Zoom must be between ${MIN_ZOOM}% and ${MAX_ZOOM}%`);
      setZoomInput(String(zoomPercent));
      setEditingZoom(false);
      return;
    }

    setZoomError('');
    setZoomMode('custom');
    setZoomPercent(parsed);
    setZoomInput(String(parsed));
    setEditingZoom(false);
  };

  const cancelZoomEdit = () => {
    setZoomInput(String(zoomPercent));
    setZoomError('');
    setEditingZoom(false);
  };

  // Clear temporary zoom error message automatically
  useEffect(() => {
    if (!zoomError) return undefined;
    const t = setTimeout(() => setZoomError(''), 2800);
    return () => clearTimeout(t);
  }, [zoomError]);

  // Jump cleanly to page when using Prev / Next
  const goToPage = (targetPage) => {
    const clamped = Math.min(Math.max(targetPage, 1), numPages || 1);
    setCurrentPage(clamped);
    const el = pageRefs.current.get(clamped);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Update active page indicator while scrolling multi-page PDFs
  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container || numPages <= 1) return;

    const containerTop = container.getBoundingClientRect().top;
    const viewportMid = containerTop + container.clientHeight * 0.35;

    let closestPage = currentPage;
    let closestDist = Infinity;

    pageRefs.current.forEach((el, pNum) => {
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dist = Math.abs(rect.top - viewportMid);
      if (rect.top <= viewportMid && rect.bottom >= containerTop && dist < closestDist) {
        closestDist = dist;
        closestPage = pNum;
      }
    });

    if (closestPage !== currentPage) {
      setCurrentPage(closestPage);
    }
  };

  const pages = numPages > 0 ? Array.from({ length: numPages }, (_, i) => i + 1) : [];

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        height: '100%',
        width: '100%',
        bgcolor: '#E8EDF3',
      }}
    >
      {/* Compact Sticky Top Toolbar */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        flexWrap="wrap"
        rowGap={0.75}
        columnGap={1}
        sx={{
          px: { xs: 1, sm: 2 },
          py: 0.75,
          minHeight: 50,
          bgcolor: '#FFFFFF',
          borderBottom: '1px solid #E5E7EB',
          flexShrink: 0,
          zIndex: 2,
        }}
      >
        {/* Left: Close + File Name */}
        <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0, flex: { xs: '1 1 55%', md: '1 1 26%' } }}>
          <Tooltip title="Close viewer">
            <IconButton
              size="small"
              onClick={onClose}
              disabled={downloading}
              aria-label="close pdf viewer"
              sx={{ border: '1px solid #E5E7EB', borderRadius: 1.5 }}
            >
              <CloseIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, lineHeight: 1.2, color: '#101828' }} noWrap>
              {fileName}
            </Typography>
            <Stack direction="row" spacing={0.5} alignItems="center" sx={{ display: { xs: 'none', sm: 'flex' } }}>
              <VerifiedUserOutlinedIcon sx={{ fontSize: 12, color: '#059669' }} />
              <Typography variant="caption" sx={{ color: '#059669', fontSize: '0.67rem', fontWeight: 500 }}>
                Integrity Verified
              </Typography>
            </Stack>
          </Box>
        </Stack>

        {/* Center: Page nav + Editable Zoom + Fit/Reset */}
        <Stack
          direction="row"
          spacing={0.5}
          alignItems="center"
          justifyContent="center"
          flexWrap="wrap"
          sx={{ order: { xs: 3, md: 2 }, width: { xs: '100%', md: 'auto' } }}
        >
          {/* Page navigation */}
          <Stack direction="row" spacing={0.25} alignItems="center">
            <Tooltip title="Previous page">
              <span>
                <IconButton
                  size="small"
                  disabled={currentPage <= 1 || !pdfDoc}
                  onClick={() => goToPage(currentPage - 1)}
                  aria-label="previous page"
                >
                  <NavigateBeforeIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
            <Typography variant="caption" sx={{ fontWeight: 600, minWidth: 62, textAlign: 'center', color: '#1E293B' }}>
              {numPages > 0 ? `${currentPage} / ${numPages}` : '— / —'}
            </Typography>
            <Tooltip title="Next page">
              <span>
                <IconButton
                  size="small"
                  disabled={currentPage >= numPages || !pdfDoc}
                  onClick={() => goToPage(currentPage + 1)}
                  aria-label="next page"
                >
                  <NavigateNextIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 0.5 }} />

          {/* Editable Zoom Controls */}
          <Stack direction="row" spacing={0.25} alignItems="center">
            <Tooltip title="Zoom out">
              <span>
                <IconButton
                  size="small"
                  disabled={zoomPercent <= MIN_ZOOM || !pdfDoc}
                  onClick={handleZoomOut}
                  aria-label="zoom out"
                >
                  <ZoomOutIcon sx={{ fontSize: 17 }} />
                </IconButton>
              </span>
            </Tooltip>

            {editingZoom ? (
              <TextField
                size="small"
                autoFocus
                value={zoomInput}
                onChange={(e) => setZoomInput(e.target.value)}
                onBlur={commitZoomInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitZoomInput();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    cancelZoomEdit();
                  }
                }}
                onFocus={(e) => e.target.select()}
                inputProps={{
                  'aria-label': 'zoom percentage input',
                  inputMode: 'numeric',
                  style: {
                    textAlign: 'center',
                    padding: '3px 4px',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    width: 52,
                  },
                }}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 1,
                    bgcolor: '#FFFFFF',
                  },
                }}
              />
            ) : (
              <Tooltip title={zoomError || 'Click to enter zoom percentage (25%–400%)'} open={zoomError ? true : undefined}>
                <span>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={!pdfDoc}
                    onClick={() => {
                      setZoomInput(String(zoomPercent));
                      setZoomError('');
                      setEditingZoom(true);
                    }}
                    aria-label="edit zoom percentage"
                    sx={{
                      minWidth: 58,
                      px: 1,
                      py: 0.25,
                      minHeight: 26,
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      borderColor: zoomError ? 'error.main' : '#D1D5DB',
                      color: zoomError ? 'error.main' : '#101828',
                    }}
                  >
                    {zoomPercent}%
                  </Button>
                </span>
              </Tooltip>
            )}

            <Tooltip title="Zoom in">
              <span>
                <IconButton
                  size="small"
                  disabled={zoomPercent >= MAX_ZOOM || !pdfDoc}
                  onClick={handleZoomIn}
                  aria-label="zoom in"
                >
                  <ZoomInIcon sx={{ fontSize: 17 }} />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 0.5, display: { xs: 'none', sm: 'block' } }} />

          {/* Fit Width / Fit Page / Reset Zoom */}
          <Stack direction="row" spacing={0.25} alignItems="center">
            <Tooltip title="Fit to width">
              <span>
                <IconButton
                  size="small"
                  disabled={!pdfDoc}
                  onClick={handleFitWidth}
                  color={zoomMode === 'fit-width' ? 'primary' : 'default'}
                  aria-label="fit to width"
                >
                  <WidthNormalOutlinedIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Fit to page">
              <span>
                <IconButton
                  size="small"
                  disabled={!pdfDoc}
                  onClick={handleFitPage}
                  color={zoomMode === 'fit-page' ? 'primary' : 'default'}
                  aria-label="fit to page"
                >
                  <FitScreenOutlinedIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Reset zoom (100%)">
              <span>
                <IconButton
                  size="small"
                  disabled={!pdfDoc || (zoomPercent === DEFAULT_ZOOM && zoomMode === 'custom')}
                  onClick={handleResetZoom}
                  aria-label="reset zoom"
                >
                  <RestartAltIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        </Stack>

        {/* Right: Controlled Download Button */}
        <Box sx={{ order: { xs: 2, md: 3 }, flex: { xs: '0 0 auto', md: '1 1 26%' }, display: 'flex', justifyContent: 'flex-end' }}>
          {canDownload ? (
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
              disabled={downloading || !pdfDoc}
              onClick={onDownload}
            >
              {downloading ? 'Downloading...' : 'Download'}
            </Button>
          ) : (
            <Chip
              size="small"
              icon={<LockOutlinedIcon sx={{ fontSize: '12px !important' }} />}
              label="View Only"
              variant="outlined"
            />
          )}
        </Box>
      </Stack>

      {/* Main Scrollable Document Area */}
      <Box
        ref={scrollContainerRef}
        onScroll={handleScroll}
        onContextMenu={(e) => e.preventDefault()}
        sx={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          p: { xs: 1.25, sm: 2 },
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 2,
        }}
      >
        {docError ? (
          <Alert severity="error" sx={{ my: 4, maxWidth: 480 }}>
            {docError}
          </Alert>
        ) : loadingDoc || !pdfDoc ? (
          <Box
            sx={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1.25,
            }}
          >
            <CircularProgress size={28} />
            <Typography variant="caption" color="text.secondary">
              Rendering document...
            </Typography>
          </Box>
        ) : (
          pages.map((pageNumber) => (
            <PdfPageCanvas
              key={`${pageNumber}`}
              pdfDoc={pdfDoc}
              pageNumber={pageNumber}
              scale={scale}
              onRef={(el) => {
                if (el) {
                  pageRefs.current.set(pageNumber, el);
                } else {
                  pageRefs.current.delete(pageNumber);
                }
              }}
            />
          ))
        )}
      </Box>
    </Box>
  );
}

export default ControlledPdfViewer;
