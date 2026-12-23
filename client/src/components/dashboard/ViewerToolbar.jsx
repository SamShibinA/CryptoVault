import React, { useEffect, useState } from 'react';
import {
  Box,
  Stack,
  IconButton,
  Typography,
  Button,
  Tooltip,
  TextField,
  Divider,
} from '@mui/material';
import NavigateBeforeIcon from '@mui/icons-material/NavigateBefore';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import WidthNormalOutlinedIcon from '@mui/icons-material/WidthNormalOutlined';
import FitScreenOutlinedIcon from '@mui/icons-material/FitScreenOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';

export const VIEWER_MIN_ZOOM = 25;
export const VIEWER_MAX_ZOOM = 400;
export const VIEWER_DEFAULT_ZOOM = 100;
export const VIEWER_ZOOM_STEPS = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 350, 400];
export const VIEWER_HEADER_HEIGHT = 56;
export const VIEWER_TOOLBAR_HEIGHT = 46;

/**
 * Shared fixed-height toolbar rendered inside FileViewerDialog for all file types.
 * Unsupported controls are hidden without altering toolbar or viewer dimensions.
 */
function ViewerToolbar({
  modeLabel = 'Preview',
  showNav = false,
  navLabel = '',
  navIndex = 0,
  navCount = 0,
  navDisabled = false,
  navPrevTitle = 'Previous',
  navNextTitle = 'Next',
  onNavPrev,
  onNavNext,
  showZoom = false,
  zoomDisabled = false,
  zoomPercent = VIEWER_DEFAULT_ZOOM,
  zoomMode = 'custom',
  showFitWidth = false,
  showFitPage = false,
  onZoomIn,
  onZoomOut,
  onZoomCommit,
  onFitWidth,
  onFitPage,
  onResetZoom,
  infoText = '',
}) {
  const [editingZoom, setEditingZoom] = useState(false);
  const [zoomInput, setZoomInput] = useState(String(zoomPercent));
  const [zoomError, setZoomError] = useState('');

  useEffect(() => {
    if (!editingZoom) {
      setZoomInput(String(zoomPercent));
    }
  }, [zoomPercent, editingZoom]);

  useEffect(() => {
    if (!showZoom || zoomDisabled) {
      setEditingZoom(false);
      setZoomError('');
    }
  }, [showZoom, zoomDisabled]);

  useEffect(() => {
    if (!zoomError) return undefined;
    const t = setTimeout(() => setZoomError(''), 2800);
    return () => clearTimeout(t);
  }, [zoomError]);

  const commitZoomInput = () => {
    const cleaned = zoomInput.replace(/%/g, '').trim();
    if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) {
      setZoomError(`Enter a number between ${VIEWER_MIN_ZOOM} and ${VIEWER_MAX_ZOOM}`);
      setZoomInput(String(zoomPercent));
      setEditingZoom(false);
      return;
    }

    const parsed = Math.round(Number(cleaned));
    if (!Number.isFinite(parsed) || parsed < VIEWER_MIN_ZOOM || parsed > VIEWER_MAX_ZOOM) {
      setZoomError(`Zoom must be between ${VIEWER_MIN_ZOOM}% and ${VIEWER_MAX_ZOOM}%`);
      setZoomInput(String(zoomPercent));
      setEditingZoom(false);
      return;
    }

    setZoomError('');
    setEditingZoom(false);
    setZoomInput(String(parsed));
    onZoomCommit?.(parsed);
  };

  const cancelZoomEdit = () => {
    setZoomInput(String(zoomPercent));
    setZoomError('');
    setEditingZoom(false);
  };

  const canReset =
    !zoomDisabled && (zoomPercent !== VIEWER_DEFAULT_ZOOM || zoomMode !== 'custom');

  return (
    <Box
      sx={{
        height: VIEWER_TOOLBAR_HEIGHT,
        minHeight: VIEWER_TOOLBAR_HEIGHT,
        maxHeight: VIEWER_TOOLBAR_HEIGHT,
        width: '100%',
        px: { xs: 1.25, sm: 2 },
        bgcolor: '#F8FAFC',
        borderBottom: '1px solid #E5E7EB',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1.5,
        flexShrink: 0,
        boxSizing: 'border-box',
        overflowX: 'auto',
        overflowY: 'hidden',
        scrollbarWidth: 'none',
        '&::-webkit-scrollbar': { display: 'none' },
      }}
    >
      {/* Left slot: page/sheet navigation or concise mode label */}
      <Stack
        direction="row"
        spacing={0.5}
        alignItems="center"
        sx={{
          flex: showNav ? { xs: '0 0 auto', sm: '1 1 0' } : '1 1 0',
          minWidth: showNav ? 'max-content' : 0,
          whiteSpace: 'nowrap',
        }}
      >
        {showNav ? (
          <Stack direction="row" spacing={0.25} alignItems="center" sx={{ flexShrink: 0 }}>
            <Tooltip title={navPrevTitle}>
              <span>
                <IconButton
                  size="small"
                  disabled={navDisabled || navIndex <= 1}
                  onClick={onNavPrev}
                  aria-label={navPrevTitle.toLowerCase()}
                >
                  <NavigateBeforeIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
            <Typography
              variant="caption"
              sx={{
                fontWeight: 600,
                minWidth: 58,
                textAlign: 'center',
                color: '#1E293B',
                userSelect: 'none',
              }}
            >
              {navLabel || (navCount > 0 ? `${navIndex} / ${navCount}` : '— / —')}
            </Typography>
            <Tooltip title={navNextTitle}>
              <span>
                <IconButton
                  size="small"
                  disabled={navDisabled || navCount <= 0 || navIndex >= navCount}
                  onClick={onNavNext}
                  aria-label={navNextTitle.toLowerCase()}
                >
                  <NavigateNextIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        ) : (
          <Typography
            variant="caption"
            sx={{ color: 'text.secondary', fontWeight: 500, userSelect: 'none' }}
            noWrap
          >
            {modeLabel}
          </Typography>
        )}
      </Stack>

      {/* Center slot: zoom controls (hidden cleanly when unsupported without shifting height) */}
      <Stack
        direction="row"
        spacing={0.5}
        alignItems="center"
        justifyContent="center"
        sx={{ flex: '0 0 auto', whiteSpace: 'nowrap' }}
      >
        {showZoom && (
          <>
            <Tooltip title="Zoom out">
              <span>
                <IconButton
                  size="small"
                  disabled={zoomDisabled || zoomPercent <= VIEWER_MIN_ZOOM}
                  onClick={onZoomOut}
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
              <Tooltip
                title={
                  zoomError || `Click to enter zoom percentage (${VIEWER_MIN_ZOOM}%–${VIEWER_MAX_ZOOM}%)`
                }
                open={zoomError ? true : undefined}
              >
                <span>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={zoomDisabled}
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
                      bgcolor: '#FFFFFF',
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
                  disabled={zoomDisabled || zoomPercent >= VIEWER_MAX_ZOOM}
                  onClick={onZoomIn}
                  aria-label="zoom in"
                >
                  <ZoomInIcon sx={{ fontSize: 17 }} />
                </IconButton>
              </span>
            </Tooltip>

            {(showFitWidth || showFitPage) && (
              <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} />
            )}

            {showFitWidth && (
              <Tooltip title="Fit to width">
                <span>
                  <IconButton
                    size="small"
                    disabled={zoomDisabled}
                    onClick={onFitWidth}
                    color={zoomMode === 'fit-width' ? 'primary' : 'default'}
                    aria-label="fit to width"
                  >
                    <WidthNormalOutlinedIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                </span>
              </Tooltip>
            )}

            {showFitPage && (
              <Tooltip title="Fit to page">
                <span>
                  <IconButton
                    size="small"
                    disabled={zoomDisabled}
                    onClick={onFitPage}
                    color={zoomMode === 'fit-page' ? 'primary' : 'default'}
                    aria-label="fit to page"
                  >
                    <FitScreenOutlinedIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                </span>
              </Tooltip>
            )}

            <Tooltip title={`Reset zoom (${VIEWER_DEFAULT_ZOOM}%)`}>
              <span>
                <IconButton
                  size="small"
                  disabled={!canReset}
                  onClick={onResetZoom}
                  aria-label="reset zoom"
                >
                  <RestartAltIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
          </>
        )}
      </Stack>

      {/* Right slot: optional metadata readout */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="flex-end"
        sx={{
          flex: '1 1 0',
          minWidth: 0,
          whiteSpace: 'nowrap',
          display: { xs: 'none', sm: 'flex' },
        }}
      >
        {infoText && (
          <Typography
            variant="caption"
            sx={{ color: 'text.secondary', fontWeight: 500, userSelect: 'none' }}
            noWrap
          >
            {infoText}
          </Typography>
        )}
      </Stack>
    </Box>
  );
}

export default ViewerToolbar;

