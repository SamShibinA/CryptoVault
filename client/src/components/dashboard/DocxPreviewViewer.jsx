import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Typography,
  Button,
  CircularProgress,
  Alert,
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import { renderAsync } from 'docx-preview';
import {
  VIEWER_DEFAULT_ZOOM,
  VIEWER_MAX_ZOOM,
  VIEWER_MIN_ZOOM,
} from './ViewerToolbar.jsx';

/**
 * Pure DOCX renderer displayed inside FileViewerDialog's shared content area.
 */
function DocxPreviewViewer({
  docxBytes,
  scrollContainerRef,
  zoomPercent = VIEWER_DEFAULT_ZOOM,
  zoomMode = 'custom',
  fitRequest = null,
  canDownload = false,
  downloading = false,
  onDownload,
  onZoomChange,
  onReadyChange,
}) {
  const bodyHostRef = useRef(null);
  const styleHostRef = useRef(null);

  const [rendering, setRendering] = useState(true);
  const [renderError, setRenderError] = useState('');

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
    onReadyChange?.(false);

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
          onReadyChange?.(true);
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
          onReadyChange?.(false);
        }
      });

    return () => {
      cancelled = true;
      bodyHost.innerHTML = '';
      styleHost.innerHTML = '';
    };
  }, [docxBytes, onReadyChange]);

  const computeFitWidthZoom = useCallback(() => {
    const container = scrollContainerRef?.current;
    const bodyHost = bodyHostRef.current;
    if (!container || !bodyHost) return VIEWER_DEFAULT_ZOOM;

    const firstSection = bodyHost.querySelector('section.cv-docx');
    const docWidth = firstSection ? firstSection.offsetWidth : bodyHost.scrollWidth;
    if (!docWidth || docWidth <= 0) return VIEWER_DEFAULT_ZOOM;

    const style = window.getComputedStyle(container);
    const padX =
      (parseFloat(style.paddingLeft) || 16) + (parseFloat(style.paddingRight) || 16) + 20;
    const availW = Math.max(container.clientWidth - padX, 160);
    return Math.min(VIEWER_MAX_ZOOM, Math.max(VIEWER_MIN_ZOOM, Math.round((availW / docWidth) * 100)));
  }, [scrollContainerRef]);

  useEffect(() => {
    if (fitRequest?.mode !== 'fit-width' || rendering || renderError) return;
    onZoomChange?.(computeFitWidthZoom());
  }, [fitRequest, rendering, renderError, computeFitWidthZoom, onZoomChange]);

  useEffect(() => {
    if (zoomMode !== 'fit-width' || rendering || renderError) return undefined;
    const container = scrollContainerRef?.current;
    const applyFit = () => {
      onZoomChange?.(computeFitWidthZoom());
    };

    if (container && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(applyFit);
      observer.observe(container);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', applyFit);
    return () => window.removeEventListener('resize', applyFit);
  }, [zoomMode, rendering, renderError, scrollContainerRef, computeFitWidthZoom, onZoomChange]);

  const scale = zoomPercent / 100;

  return (
    <Box
      sx={{
        position: 'relative',
        flex: '1 0 auto',
        width: '100%',
        minWidth: 'min-content',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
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
        <Box
          sx={{
            flex: 1,
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            py: 4,
          }}
        >
          <Alert severity="error" sx={{ mb: 2, maxWidth: 460, textAlign: 'left' }}>
            {renderError}
          </Alert>
          {canDownload && (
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
            width: 'fit-content',
            mx: 'auto',
            pb: 0.5,
          }}
        >
          <div ref={bodyHostRef} />
        </Box>
      )}
    </Box>
  );
}

export default DocxPreviewViewer;
