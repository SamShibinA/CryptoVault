import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  Box,
  Typography,
  Alert,
  Button,
  CircularProgress,
} from '@mui/material';
import { Workbook } from '@fortune-sheet/react';
import '@fortune-sheet/react/dist/index.css';
import {
  fetchFileForEditing,
  saveExcelWorkbook,
  MAX_FILE_SIZE_BYTES,
} from '../../services/fileService.js';
import {
  importExcelToFortuneSheets,
  exportFortuneSheetsToExcelBlob,
  serializeSheetsSnapshot,
} from '../../utils/excelConverter.js';

const AUTOSAVE_DEBOUNCE_MS = 3000;

const SPREADSHEET_TOOLBAR_ITEMS = [
  'undo',
  'redo',
  'format-painter',
  'clear-format',
  '|',
  'currency-format',
  'percentage-format',
  'number-decrease',
  'number-increase',
  'format',
  '|',
  'font',
  '|',
  'font-size',
  '|',
  'bold',
  'italic',
  'strike-through',
  'underline',
  '|',
  'font-color',
  'background',
  'border',
  'merge-cell',
  '|',
  'horizontal-align',
  'vertical-align',
  'text-wrap',
  '|',
  'freeze',
  'quick-formula',
  'search',
];

/**
 * Full Excel-like canvas spreadsheet editing panel powered by FortuneSheet + ExcelJS.
 * Rendered inside FileEditDialog Tab 1 ("Spreadsheet Editor").
 * Strictly avoids saving on open, load, selection, scroll, zoom, or worksheet switch.
 */
const SpreadsheetEditor = forwardRef(function SpreadsheetEditor(
  {
    file,
    reloadNonce = 0,
    visible = true,
    onStateChange,
    onSaved,
  },
  ref
) {
  const workbookRef = useRef(null);
  const autosaveTimerRef = useRef(null);
  const settleTimerRef = useRef(null);
  const isInitializingRef = useRef(false);
  const isSavingRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const dirtyRef = useRef(false);
  const canSaveRef = useRef(true);
  const baselineSnapshotRef = useRef('');
  const latestSheetsRef = useRef(null);
  const versionRef = useRef(file?.version || 1);
  const fileRef = useRef(file);
  const isMountedRef = useRef(true);

  const [sheetsData, setSheetsData] = useState(null);
  const [workbookKey, setWorkbookKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saveStatus, setSaveStatus] = useState('idle'); // 'idle' | 'saved' | 'dirty' | 'saving' | 'error' | 'conflict' | 'revoked'
  const [warnings, setWarnings] = useState([]);
  const [showWarnings, setShowWarnings] = useState(true);

  const clearAutosaveTimer = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearAutosaveTimer();
      clearSettleTimer();
    };
  }, [clearAutosaveTimer, clearSettleTimer]);

  useEffect(() => {
    if (file) {
      fileRef.current = file;
    }
  }, [file]);

  // Redraw canvas cleanly when switching back from Upload & Replace tab
  useEffect(() => {
    if (!visible || loading || loadError) return;
    const t = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 60);
    return () => clearTimeout(t);
  }, [visible, loading, loadError]);

  const performSaveRef = useRef(null);

  const scheduleAutosave = useCallback(() => {
    clearAutosaveTimer();
    if (!canSaveRef.current) return;
    autosaveTimerRef.current = setTimeout(() => {
      performSaveRef.current?.({ isAuto: true });
    }, AUTOSAVE_DEBOUNCE_MS);
  }, [clearAutosaveTimer]);

  const loadExistingWorkbook = useCallback(
    async (targetFile) => {
      if (!targetFile?._id) return;

      clearAutosaveTimer();
      clearSettleTimer();
      isInitializingRef.current = true;
      dirtyRef.current = false;
      pendingSaveRef.current = false;
      canSaveRef.current = true;

      setLoading(true);
      setLoadError('');
      setSaveError('');
      setWarnings([]);
      setShowWarnings(true);
      setSaveStatus('idle');
      setSheetsData(null);

      onStateChange?.({
        loading: true,
        isDirty: false,
        saveStatus: 'idle',
        version: targetFile.version || 1,
        error: '',
      });

      try {
        const { blob, version } = await fetchFileForEditing(targetFile._id);
        const arrayBuffer = await blob.arrayBuffer();
        const { sheets, warnings: importWarnings } = await importExcelToFortuneSheets(
          new Uint8Array(arrayBuffer),
          targetFile.originalName
        );

        if (!isMountedRef.current) return;

        versionRef.current = version;
        latestSheetsRef.current = sheets;
        setWarnings(importWarnings);
        setSheetsData(sheets);
        setWorkbookKey((k) => k + 1);
        setLoading(false);

        // Allow FortuneSheet to mount and run initial formula calculations before snapshotting baseline
        settleTimerRef.current = setTimeout(() => {
          settleTimerRef.current = null;
          if (!isMountedRef.current) return;
          const mountedSheets = workbookRef.current?.getAllSheets?.() || latestSheetsRef.current || sheets;
          latestSheetsRef.current = mountedSheets;
          baselineSnapshotRef.current = serializeSheetsSnapshot(mountedSheets);
          dirtyRef.current = false;
          isInitializingRef.current = false;
          setSaveStatus('saved');
          onStateChange?.({
            loading: false,
            isDirty: false,
            saveStatus: 'saved',
            version,
            error: '',
          });
        }, 350);
      } catch (err) {
        if (!isMountedRef.current) return;
        isInitializingRef.current = false;
        canSaveRef.current = false;
        dirtyRef.current = false;
        const msg = err.message || 'Unable to open this Excel workbook for editing.';
        setLoadError(msg);
        setLoading(false);
        setSaveStatus('error');
        onStateChange?.({
          loading: false,
          isDirty: false,
          saveStatus: 'error',
          version: versionRef.current,
          error: msg,
        });
      }
    },
    [clearAutosaveTimer, clearSettleTimer, onStateChange]
  );

  // Load strictly once per file ID (or after successful Upload & Replace bumps reloadNonce)
  useEffect(() => {
    if (!file?._id) return undefined;
    loadExistingWorkbook(file);
    return () => {
      clearAutosaveTimer();
      clearSettleTimer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file?._id, reloadNonce]);

  const handleWorkbookChange = useCallback(
    (nextSheets) => {
      latestSheetsRef.current = nextSheets;
      if (isInitializingRef.current || !canSaveRef.current) return;

      const currentSnap = serializeSheetsSnapshot(nextSheets);
      const changed = currentSnap !== baselineSnapshotRef.current;

      if (!changed) {
        clearAutosaveTimer();
        dirtyRef.current = false;
        setSaveError('');
        setSaveStatus((prev) => (prev === 'saving' ? prev : 'saved'));
        onStateChange?.({
          loading: false,
          isDirty: false,
          saveStatus: 'saved',
          version: versionRef.current,
          error: '',
        });
        return;
      }

      dirtyRef.current = true;
      setSaveError('');
      setSaveStatus((prev) => (prev === 'saving' ? prev : 'dirty'));
      onStateChange?.({
        loading: false,
        isDirty: true,
        saveStatus: 'dirty',
        version: versionRef.current,
        error: '',
      });
      scheduleAutosave();
    },
    [clearAutosaveTimer, scheduleAutosave, onStateChange]
  );

  const performSave = useCallback(
    async ({ isAuto = false } = {}) => {
      const target = fileRef.current;
      if (!target?._id || isInitializingRef.current || !canSaveRef.current) return false;
      if (isAuto && !dirtyRef.current) return false;

      if (isSavingRef.current) {
        pendingSaveRef.current = true;
        return false;
      }

      const activeSheets = workbookRef.current?.getAllSheets?.() || latestSheetsRef.current;
      if (!activeSheets || activeSheets.length === 0) return false;

      const savingSnapshot = serializeSheetsSnapshot(activeSheets);
      if (savingSnapshot === baselineSnapshotRef.current) {
        clearAutosaveTimer();
        dirtyRef.current = false;
        if (isMountedRef.current) {
          setSaveStatus('saved');
          onStateChange?.({
            loading: false,
            isDirty: false,
            saveStatus: 'saved',
            version: versionRef.current,
            error: '',
          });
        }
        return false;
      }

      clearAutosaveTimer();
      isSavingRef.current = true;
      pendingSaveRef.current = false;

      if (isMountedRef.current) {
        setSaveStatus('saving');
        setSaveError('');
        onStateChange?.({
          loading: false,
          isDirty: true,
          saveStatus: 'saving',
          version: versionRef.current,
          error: '',
        });
      }

      try {
        const excelBlob = await exportFortuneSheetsToExcelBlob(activeSheets, target.originalName);
        if (excelBlob.size > MAX_FILE_SIZE_BYTES) {
          throw new Error('Updated workbook exceeds the 15 MB maximum file size limit.');
        }

        const res = await saveExcelWorkbook(target._id, excelBlob, target.originalName, {
          expectedVersion: versionRef.current,
        });

        const updatedFile = res.file;
        const nextVersion = updatedFile?.version || versionRef.current + 1;
        versionRef.current = nextVersion;
        if (updatedFile) {
          fileRef.current = { ...fileRef.current, ...updatedFile };
        }

        baselineSnapshotRef.current = savingSnapshot;
        const currentSheets = workbookRef.current?.getAllSheets?.() || latestSheetsRef.current || activeSheets;
        const stillDirty = serializeSheetsSnapshot(currentSheets) !== baselineSnapshotRef.current;
        dirtyRef.current = stillDirty;

        if (isMountedRef.current) {
          const nextStatus = stillDirty ? 'dirty' : 'saved';
          setSaveStatus(nextStatus);
          setSaveError('');
          onStateChange?.({
            loading: false,
            isDirty: stillDirty,
            saveStatus: nextStatus,
            version: nextVersion,
            error: '',
          });
          onSaved?.(updatedFile);
        }
        return true;
      } catch (err) {
        dirtyRef.current = true;
        const msg = err.message || 'Save failed. Your unsaved edits are still preserved.';
        if (!isMountedRef.current) return false;

        if (err.status === 409 || err.code === 'VERSION_CONFLICT') {
          canSaveRef.current = false;
          setSaveStatus('conflict');
          setSaveError(msg);
          onStateChange?.({ loading: false, isDirty: true, saveStatus: 'conflict', version: versionRef.current, error: msg });
        } else if (err.status === 403) {
          canSaveRef.current = false;
          setSaveStatus('revoked');
          setSaveError(msg);
          onStateChange?.({ loading: false, isDirty: true, saveStatus: 'revoked', version: versionRef.current, error: msg });
        } else {
          setSaveStatus('error');
          setSaveError(msg);
          onStateChange?.({ loading: false, isDirty: true, saveStatus: 'error', version: versionRef.current, error: msg });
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
    [clearAutosaveTimer, scheduleAutosave, onStateChange, onSaved]
  );

  useEffect(() => {
    performSaveRef.current = performSave;
  }, [performSave]);

  useImperativeHandle(
    ref,
    () => ({
      save: () => performSave({ isAuto: false }),
      reload: () => loadExistingWorkbook(fileRef.current),
      isDirty: () => dirtyRef.current,
    }),
    [performSave, loadExistingWorkbook]
  );

  return (
    <Box
      sx={{
        display: visible ? 'flex' : 'none',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        gap: 1,
      }}
    >
      {showWarnings && warnings.length > 0 && !loading && !loadError && (
        <Alert
          severity="info"
          onClose={() => setShowWarnings(false)}
          sx={{ flexShrink: 0 }}
        >
          <strong>Compatibility notice:</strong> {warnings.join(' ')}
        </Alert>
      )}

      {saveError && saveStatus !== 'conflict' && (
        <Alert
          severity="error"
          onClose={saveStatus === 'revoked' ? undefined : () => setSaveError('')}
          sx={{ flexShrink: 0 }}
        >
          {saveError}
        </Alert>
      )}

      {saveStatus === 'conflict' && (
        <Alert
          severity="warning"
          sx={{ flexShrink: 0 }}
          action={
            <Button size="small" color="inherit" onClick={() => loadExistingWorkbook(fileRef.current)}>
              Reload Latest
            </Button>
          }
        >
          {saveError}
        </Alert>
      )}

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          position: 'relative',
          border: '1px solid #CBD5E1',
          borderRadius: 1.5,
          overflow: 'hidden',
          bgcolor: '#FFFFFF',
          '& .fortune-sheet-container': {
            height: '100% !important',
            width: '100% !important',
          },
        }}
      >
        {loadError ? (
          <Box
            sx={{
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              p: 3,
            }}
          >
            <Alert severity="error" sx={{ maxWidth: 480 }}>
              {loadError}
            </Alert>
          </Box>
        ) : loading || !sheetsData ? (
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
        ) : (
          <Workbook
            key={workbookKey}
            ref={workbookRef}
            data={sheetsData}
            onChange={handleWorkbookChange}
            allowEdit={saveStatus !== 'conflict' && saveStatus !== 'revoked'}
            showToolbar
            showFormulaBar
            showSheetTabs
            enableAddRow
            enableAddBackTop={false}
            toolbarItems={SPREADSHEET_TOOLBAR_ITEMS}
          />
        )}
      </Box>
    </Box>
  );
});

export default SpreadsheetEditor;

