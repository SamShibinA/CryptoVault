import mammoth from 'mammoth';
import JSZip from 'jszip';
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

export const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const ALIGNMENT_MAP = {
  left: AlignmentType.LEFT,
  start: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  end: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
  both: AlignmentType.JUSTIFIED,
  distribute: AlignmentType.JUSTIFIED,
};

const HEADING_MAP = {
  1: HeadingLevel.HEADING_1,
  2: HeadingLevel.HEADING_2,
  3: HeadingLevel.HEADING_3,
  4: HeadingLevel.HEADING_4,
  5: HeadingLevel.HEADING_5,
  6: HeadingLevel.HEADING_6,
};

const WORD_HIGHLIGHT_HEX = {
  yellow: '#FEF08A',
  green: '#BBF7D0',
  cyan: '#A5F3FC',
  magenta: '#F5D0FE',
  blue: '#BFDBFE',
  red: '#FECACA',
  darkBlue: '#93C5FD',
  darkCyan: '#67E8F9',
  darkGreen: '#86EFAC',
  darkMagenta: '#E879F9',
  darkRed: '#FCA5A5',
  darkYellow: '#FDE047',
  darkGray: '#9CA3AF',
  lightGray: '#E5E7EB',
  black: '#1F2937',
};

const ALLOWED_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:'];

function isSafeUrl(url = '') {
  const trimmed = String(url).trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed, 'https://example.invalid');
    return ALLOWED_PROTOCOLS.includes(parsed.protocol);
  } catch {
    return false;
  }
}

function normalizeHex(raw, fallback = null) {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (trimmed.toLowerCase() === 'auto' || trimmed.toLowerCase() === 'transparent') {
    return fallback;
  }
  const hexMatch = trimmed.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (hexMatch) {
    const h = hexMatch[1];
    return h.length === 3
      ? `${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toUpperCase()
      : h.toUpperCase();
  }
  const rgbMatch = trimmed.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (rgbMatch) {
    const toHex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
    return `${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`.toUpperCase();
  }
  return WORD_HIGHLIGHT_HEX[trimmed] ? WORD_HIGHLIGHT_HEX[trimmed].replace('#', '').toUpperCase() : fallback;
}

function parseFontSizeHalfPoints(rawSize) {
  if (!rawSize) return undefined;
  const str = String(rawSize).trim().toLowerCase();
  const num = parseFloat(str);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  if (str.endsWith('px')) {
    return Math.round(num * 0.75 * 2);
  }
  // Treat pt or bare numbers as points (1 pt = 2 half-points in OOXML)
  return Math.round(num * 2);
}

function hasZipSignature(uint8) {
  if (!uint8 || uint8.length < 4) return false;
  return (
    uint8[0] === 0x50 &&
    uint8[1] === 0x4b &&
    ((uint8[2] === 0x03 && uint8[3] === 0x04) ||
      (uint8[2] === 0x05 && uint8[3] === 0x06) ||
      (uint8[2] === 0x07 && uint8[3] === 0x08))
  );
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getImageDimensionsFromHeader(bytes, mime) {
  try {
    if (mime === 'image/png' && bytes.length >= 24) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      return { width: view.getUint32(16, false), height: view.getUint32(20, false) };
    }
    if (mime === 'image/gif' && bytes.length >= 10) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
    }
    if (mime === 'image/jpeg' && bytes.length >= 4) {
      let i = 2;
      while (i < bytes.length - 9) {
        if (bytes[i] !== 0xff) {
          i += 1;
          continue;
        }
        const marker = bytes[i + 1];
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          const height = (bytes[i + 5] << 8) | bytes[i + 6];
          const width = (bytes[i + 7] << 8) | bytes[i + 8];
          return { width, height };
        }
        const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
        if (segLen < 2) break;
        i += 2 + segLen;
      }
    }
  } catch {
    // Fall back to default dimensions
  }
  return { width: 420, height: 280 };
}

function getImageDimensionsInBrowser(src, bytes, mime) {
  if (typeof Image === 'undefined') {
    return Promise.resolve(getImageDimensionsFromHeader(bytes, mime));
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 420,
        height: img.naturalHeight || 280,
      });
    };
    img.onerror = () => resolve(getImageDimensionsFromHeader(bytes, mime));
    img.src = src;
  });
}

function sanitizeHtmlForEditor(rawHtml) {
  if (typeof DOMParser === 'undefined') return rawHtml;
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');

  doc.querySelectorAll('script, iframe, object, embed, style, link, meta').forEach((el) => el.remove());

  doc.querySelectorAll('*').forEach((el) => {
    [...el.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if (name === 'href' && !isSafeUrl(attr.value)) {
        el.removeAttribute(attr.name);
      } else if (name === 'src' && !attr.value.startsWith('data:image/')) {
        el.removeAttribute(attr.name);
      }
    });
  });

  return doc.body.innerHTML;
}

/**
 * Extracts OOXML metadata (paragraph alignments, basic run styles, and compatibility warnings)
 * to preserve attributes that mammoth ignores during semantic HTML conversion.
 */
async function inspectOoxmlAndEnrichHtml(arrayBuffer, baseHtml) {
  const warnings = [];
  if (typeof DOMParser === 'undefined') {
    return { html: baseHtml, warnings };
  }

  let zip;
  try {
    zip = await JSZip.loadAsync(arrayBuffer);
  } catch {
    return { html: baseHtml, warnings };
  }

  const fileNames = Object.keys(zip.files);
  if (fileNames.some((n) => /^word\/header\d*\.xml$/i.test(n) || /^word\/footer\d*\.xml$/i.test(n))) {
    warnings.push('Headers or footers were detected and are not editable in this view.');
  }
  if (fileNames.some((n) => /^word\/footnotes\.xml$/i.test(n) || /^word\/endnotes\.xml$/i.test(n))) {
    warnings.push('Footnotes or endnotes may be simplified when saved.');
  }
  if (fileNames.some((n) => /^word\/comments\.xml$/i.test(n))) {
    warnings.push('Review comments are not preserved in Phase 1 editing.');
  }

  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    return { html: baseHtml, warnings };
  }

  try {
    const xmlText = await docXmlFile.async('text');
    if (/<w:ins\b|<w:del\b/.test(xmlText)) {
      warnings.push('Tracked changes were detected and may be flattened when saved.');
    }
    if (/<w:txbxContent\b|<wps:txbx\b/.test(xmlText)) {
      warnings.push('Text boxes or floating shapes may not render identically.');
    }

    const xmlDoc = new DOMParser().parseFromString(xmlText, 'application/xml');
    const getFirst = (parent, tagName) => {
      if (!parent) return null;
      return parent.getElementsByTagNameNS('*', tagName)[0] || parent.getElementsByTagName(`w:${tagName}`)[0] || null;
    };
    const getAttr = (el, local) => {
      if (!el) return null;
      return el.getAttribute(`w:${local}`) || el.getAttribute(local) || null;
    };

    const body = getFirst(xmlDoc, 'body');
    if (!body) return { html: baseHtml, warnings };

    // Gather non-empty top-level XML paragraphs inside body with their alignment & dominant style
    const xmlParagraphMeta = [];
    for (const child of Array.from(body.childNodes)) {
      const local = child.localName || child.nodeName?.split(':').pop();
      if (local !== 'p') continue;

      const text = (child.textContent || '').trim();
      const pPr = getFirst(child, 'pPr');
      const jc = getFirst(pPr, 'jc');
      const jcVal = (getAttr(jc, 'val') || '').toLowerCase();
      const align =
        jcVal === 'center'
          ? 'center'
          : jcVal === 'right' || jcVal === 'end'
          ? 'right'
          : jcVal === 'both' || jcVal === 'justify' || jcVal === 'distribute'
          ? 'justify'
          : null;

      // Capture uniform run styling when the paragraph uses a consistent color/font/size/highlight
      const runs = Array.from(child.childNodes).filter(
        (n) => (n.localName || n.nodeName?.split(':').pop()) === 'r'
      );
      let color = null;
      let fontSize = null;
      let fontFamily = null;
      let highlight = null;

      if (runs.length > 0) {
        const colors = new Set();
        const sizes = new Set();
        const fonts = new Set();
        const highlights = new Set();

        for (const r of runs) {
          if (!(r.textContent || '').trim()) continue;
          const rPr = getFirst(r, 'rPr');
          const cVal = getAttr(getFirst(rPr, 'color'), 'val');
          colors.add(cVal && cVal.toLowerCase() !== 'auto' ? `#${cVal}` : '');
          const szVal = getAttr(getFirst(rPr, 'sz'), 'val');
          sizes.add(szVal ? `${Number(szVal) / 2}pt` : '');
          const fEl = getFirst(rPr, 'rFonts');
          const fVal = getAttr(fEl, 'ascii') || getAttr(fEl, 'hAnsi');
          fonts.add(fVal || '');
          const hVal = getAttr(getFirst(rPr, 'highlight'), 'val');
          const shdVal = getAttr(getFirst(rPr, 'shd'), 'fill');
          const resolvedH =
            hVal && WORD_HIGHLIGHT_HEX[hVal]
              ? WORD_HIGHLIGHT_HEX[hVal]
              : shdVal && shdVal.toLowerCase() !== 'auto' && shdVal !== 'FFFFFF'
              ? `#${shdVal}`
              : '';
          highlights.add(resolvedH);
        }

        if (colors.size === 1) color = [...colors][0] || null;
        if (sizes.size === 1) fontSize = [...sizes][0] || null;
        if (fonts.size === 1) fontFamily = [...fonts][0] || null;
        if (highlights.size === 1) highlight = [...highlights][0] || null;
      }

      if (text) {
        xmlParagraphMeta.push({ text, align, color, fontSize, fontFamily, highlight });
      }
    }

    const htmlDoc = new DOMParser().parseFromString(baseHtml, 'text/html');
    const htmlBlocks = Array.from(htmlDoc.body.children).filter((el) =>
      /^P$|^H[1-6]$/.test(el.tagName)
    );

    let cursor = 0;
    for (const block of htmlBlocks) {
      const blockText = (block.textContent || '').trim();
      if (!blockText) continue;

      let matched = null;
      for (let i = cursor; i < Math.min(cursor + 6, xmlParagraphMeta.length); i += 1) {
        if (xmlParagraphMeta[i].text === blockText) {
          matched = xmlParagraphMeta[i];
          cursor = i + 1;
          break;
        }
      }
      if (!matched) continue;

      if (matched.align) {
        block.style.textAlign = matched.align;
      }

      const spanStyles = [];
      if (matched.color) spanStyles.push(`color: ${matched.color}`);
      if (matched.fontSize) spanStyles.push(`font-size: ${matched.fontSize}`);
      if (matched.fontFamily) spanStyles.push(`font-family: ${matched.fontFamily}`);
      if (spanStyles.length > 0 || matched.highlight) {
        const inner = htmlDoc.createElement(matched.highlight ? 'mark' : 'span');
        if (matched.highlight) {
          inner.setAttribute('data-color', matched.highlight);
          inner.style.backgroundColor = matched.highlight;
        }
        const styleTarget = matched.highlight && spanStyles.length > 0
          ? htmlDoc.createElement('span')
          : inner;
        if (spanStyles.length > 0) {
          styleTarget.setAttribute('style', spanStyles.join('; '));
        }
        while (block.firstChild) {
          styleTarget.appendChild(block.firstChild);
        }
        if (styleTarget !== inner) {
          inner.appendChild(styleTarget);
        }
        block.appendChild(inner);
      }
    }

    return { html: htmlDoc.body.innerHTML, warnings };
  } catch {
    return { html: baseHtml, warnings };
  }
}

/**
 * Converts a decrypted DOCX ArrayBuffer/Uint8Array into clean, sanitized HTML for Tiptap.
 */
export async function importDocxToHtml(rawBytes) {
  const uint8 = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
  if (!hasZipSignature(uint8)) {
    throw new Error('This file does not appear to be a valid .DOCX document.');
  }

  const copy = new Uint8Array(uint8.length);
  copy.set(uint8);

  const mammothInput =
    typeof window === 'undefined' && typeof Buffer !== 'undefined'
      ? { buffer: Buffer.from(copy) }
      : { arrayBuffer: copy.buffer };

  const result = await mammoth.convertToHtml(
    mammothInput,
    {
      styleMap: [
        "p[style-name='Title'] => h1:fresh",
        "p[style-name='Subtitle'] => h2:fresh",
        'u => u',
        'strike => s',
      ],
      convertImage: mammoth.images.imgElement(async (image) => {
        const base64 = await image.read('base64');
        const mime = image.contentType || 'image/png';
        return { src: `data:${mime};base64,${base64}` };
      }),
    }
  );

  const safeHtml = sanitizeHtmlForEditor(result.value || '<p></p>');
  const { html, warnings } = await inspectOoxmlAndEnrichHtml(copy.buffer, safeHtml);

  const combinedWarnings = [...warnings];
  if (Array.isArray(result.messages)) {
    const hasUnrecognized = result.messages.some((m) => m.type === 'warning');
    if (hasUnrecognized && combinedWarnings.length === 0) {
      combinedWarnings.push(
        'Some advanced Word formatting may be simplified in the online editor.'
      );
    }
  }

  return {
    html: html && html.trim() ? html : '<p></p>',
    warnings: combinedWarnings,
  };
}

// ---------------------------------------------------------------------------
// Export: Tiptap JSON -> Valid OOXML .docx Blob using `docx` (9.x)
// ---------------------------------------------------------------------------

function extractTextRunOptions(marks = [], baseOptions = {}) {
  const opts = { ...baseOptions };
  let linkHref = null;

  for (const mark of marks) {
    if (mark.type === 'bold') opts.bold = true;
    if (mark.type === 'italic') opts.italics = true;
    if (mark.type === 'underline') opts.underline = {};
    if (mark.type === 'strike') opts.strike = true;
    if (mark.type === 'code') {
      opts.font = 'Courier New';
      opts.shading = { type: ShadingType.CLEAR, fill: 'F1F5F9' };
    }
    if (mark.type === 'textStyle' && mark.attrs) {
      const hex = normalizeHex(mark.attrs.color);
      if (hex) opts.color = hex;
      if (mark.attrs.fontFamily) {
        opts.font = String(mark.attrs.fontFamily).replace(/['"]/g, '').split(',')[0].trim();
      }
      const sz = parseFontSizeHalfPoints(mark.attrs.fontSize);
      if (sz) opts.size = sz;
    }
    if (mark.type === 'highlight' && mark.attrs?.color) {
      const fill = normalizeHex(mark.attrs.color, 'FEF08A');
      if (fill) {
        opts.shading = { type: ShadingType.CLEAR, fill };
      }
    }
    if (mark.type === 'link' && mark.attrs?.href && isSafeUrl(mark.attrs.href)) {
      linkHref = mark.attrs.href;
    }
  }

  return { opts, linkHref };
}

async function buildInlineChildren(nodes = [], baseRunOpts = {}) {
  const children = [];

  for (const node of nodes) {
    if (node.type === 'text') {
      const { opts, linkHref } = extractTextRunOptions(node.marks || [], baseRunOpts);
      if (linkHref) {
        const linkOpts = {
          color: opts.color || '2563EB',
          underline: opts.underline || {},
          ...opts,
        };
        children.push(
          new ExternalHyperlink({
            link: linkHref,
            children: [new TextRun({ text: node.text || '', ...linkOpts })],
          })
        );
      } else {
        children.push(new TextRun({ text: node.text || '', ...opts }));
      }
    } else if (node.type === 'hardBreak') {
      children.push(new TextRun({ break: 1 }));
    } else if (node.type === 'image' && node.attrs?.src) {
      const imgRun = await buildImageRun(node.attrs);
      if (imgRun) {
        children.push(imgRun);
      } else {
        children.push(new TextRun({ text: '[Image omitted: unsupported format]', italics: true, color: '64748B' }));
      }
    }
  }

  return children;
}

async function buildImageRun(attrs) {
  const src = String(attrs.src || '');
  const dataMatch = src.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!dataMatch) {
    return null;
  }

  const mime = dataMatch[1].toLowerCase();
  let docxImgType = null;
  if (mime === 'image/png') docxImgType = 'png';
  else if (mime === 'image/jpeg' || mime === 'image/jpg') docxImgType = 'jpg';
  else if (mime === 'image/gif') docxImgType = 'gif';
  else if (mime === 'image/bmp') docxImgType = 'bmp';

  if (!docxImgType) {
    return null;
  }

  const cleanBase64 = dataMatch[2].replace(/\s+/g, '');
  const bytes = base64ToUint8Array(cleanBase64);
  const natural = await getImageDimensionsInBrowser(src, bytes, mime);

  const MAX_WIDTH_PX = 580;
  let width = Number(attrs.width) || natural.width || 420;
  let height = Number(attrs.height) || natural.height || 280;
  if (width > MAX_WIDTH_PX) {
    const ratio = MAX_WIDTH_PX / width;
    width = MAX_WIDTH_PX;
    height = Math.max(1, Math.round(height * ratio));
  }

  return new ImageRun({
    data: bytes,
    type: docxImgType,
    transformation: {
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
    },
  });
}

function getParagraphAlignment(attrs) {
  const raw = (attrs?.textAlign || '').toLowerCase();
  return ALIGNMENT_MAP[raw] || undefined;
}

async function convertBlockNodes(nodes = [], ctx, listState = null) {
  const blocks = [];

  for (const node of nodes) {
    if (node.type === 'paragraph') {
      const children = await buildInlineChildren(node.content || []);
      const pOpts = {
        children: children.length > 0 ? children : [new TextRun({ text: '' })],
        alignment: getParagraphAlignment(node.attrs),
        spacing: listState ? { after: 60 } : { after: 140 },
      };

      if (listState) {
        if (listState.type === 'bullet') {
          pOpts.bullet = { level: Math.min(listState.level, 4) };
        } else {
          pOpts.numbering = {
            reference: listState.reference,
            level: Math.min(listState.level, 4),
          };
        }
      }

      blocks.push(new Paragraph(pOpts));
    } else if (node.type === 'heading') {
      const level = Math.min(Math.max(Number(node.attrs?.level) || 1, 1), 6);
      const children = await buildInlineChildren(node.content || []);
      blocks.push(
        new Paragraph({
          heading: HEADING_MAP[level],
          alignment: getParagraphAlignment(node.attrs),
          spacing: { before: level === 1 ? 240 : 180, after: 100 },
          children: children.length > 0 ? children : [new TextRun({ text: '' })],
        })
      );
    } else if (node.type === 'bulletList') {
      const nextLevel = listState ? listState.level + 1 : 0;
      for (const item of node.content || []) {
        if (item.type !== 'listItem') continue;
        const itemBlocks = await convertBlockNodes(item.content || [], ctx, {
          type: 'bullet',
          level: nextLevel,
        });
        blocks.push(...itemBlocks);
      }
    } else if (node.type === 'orderedList') {
      const nextLevel = listState ? listState.level + 1 : 0;
      const refName = `cv-ordered-${ctx.orderedCounter}`;
      ctx.orderedCounter += 1;
      ctx.numberingConfigs.push({
        reference: refName,
        levels: [0, 1, 2, 3, 4].map((lvl) => ({
          level: lvl,
          format: lvl % 3 === 0 ? LevelFormat.DECIMAL : lvl % 3 === 1 ? LevelFormat.LOWER_LETTER : LevelFormat.LOWER_ROMAN,
          text: `%${lvl + 1}.`,
          alignment: AlignmentType.LEFT,
          style: {
            paragraph: {
              indent: { left: 720 * (lvl + 1), hanging: 360 },
            },
          },
        })),
      });

      for (const item of node.content || []) {
        if (item.type !== 'listItem') continue;
        const itemBlocks = await convertBlockNodes(item.content || [], ctx, {
          type: 'ordered',
          level: nextLevel,
          reference: refName,
        });
        blocks.push(...itemBlocks);
      }
    } else if (node.type === 'blockquote') {
      const inner = node.content || [];
      for (const child of inner) {
        if (child.type === 'paragraph') {
          const children = await buildInlineChildren(child.content || [], {
            italics: true,
            color: '334155',
          });
          blocks.push(
            new Paragraph({
              indent: { left: 480 },
              border: {
                left: { color: '4F6BED', style: BorderStyle.SINGLE, size: 18, space: 10 },
              },
              shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
              spacing: { before: 80, after: 80 },
              children: children.length > 0 ? children : [new TextRun({ text: '' })],
            })
          );
        } else {
          blocks.push(...(await convertBlockNodes([child], ctx)));
        }
      }
    } else if (node.type === 'codeBlock') {
      const rawText = (node.content || []).map((c) => c.text || '').join('');
      const lines = rawText.split(/\r?\n/);
      for (const line of lines) {
        blocks.push(
          new Paragraph({
            shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
            spacing: { after: 20 },
            children: [new TextRun({ text: line, font: 'Courier New', size: 20 })],
          })
        );
      }
    } else if (node.type === 'horizontalRule') {
      blocks.push(
        new Paragraph({
          border: {
            bottom: { color: 'CBD5E1', style: BorderStyle.SINGLE, size: 6, space: 4 },
          },
          spacing: { before: 120, after: 120 },
          children: [new TextRun({ text: '' })],
        })
      );
    } else if (node.type === 'image' && node.attrs?.src) {
      const imgRun = await buildImageRun(node.attrs);
      blocks.push(
        new Paragraph({
          alignment: getParagraphAlignment(node.attrs) || AlignmentType.CENTER,
          spacing: { before: 120, after: 120 },
          children: imgRun
            ? [imgRun]
            : [new TextRun({ text: '[Image omitted: unsupported format]', italics: true, color: '64748B' })],
        })
      );
    } else if (node.type === 'table') {
      const tableNode = await buildDocxTable(node, ctx);
      if (tableNode) {
        blocks.push(tableNode);
        blocks.push(new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: '' })] }));
      }
    }
  }

  return blocks;
}

async function buildDocxTable(tableJson, ctx) {
  const rowNodes = (tableJson.content || []).filter((r) => r.type === 'tableRow');
  if (rowNodes.length === 0) return null;

  let maxCols = 0;
  for (const r of rowNodes) {
    let cols = 0;
    for (const c of r.content || []) {
      cols += Math.max(Number(c.attrs?.colspan) || 1, 1);
    }
    if (cols > maxCols) maxCols = cols;
  }
  if (maxCols === 0) return null;

  const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
  const rows = [];

  for (const rowNode of rowNodes) {
    const cells = [];
    for (const cellNode of rowNode.content || []) {
      const isHeader = cellNode.type === 'tableHeader';
      const colSpan = Math.max(Number(cellNode.attrs?.colspan) || 1, 1);
      const rowSpan = Math.max(Number(cellNode.attrs?.rowspan) || 1, 1);

      const innerBlocks = await convertBlockNodes(cellNode.content || [], ctx);
      const cellChildren =
        innerBlocks.length > 0 ? innerBlocks : [new Paragraph({ children: [new TextRun({ text: '' })] })];

      cells.push(
        new TableCell({
          columnSpan: colSpan > 1 ? colSpan : undefined,
          rowSpan: rowSpan > 1 ? rowSpan : undefined,
          shading: isHeader ? { type: ShadingType.CLEAR, fill: 'F1F5F9' } : undefined,
          borders: {
            top: cellBorder,
            bottom: cellBorder,
            left: cellBorder,
            right: cellBorder,
          },
          margins: { top: 80, bottom: 80, left: 120, right: 120 },
          width: {
            size: Math.round((100 / maxCols) * colSpan),
            type: WidthType.PERCENTAGE,
          },
          children: cellChildren,
        })
      );
    }
    rows.push(new TableRow({ children: cells }));
  }

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows,
  });
}

/**
 * Converts Tiptap ProseMirror JSON into a standards-compliant OOXML .docx Blob.
 */
export async function exportTiptapJsonToDocxBlob(tiptapJson, { title = 'Document' } = {}) {
  const ctx = { orderedCounter: 1, numberingConfigs: [] };
  const docChildren = await convertBlockNodes(tiptapJson?.content || [], ctx);

  const doc = new Document({
    title,
    creator: 'CryptoVault',
    numbering: {
      config: ctx.numberingConfigs,
    },
    styles: {
      default: {
        document: {
          run: {
            font: 'Calibri',
            size: 22, // 11pt
            color: '1E293B',
          },
          paragraph: {
            spacing: { line: 276, after: 140 },
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
          },
        },
        children:
          docChildren.length > 0
            ? docChildren
            : [new Paragraph({ children: [new TextRun({ text: '' })] })],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  return new Blob([blob], { type: DOCX_MIME });
}

export async function fileToDataUrl(file) {
  const buffer = await file.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  return `data:${file.type || 'image/png'};base64,${base64}`;
}
