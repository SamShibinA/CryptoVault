import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';

export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const XLS_MIME = 'application/vnd.ms-excel';

const MIN_ROWS = 60;
const MIN_COLS = 26;
const MAX_SAFE_ROWS = 2000;
const MAX_SAFE_COLS = 100;

const BORDER_STYLE_EXCEL_TO_FS = {
  thin: '1',
  hair: '2',
  dotted: '3',
  dashed: '4',
  dashDot: '5',
  dashDotDot: '6',
  medium: '8',
  mediumDashed: '10',
  mediumDashDot: '11',
  thick: '13',
  double: '14',
};

const BORDER_STYLE_FS_TO_EXCEL = {
  1: 'thin',
  2: 'hair',
  3: 'dotted',
  4: 'dashed',
  5: 'dashDot',
  6: 'dashDotDot',
  8: 'medium',
  10: 'mediumDashed',
  11: 'mediumDashDot',
  13: 'thick',
  14: 'double',
};

function hasZipSignature(bytes) {
  if (!bytes || bytes.length < 4) return false;
  return (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
      (bytes[2] === 0x05 && bytes[3] === 0x06) ||
      (bytes[2] === 0x07 && bytes[3] === 0x08))
  );
}

function hasCfbOrBiffSignature(bytes) {
  if (!bytes || bytes.length < 4) return false;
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
  const isBiff =
    bytes[0] === 0x09 &&
    (bytes[1] === 0x00 || bytes[1] === 0x02 || bytes[1] === 0x04 || bytes[1] === 0x08);
  return isCfb || isBiff;
}

function argbToHex(argb) {
  if (!argb || typeof argb !== 'string') return null;
  const cleaned = argb.trim().replace(/^#/, '');
  if (cleaned.length === 8) return `#${cleaned.slice(2).toUpperCase()}`;
  if (cleaned.length === 6) return `#${cleaned.toUpperCase()}`;
  return null;
}

function hexToArgb(hex) {
  if (!hex || typeof hex !== 'string') return null;
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [r, g, b] = cleaned;
    return `FF${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `FF${cleaned.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{8}$/.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  const rgbMatch = hex.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (rgbMatch) {
    const p = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
    return `FF${p(rgbMatch[1])}${p(rgbMatch[2])}${p(rgbMatch[3])}`.toUpperCase();
  }
  return null;
}

function sanitizeSheetName(raw, usedNames) {
  const base =
    String(raw || 'Sheet')
      .replace(/[\\/?*[\]:]/g, ' ')
      .trim()
      .slice(0, 31) || 'Sheet';
  let candidate = base;
  let suffix = 1;
  while (usedNames.has(candidate.toLowerCase())) {
    const tail = ` ${suffix}`;
    candidate = `${base.slice(0, 31 - tail.length)}${tail}`;
    suffix += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function makeSheetId(idx) {
  return `cv-sheet-${idx + 1}-${Math.random().toString(36).slice(2, 7)}`;
}

function dateToExcelSerial(dateObj) {
  return dateObj.getTime() / 86400000 + 25569;
}

function parseA1Range(rangeStr) {
  const [start, end] = String(rangeStr).split(':');
  const a = XLSX.utils.decode_cell(start);
  const b = end ? XLSX.utils.decode_cell(end) : a;
  return {
    r: Math.min(a.r, b.r),
    c: Math.min(a.c, b.c),
    rs: Math.abs(b.r - a.r) + 1,
    cs: Math.abs(b.c - a.c) + 1,
  };
}

async function detectXlsxWarnings(arrayBuffer) {
  const warnings = [];
  try {
    const zip = await JSZip.loadAsync(arrayBuffer);
    const names = Object.keys(zip.files);
    if (names.some((n) => /vbaProject\.bin$/i.test(n))) {
      warnings.push('Macros (VBA) were detected and cannot be preserved when editing online.');
    }
    if (names.some((n) => /^xl\/pivotTables\//i.test(n))) {
      warnings.push('Pivot tables were detected and may be simplified when saved.');
    }
    if (names.some((n) => /^xl\/charts\//i.test(n))) {
      warnings.push('Charts were detected and are not editable in this spreadsheet view.');
    }
    if (names.some((n) => /^xl\/externalLinks\//i.test(n))) {
      warnings.push('External workbook connections are not supported in online editing.');
    }
  } catch {
    // Non-fatal
  }
  return warnings;
}

function mapExcelBorderSide(side) {
  if (!side || !side.style) return undefined;
  return {
    style: BORDER_STYLE_EXCEL_TO_FS[side.style] || '1',
    color: argbToHex(side.color?.argb) || '#000000',
  };
}

function mapFsBorderSide(side) {
  if (!side || !side.style) return undefined;
  return {
    style: BORDER_STYLE_FS_TO_EXCEL[String(side.style)] || 'thin',
    color: { argb: hexToArgb(side.color) || 'FF000000' },
  };
}

function convertExcelCellValue(excelCell) {
  const val = excelCell.value;
  if (val === null || val === undefined) {
    return { v: undefined, f: undefined, m: undefined, ct: undefined };
  }

  // Formula object
  if (typeof val === 'object' && !(val instanceof Date)) {
    if ('formula' in val || 'sharedFormula' in val) {
      const rawFormula = val.formula || '';
      const f = rawFormula ? (rawFormula.startsWith('=') ? rawFormula : `=${rawFormula}`) : undefined;
      let res = val.result;
      if (res && typeof res === 'object') {
        if ('error' in res) res = res.error;
        else if (res instanceof Date) res = dateToExcelSerial(res);
      }
      const m = res !== undefined && res !== null ? String(res) : '';
      return {
        v: res,
        f,
        m,
        ct: excelCell.numFmt ? { fa: excelCell.numFmt, t: typeof res === 'number' ? 'n' : 'g' } : undefined,
      };
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      const txt = val.richText.map((part) => part.text || '').join('');
      return { v: txt, m: txt, ct: { fa: '@', t: 's' } };
    }
    if ('hyperlink' in val) {
      const txt = String(val.text ?? val.hyperlink ?? '');
      return { v: txt, m: txt };
    }
    if ('error' in val) {
      return { v: String(val.error), m: String(val.error), ct: { fa: '@', t: 'e' } };
    }
  }

  if (val instanceof Date) {
    const serial = dateToExcelSerial(val);
    return {
      v: serial,
      m: excelCell.text || val.toLocaleDateString(),
      ct: { fa: excelCell.numFmt || 'yyyy-mm-dd', t: 'd' },
    };
  }

  if (typeof val === 'boolean') {
    return { v: val, m: val ? 'TRUE' : 'FALSE', ct: { fa: 'General', t: 'b' } };
  }

  if (typeof val === 'number') {
    return {
      v: val,
      m: excelCell.text || String(val),
      ct: { fa: excelCell.numFmt || 'General', t: 'n' },
    };
  }

  const str = String(val);
  return {
    v: str,
    m: str,
    ct: excelCell.numFmt ? { fa: excelCell.numFmt, t: 'g' } : undefined,
  };
}

/**
 * Converts a decrypted .xlsx or .xls byte buffer into FortuneSheet Sheet[] objects.
 */
export async function importExcelToFortuneSheets(rawBytes, fileName = 'workbook.xlsx') {
  const bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
  const ext = String(fileName || '').toLowerCase().split('.').pop();
  const isLegacyXls = ext === 'xls';

  if (isLegacyXls) {
    if (!hasCfbOrBiffSignature(bytes)) {
      throw new Error('This file does not appear to be a valid legacy .XLS workbook.');
    }

    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const wb = XLSX.read(copy, {
      type: 'array',
      cellFormula: true,
      cellNF: true,
      cellDates: true,
      cellStyles: true,
      cellText: true,
    });

    if (!wb?.SheetNames?.length) {
      throw new Error('This workbook contains no readable worksheets.');
    }

    const sheets = wb.SheetNames.map((name, idx) => {
      const ws = wb.Sheets[name] || {};
      const range = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : { e: { r: 0, c: 0 } };
      const maxR = Math.min(Math.max((range.e.r || 0) + 15, MIN_ROWS), MAX_SAFE_ROWS);
      const maxC = Math.min(Math.max((range.e.c || 0) + 6, MIN_COLS), MAX_SAFE_COLS);

      const celldata = [];
      const merge = {};
      const columnlen = {};

      if (Array.isArray(ws['!cols'])) {
        ws['!cols'].forEach((col, c) => {
          if (col?.wpx > 0) columnlen[c] = Math.min(Math.max(Math.round(col.wpx), 44), 480);
          else if (col?.wch > 0) columnlen[c] = Math.min(Math.max(Math.round(col.wch * 7.8 + 10), 44), 480);
        });
      }

      if (Array.isArray(ws['!merges'])) {
        ws['!merges'].forEach((m) => {
          const rs = m.e.r - m.s.r + 1;
          const cs = m.e.c - m.s.c + 1;
          merge[`${m.s.r}_${m.s.c}`] = { r: m.s.r, c: m.s.c, rs, cs };
        });
      }

      Object.keys(ws).forEach((key) => {
        if (key.startsWith('!')) return;
        const pos = XLSX.utils.decode_cell(key);
        if (pos.r >= MAX_SAFE_ROWS || pos.c >= MAX_SAFE_COLS) return;
        const cell = ws[key];
        if (!cell) return;

        const fsCell = {
          v: cell.v instanceof Date ? dateToExcelSerial(cell.v) : cell.v,
          m: cell.w !== undefined ? String(cell.w) : cell.v !== undefined ? String(cell.v) : '',
        };
        if (cell.f) fsCell.f = cell.f.startsWith('=') ? cell.f : `=${cell.f}`;
        if (cell.z) fsCell.ct = { fa: cell.z, t: cell.t === 'n' ? 'n' : cell.t === 'd' ? 'd' : 'g' };
        if (merge[`${pos.r}_${pos.c}`]) {
          fsCell.mc = merge[`${pos.r}_${pos.c}`];
        }
        celldata.push({ r: pos.r, c: pos.c, v: fsCell });
      });

      return {
        id: makeSheetId(idx),
        name,
        order: idx,
        status: idx === 0 ? 1 : 0,
        row: maxR,
        column: maxC,
        celldata,
        config: {
          merge,
          columnlen,
          rowlen: {},
          borderInfo: [],
        },
      };
    });

    return {
      sheets,
      warnings: [
        'Legacy .XLS format has limited styling, chart, and macro preservation during online editing. For full formatting fidelity, consider saving as .XLSX and using Upload & Replace.',
      ],
    };
  }

  // Modern .xlsx import via ExcelJS
  if (!hasZipSignature(bytes)) {
    throw new Error('This file does not appear to be a valid .XLSX workbook.');
  }

  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);

  const warnings = await detectXlsxWarnings(copy.buffer);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(copy.buffer);

  if (!workbook.worksheets || workbook.worksheets.length === 0) {
    throw new Error('This workbook contains no readable worksheets.');
  }

  const sheets = workbook.worksheets.map((ws, idx) => {
    const actualRows = ws.rowCount || 0;
    const actualCols = ws.columnCount || 0;
    const rowCount = Math.min(Math.max(actualRows + 15, MIN_ROWS), MAX_SAFE_ROWS);
    const colCount = Math.min(Math.max(actualCols + 6, MIN_COLS), MAX_SAFE_COLS);

    if (actualRows > MAX_SAFE_ROWS || actualCols > MAX_SAFE_COLS) {
      warnings.push(
        `Worksheet "${ws.name}" exceeds ${MAX_SAFE_ROWS} rows or ${MAX_SAFE_COLS} columns; extra cells were capped for browser performance.`
      );
    }

    const columnlen = {};
    const customWidth = {};
    if (Array.isArray(ws.columns)) {
      ws.columns.forEach((col, cIdx) => {
        if (col && typeof col.width === 'number' && col.width > 0 && cIdx < MAX_SAFE_COLS) {
          columnlen[cIdx] = Math.min(Math.max(Math.round(col.width * 7.5 + 8), 44), 480);
          customWidth[cIdx] = 1;
        }
      });
    }

    const rowlen = {};
    const customHeight = {};
    const merge = {};
    const mergeMasterMap = new Map();
    const mergeSlaveMap = new Map();

    const rawMerges = ws.model?.merges || [];
    rawMerges.forEach((rangeStr) => {
      const m = parseA1Range(rangeStr);
      if (m.r >= MAX_SAFE_ROWS || m.c >= MAX_SAFE_COLS) return;
      merge[`${m.r}_${m.c}`] = m;
      mergeMasterMap.set(`${m.r}:${m.c}`, m);
      for (let rr = m.r; rr < m.r + m.rs; rr += 1) {
        for (let cc = m.c; cc < m.c + m.cs; cc += 1) {
          if (rr === m.r && cc === m.c) continue;
          mergeSlaveMap.set(`${rr}:${cc}`, { r: m.r, c: m.c });
        }
      }
    });

    const celldata = [];
    const borderInfo = [];

    ws.eachRow({ includeEmpty: false }, (excelRow, rNum) => {
      const r = rNum - 1;
      if (r >= MAX_SAFE_ROWS) return;

      if (typeof excelRow.height === 'number' && excelRow.height > 0) {
        rowlen[r] = Math.min(Math.max(Math.round(excelRow.height * 1.333), 18), 320);
        customHeight[r] = 1;
      }

      excelRow.eachCell({ includeEmpty: false }, (excelCell, cNum) => {
        const c = cNum - 1;
        if (c >= MAX_SAFE_COLS) return;
        // Skip merged slave cells (FortuneSheet stores master metadata only)
        const slaveMaster = mergeSlaveMap.get(`${r}:${c}`);
        if (slaveMaster) {
          celldata.push({ r, c, v: { mc: slaveMaster } });
          return;
        }

        const converted = convertExcelCellValue(excelCell);
        const fsCell = {};
        if (converted.v !== undefined) fsCell.v = converted.v;
        if (converted.f) fsCell.f = converted.f;
        if (converted.m !== undefined) fsCell.m = converted.m;
        if (converted.ct) fsCell.ct = converted.ct;

        const font = excelCell.font;
        if (font) {
          if (font.bold) fsCell.bl = 1;
          if (font.italic) fsCell.it = 1;
          if (font.underline) fsCell.un = 1;
          if (font.strike) fsCell.cl = 1;
          if (font.name) fsCell.ff = font.name;
          if (typeof font.size === 'number') fsCell.fs = Math.round(font.size);
          const fc = argbToHex(font.color?.argb);
          if (fc) fsCell.fc = fc;
        }

        const fill = excelCell.fill;
        if (fill && fill.type === 'pattern' && fill.pattern === 'solid') {
          const bg = argbToHex(fill.fgColor?.argb);
          if (bg && bg !== '#FFFFFF') fsCell.bg = bg;
        }

        const alignment = excelCell.alignment;
        if (alignment) {
          if (alignment.horizontal === 'center') fsCell.ht = 0;
          else if (alignment.horizontal === 'left') fsCell.ht = 1;
          else if (alignment.horizontal === 'right') fsCell.ht = 2;

          if (alignment.vertical === 'middle' || alignment.vertical === 'center') fsCell.vt = 0;
          else if (alignment.vertical === 'top') fsCell.vt = 1;
          else if (alignment.vertical === 'bottom') fsCell.vt = 2;

          if (alignment.wrapText) fsCell.tb = 2;
        }

        const masterMerge = mergeMasterMap.get(`${r}:${c}`);
        if (masterMerge) fsCell.mc = masterMerge;

        const border = excelCell.border;
        if (border && (border.left?.style || border.right?.style || border.top?.style || border.bottom?.style)) {
          borderInfo.push({
            rangeType: 'cell',
            value: {
              row_index: r,
              col_index: c,
              l: mapExcelBorderSide(border.left),
              r: mapExcelBorderSide(border.right),
              t: mapExcelBorderSide(border.top),
              b: mapExcelBorderSide(border.bottom),
            },
          });
        }

        if (Object.keys(fsCell).length > 0) {
          celldata.push({ r, c, v: fsCell });
        }
      });
    });

    const view = Array.isArray(ws.views) ? ws.views[0] : null;
    let frozen;
    if (view?.state === 'frozen' && (view.xSplit || view.ySplit)) {
      const hasRow = (view.ySplit || 0) > 0;
      const hasCol = (view.xSplit || 0) > 0;
      frozen = {
        type: hasRow && hasCol ? 'rangeBoth' : hasRow ? 'rangeRow' : 'rangeColumn',
        range: {
          row_focus: Math.max((view.ySplit || 1) - 1, 0),
          column_focus: Math.max((view.xSplit || 1) - 1, 0),
        },
      };
    }

    return {
      id: makeSheetId(idx),
      name: ws.name,
      order: idx,
      status: idx === 0 ? 1 : 0,
      row: rowCount,
      column: colCount,
      celldata,
      config: {
        merge,
        rowlen,
        columnlen,
        customHeight,
        customWidth,
        borderInfo,
      },
      ...(frozen ? { frozen } : {}),
    };
  });

  return { sheets, warnings: [...new Set(warnings)] };
}

function getSheetCellEntries(sheet) {
  const entries = [];
  if (Array.isArray(sheet.data) && sheet.data.length > 0) {
    for (let r = 0; r < sheet.data.length; r += 1) {
      const row = sheet.data[r];
      if (!Array.isArray(row)) continue;
      for (let c = 0; c < row.length; c += 1) {
        const cell = row[c];
        if (cell !== null && cell !== undefined && typeof cell === 'object') {
          entries.push({ r, c, v: cell });
        }
      }
    }
    return entries;
  }
  if (Array.isArray(sheet.celldata)) {
    return sheet.celldata.filter((item) => item && item.v);
  }
  return entries;
}

function applyFsBorderInfoToWorksheet(ws, borderInfoList = []) {
  borderInfoList.forEach((info) => {
    if (!info) return;
    if (info.rangeType === 'cell' && info.value) {
      const { row_index: r, col_index: c, l, r: ri, t, b } = info.value;
      if (typeof r !== 'number' || typeof c !== 'number') return;
      const cell = ws.getCell(r + 1, c + 1);
      const nextBorder = { ...(cell.border || {}) };
      if (l) nextBorder.left = mapFsBorderSide(l);
      if (ri) nextBorder.right = mapFsBorderSide(ri);
      if (t) nextBorder.top = mapFsBorderSide(t);
      if (b) nextBorder.bottom = mapFsBorderSide(b);
      cell.border = nextBorder;
      return;
    }

    if (info.rangeType === 'range' && Array.isArray(info.range)) {
      const side = {
        style: BORDER_STYLE_FS_TO_EXCEL[String(info.style || '1')] || 'thin',
        color: { argb: hexToArgb(info.color) || 'FF000000' },
      };
      const bType = info.borderType || 'border-all';

      info.range.forEach((rg) => {
        const rStart = rg.row[0];
        const rEnd = rg.row[1];
        const cStart = rg.column[0];
        const cEnd = rg.column[1];

        for (let r = rStart; r <= rEnd; r += 1) {
          for (let c = cStart; c <= cEnd; c += 1) {
            const cell = ws.getCell(r + 1, c + 1);
            const next = { ...(cell.border || {}) };

            if (bType === 'border-none') {
              cell.border = {};
              continue;
            }
            if (bType === 'border-all') {
              next.top = side;
              next.bottom = side;
              next.left = side;
              next.right = side;
            } else if (bType === 'border-outside') {
              if (r === rStart) next.top = side;
              if (r === rEnd) next.bottom = side;
              if (c === cStart) next.left = side;
              if (c === cEnd) next.right = side;
            } else if (bType === 'border-inside') {
              if (r > rStart) next.top = side;
              if (r < rEnd) next.bottom = side;
              if (c > cStart) next.left = side;
              if (c < cEnd) next.right = side;
            } else if (bType === 'border-top' && r === rStart) next.top = side;
            else if (bType === 'border-bottom' && r === rEnd) next.bottom = side;
            else if (bType === 'border-left' && c === cStart) next.left = side;
            else if (bType === 'border-right' && c === cEnd) next.right = side;
            else if (bType === 'border-horizontal' && r < rEnd) next.bottom = side;
            else if (bType === 'border-vertical' && c < cEnd) next.right = side;

            cell.border = next;
          }
        }
      });
    }
  });
}

/**
 * Exports FortuneSheet Sheet[] into a standards-compliant .xlsx or legacy .xls Blob.
 */
export async function exportFortuneSheetsToExcelBlob(sheets = [], fileName = 'workbook.xlsx') {
  const ext = String(fileName || '').toLowerCase().split('.').pop();
  const isLegacyXls = ext === 'xls';
  const sortedSheets = [...sheets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const usedNames = new Set();

  if (isLegacyXls) {
    const wb = XLSX.utils.book_new();
    sortedSheets.forEach((sheet, idx) => {
      const sheetName = sanitizeSheetName(sheet.name || `Sheet${idx + 1}`, usedNames);
      const ws = {};
      let maxR = -1;
      let maxC = -1;
      const entries = getSheetCellEntries(sheet);

      entries.forEach(({ r, c, v: cell }) => {
        if (cell.mc && cell.mc.rs === undefined && cell.mc.cs === undefined) return;
        const addr = XLSX.utils.encode_cell({ r, c });
        const hasFormula = typeof cell.f === 'string' && cell.f.trim();
        if (cell.v === undefined && !hasFormula) return;

        const out = {};
        if (hasFormula) {
          out.f = cell.f.trim().replace(/^=/, '');
          if (cell.v !== undefined) out.v = cell.v;
          out.t = typeof cell.v === 'number' ? 'n' : typeof cell.v === 'boolean' ? 'b' : 's';
        } else if (typeof cell.v === 'number') {
          out.v = cell.v;
          out.t = 'n';
        } else if (typeof cell.v === 'boolean') {
          out.v = cell.v;
          out.t = 'b';
        } else {
          out.v = String(cell.v ?? '');
          out.t = 's';
        }
        if (cell.ct?.fa) out.z = cell.ct.fa;
        ws[addr] = out;
        if (r > maxR) maxR = r;
        if (c > maxC) maxC = c;
      });

      if (maxR >= 0 && maxC >= 0) {
        ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
      }
      const merges = sheet.config?.merge ? Object.values(sheet.config.merge) : [];
      if (merges.length > 0) {
        ws['!merges'] = merges.map((m) => ({
          s: { r: m.r, c: m.c },
          e: { r: m.r + m.rs - 1, c: m.c + m.cs - 1 },
        }));
      }
      if (sheet.config?.columnlen) {
        const cols = [];
        Object.entries(sheet.config.columnlen).forEach(([cStr, px]) => {
          cols[Number(cStr)] = { wpx: Number(px) };
        });
        ws['!cols'] = cols;
      }

      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    });

    const outArray = XLSX.write(wb, { type: 'array', bookType: 'biff8' });
    return new Blob([outArray], { type: XLS_MIME });
  }

  // Modern OOXML .xlsx export via ExcelJS (preserves formulas, styles, colors, borders, widths, heights, merges)
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CryptoVault';
  workbook.modified = new Date();

  sortedSheets.forEach((sheet, idx) => {
    const sheetName = sanitizeSheetName(sheet.name || `Sheet${idx + 1}`, usedNames);
    const ws = workbook.addWorksheet(sheetName);

    if (sheet.frozen?.range) {
      const fType = sheet.frozen.type || '';
      ws.views = [
        {
          state: 'frozen',
          xSplit: fType.includes('Column') || fType.includes('Both') ? (sheet.frozen.range.column_focus || 0) + 1 : 0,
          ySplit: fType.includes('Row') || fType.includes('Both') ? (sheet.frozen.range.row_focus || 0) + 1 : 0,
        },
      ];
    }

    if (sheet.config?.columnlen) {
      Object.entries(sheet.config.columnlen).forEach(([cStr, px]) => {
        const colIdx = Number(cStr) + 1;
        if (colIdx >= 1 && Number(px) > 0) {
          ws.getColumn(colIdx).width = Math.max(4, Number(((Number(px) - 8) / 7.5).toFixed(2)));
        }
      });
    }

    if (sheet.config?.rowlen) {
      Object.entries(sheet.config.rowlen).forEach(([rStr, px]) => {
        const rowIdx = Number(rStr) + 1;
        if (rowIdx >= 1 && Number(px) > 0) {
          ws.getRow(rowIdx).height = Math.max(12, Number((Number(px) / 1.333).toFixed(2)));
        }
      });
    }

    const entries = getSheetCellEntries(sheet);
    entries.forEach(({ r, c, v: cell }) => {
      // Skip non-master merged cells
      if (cell.mc && cell.mc.rs === undefined && cell.mc.cs === undefined) return;

      const hasFormula = typeof cell.f === 'string' && cell.f.trim();
      const hasValue = cell.v !== undefined && cell.v !== null && cell.v !== '';
      const hasStyle =
        cell.bl || cell.it || cell.un || cell.cl || cell.fc || cell.bg || cell.fs || cell.ff || cell.ht !== undefined || cell.vt !== undefined || cell.ct?.fa;

      if (!hasFormula && !hasValue && !hasStyle) return;

      const excelCell = ws.getCell(r + 1, c + 1);

      if (hasFormula) {
        const formulaStr = cell.f.trim().replace(/^=/, '');
        excelCell.value =
          cell.v !== undefined && cell.v !== null
            ? { formula: formulaStr, result: cell.v }
            : { formula: formulaStr };
      } else if (cell.ct?.t === 'd' && typeof cell.v === 'number') {
        excelCell.value = new Date(Math.round((cell.v - 25569) * 86400000));
      } else if (hasValue) {
        excelCell.value = cell.v;
      }

      if (cell.ct?.fa && cell.ct.fa !== 'General') {
        excelCell.numFmt = cell.ct.fa;
      }

      const font = {};
      if (cell.bl) font.bold = true;
      if (cell.it) font.italic = true;
      if (cell.un) font.underline = true;
      if (cell.cl) font.strike = true;
      if (cell.ff) font.name = String(cell.ff);
      if (cell.fs) font.size = Number(cell.fs);
      const fcArgb = hexToArgb(cell.fc);
      if (fcArgb) font.color = { argb: fcArgb };
      if (Object.keys(font).length > 0) excelCell.font = font;

      const bgArgb = hexToArgb(cell.bg);
      if (bgArgb && bgArgb !== 'FFFFFFFF') {
        excelCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: bgArgb },
        };
      }

      const alignment = {};
      if (cell.ht === 0) alignment.horizontal = 'center';
      else if (cell.ht === 1) alignment.horizontal = 'left';
      else if (cell.ht === 2) alignment.horizontal = 'right';
      if (cell.vt === 0) alignment.vertical = 'middle';
      else if (cell.vt === 1) alignment.vertical = 'top';
      else if (cell.vt === 2) alignment.vertical = 'bottom';
      if (String(cell.tb) === '2') alignment.wrapText = true;
      if (Object.keys(alignment).length > 0) excelCell.alignment = alignment;
    });

    if (sheet.config?.merge) {
      Object.values(sheet.config.merge).forEach((m) => {
        if (!m || m.rs < 1 || m.cs < 1) return;
        if (m.rs === 1 && m.cs === 1) return;
        try {
          ws.mergeCells(m.r + 1, m.c + 1, m.r + m.rs, m.c + m.cs);
        } catch {
          // Ignore duplicate/overlapping merges
        }
      });
    }

    if (Array.isArray(sheet.config?.borderInfo) && sheet.config.borderInfo.length > 0) {
      applyFsBorderInfoToWorksheet(ws, sheet.config.borderInfo);
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], { type: XLSX_MIME });
}

/**
 * Produces a canonical JSON snapshot ignoring transient UI/view fields
 * (selection, scroll position, zoom, active sheet tab, calculation cache)
 * so only genuine data/formula/style/structure edits flip dirty state.
 */
export function serializeSheetsSnapshot(sheets = []) {
  const normalized = [...sheets]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((sheet) => {
      const cells = getSheetCellEntries(sheet)
        .filter(({ v }) => {
          if (!v) return false;
          const hasData =
            v.v !== undefined && v.v !== null && v.v !== '' ||
            Boolean(v.f) ||
            Boolean(v.bl) ||
            Boolean(v.it) ||
            Boolean(v.un) ||
            Boolean(v.cl) ||
            Boolean(v.fc) ||
            Boolean(v.bg) ||
            Boolean(v.ff) ||
            Boolean(v.fs) ||
            v.ht !== undefined ||
            v.vt !== undefined ||
            Boolean(v.mc) ||
            Boolean(v.ct?.fa && v.ct.fa !== 'General');
          return hasData;
        })
        .sort((a, b) => a.r - b.r || a.c - b.c)
        .map(({ r, c, v }) => [
          r,
          c,
          v.v ?? null,
          v.f ?? null,
          v.bl ?? 0,
          v.it ?? 0,
          v.un ?? 0,
          v.cl ?? 0,
          v.fc ?? null,
          v.bg ?? null,
          v.ff ?? null,
          v.fs ?? null,
          v.ht ?? null,
          v.vt ?? null,
          v.tb ?? null,
          v.ct?.fa ?? null,
          v.mc ? [v.mc.r, v.mc.c, v.mc.rs ?? null, v.mc.cs ?? null] : null,
        ]);

      return {
        name: sheet.name,
        order: sheet.order ?? 0,
        hide: sheet.hide ?? 0,
        merge: sheet.config?.merge || {},
        rowlen: sheet.config?.rowlen || {},
        columnlen: sheet.config?.columnlen || {},
        borderInfo: sheet.config?.borderInfo || [],
        cells,
      };
    });

  return JSON.stringify(normalized);
}

