import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Typography,
  CircularProgress,
  Alert,
} from '@mui/material';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  VIEWER_DEFAULT_ZOOM,
  VIEWER_MAX_ZOOM,
  VIEWER_MIN_ZOOM,
} from './ViewerToolbar.jsx';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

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
        if (
          err?.name !== 'RenderingCancelledException' &&
          err?.name !== 'AbortException' &&
          !cancelled
        ) {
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
        width: 'fit-content',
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

/**
 * Pure PDF page stack rendered inside FileViewerDialog's shared content area.
 */
function ControlledPdfViewer({
  pdfBytes,
  scrollContainerRef,
  zoomPercent = VIEWER_DEFAULT_ZOOM,
  zoomMode = 'custom',
  fitRequest = null,
  navRequest = null,
  onZoomChange,
  onPageStateChange,
}) {
  const pageRefs = useRef(new Map());
  const basePageSizeRef = useRef(null);
  const currentPageRef = useRef(1);

  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [docError, setDocError] = useState('');
  const [loadingDoc, setLoadingDoc] = useState(true);

  const scale = zoomPercent / 100;

  // Load PDF strictly from an isolated in-memory byte copy.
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
    currentPageRef.current = 1;
    basePageSizeRef.current = null;
    pageRefs.current.clear();
    onPageStateChange?.({ current: 0, total: 0, ready: false });

    let loadingTask = null;

    try {
      loadingTask = pdfjsLib.getDocument({ data: dataCopy });
      loadingTask.promise
        .then(async (doc) => {
          if (cancelled) return;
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
          onPageStateChange?.({ current: 1, total: doc.numPages, ready: true });
        })
        .catch(() => {
          if (!cancelled) {
            setDocError('Unable to render this PDF document. It may be damaged or unsupported.');
            setLoadingDoc(false);
            onPageStateChange?.({ current: 0, total: 0, ready: false });
          }
        });
    } catch {
      if (!cancelled) {
        setDocError('Unable to initialize the PDF viewer.');
        setLoadingDoc(false);
        onPageStateChange?.({ current: 0, total: 0, ready: false });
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
  }, [pdfBytes, onPageStateChange]);

  const computeFitZoom = useCallback(
    (mode) => {
      const container = scrollContainerRef?.current;
      const base = basePageSizeRef.current;
      if (!container || !base || base.width <= 0 || base.height <= 0) {
        return VIEWER_DEFAULT_ZOOM;
      }

      const style = window.getComputedStyle(container);
      const padX =
        (parseFloat(style.paddingLeft) || 16) + (parseFloat(style.paddingRight) || 16) + 12;
      const padY =
        (parseFloat(style.paddingTop) || 16) + (parseFloat(style.paddingBottom) || 16) + 12;
      const availW = Math.max(container.clientWidth - padX, 120);
      const availH = Math.max(container.clientHeight - padY, 120);

      let nextScale = 1;
      if (mode === 'fit-width') {
        nextScale = availW / base.width;
      } else if (mode === 'fit-page') {
        nextScale = Math.min(availW / base.width, availH / base.height);
      }

      return Math.min(VIEWER_MAX_ZOOM, Math.max(VIEWER_MIN_ZOOM, Math.round(nextScale * 100)));
    },
    [scrollContainerRef]
  );

  // Trigger fit calculation when toolbar requests Fit to Width / Fit to Page
  useEffect(() => {
    if (!fitRequest?.mode || !pdfDoc) return;
    const pct = computeFitZoom(fitRequest.mode);
    onZoomChange?.(pct);
  }, [fitRequest, pdfDoc, computeFitZoom, onZoomChange]);

  // Keep fit zoom accurate when the shared content area resizes
  useEffect(() => {
    if (zoomMode === 'custom' || !pdfDoc) return undefined;
    const container = scrollContainerRef?.current;
    const applyFit = () => {
      const pct = computeFitZoom(zoomMode);
      onZoomChange?.(pct);
    };

    if (container && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(applyFit);
      observer.observe(container);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', applyFit);
    return () => window.removeEventListener('resize', applyFit);
  }, [zoomMode, pdfDoc, scrollContainerRef, computeFitZoom, onZoomChange]);

  // Respond to Prev / Next navigation requests from the shared toolbar
  useEffect(() => {
    if (!navRequest?.page || !numPages) return;
    const clamped = Math.min(Math.max(navRequest.page, 1), numPages);
    currentPageRef.current = clamped;
    onPageStateChange?.({ current: clamped, total: numPages, ready: true });
    const el = pageRefs.current.get(clamped);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [navRequest, numPages, onPageStateChange]);

  // Track active page while scrolling the shared content area
  useEffect(() => {
    const container = scrollContainerRef?.current;
    if (!container || !pdfDoc || numPages <= 1) return undefined;

    const handleScroll = () => {
      const containerTop = container.getBoundingClientRect().top;
      const viewportMid = containerTop + container.clientHeight * 0.35;

      let closestPage = currentPageRef.current;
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

      if (closestPage !== currentPageRef.current) {
        currentPageRef.current = closestPage;
        onPageStateChange?.({ current: closestPage, total: numPages, ready: true });
      }
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [scrollContainerRef, pdfDoc, numPages, onPageStateChange]);

  const pages = numPages > 0 ? Array.from({ length: numPages }, (_, i) => i + 1) : [];

  if (docError) {
    return (
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Alert severity="error" sx={{ maxWidth: 480 }}>
          {docError}
        </Alert>
      </Box>
    );
  }

  if (loadingDoc || !pdfDoc) {
    return (
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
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
    );
  }

  return (
    <Box
      onContextMenu={(e) => e.preventDefault()}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 2,
        width: '100%',
        minWidth: 'min-content',
        pb: 0.5,
      }}
    >
      {pages.map((pageNumber) => (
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
      ))}
    </Box>
  );
}

export default ControlledPdfViewer;
