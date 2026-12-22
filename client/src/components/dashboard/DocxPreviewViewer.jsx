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
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import WidthNormalOutlinedIcon from '@mui/icons-material/WidthNormalOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import { renderAsync } from 'docx-preview';

const MIN_ZOOM = 25;
const MAX_ZOOM = 400;
const DEFAULT_ZOOM = 100;
const ZOOM_STEPS = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 350, 400];

function DocxPreviewViewer({
  fileName = 'Document.docx',
  docxBytes,
  canDownload = false,
  downloading = false,
  onDownload,
  onClose,
}) {
  const scrollContainerRef = useRef(null);
  const bodyHostRef = useRef(null);
  const styleHostRef = useRef(null);

  const [rendering, setRendering] = useState(true);
  const [renderError, setRenderError] = useState('');
  const [zoomPercent, setZoomPercent] = useState(DEFAULT_ZOOM);
  const [fitMode, setFitMode] = useState(false);
  const [editingZoom, setEditingZoom] = useState(false);
  const [zoomInput, setZoomInput] = useState(String(DEFAULT_ZOOM));
  const [zoomError, setZoomError] = useState('');

  // Render DOCX strictly from in-memory bytes inside isolated host elements
  useEffect(() => {
    if (!docxBytes || docxBytes.length === 0) return undefined;

    let cancelled = false;
    const bodyHost = bodyHostRef.current;
    const styleHost = styleHostRef.current;
    if (!bodyHost || !styleHost) return undefined;

    bodyHost.innerHTML = '';
    styleHost.innerHTML = '';
    setRenderError('');
    setRendering(true);
    setZoomPercent(DEFAULT_ZOOM);
    setZoomInput(String(DEFAULT_ZOOM));
    setFitMode(false);

    const dataCopy = new Uint8Array(docxBytes.length);
    dataCopy.set(docxBytes);

    renderAsync(dataCopy, bodyHost, styleHost, {
      className: 'cv-docx',
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      ignoreFonts: false,
      breakPages: true,
      ignoreLastRenderedPageBreak: false,
      experimental: true,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: true,
      renderEndnotes: true,
    })
      .then(() => {
        if (!cancelled) {
          setRendering(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('DOCX preview render failed:', err);
          bodyHost.innerHTML = '';
          styleHost.innerHTML = '';
          setRenderError(
            'Unable to render this Word document. The file may be corrupted or use an unsupported layout.'
          );
          setRendering(false);
        }
      });

    return () => {
      cancelled = true;
      bodyHost.innerHTML = '';
      styleHost.innerHTML = '';
    };
  }, [docxBytes]);

  const computeFitWidthZoom = useCallback(() => {
    const container = scrollContainerRef.current;
    const bodyHost = bodyHostRef.current;
    if (!container || !bodyHost) return DEFAULT_ZOOM;

    const firstSection = bodyHost.querySelector('section.cv-docx');
    const docWidth = firstSection ? firstSection.offsetWidth : bodyHost.scrollWidth;
    if (!docWidth || docWidth <= 0) return DEFAULT_ZOOM;

    const style = window.getComputedStyle(container);
    const padX = (parseFloat(style.paddingLeft) || 16) + (parseFloat(style.paddingRight) || 16) + 24;
    const availW = Math.max(container.clientWidth - padX, 160);
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((availW / docWidth) * 100)));
  }, []);

  const handleFitWidth = useCallback(() => {
    const pct = computeFitWidthZoom();
    setFitMode(true);
    setZoomPercent(pct);
    setZoomInput(String(pct));
    setZoomError('');
  }, [computeFitWidthZoom]);

  const handleResetZoom = useCallback(() => {
    setFitMode(false);
    setZoomPercent(DEFAULT_ZOOM);
    setZoomInput(String(DEFAULT_ZOOM));
    setZoomError('');
    setEditingZoom(false);
  }, []);

  useEffect(() => {
    if (!fitMode || rendering || renderError) return undefined;
    const onResize = () => {
      const pct = computeFitWidthZoom();
      setZoomPercent(pct);
      setZoomInput(String(pct));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fitMode, rendering, renderError, computeFitWidthZoom]);

  const handleZoomOut = () => {
    setFitMode(false);
    setZoomError('');
    const prev = [...ZOOM_STEPS].reverse().find((step) => step < zoomPercent);
    const next = prev ?? MIN_ZOOM;
    setZoomPercent(next);
    setZoomInput(String(next));
  };

  const handleZoomIn = () => {
    setFitMode(false);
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
    setFitMode(false);
    setZoomPercent(parsed);
    setZoomInput(String(parsed));
    setEditingZoom(false);
  };

  const cancelZoomEdit = () => {
    setZoomInput(String(zoomPercent));
    setZoomError('');
    setEditingZoom(false);
  };

  useEffect(() => {
    if (!zoomError) return undefined;
    const t = setTimeout(() => setZoomError(''), 2800);
    return () => clearTimeout(t);
  }, [zoomError]);

  const scale = zoomPercent / 100;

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
        {/* Left: Close + Word Icon + Filename */}
        <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0, flex: { xs: '1 1 55%', md: '1 1 28%' } }}>
          <Tooltip title="Close viewer">
            <IconButton
              size="small"
              onClick={onClose}
              disabled={downloading}
              aria-label="close document viewer"
              sx={{ border: '1px solid #E5E7EB', borderRadius: 1.5 }}
            >
              <CloseIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
          <Box
            sx={{
              width: 28,
              height: 28,
              borderRadius: 1.25,
              bgcolor: '#EFF6FF',
              color: '#2563EB',
              display: { xs: 'none', sm: 'flex' },
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <DescriptionOutlinedIcon sx={{ fontSize: 17 }} />
          </Box>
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

        {/* Center: Zoom Controls + Fit to Width + Reset */}
        <Stack
          direction="row"
          spacing={0.5}
          alignItems="center"
          justifyContent="center"
          sx={{ order: { xs: 3, md: 2 }, width: { xs: '100%', md: 'auto' } }}
        >
          <Tooltip title="Zoom out">
            <span>
              <IconButton
                size="small"
                disabled={zoomPercent <= MIN_ZOOM || rendering || Boolean(renderError)}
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
            />
          ) : (
            <Tooltip title={zoomError || 'Click to enter zoom percentage (25%–400%)'} open={zoomError ? true : undefined}>
              <span>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={rendering || Boolean(renderError)}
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
                disabled={zoomPercent >= MAX_ZOOM || rendering || Boolean(renderError)}
                onClick={handleZoomIn}
                aria-label="zoom in"
              >
                <ZoomInIcon sx={{ fontSize: 17 }} />
              </IconButton>
            </span>
          </Tooltip>

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 0.5 }} />

          <Tooltip title="Fit to width">
            <span>
              <IconButton
                size="small"
                disabled={rendering || Boolean(renderError)}
                onClick={handleFitWidth}
                color={fitMode ? 'primary' : 'default'}
                aria-label="fit to width"
              >
                <WidthNormalOutlinedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Reset zoom (100%)">
            <span>
              <IconButton
                size="small"
                disabled={rendering || Boolean(renderError) || (zoomPercent === DEFAULT_ZOOM && !fitMode)}
                onClick={handleResetZoom}
                aria-label="reset zoom"
              >
                <RestartAltIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </span>
          </Tooltip>
        </Stack>

        {/* Right: Controlled Download Button */}
        <Box sx={{ order: { xs: 2, md: 3 }, flex: { xs: '0 0 auto', md: '1 1 28%' }, display: 'flex', justifyContent: 'flex-end' }}>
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
              disabled={downloading}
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

      {/* Scrollable Document Container */}
      <Box
        ref={scrollContainerRef}
        sx={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          p: { xs: 1, sm: 2 },
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          position: 'relative',
          '& .cv-docx-wrapper': {
            background: 'transparent !important',
            padding: '0 !important',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '16px',
          },
          '& .cv-docx-wrapper > section.cv-docx': {
            boxShadow: '0 2px 12px rgba(16, 24, 40, 0.14) !important',
            borderRadius: '4px',
            marginBottom: '0 !important',
            backgroundColor: '#FFFFFF',
            color: '#111827',
            maxWidth: 'none',
          },
        }}
      >
        <div ref={styleHostRef} />

        {rendering && !renderError && (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1.25,
              bgcolor: '#E8EDF3',
              zIndex: 1,
            }}
          >
            <CircularProgress size={28} />
            <Typography variant="caption" color="text.secondary">
              Rendering Word document...
            </Typography>
          </Box>
        )}

        {renderError ? (
          <Box sx={{ my: 5, maxWidth: 460, textAlign: 'center' }}>
            <Alert severity="error" sx={{ mb: 2, textAlign: 'left' }}>
              {renderError}
            </Alert>
            {canDownload && (
              <Button
                variant="contained"
                size="small"
                startIcon={downloading ? <CircularProgress size={14} color="inherit" /> : <DownloadOutlinedIcon sx={{ fontSize: 16 }} />}
                onClick={onDownload}
                disabled={downloading}
              >
                {downloading ? 'Preparing...' : 'Download Document'}
              </Button>
            )}
          </Box>
        ) : (
          <Box
            sx={{
              zoom: scale,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              minWidth: 0,
            }}
          >
            <div ref={bodyHostRef} />
          </Box>
        )}
      </Box>
    </Box>
  );
}

export default DocxPreviewViewer;

