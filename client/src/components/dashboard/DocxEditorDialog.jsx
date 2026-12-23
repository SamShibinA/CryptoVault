import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Stack,
  Typography,
  Button,
  IconButton,
  Tooltip,
  Chip,
  Divider,
  Select,
  MenuItem,
  Popover,
  TextField,
  Alert,
  CircularProgress,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import UndoIcon from '@mui/icons-material/Undo';
import RedoIcon from '@mui/icons-material/Redo';
import FormatBoldIcon from '@mui/icons-material/FormatBold';
import FormatItalicIcon from '@mui/icons-material/FormatItalic';
import FormatUnderlinedIcon from '@mui/icons-material/FormatUnderlined';
import FormatStrikethroughIcon from '@mui/icons-material/FormatStrikethrough';
import FormatColorTextIcon from '@mui/icons-material/FormatColorText';
import HighlightOutlinedIcon from '@mui/icons-material/HighlightOutlined';
import FormatAlignLeftIcon from '@mui/icons-material/FormatAlignLeft';
import FormatAlignCenterIcon from '@mui/icons-material/FormatAlignCenter';
import FormatAlignRightIcon from '@mui/icons-material/FormatAlignRight';
import FormatAlignJustifyIcon from '@mui/icons-material/FormatAlignJustify';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted';
import FormatListNumberedIcon from '@mui/icons-material/FormatListNumbered';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import LinkOutlinedIcon from '@mui/icons-material/LinkOutlined';
import LinkOffOutlinedIcon from '@mui/icons-material/LinkOffOutlined';
import FormatClearIcon from '@mui/icons-material/FormatClear';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import { TextStyle, Color, FontFamily, FontSize } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table';
import FileTypeBadge from './FileTypeBadge.jsx';
import {
  fetchFileForEditing,
  saveDocxDocument,
  triggerFileDownload,
} from '../../services/fileService.js';
import {
  importDocxToHtml,
  exportTiptapJsonToDocxBlob,
  fileToDataUrl,
} from '../../utils/docxConverter.js';

const AUTOSAVE_DEBOUNCE_MS = 2500;
const MAX_EMBED_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const FONT_FAMILIES = [
  'Calibri',
  'Arial',
  'Inter',
  'Georgia',
  'Times New Roman',
  'Courier New',
];

const FONT_SIZES = ['10pt', '11pt', '12pt', '14pt', '16pt', '18pt', '24pt', '30pt', '36pt'];

const TEXT_COLORS = [
  '#101828',
  '#334155',
  '#64748B',
  '#DC2626',
  '#EA580C',
  '#D97706',
  '#059669',
  '#0284C7',
  '#2563EB',
  '#4F6BED',
  '#7C3AED',
  '#BE185D',
];

const HIGHLIGHT_COLORS = [
  '#FEF08A',
  '#BBF7D0',
  '#A5F3FC',
  '#BFDBFE',
  '#DDD6FE',
  '#FBCFE8',
  '#FECACA',
  '#FED7AA',
  '#E2E8F0',
];

function formatSavedTime(dateVal) {
  if (!dateVal) return '';
  try {
    return new Date(dateVal).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function ToolbarIconButton({ title, active = false, disabled = false, onClick, children, color = 'default' }) {
  return (
    <Tooltip title={title}>
      <span>
        <IconButton
          size="small"
          disabled={disabled}
          onClick={onClick}
          color={color}
          aria-label={title}
          sx={{
            width: 30,
            height: 30,
            borderRadius: 1,
            bgcolor: active ? 'rgba(79, 107, 237, 0.14)' : 'transparent',
            color: active ? '#3D56D4' : color === 'error' ? 'error.main' : '#334155',
            '&:hover': {
              bgcolor: active ? 'rgba(79, 107, 237, 0.2)' : 'rgba(16, 24, 40, 0.06)',
            },
          }}
        >
          {children}
        </IconButton>
      </span>
    </Tooltip>
  );
}

function DocxEditorDialog({ open, file, onClose, onSaved }) {
  const imageInputRef = useRef(null);
  const autosaveTimerRef = useRef(null);
  const isSavingRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const dirtyRef = useRef(false);
  const versionRef = useRef(1);
  const fileRef = useRef(file);
  const canSaveRef = useRef(true);
  const isMountedRef = useRef(true);

  const [activeFile, setActiveFile] = useState(file);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [warnings, setWarnings] = useState([]);
  const [showWarnings, setShowWarnings] = useState(true);

  const [saveStatus, setSaveStatus] = useState('idle'); // 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict' | 'revoked'
  const [saveError, setSaveError] = useState('');
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [currentVersion, setCurrentVersion] = useState(1);
  const [downloading, setDownloading] = useState(false);

  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  // Popovers for color, highlight, and hyperlink
  const [colorAnchor, setColorAnchor] = useState(null);
  const [highlightAnchor, setHighlightAnchor] = useState(null);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkError, setLinkError] = useState('');

  // Re-render toolbar active states smoothly on selection changes
  const [, setToolbarTick] = useState(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (file) {
      setActiveFile(file);
      fileRef.current = file;
    }
  }, [file]);

  const currentFile = file || activeFile;
  const canDownload = currentFile?.permissions ? Boolean(currentFile.permissions.canDownload) : true;

  const clearAutosaveTimer = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  const performSaveRef = useRef(null);

  const scheduleAutosave = useCallback(() => {
    clearAutosaveTimer();
    if (!canSaveRef.current) return;
    autosaveTimerRef.current = setTimeout(() => {
      performSaveRef.current?.({ isAuto: true });
    }, AUTOSAVE_DEBOUNCE_MS);
  }, [clearAutosaveTimer]);

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        underline: false,
        link: false,
      }),
      Underline,
      TextStyle,
      Color,
      FontFamily,
      FontSize,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer nofollow',
          target: '_blank',
        },
      }),
      Image.configure({
        inline: false,
        allowBase64: true,
      }),
      Table.configure({
        resizable: false,
      }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    []
  );

  const editor = useEditor({
    extensions,
    content: '<p></p>',
    editable: false,
    onUpdate: () => {
      if (!canSaveRef.current) return;
      dirtyRef.current = true;
      setSaveStatus((prev) => (prev === 'saving' ? prev : 'dirty'));
      setSaveError('');
      scheduleAutosave();
    },
    onSelectionUpdate: () => {
      setToolbarTick((t) => t + 1);
    },
    onTransaction: () => {
      setToolbarTick((t) => t + 1);
    },
  });

  // Core save routine with single-flight mutex, follow-up queue, and optimistic version check
  const performSave = useCallback(
    async ({ isAuto = false } = {}) => {
      const target = fileRef.current;
      if (!editor || !target?._id) return false;
      if (isAuto && !canSaveRef.current) return false;

      if (isSavingRef.current) {
        pendingSaveRef.current = true;
        return false;
      }

      clearAutosaveTimer();
      isSavingRef.current = true;
      pendingSaveRef.current = false;
      const hadDirtyAtStart = dirtyRef.current;
      dirtyRef.current = false;

      if (isMountedRef.current) {
        setSaveStatus('saving');
        setSaveError('');
      }

      try {
        const json = editor.getJSON();
        const docxBlob = await exportTiptapJsonToDocxBlob(json, {
          title: target.originalName || 'Document',
        });

        const res = await saveDocxDocument(target._id, docxBlob, target.originalName, {
          expectedVersion: versionRef.current,
        });

        const updatedFile = res.file;
        const nextVersion = updatedFile?.version || versionRef.current + 1;
        versionRef.current = nextVersion;
        if (updatedFile) {
          fileRef.current = { ...fileRef.current, ...updatedFile };
          if (isMountedRef.current) {
            setActiveFile((prev) => ({ ...(prev || {}), ...updatedFile }));
          }
        }

        if (isMountedRef.current) {
          setCurrentVersion(nextVersion);
          setLastSavedAt(updatedFile?.lastEditedAt || updatedFile?.updatedAt || new Date().toISOString());
          setSaveStatus(dirtyRef.current ? 'dirty' : 'saved');
          setSaveError('');
          onSaved?.(updatedFile);
        }

        return true;
      } catch (err) {
        // Restore dirty state so user never loses edits
        if (hadDirtyAtStart) {
          dirtyRef.current = true;
        }

        if (!isMountedRef.current) return false;

        if (err.status === 409 || err.code === 'VERSION_CONFLICT') {
          canSaveRef.current = false;
          setSaveStatus('conflict');
          setSaveError(
            err.message ||
              'A newer version of this document was saved elsewhere. Reload to get the latest changes.'
          );
          editor.setEditable(false);
        } else if (err.status === 403) {
          canSaveRef.current = false;
          setSaveStatus('revoked');
          setSaveError(
            err.message ||
              'Your edit permission was revoked. Your current text remains visible so you can copy it.'
          );
          editor.setEditable(false);
        } else {
          setSaveStatus('error');
          setSaveError(err.message || 'Save failed. Your changes are still in the editor.');
        }
        return false;
      } finally {
        isSavingRef.current = false;
        if (pendingSaveRef.current && canSaveRef.current && dirtyRef.current) {
          pendingSaveRef.current = false;
          scheduleAutosave();
        }
      }
    },
    [editor, clearAutosaveTimer, scheduleAutosave, onSaved]
  );

  useEffect(() => {
    performSaveRef.current = performSave;
  }, [performSave]);

  // Load decrypted DOCX into Tiptap editor
  const loadDocument = useCallback(
    async (targetFile) => {
      if (!targetFile?._id || !editor) return;

      clearAutosaveTimer();
      pendingSaveRef.current = false;
      dirtyRef.current = false;
      canSaveRef.current = true;

      setLoading(true);
      setLoadError('');
      setSaveError('');
      setWarnings([]);
      setShowWarnings(true);
      setSaveStatus('idle');
      editor.setEditable(false);

      try {
        const { blob, version, updatedAt } = await fetchFileForEditing(targetFile._id);
        const arrayBuffer = await blob.arrayBuffer();
        const { html, warnings: importWarnings } = await importDocxToHtml(arrayBuffer);

        if (!isMountedRef.current) return;

        versionRef.current = version;
        setCurrentVersion(version);
        setLastSavedAt(updatedAt || targetFile.lastEditedAt || targetFile.updatedAt || null);
        setWarnings(importWarnings);

        editor.commands.setContent(html, { emitUpdate: false });
        editor.setEditable(true);
        setSaveStatus('saved');
      } catch (err) {
        if (!isMountedRef.current) return;
        canSaveRef.current = false;
        editor.setEditable(false);
        setLoadError(err.message || 'Unable to open this Word document for editing.');
      } finally {
        if (isMountedRef.current) {
          setLoading(false);
        }
      }
    },
    [editor, clearAutosaveTimer]
  );

  useEffect(() => {
    if (!open || !file?._id || !editor) return undefined;
    loadDocument(file);
    return () => {
      clearAutosaveTimer();
    };
  }, [open, file?._id, editor, loadDocument, clearAutosaveTimer]);

  // Warn on tab close/refresh if there are unsaved changes
  useEffect(() => {
    if (!open) return undefined;
    const handleBeforeUnload = (e) => {
      if (dirtyRef.current || isSavingRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [open]);

  // Keyboard shortcut Ctrl+S / Cmd+S
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (canSaveRef.current && !loading) {
          performSave({ isAuto: false });
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, performSave]);

  const handleRequestClose = () => {
    if (isSavingRef.current) return;
    if (dirtyRef.current || saveStatus === 'error' || saveStatus === 'conflict') {
      setConfirmCloseOpen(true);
      return;
    }
    clearAutosaveTimer();
    onClose?.();
  };

  const handleForceClose = () => {
    clearAutosaveTimer();
    dirtyRef.current = false;
    pendingSaveRef.current = false;
    setConfirmCloseOpen(false);
    onClose?.();
  };

  const handleSaveAndClose = async () => {
    setConfirmCloseOpen(false);
    const ok = await performSave({ isAuto: false });
    if (ok) {
      onClose?.();
    }
  };

  const handleDownload = async () => {
    const target = fileRef.current;
    if (!target || downloading) return;
    setDownloading(true);
    setSaveError('');
    try {
      // Flush pending local edits before downloading so user gets the latest saved version
      if (dirtyRef.current && canSaveRef.current) {
        const savedOk = await performSave({ isAuto: false });
        if (!savedOk) {
          setDownloading(false);
          return;
        }
      }
      await triggerFileDownload(target, 'DOCX_EDITOR');
    } catch (err) {
      setSaveError(err.message || 'Unable to download this document.');
    } finally {
      setDownloading(false);
    }
  };

  const handleInsertImageFile = async (e) => {
    const imgFile = e.target.files?.[0];
    e.target.value = '';
    if (!imgFile || !editor) return;

    if (!/^image\/(png|jpeg|jpg|gif|bmp)$/i.test(imgFile.type)) {
      setSaveError('Only PNG, JPEG, GIF, and BMP images can be embedded into Word documents.');
      return;
    }
    if (imgFile.size > MAX_EMBED_IMAGE_BYTES) {
      setSaveError('Embedded images must be 5 MB or smaller.');
      return;
    }

    try {
      const dataUrl = await fileToDataUrl(imgFile);
      editor.chain().focus().setImage({ src: dataUrl, alt: imgFile.name }).run();
    } catch {
      setSaveError('Unable to insert the selected image.');
    }
  };

  const openLinkDialog = () => {
    if (!editor) return;
    const prevHref = editor.getAttributes('link')?.href || '';
    setLinkUrlInput(prevHref);
    setLinkError('');
    setLinkDialogOpen(true);
  };

  const applyLink = () => {
    if (!editor) return;
    const raw = linkUrlInput.trim();
    if (!raw) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      setLinkDialogOpen(false);
      return;
    }

    const withScheme = /^(https?:|mailto:|tel:)/i.test(raw) ? raw : `https://${raw}`;
    try {
      const parsed = new URL(withScheme);
      if (!['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol)) {
        setLinkError('Only http, https, mailto, and tel links are allowed.');
        return;
      }
    } catch {
      setLinkError('Enter a valid URL (e.g., https://example.com).');
      return;
    }

    editor.chain().focus().extendMarkRange('link').setLink({ href: withScheme }).run();
    setLinkDialogOpen(false);
  };

  const getCurrentBlockValue = () => {
    if (!editor) return 'p';
    if (editor.isActive('heading', { level: 1 })) return 'h1';
    if (editor.isActive('heading', { level: 2 })) return 'h2';
    if (editor.isActive('heading', { level: 3 })) return 'h3';
    if (editor.isActive('blockquote')) return 'quote';
    return 'p';
  };

  const handleBlockChange = (val) => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (val === 'p') chain.setParagraph().run();
    else if (val === 'h1') chain.toggleHeading({ level: 1 }).run();
    else if (val === 'h2') chain.toggleHeading({ level: 2 }).run();
    else if (val === 'h3') chain.toggleHeading({ level: 3 }).run();
    else if (val === 'quote') chain.toggleBlockquote().run();
  };

  const currentFontFamily = editor?.getAttributes('textStyle')?.fontFamily?.replace(/['"]/g, '') || 'Calibri';
  const currentFontSize = editor?.getAttributes('textStyle')?.fontSize || '11pt';
  const currentTextColor = editor?.getAttributes('textStyle')?.color || '#101828';
  const isInTable = Boolean(editor?.isActive('table'));
  const controlsDisabled = loading || Boolean(loadError) || !canSaveRef.current || saveStatus === 'conflict' || saveStatus === 'revoked';

  const statusChip = (() => {
    if (loading) {
      return <Chip size="small" label="Loading..." variant="outlined" sx={{ height: 22, fontSize: '0.7rem' }} />;
    }
    if (saveStatus === 'saving') {
      return (
        <Chip
          size="small"
          icon={<CircularProgress size={11} />}
          label="Saving..."
          color="primary"
          variant="outlined"
          sx={{ height: 22, fontSize: '0.7rem' }}
        />
      );
    }
    if (saveStatus === 'saved') {
      return (
        <Chip
          size="small"
          icon={<CheckCircleOutlinedIcon sx={{ fontSize: '13px !important' }} />}
          label={lastSavedAt ? `Saved · ${formatSavedTime(lastSavedAt)}` : 'Saved'}
          color="success"
          variant="outlined"
          sx={{ height: 22, fontSize: '0.7rem' }}
        />
      );
    }
    if (saveStatus === 'dirty') {
      return (
        <Chip
          size="small"
          label="Unsaved changes"
          color="warning"
          variant="outlined"
          sx={{ height: 22, fontSize: '0.7rem' }}
        />
      );
    }
    if (saveStatus === 'conflict') {
      return (
        <Chip
          size="small"
          icon={<ErrorOutlineOutlinedIcon sx={{ fontSize: '13px !important' }} />}
          label="Version conflict"
          color="warning"
          sx={{ height: 22, fontSize: '0.7rem' }}
        />
      );
    }
    if (saveStatus === 'revoked') {
      return (
        <Chip
          size="small"
          icon={<LockOutlinedIcon sx={{ fontSize: '13px !important' }} />}
          label="Access revoked"
          color="error"
          sx={{ height: 22, fontSize: '0.7rem' }}
        />
      );
    }
    if (saveStatus === 'error') {
      return (
        <Chip
          size="small"
          icon={<ErrorOutlineOutlinedIcon sx={{ fontSize: '13px !important' }} />}
          label="Save failed"
          color="error"
          sx={{ height: 22, fontSize: '0.7rem' }}
        />
      );
    }
    return null;
  })();

  return (
    <>
      <Dialog
        open={Boolean(open)}
        onClose={handleRequestClose}
        maxWidth={false}
        slotProps={{
          transition: {
            onExited: () => {
              clearAutosaveTimer();
              setLoadError('');
              setSaveError('');
              setWarnings([]);
              setSaveStatus('idle');
              setConfirmCloseOpen(false);
            },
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
        {/* Editor Header (56px fixed) */}
        <Box
          sx={{
            height: 56,
            minHeight: 56,
            maxHeight: 56,
            px: { xs: 1.25, sm: 2 },
            bgcolor: '#FFFFFF',
            borderBottom: '1px solid #E5E7EB',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
            flexShrink: 0,
          }}
        >
          <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0, flex: 1 }}>
            <FileTypeBadge extension="docx" fileName={currentFile?.originalName} size={32} />
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#101828' }} noWrap>
                  {currentFile?.originalName || 'Document.docx'}
                </Typography>
                <Chip
                  size="small"
                  label={`v${currentVersion}`}
                  sx={{ height: 19, fontSize: '0.66rem', bgcolor: '#F1F5F9', color: '#475569', flexShrink: 0 }}
                />
              </Stack>
              <Box sx={{ mt: 0.2, display: 'flex', alignItems: 'center', gap: 0.75 }}>
                {statusChip}
              </Box>
            </Box>
          </Stack>

          <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
            <Button
              size="small"
              variant="contained"
              startIcon={
                saveStatus === 'saving' ? (
                  <CircularProgress size={13} color="inherit" />
                ) : (
                  <SaveOutlinedIcon sx={{ fontSize: 15 }} />
                )
              }
              disabled={controlsDisabled || saveStatus === 'saving'}
              onClick={() => performSave({ isAuto: false })}
              sx={{
                minWidth: { xs: 34, sm: 'auto' },
                px: { xs: 0.85, sm: 1.5 },
                '& .MuiButton-startIcon': { ml: 0, mr: { xs: 0, sm: 0.75 } },
              }}
            >
              <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                {saveStatus === 'saving' ? 'Saving...' : 'Save'}
              </Box>
            </Button>

            {canDownload && (
              <Button
                size="small"
                variant="outlined"
                startIcon={
                  downloading ? (
                    <CircularProgress size={13} />
                  ) : (
                    <DownloadOutlinedIcon sx={{ fontSize: 15 }} />
                  )
                }
                disabled={loading || Boolean(loadError) || downloading}
                onClick={handleDownload}
                sx={{
                  minWidth: { xs: 34, sm: 'auto' },
                  px: { xs: 0.85, sm: 1.5 },
                  '& .MuiButton-startIcon': { ml: 0, mr: { xs: 0, sm: 0.75 } },
                }}
              >
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                  {downloading ? 'Preparing...' : 'Download'}
                </Box>
              </Button>
            )}

            <Tooltip title="Close editor">
              <span>
                <IconButton
                  size="small"
                  onClick={handleRequestClose}
                  disabled={saveStatus === 'saving'}
                  aria-label="close word editor"
                  sx={{ border: '1px solid #E5E7EB', borderRadius: 1.5 }}
                >
                  <CloseIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        </Box>

        {/* Compact Google Docs-style Formatting Toolbar */}
        <Box
          sx={{
            height: 46,
            minHeight: 46,
            maxHeight: 46,
            px: { xs: 1, sm: 2 },
            bgcolor: '#F8FAFC',
            borderBottom: '1px solid #E5E7EB',
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            flexShrink: 0,
            overflowX: 'auto',
            overflowY: 'hidden',
            whiteSpace: 'nowrap',
            scrollbarWidth: 'thin',
          }}
        >
          <input
            ref={imageInputRef}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/gif,image/bmp"
            onChange={handleInsertImageFile}
          />

          <ToolbarIconButton
            title="Undo (Ctrl+Z)"
            disabled={controlsDisabled || !editor?.can().undo()}
            onClick={() => editor?.chain().focus().undo().run()}
          >
            <UndoIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>
          <ToolbarIconButton
            title="Redo (Ctrl+Y)"
            disabled={controlsDisabled || !editor?.can().redo()}
            onClick={() => editor?.chain().focus().redo().run()}
          >
            <RedoIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} />

          <Select
            size="small"
            value={getCurrentBlockValue()}
            disabled={controlsDisabled}
            onChange={(e) => handleBlockChange(e.target.value)}
            sx={{
              height: 28,
              minWidth: 112,
              fontSize: '0.78rem',
              bgcolor: '#FFFFFF',
              '& .MuiSelect-select': { py: 0.25, px: 1 },
            }}
          >
            <MenuItem value="p" sx={{ fontSize: '0.82rem' }}>Normal text</MenuItem>
            <MenuItem value="h1" sx={{ fontSize: '0.95rem', fontWeight: 700 }}>Heading 1</MenuItem>
            <MenuItem value="h2" sx={{ fontSize: '0.88rem', fontWeight: 700 }}>Heading 2</MenuItem>
            <MenuItem value="h3" sx={{ fontSize: '0.82rem', fontWeight: 600 }}>Heading 3</MenuItem>
            <MenuItem value="quote" sx={{ fontSize: '0.82rem', fontStyle: 'italic' }}>Quote</MenuItem>
          </Select>

          <Select
            size="small"
            value={FONT_FAMILIES.includes(currentFontFamily) ? currentFontFamily : 'Calibri'}
            disabled={controlsDisabled}
            onChange={(e) => editor?.chain().focus().setFontFamily(e.target.value).run()}
            sx={{
              height: 28,
              minWidth: 116,
              fontSize: '0.78rem',
              bgcolor: '#FFFFFF',
              '& .MuiSelect-select': { py: 0.25, px: 1 },
            }}
          >
            {FONT_FAMILIES.map((f) => (
              <MenuItem key={f} value={f} sx={{ fontFamily: f, fontSize: '0.82rem' }}>
                {f}
              </MenuItem>
            ))}
          </Select>

          <Select
            size="small"
            value={FONT_SIZES.includes(currentFontSize) ? currentFontSize : '11pt'}
            disabled={controlsDisabled}
            onChange={(e) => editor?.chain().focus().setFontSize(e.target.value).run()}
            sx={{
              height: 28,
              minWidth: 68,
              fontSize: '0.78rem',
              bgcolor: '#FFFFFF',
              '& .MuiSelect-select': { py: 0.25, px: 0.9 },
            }}
          >
            {FONT_SIZES.map((s) => (
              <MenuItem key={s} value={s} sx={{ fontSize: '0.82rem' }}>
                {s}
              </MenuItem>
            ))}
          </Select>

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} />

          <ToolbarIconButton
            title="Bold (Ctrl+B)"
            active={Boolean(editor?.isActive('bold'))}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleBold().run()}
          >
            <FormatBoldIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>
          <ToolbarIconButton
            title="Italic (Ctrl+I)"
            active={Boolean(editor?.isActive('italic'))}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
          >
            <FormatItalicIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>
          <ToolbarIconButton
            title="Underline (Ctrl+U)"
            active={Boolean(editor?.isActive('underline'))}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
          >
            <FormatUnderlinedIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>
          <ToolbarIconButton
            title="Strikethrough"
            active={Boolean(editor?.isActive('strike'))}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleStrike().run()}
          >
            <FormatStrikethroughIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>

          <ToolbarIconButton
            title="Text color"
            disabled={controlsDisabled}
            onClick={(e) => setColorAnchor(e.currentTarget)}
          >
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <FormatColorTextIcon sx={{ fontSize: 16 }} />
              <Box sx={{ width: 14, height: 2.5, borderRadius: 1, bgcolor: currentTextColor, mt: -0.25 }} />
            </Box>
          </ToolbarIconButton>

          <ToolbarIconButton
            title="Highlight color"
            active={Boolean(editor?.isActive('highlight'))}
            disabled={controlsDisabled}
            onClick={(e) => setHighlightAnchor(e.currentTarget)}
          >
            <HighlightOutlinedIcon sx={{ fontSize: 16 }} />
          </ToolbarIconButton>

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} />

          <ToolbarIconButton
            title="Align left"
            active={Boolean(editor?.isActive({ textAlign: 'left' }))}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().setTextAlign('left').run()}
          >
            <FormatAlignLeftIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>
          <ToolbarIconButton
            title="Align center"
            active={Boolean(editor?.isActive({ textAlign: 'center' }))}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().setTextAlign('center').run()}
          >
            <FormatAlignCenterIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>
          <ToolbarIconButton
            title="Align right"
            active={Boolean(editor?.isActive({ textAlign: 'right' }))}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().setTextAlign('right').run()}
          >
            <FormatAlignRightIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>
          <ToolbarIconButton
            title="Justify"
            active={Boolean(editor?.isActive({ textAlign: 'justify' }))}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().setTextAlign('justify').run()}
          >
            <FormatAlignJustifyIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} />

          <ToolbarIconButton
            title="Bulleted list"
            active={Boolean(editor?.isActive('bulletList'))}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
          >
            <FormatListBulletedIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>
          <ToolbarIconButton
            title="Numbered list"
            active={Boolean(editor?.isActive('orderedList'))}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          >
            <FormatListNumberedIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} />

          <ToolbarIconButton
            title="Insert table (3×3)"
            disabled={controlsDisabled}
            onClick={() =>
              editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
          >
            <TableChartOutlinedIcon sx={{ fontSize: 16 }} />
          </ToolbarIconButton>

          {isInTable && (
            <>
              <Button
                size="small"
                variant="text"
                startIcon={<AddIcon sx={{ fontSize: 13 }} />}
                disabled={controlsDisabled}
                onClick={() => editor?.chain().focus().addRowAfter().run()}
                sx={{ minHeight: 26, py: 0.1, px: 0.75, fontSize: '0.72rem' }}
              >
                Row
              </Button>
              <Button
                size="small"
                variant="text"
                startIcon={<AddIcon sx={{ fontSize: 13 }} />}
                disabled={controlsDisabled}
                onClick={() => editor?.chain().focus().addColumnAfter().run()}
                sx={{ minHeight: 26, py: 0.1, px: 0.75, fontSize: '0.72rem' }}
              >
                Col
              </Button>
              <ToolbarIconButton
                title="Delete row"
                disabled={controlsDisabled}
                onClick={() => editor?.chain().focus().deleteRow().run()}
              >
                <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, color: 'error.main' }}>-R</Typography>
              </ToolbarIconButton>
              <ToolbarIconButton
                title="Delete column"
                disabled={controlsDisabled}
                onClick={() => editor?.chain().focus().deleteColumn().run()}
              >
                <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, color: 'error.main' }}>-C</Typography>
              </ToolbarIconButton>
              <ToolbarIconButton
                title="Delete table"
                color="error"
                disabled={controlsDisabled}
                onClick={() => editor?.chain().focus().deleteTable().run()}
              >
                <DeleteOutlineOutlinedIcon sx={{ fontSize: 15 }} />
              </ToolbarIconButton>
            </>
          )}

          <ToolbarIconButton
            title="Insert image"
            disabled={controlsDisabled}
            onClick={() => imageInputRef.current?.click()}
          >
            <ImageOutlinedIcon sx={{ fontSize: 16 }} />
          </ToolbarIconButton>

          <ToolbarIconButton
            title="Insert / edit hyperlink"
            active={Boolean(editor?.isActive('link'))}
            disabled={controlsDisabled}
            onClick={openLinkDialog}
          >
            <LinkOutlinedIcon sx={{ fontSize: 17 }} />
          </ToolbarIconButton>
          {editor?.isActive('link') && (
            <ToolbarIconButton
              title="Remove hyperlink"
              disabled={controlsDisabled}
              onClick={() => editor?.chain().focus().extendMarkRange('link').unsetLink().run()}
            >
              <LinkOffOutlinedIcon sx={{ fontSize: 16 }} />
            </ToolbarIconButton>
          )}

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} />

          <ToolbarIconButton
            title="Clear formatting"
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
          >
            <FormatClearIcon sx={{ fontSize: 16 }} />
          </ToolbarIconButton>
        </Box>

        {/* Scrollable Document Area */}
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            minWidth: 0,
            overflow: 'auto',
            bgcolor: '#E8EDF3',
            p: { xs: 1.5, sm: 2.5, md: 3 },
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 1.5,
          }}
        >
          {loadError ? (
            <Box sx={{ my: 6, maxWidth: 480, width: '100%', textAlign: 'center' }}>
              <Alert severity="error" sx={{ mb: 2, textAlign: 'left' }}>
                {loadError}
              </Alert>
              <Button variant="contained" size="small" onClick={handleForceClose}>
                Close Editor
              </Button>
            </Box>
          ) : (
            <>
              {saveError && (
                <Alert
                  severity={saveStatus === 'conflict' ? 'warning' : 'error'}
                  sx={{ width: '100%', maxWidth: 816, flexShrink: 0 }}
                  action={
                    saveStatus === 'conflict' ? (
                      <Button
                        size="small"
                        color="inherit"
                        startIcon={<RefreshIcon sx={{ fontSize: 15 }} />}
                        onClick={() => loadDocument(fileRef.current)}
                      >
                        Reload Latest
                      </Button>
                    ) : undefined
                  }
                  onClose={saveStatus === 'conflict' || saveStatus === 'revoked' ? undefined : () => setSaveError('')}
                >
                  {saveError}
                </Alert>
              )}

              {showWarnings && warnings.length > 0 && !loading && (
                <Alert
                  severity="info"
                  onClose={() => setShowWarnings(false)}
                  sx={{ width: '100%', maxWidth: 816, flexShrink: 0 }}
                >
                  <strong>Compatibility notice:</strong> {warnings.join(' ')}
                </Alert>
              )}

              {loading ? (
                <Box
                  sx={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 1.5,
                    py: 8,
                  }}
                >
                  <CircularProgress size={30} />
                  <Typography variant="subtitle2" sx={{ color: '#101828' }}>
                    Preparing document editor...
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Verifying your edit permission and decrypting the document.
                  </Typography>
                </Box>
              ) : (
                <Box
                  sx={{
                    width: '100%',
                    maxWidth: 816,
                    minHeight: 1056,
                    bgcolor: '#FFFFFF',
                    borderRadius: 1,
                    boxShadow: '0 2px 14px rgba(16, 24, 40, 0.12)',
                    border: '1px solid #E2E8F0',
                    px: { xs: 2.5, sm: 5, md: '72px' },
                    py: { xs: 3, sm: 5, md: '64px' },
                    flexShrink: 0,
                    boxSizing: 'border-box',
                    '& .ProseMirror': {
                      outline: 'none',
                      minHeight: 900,
                      fontFamily: 'Calibri, Arial, Inter, sans-serif',
                      fontSize: '11pt',
                      lineHeight: 1.55,
                      color: '#1E293B',
                      wordBreak: 'break-word',
                    },
                    '& .ProseMirror p': {
                      marginTop: 0,
                      marginBottom: '0.65em',
                    },
                    '& .ProseMirror h1': {
                      fontSize: '1.75rem',
                      fontWeight: 700,
                      color: '#101828',
                      margin: '0.6em 0 0.35em',
                      lineHeight: 1.25,
                    },
                    '& .ProseMirror h2': {
                      fontSize: '1.35rem',
                      fontWeight: 700,
                      color: '#101828',
                      margin: '0.6em 0 0.3em',
                      lineHeight: 1.3,
                    },
                    '& .ProseMirror h3': {
                      fontSize: '1.1rem',
                      fontWeight: 600,
                      color: '#1E293B',
                      margin: '0.5em 0 0.25em',
                    },
                    '& .ProseMirror ul, & .ProseMirror ol': {
                      paddingLeft: '1.5rem',
                      margin: '0.35em 0 0.7em',
                    },
                    '& .ProseMirror blockquote': {
                      borderLeft: '3px solid #4F6BED',
                      bgcolor: '#F8FAFC',
                      margin: '0.75em 0',
                      padding: '0.5em 1em',
                      color: '#334155',
                      fontStyle: 'italic',
                    },
                    '& .ProseMirror a': {
                      color: '#2563EB',
                      textDecoration: 'underline',
                    },
                    '& .ProseMirror img': {
                      maxWidth: '100%',
                      height: 'auto',
                      borderRadius: 1,
                      margin: '0.5em 0',
                    },
                    '& .ProseMirror table': {
                      borderCollapse: 'collapse',
                      width: '100%',
                      margin: '0.85em 0',
                      tableLayout: 'fixed',
                    },
                    '& .ProseMirror th, & .ProseMirror td': {
                      border: '1px solid #CBD5E1',
                      padding: '6px 10px',
                      verticalAlign: 'top',
                      minWidth: 50,
                    },
                    '& .ProseMirror th': {
                      backgroundColor: '#F1F5F9',
                      fontWeight: 600,
                      color: '#101828',
                    },
                    '& .ProseMirror .selectedCell::after': {
                      content: '""',
                      position: 'absolute',
                      inset: 0,
                      background: 'rgba(79, 107, 237, 0.14)',
                      pointerEvents: 'none',
                    },
                    '& .ProseMirror td, & .ProseMirror th': {
                      position: 'relative',
                    },
                  }}
                >
                  <EditorContent editor={editor} />
                </Box>
              )}
            </>
          )}
        </Box>
      </Dialog>

      {/* Text Color Popover */}
      <Popover
        open={Boolean(colorAnchor)}
        anchorEl={colorAnchor}
        onClose={() => setColorAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <Box sx={{ p: 1.5, width: 196 }}>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 1 }}>
            Text color
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 0.75 }}>
            {TEXT_COLORS.map((hex) => (
              <Box
                key={hex}
                onClick={() => {
                  editor?.chain().focus().setColor(hex).run();
                  setColorAnchor(null);
                }}
                sx={{
                  width: 24,
                  height: 24,
                  borderRadius: 1,
                  bgcolor: hex,
                  cursor: 'pointer',
                  border: '1px solid rgba(16,24,40,0.16)',
                  '&:hover': { transform: 'scale(1.1)' },
                }}
              />
            ))}
          </Box>
          <Button
            size="small"
            fullWidth
            sx={{ mt: 1, fontSize: '0.75rem' }}
            onClick={() => {
              editor?.chain().focus().unsetColor().run();
              setColorAnchor(null);
            }}
          >
            Reset color
          </Button>
        </Box>
      </Popover>

      {/* Highlight Color Popover */}
      <Popover
        open={Boolean(highlightAnchor)}
        anchorEl={highlightAnchor}
        onClose={() => setHighlightAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <Box sx={{ p: 1.5, width: 176 }}>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 1 }}>
            Highlight color
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 0.75 }}>
            {HIGHLIGHT_COLORS.map((hex) => (
              <Box
                key={hex}
                onClick={() => {
                  editor?.chain().focus().toggleHighlight({ color: hex }).run();
                  setHighlightAnchor(null);
                }}
                sx={{
                  width: 24,
                  height: 24,
                  borderRadius: 1,
                  bgcolor: hex,
                  cursor: 'pointer',
                  border: '1px solid rgba(16,24,40,0.14)',
                  '&:hover': { transform: 'scale(1.1)' },
                }}
              />
            ))}
          </Box>
          <Button
            size="small"
            fullWidth
            sx={{ mt: 1, fontSize: '0.75rem' }}
            onClick={() => {
              editor?.chain().focus().unsetHighlight().run();
              setHighlightAnchor(null);
            }}
          >
            Remove highlight
          </Button>
        </Box>
      </Popover>

      {/* Hyperlink Dialog */}
      <Dialog open={linkDialogOpen} onClose={() => setLinkDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ borderBottom: '1px solid #E5E7EB' }}>Insert Hyperlink</DialogTitle>
        <DialogContent sx={{ pt: '16px !important' }}>
          <TextField
            autoFocus
            fullWidth
            size="small"
            label="URL"
            placeholder="https://example.com"
            value={linkUrlInput}
            onChange={(e) => {
              setLinkUrlInput(e.target.value);
              setLinkError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              }
            }}
            error={Boolean(linkError)}
            helperText={linkError || 'Leave empty to remove the existing link.'}
          />
        </DialogContent>
        <DialogActions sx={{ borderTop: '1px solid #E5E7EB' }}>
          <Button size="small" onClick={() => setLinkDialogOpen(false)}>
            Cancel
          </Button>
          <Button size="small" variant="contained" onClick={applyLink}>
            Apply
          </Button>
        </DialogActions>
      </Dialog>

      {/* Unsaved Changes Confirmation */}
      <Dialog open={confirmCloseOpen} onClose={() => setConfirmCloseOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ borderBottom: '1px solid #E5E7EB' }}>Unsaved Changes</DialogTitle>
        <DialogContent sx={{ pt: '16px !important' }}>
          <Typography variant="body2" color="text.secondary">
            {saveStatus === 'conflict'
              ? 'This document has a version conflict. Closing now will discard your local edits.'
              : 'You have unsaved edits in this Word document. Save your changes before closing?'}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ borderTop: '1px solid #E5E7EB' }}>
          <Button size="small" onClick={() => setConfirmCloseOpen(false)}>
            Keep Editing
          </Button>
          <Button size="small" color="error" onClick={handleForceClose}>
            Discard
          </Button>
          {saveStatus !== 'conflict' && saveStatus !== 'revoked' && (
            <Button size="small" variant="contained" onClick={handleSaveAndClose}>
              Save &amp; Close
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
}

export default DocxEditorDialog;

