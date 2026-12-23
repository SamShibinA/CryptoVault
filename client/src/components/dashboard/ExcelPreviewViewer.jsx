import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Stack,
  Typography,
  Button,
  CircularProgress,
  Alert,
  Tabs,
  Tab,
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import * as XLSX from 'xlsx';
import {
  VIEWER_DEFAULT_ZOOM,
  VIEWER_MAX_ZOOM,
  VIEWER_MIN_ZOOM,
} from './ViewerToolbar.jsx';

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

/**
 * Framed SheetJS workbook preview filling FileViewerDialog's shared content area.
 * Keeps worksheet tabs pinned at the bottom while the grid scrolls independently.
 */
function ExcelPreviewViewer({
  fileName = 'Workbook.xlsx',
  excelBytes,
  zoomPercent = VIEWER_DEFAULT_ZOOM,
  zoomMode = 'custom',
  fitRequest = null,
  activeSheetIdx = 0,
  onActiveSheetChange,
  onSheetStateChange,
  onZoomChange,
  canDownload = false,
  downloading = false,
  onDownload,
}) {
  const gridScrollRef = useRef(null);
  const tableRef = useRef(null);

  const [workbook, setWorkbook] = useState(null);
  const [sheetNames, setSheetNames] = useState([]);
  const [rowLimit, setRowLimit] = useState(INITIAL_ROW_LIMIT);
  const [parsing, setParsing] = useState(true);
  const [parseError, setParseError] = useState('');

  // Parse workbook strictly from in-memory bytes
  useEffect(() => {
    if (!excelBytes || excelBytes.length === 0) return undefined;

    let cancelled = false;
    setParsing(true);
    setParseError('');
    setWorkbook(null);
    setSheetNames([]);
    setRowLimit(INITIAL_ROW_LIMIT);
    onActiveSheetChange?.(0);
    onSheetStateChange?.({ activeIndex: 0, count: 0, totalRows: 0, totalCols: 0, ready: false });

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
          setParsing(false);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Excel parse failed:', err);
          setParseError('Unable to read this spreadsheet. The file may be corrupted or unsupported.');
          setParsing(false);
          onSheetStateChange?.({
            activeIndex: 0,
            count: 0,
            totalRows: 0,
            totalCols: 0,
            ready: false,
          });
        }
      }
    }, 10);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [excelBytes, fileName, onActiveSheetChange, onSheetStateChange]);

  const safeSheetIdx = Math.min(Math.max(activeSheetIdx, 0), Math.max(sheetNames.length - 1, 0));
  const activeSheetName = sheetNames[safeSheetIdx] || '';

  useEffect(() => {
    setRowLimit(INITIAL_ROW_LIMIT);
  }, [safeSheetIdx]);

  const sheetData = useMemo(() => {
    if (!workbook || !activeSheetName) return null;
    return parseSheetData(workbook, activeSheetName, rowLimit);
  }, [workbook, activeSheetName, rowLimit]);

  // Publish sheet metadata back to the shared toolbar
  useEffect(() => {
    if (parsing || parseError || !sheetNames.length) return;
    onSheetStateChange?.({
      activeIndex: safeSheetIdx,
      count: sheetNames.length,
      totalRows: sheetData?.totalRows || 0,
      totalCols: sheetData?.totalCols || 0,
      ready: true,
    });
  }, [parsing, parseError, sheetNames.length, safeSheetIdx, sheetData, onSheetStateChange]);

  const totalTableWidth = useMemo(() => {
    if (!sheetData?.colWidths?.length) return 0;
    return 46 + sheetData.colWidths.reduce((sum, w) => sum + w, 0);
  }, [sheetData]);

  const computeFitWidthZoom = useCallback(() => {
    const container = gridScrollRef.current;
    const width = totalTableWidth || tableRef.current?.offsetWidth || 0;
    if (!container || width <= 0) return VIEWER_DEFAULT_ZOOM;

    const availW = Math.max(container.clientWidth - 16, 160);
    return Math.min(
      VIEWER_MAX_ZOOM,
      Math.max(VIEWER_MIN_ZOOM, Math.round((availW / width) * 100))
    );
  }, [totalTableWidth]);

  useEffect(() => {
    if (fitRequest?.mode !== 'fit-width' || parsing || parseError) return;
    onZoomChange?.(computeFitWidthZoom());
  }, [fitRequest, parsing, parseError, computeFitWidthZoom, onZoomChange]);

  useEffect(() => {
    if (zoomMode !== 'fit-width' || parsing || parseError) return undefined;
    const container = gridScrollRef.current;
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
  }, [zoomMode, parsing, parseError, computeFitWidthZoom, onZoomChange]);

  const scale = zoomPercent / 100;

  return (
    <Box
      sx={{
        width: '100%',
        height: '100%',
        minWidth: 0,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        bgcolor: '#FFFFFF',
        border: '1px solid #CBD5E1',
        borderRadius: 1.5,
        boxShadow: '0 2px 10px rgba(16, 24, 40, 0.06)',
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {/* Scrollable Spreadsheet Grid */}
      <Box
        ref={gridScrollRef}
        sx={{
          flex: 1,
          minWidth: 0,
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
          <Box
            sx={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              px: 2,
              textAlign: 'center',
            }}
          >
            <Alert severity="error" sx={{ mb: 2, maxWidth: 460, textAlign: 'left' }}>
              {parseError}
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
                {downloading ? 'Preparing...' : 'Download Workbook'}
              </Button>
            )}
          </Box>
        ) : sheetData?.isEmpty ? (
          <Box
            sx={{
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              px: 2,
            }}
          >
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
                        title={
                          cell.formula
                            ? `${cell.displayValue}  (Formula: ${cell.formula})`
                            : cell.displayValue
                        }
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
                  {sheetData.truncatedCols
                    ? ` and ${sheetData.colLetters.length} of ${sheetData.totalCols} column(s)`
                    : ''}
                  .
                </Typography>
                {sheetData.truncatedRows && (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setRowLimit((n) => n + ROW_LOAD_STEP)}
                  >
                    Load {Math.min(ROW_LOAD_STEP, sheetData.totalRows - sheetData.rows.length)} More
                    Rows
                  </Button>
                )}
              </Stack>
            )}
          </Box>
        )}
      </Box>

      {/* Pinned Bottom Worksheet Tabs Bar */}
      {sheetNames.length > 0 && !parseError && (
        <Box
          sx={{
            height: 38,
            minHeight: 38,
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
            value={safeSheetIdx}
            onChange={(_e, nextIdx) => {
              onActiveSheetChange?.(nextIdx);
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
