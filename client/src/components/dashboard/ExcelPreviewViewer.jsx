import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Tabs,
  Tab,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import NavigateBeforeIcon from '@mui/icons-material/NavigateBefore';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import WidthNormalOutlinedIcon from '@mui/icons-material/WidthNormalOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import * as XLSX from 'xlsx';

const MIN_ZOOM = 25;
const MAX_ZOOM = 400;
const DEFAULT_ZOOM = 100;
const ZOOM_STEPS = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 350, 400];

const INITIAL_ROW_LIMIT = 300;
const ROW_LOAD_STEP = 300;
const MAX_COL_LIMIT = 60;
const DEFAULT_COL_WIDTH = 116;

function hasValidExcelSignature(bytes, fileName = '') {
  if (!bytes || bytes.length < 4) return false;
  const ext = fileName.toLowerCase().split('.').pop();
  const isZip =
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
      (bytes[2] === 0x05 && bytes[3] === 0x06) ||
      (bytes[2] === 0x07 && bytes[3] === 0x08));
  const isCfb =
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0 &&
    bytes[4] === 0xa1 &&
    bytes[5] === 0xb1 &&
    bytes[6] === 0x1a &&
    bytes[7] === 0xe1;
  const isLegacyBiff =
    bytes[0] === 0x09 &&
    (bytes[1] === 0x00 || bytes[1] === 0x02 || bytes[1] === 0x04 || bytes[1] === 0x08);

  if (ext === 'xlsx') return isZip;
  if (ext === 'xls') return isCfb || isLegacyBiff;
  return isZip || isCfb || isLegacyBiff;
}

function parseSheetData(workbook, sheetName, rowLimit) {
  const ws = workbook?.Sheets?.[sheetName];
  if (!ws || !ws['!ref']) {
    return {
      isEmpty: true,
      colLetters: [],
      colWidths: [],
      rows: [],
      totalRows: 0,
      totalCols: 0,
      truncatedRows: false,
      truncatedCols: false,
    };
  }

  const range = XLSX.utils.decode_range(ws['!ref']);
  const totalRows = Math.max(range.e.r + 1, 0);
  const totalCols = Math.max(range.e.c + 1, 0);

  const displayRows = Math.min(totalRows, rowLimit);
  const displayCols = Math.min(totalCols, MAX_COL_LIMIT);

  // Build merge lookup maps
  const mergeStartMap = new Map();
  const skipSet = new Set();
  if (Array.isArray(ws['!merges'])) {
    ws['!merges'].forEach((merge) => {
      if (merge.s.r >= displayRows || merge.s.c >= displayCols) return;
      const clampedEndR = Math.min(merge.e.r, displayRows - 1);
      const clampedEndC = Math.min(merge.e.c, displayCols - 1);
      const rowSpan = clampedEndR - merge.s.r + 1;
      const colSpan = clampedEndC - merge.s.c + 1;
      mergeStartMap.set(`${merge.s.r}:${merge.s.c}`, { rowSpan, colSpan });
      for (let r = merge.s.r; r <= clampedEndR; r += 1) {
        for (let c = merge.s.c; c <= clampedEndC; c += 1) {
          if (r === merge.s.r && c === merge.s.c) continue;
          skipSet.add(`${r}:${c}`);
        }
      }
    });
  }

  const colMeta = Array.isArray(ws['!cols']) ? ws['!cols'] : [];
  const colLetters = [];
  const colWidths = [];
  for (let c = 0; c < displayCols; c += 1) {
    colLetters.push(XLSX.utils.encode_col(c));
    const meta = colMeta[c];
    let widthPx = DEFAULT_COL_WIDTH;
    if (meta?.wpx && meta.wpx > 0) {
      widthPx = Math.min(Math.max(Math.round(meta.wpx), 56), 420);
    } else if (meta?.wch && meta.wch > 0) {
      widthPx = Math.min(Math.max(Math.round(meta.wch * 8.2 + 16), 56), 420);
    }
    colWidths.push(widthPx);
  }

  const rows = [];
  for (let r = 0; r < displayRows; r += 1) {
    const cells = [];
    for (let c = 0; c < displayCols; c += 1) {
      const key = `${r}:${c}`;
      if (skipSet.has(key)) continue;

      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      const mergeInfo = mergeStartMap.get(key) || null;

      let displayValue = '';
      if (cell) {
        if (cell.w !== undefined && cell.w !== null) {
          displayValue = String(cell.w);
        } else if (cell.v !== undefined && cell.v !== null) {
          displayValue = cell.v instanceof Date ? cell.v.toLocaleDateString() : String(cell.v);
        }
      }

      const style = cell?.s || {};
      const isBold = Boolean(style?.font?.bold);
      const isItalic = Boolean(style?.font?.italic);
      const horizAlign =
        style?.alignment?.horizontal ||
        (cell?.t === 'n' ? 'right' : cell?.t === 'b' ? 'center' : 'left');

      cells.push({
        c,
        addr,
        displayValue,
        formula: cell?.f ? `=${cell.f}` : '',
        isBold,
        isItalic,
        align: horizAlign,
        rowSpan: mergeInfo?.rowSpan || 1,
        colSpan: mergeInfo?.colSpan || 1,
        widthPx: colWidths[c],
      });
    }
    rows.push({ r, cells });
  }

  return {
    isEmpty: false,
    colLetters,
    colWidths,
    rows,
    totalRows,
    totalCols,
    truncatedRows: totalRows > displayRows,
    truncatedCols: totalCols > displayCols,
  };
}

function ExcelPreviewViewer({
  fileName = 'Workbook.xlsx',
  excelBytes,
  canDownload = false,
  downloading = false,
  onDownload,
  onClose,
}) {
  const scrollContainerRef = useRef(null);
  const tableRef = useRef(null);

  const [workbook, setWorkbook] = useState(null);
  const [sheetNames, setSheetNames] = useState([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [rowLimit, setRowLimit] = useState(INITIAL_ROW_LIMIT);

  const [parsing, setParsing] = useState(true);
  const [parseError, setParseError] = useState('');

  const [zoomPercent, setZoomPercent] = useState(DEFAULT_ZOOM);
  const [fitMode, setFitMode] = useState(false);
  const [editingZoom, setEditingZoom] = useState(false);
  const [zoomInput, setZoomInput] = useState(String(DEFAULT_ZOOM));
  const [zoomError, setZoomError] = useState('');

  // Parse workbook strictly from in-memory bytes
  useEffect(() => {
    if (!excelBytes || excelBytes.length === 0) return undefined;

    let cancelled = false;
    setParsing(true);
    setParseError('');
    setWorkbook(null);
    setSheetNames([]);
    setActiveSheetIdx(0);
    setRowLimit(INITIAL_ROW_LIMIT);
    setZoomPercent(DEFAULT_ZOOM);
    setZoomInput(String(DEFAULT_ZOOM));
    setFitMode(false);

    // Defer slightly so the loading spinner paints immediately for large workbooks
    const timer = setTimeout(() => {
      if (cancelled) return;
      try {
        const dataCopy = new Uint8Array(excelBytes.length);
        dataCopy.set(excelBytes);

        if (!hasValidExcelSignature(dataCopy, fileName)) {
          throw new Error('Invalid spreadsheet file signature.');
        }

        const wb = XLSX.read(dataCopy, {
          type: 'array',
          cellStyles: true,
          cellDates: true,
          cellNF: true,
          cellText: true,
          cellFormula: true,
        });

        if (!wb?.SheetNames || wb.SheetNames.length === 0) {
          throw new Error('This workbook contains no readable worksheets.');
        }

        if (!cancelled) {
          setWorkbook(wb);
          setSheetNames(wb.SheetNames);
          setActiveSheetIdx(0);
          setParsing(false);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Excel parse failed:', err);
          setParseError('Unable to read this spreadsheet. The file may be corrupted or unsupported.');
          setParsing(false);
        }
      }
    }, 10);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [excelBytes, fileName]);

  const activeSheetName = sheetNames[activeSheetIdx] || '';

  const sheetData = useMemo(() => {
    if (!workbook || !activeSheetName) return null;
    return parseSheetData(workbook, activeSheetName, rowLimit);
  }, [workbook, activeSheetName, rowLimit]);

  const totalTableWidth = useMemo(() => {
    if (!sheetData?.colWidths?.length) return 0;
    return 46 + sheetData.colWidths.reduce((sum, w) => sum + w, 0);
  }, [sheetData]);

  const computeFitWidthZoom = useCallback(() => {
    const container = scrollContainerRef.current;
    const width = totalTableWidth || tableRef.current?.offsetWidth || 0;
    if (!container || width <= 0) return DEFAULT_ZOOM;

    const availW = Math.max(container.clientWidth - 24, 160);
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((availW / width) * 100)));
  }, [totalTableWidth]);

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
    if (!fitMode || parsing || parseError) return undefined;
    const onResize = () => {
      const pct = computeFitWidthZoom();
      setZoomPercent(pct);
      setZoomInput(String(pct));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fitMode, parsing, parseError, computeFitWidthZoom]);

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
        bgcolor: '#F8FAFC',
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
        {/* Left: Close + Excel Icon + Filename */}
        <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0, flex: { xs: '1 1 55%', md: '1 1 28%' } }}>
          <Tooltip title="Close viewer">
            <IconButton
              size="small"
              onClick={onClose}
              disabled={downloading}
              aria-label="close spreadsheet viewer"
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
              bgcolor: '#ECFDF5',
              color: '#059669',
              display: { xs: 'none', sm: 'flex' },
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <TableChartOutlinedIcon sx={{ fontSize: 17 }} />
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

        {/* Center: Sheet navigation + Editable Zoom + Fit/Reset */}
        <Stack
          direction="row"
          spacing={0.5}
          alignItems="center"
          justifyContent="center"
          flexWrap="wrap"
          sx={{ order: { xs: 3, md: 2 }, width: { xs: '100%', md: 'auto' } }}
        >
          {sheetNames.length > 1 && (
            <>
              <Stack direction="row" spacing={0.25} alignItems="center">
                <Tooltip title="Previous sheet">
                  <span>
                    <IconButton
                      size="small"
                      disabled={activeSheetIdx <= 0}
                      onClick={() => {
                        setActiveSheetIdx((i) => Math.max(i - 1, 0));
                        setRowLimit(INITIAL_ROW_LIMIT);
                      }}
                      aria-label="previous worksheet"
                    >
                      <NavigateBeforeIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                  </span>
                </Tooltip>
                <Typography variant="caption" sx={{ fontWeight: 600, minWidth: 58, textAlign: 'center', color: '#1E293B' }}>
                  {activeSheetIdx + 1} / {sheetNames.length}
                </Typography>
                <Tooltip title="Next sheet">
                  <span>
                    <IconButton
                      size="small"
                      disabled={activeSheetIdx >= sheetNames.length - 1}
                      onClick={() => {
                        setActiveSheetIdx((i) => Math.min(i + 1, sheetNames.length - 1));
                        setRowLimit(INITIAL_ROW_LIMIT);
                      }}
                      aria-label="next worksheet"
                    >
                      <NavigateNextIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                  </span>
                </Tooltip>
              </Stack>
              <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 0.5 }} />
            </>
          )}

          {/* Zoom Controls */}
          <Tooltip title="Zoom out">
            <span>
              <IconButton
                size="small"
                disabled={zoomPercent <= MIN_ZOOM || parsing || Boolean(parseError)}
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
                  disabled={parsing || Boolean(parseError)}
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
                disabled={zoomPercent >= MAX_ZOOM || parsing || Boolean(parseError)}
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
                disabled={parsing || Boolean(parseError)}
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
                disabled={parsing || Boolean(parseError) || (zoomPercent === DEFAULT_ZOOM && !fitMode)}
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

      {/* Main Scrollable Spreadsheet Canvas */}
      <Box
        ref={scrollContainerRef}
        sx={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          bgcolor: '#FFFFFF',
          position: 'relative',
        }}
      >
        {parsing ? (
          <Box
            sx={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1.25,
            }}
          >
            <CircularProgress size={28} />
            <Typography variant="caption" color="text.secondary">
              Loading workbook...
            </Typography>
          </Box>
        ) : parseError ? (
          <Box sx={{ maxWidth: 460, mx: 'auto', my: 6, px: 2, textAlign: 'center' }}>
            <Alert severity="error" sx={{ mb: 2, textAlign: 'left' }}>
              {parseError}
            </Alert>
            {canDownload && (
              <Button
                variant="contained"
                size="small"
                startIcon={downloading ? <CircularProgress size={14} color="inherit" /> : <DownloadOutlinedIcon sx={{ fontSize: 16 }} />}
                onClick={onDownload}
                disabled={downloading}
              >
                {downloading ? 'Preparing...' : 'Download Workbook'}
              </Button>
            )}
          </Box>
        ) : sheetData?.isEmpty ? (
          <Box sx={{ py: 8, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              This worksheet (&ldquo;{activeSheetName}&rdquo;) is empty.
            </Typography>
          </Box>
        ) : (
          <Box sx={{ zoom: scale, display: 'inline-block', minWidth: '100%' }}>
            <Box
              component="table"
              ref={tableRef}
              sx={{
                borderCollapse: 'collapse',
                tableLayout: 'fixed',
                fontFamily: (t) => t.typography.fontFamily,
                fontSize: '0.8rem',
                color: '#1E293B',
                width: totalTableWidth > 0 ? totalTableWidth : '100%',
              }}
            >
              <colgroup>
                <col style={{ width: 46 }} />
                {sheetData.colWidths.map((w, idx) => (
                  <col key={idx} style={{ width: w }} />
                ))}
              </colgroup>
              <Box component="thead">
                <Box component="tr">
                  <Box
                    component="th"
                    sx={{
                      position: 'sticky',
                      top: 0,
                      left: 0,
                      zIndex: 4,
                      bgcolor: '#F1F5F9',
                      border: '1px solid #CBD5E1',
                      width: 46,
                      height: 28,
                    }}
                  />
                  {sheetData.colLetters.map((letter) => (
                    <Box
                      component="th"
                      key={letter}
                      sx={{
                        position: 'sticky',
                        top: 0,
                        zIndex: 3,
                        bgcolor: '#F1F5F9',
                        color: '#475569',
                        fontWeight: 600,
                        fontSize: '0.72rem',
                        textAlign: 'center',
                        border: '1px solid #CBD5E1',
                        py: 0.5,
                        userSelect: 'none',
                      }}
                    >
                      {letter}
                    </Box>
                  ))}
                </Box>
              </Box>
              <Box component="tbody">
                {sheetData.rows.map((row) => (
                  <Box component="tr" key={row.r}>
                    <Box
                      component="th"
                      sx={{
                        position: 'sticky',
                        left: 0,
                        zIndex: 2,
                        bgcolor: '#F8FAFC',
                        color: '#64748B',
                        fontWeight: 600,
                        fontSize: '0.7rem',
                        textAlign: 'center',
                        border: '1px solid #CBD5E1',
                        py: 0.4,
                        userSelect: 'none',
                      }}
                    >
                      {row.r + 1}
                    </Box>
                    {row.cells.map((cell) => (
                      <Box
                        component="td"
                        key={cell.addr}
                        rowSpan={cell.rowSpan}
                        colSpan={cell.colSpan}
                        title={cell.formula ? `${cell.displayValue}  (Formula: ${cell.formula})` : cell.displayValue}
                        sx={{
                          border: '1px solid #E2E8F0',
                          px: 1,
                          py: 0.45,
                          textAlign: cell.align,
                          fontWeight: cell.isBold ? 700 : 400,
                          fontStyle: cell.isItalic ? 'italic' : 'normal',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          verticalAlign: 'middle',
                          height: 26,
                          bgcolor: cell.formula ? 'rgba(5, 150, 105, 0.03)' : '#FFFFFF',
                        }}
                      >
                        {cell.displayValue}
                      </Box>
                    ))}
                  </Box>
                ))}
              </Box>
            </Box>

            {(sheetData.truncatedRows || sheetData.truncatedCols) && (
              <Stack
                direction="row"
                spacing={2}
                alignItems="center"
                justifyContent="flex-start"
                sx={{ px: 2, py: 1.25, bgcolor: '#F8FAFC', borderTop: '1px solid #E5E7EB' }}
              >
                <Typography variant="caption" color="text.secondary">
                  Showing {sheetData.rows.length} of {sheetData.totalRows} row(s)
                  {sheetData.truncatedCols ? ` and ${sheetData.colLetters.length} of ${sheetData.totalCols} column(s)` : ''}.
                </Typography>
                {sheetData.truncatedRows && (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setRowLimit((n) => n + ROW_LOAD_STEP)}
                  >
                    Load {Math.min(ROW_LOAD_STEP, sheetData.totalRows - sheetData.rows.length)} More Rows
                  </Button>
                )}
              </Stack>
            )}
          </Box>
        )}
      </Box>

      {/* Bottom Worksheet Tabs Bar */}
      {sheetNames.length > 0 && !parseError && (
        <Box
          sx={{
            borderTop: '1px solid #E5E7EB',
            bgcolor: '#F8FAFC',
            px: 1,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
          }}
        >
          <Tabs
            value={activeSheetIdx}
            onChange={(_e, nextIdx) => {
              setActiveSheetIdx(nextIdx);
              setRowLimit(INITIAL_ROW_LIMIT);
            }}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              minHeight: 36,
              '& .MuiTab-root': {
                minHeight: 36,
                py: 0.5,
                px: 1.75,
                fontSize: '0.78rem',
                fontWeight: 600,
              },
            }}
          >
            {sheetNames.map((name, idx) => (
              <Tab key={`${name}-${idx}`} label={name} />
            ))}
          </Tabs>

          {sheetData && !sheetData.isEmpty && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ pr: 1.5, whiteSpace: 'nowrap', display: { xs: 'none', sm: 'block' } }}
            >
              {sheetData.totalRows} rows × {sheetData.totalCols} cols
            </Typography>
          )}
        </Box>
      )}
    </Box>
  );
}

export default ExcelPreviewViewer;
