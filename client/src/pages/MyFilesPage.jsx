import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Chip,
  Alert,
  Skeleton,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  ToggleButton,
  ToggleButtonGroup,
  IconButton,
  Tooltip,
  Checkbox,
  Divider,
  CircularProgress,
  Menu,
  ListItemIcon,
  ListItemText,
} from '@mui/material';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import ViewListOutlinedIcon from '@mui/icons-material/ViewListOutlined';
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import {
  listFiles,
  getFileDetails,
  deleteFile,
  bulkDeleteFiles,
  triggerFileDownload,
} from '../services/fileService.js';
import EmptyState from '../components/dashboard/EmptyState.jsx';
import PrimaryActionButton from '../components/dashboard/PrimaryActionButton.jsx';
import FileTypeBadge, { ExplorerFileIcon } from '../components/dashboard/FileTypeBadge.jsx';
import FileUploadDialog from '../components/dashboard/FileUploadDialog.jsx';
import FileDetailsDialog from '../components/dashboard/FileDetailsDialog.jsx';
import FileViewerDialog from '../components/dashboard/FileViewerDialog.jsx';
import FileEditDialog from '../components/dashboard/FileEditDialog.jsx';
import DeleteConfirmDialog from '../components/dashboard/DeleteConfirmDialog.jsx';
import { formatBytes, formatDateTime } from '../utils/formatters.js';
import { getProtectionLabel } from '../utils/displayText.js';
import useAuth from '../hooks/useAuth.js';

function MyFilesPage() {
  const { user } = useAuth();
  const userPrefs = user?.preferences || {};
  const [files, setFiles] = useState([]);
  const [availableTypes, setAvailableTypes] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState(() => userPrefs.defaultSortBy || 'date');
  const [sortOrder, setSortOrder] = useState(() => userPrefs.defaultSortOrder || 'desc');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [viewMode, setViewMode] = useState(() => {
    if (userPrefs.defaultFileView === 'grid' || userPrefs.defaultFileView === 'list') {
      return userPrefs.defaultFileView;
    }
    try {
      const saved = localStorage.getItem('cryptovault_my_files_view');
      return saved === 'grid' || saved === 'list' ? saved : 'list';
    } catch {
      return 'list';
    }
  });
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [menuFile, setMenuFile] = useState(null);

  const handleViewModeChange = (_e, nextView) => {
    if (!nextView) return;
    setViewMode(nextView);
    try {
      localStorage.setItem('cryptovault_my_files_view', nextView);
    } catch {
      // Ignore storage errors
    }
  };

  const handleOpenFileMenu = (event, file) => {
    event.stopPropagation();
    setMenuAnchor(event.currentTarget);
    setMenuFile(file);
  };

  const handleCloseFileMenu = () => {
    setMenuAnchor(null);
    setMenuFile(null);
  };

  const [selectedIds, setSelectedIds] = useState([]);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsFile, setDetailsFile] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [viewerFile, setViewerFile] = useState(null);
  const [editFileTarget, setEditFileTarget] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const isDocxFile = (file) =>
    (file?.fileExtension || file?.originalName?.split('.').pop() || '').toLowerCase() === 'docx';

  const isExcelFile = (file) => {
    const ext = (file?.fileExtension || file?.originalName?.split('.').pop() || '').toLowerCase();
    return ext === 'xlsx' || ext === 'xls';
  };

  const canWriteFile = (file) =>
    !file?.permissions || Boolean(file.permissions.canWrite);

  const handleOpenEdit = (file) => {
    if (!file || !canWriteFile(file)) return;
    setEditFileTarget(file);
  };

  const handleDownload = async (file) => {
    setDownloadingId(file._id);
    setError('');
    try {
      await triggerFileDownload(file);
    } catch (err) {
      setError(err.message || 'Unable to download file.');
    } finally {
      setDownloadingId(null);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listFiles({
        search,
        type: typeFilter,
        sortBy,
        sortOrder,
        page: page + 1,
        limit: rowsPerPage,
      });
      setFiles(res.files || []);
      setTotal(res.pagination?.total || 0);
      setAvailableTypes(res.availableTypes || []);
      setSelectedIds([]);
    } catch (err) {
      setError(err.message || 'Failed to load files.');
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, sortBy, sortOrder, page, rowsPerPage]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  const handleOpenDetails = async (file) => {
    setDetailsOpen(true);
    setDetailsFile(file);
    setDetailsError('');
    setDetailsLoading(true);
    try {
      const res = await getFileDetails(file._id);
      setDetailsFile(res.file);
    } catch (err) {
      setDetailsError(err.message || 'Failed to load file details.');
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleConfirmDelete = async (overrideTarget = null) => {
    const target = overrideTarget || deleteTarget;
    if (!target) return;
    setDeleting(true);
    setError('');
    try {
      const res = await deleteFile(target._id);
      setFeedback(res.message || 'File deleted successfully.');
      setDeleteTarget(null);
      setDetailsOpen(false);
      await loadFiles();
    } catch (err) {
      setError(err.message || 'Failed to delete file.');
    } finally {
      setDeleting(false);
    }
  };

  const requestDelete = (file) => {
    if (!file) return;
    if (userPrefs.confirmBeforeDelete === false) {
      handleConfirmDelete(file);
    } else {
      setDeleteTarget(file);
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setDeleting(true);
    setError('');
    try {
      const res = await bulkDeleteFiles(selectedIds);
      setFeedback(res.message || 'Selected files deleted.');
      setBulkDeleteOpen(false);
      await loadFiles();
    } catch (err) {
      setError(err.message || 'Failed to delete selected files.');
    } finally {
      setDeleting(false);
    }
  };

  const toggleSelectAll = (checked) => {
    setSelectedIds(checked ? files.map((f) => f._id) : []);
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allSelected = files.length > 0 && selectedIds.length === files.length;
  const someSelected = selectedIds.length > 0 && selectedIds.length < files.length;

  const getOwnerLabel = (file) => {
    if (typeof file?.owner === 'object' && file?.owner !== null) {
      return file.owner.fullName || file.owner.email || 'You';
    }
    return 'You';
  };

  return (
    <Box>
      {/* Header */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{
          width: '100%',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', sm: 'center' },
          mb: 2.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h4">My Files</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Browse, view, download, update, and organize your protected files.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
          {selectedIds.length > 0 && (
            <Button
              size="small"
              variant="outlined"
              color="error"
              startIcon={<DeleteOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
              onClick={() => setBulkDeleteOpen(true)}
              sx={{ height: 36, minHeight: 36, borderRadius: '8px' }}
            >
              Delete ({selectedIds.length})
            </Button>
          )}
          <PrimaryActionButton
            startIcon={<CloudUploadOutlinedIcon />}
            onClick={() => setUploadOpen(true)}
          >
            Upload File
          </PrimaryActionButton>
        </Stack>
      </Stack>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          onClose={() => setError('')}
          action={<Button color="inherit" size="small" onClick={loadFiles}>Retry</Button>}
        >
          {error}
        </Alert>
      )}
      {feedback && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setFeedback('')}>
          {feedback}
        </Alert>
      )}

      {/* Search & Filters */}
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={1.25}
        alignItems={{ xs: 'stretch', md: 'center' }}
        justifyContent="space-between"
        sx={{ mb: 2 }}
      >
        <TextField
          size="small"
          placeholder="Search files by name..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          sx={{ maxWidth: { md: 320 }, flexGrow: 1 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchOutlinedIcon sx={{ fontSize: 17, color: 'text.secondary' }} />
              </InputAdornment>
            ),
          }}
        />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems="center">
          <FormControl size="small" sx={{ minWidth: 130, width: { xs: '100%', sm: 'auto' } }}>
            <InputLabel>File Type</InputLabel>
            <Select
              label="File Type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(0);
              }}
            >
              <MenuItem value="all">All Types</MenuItem>
              <MenuItem value="document">Documents</MenuItem>
              <MenuItem value="image">Images</MenuItem>
              {availableTypes.length > 0 && <Divider />}
              {availableTypes.map((ext) => (
                <MenuItem key={ext} value={ext}>
                  {ext.toUpperCase()}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 130, width: { xs: '100%', sm: 'auto' } }}>
            <InputLabel>Sort By</InputLabel>
            <Select
              label="Sort By"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(0);
              }}
            >
              <MenuItem value="date">Upload Date</MenuItem>
              <MenuItem value="name">File Name</MenuItem>
              <MenuItem value="size">File Size</MenuItem>
            </Select>
          </FormControl>

          <Stack direction="row" spacing={0.75} alignItems="center">
            <Tooltip title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}>
              <IconButton
                size="small"
                onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                sx={{ border: '1px solid #D1D5DB', borderRadius: 1.5, p: 0.8 }}
                aria-label="toggle sort order"
              >
                {sortOrder === 'asc' ? <ArrowUpwardIcon sx={{ fontSize: 16 }} /> : <ArrowDownwardIcon sx={{ fontSize: 16 }} />}
              </IconButton>
            </Tooltip>

            <ToggleButtonGroup
              size="small"
              exclusive
              value={viewMode}
              onChange={handleViewModeChange}
              aria-label="view mode"
              sx={{
                '& .MuiToggleButton-root.Mui-selected': {
                  bgcolor: 'primary.main',
                  color: '#FFFFFF',
                  borderColor: 'primary.main',
                  '&:hover': { bgcolor: 'primary.dark' },
                },
              }}
            >
              <Tooltip title="Grid View (Large Icons)">
                <ToggleButton value="grid" aria-label="grid view" sx={{ py: 0.7, px: 1.25 }}>
                  <GridViewOutlinedIcon sx={{ fontSize: 17 }} />
                </ToggleButton>
              </Tooltip>
              <Tooltip title="Detailed View">
                <ToggleButton value="list" aria-label="detailed view" sx={{ py: 0.7, px: 1.25 }}>
                  <ViewListOutlinedIcon sx={{ fontSize: 17 }} />
                </ToggleButton>
              </Tooltip>
            </ToggleButtonGroup>
          </Stack>
        </Stack>
      </Stack>

      {/* Main Content */}
      <Card>
        <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
          {loading ? (
            <Box sx={{ p: 2.5 }}>
              <Skeleton height={42} />
              <Skeleton height={42} />
              <Skeleton height={42} />
            </Box>
          ) : files.length === 0 ? (
            <EmptyState
              icon={<FolderOutlinedIcon />}
              title={search || typeFilter !== 'all' ? 'No matching files found' : 'No files uploaded yet'}
              description={
                search || typeFilter !== 'all'
                  ? 'Try adjusting your search or file type filter.'
                  : 'Upload a document or image to protect and store it securely in the cloud.'
              }
              actionLabel={search || typeFilter !== 'all' ? 'Clear Filters' : 'Upload First File'}
              onAction={() => {
                if (search || typeFilter !== 'all') {
                  setSearchInput('');
                  setSearch('');
                  setTypeFilter('all');
                } else {
                  setUploadOpen(true);
                }
              }}
            />
          ) : viewMode === 'list' ? (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        checked={allSelected}
                        indeterminate={someSelected}
                        onChange={(e) => toggleSelectAll(e.target.checked)}
                        inputProps={{ 'aria-label': 'select all files' }}
                      />
                    </TableCell>
                    <TableCell>File Name</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Size</TableCell>
                    <TableCell>Uploaded</TableCell>
                    <TableCell>Owner</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {files.map((file) => {
                    const isSelected = selectedIds.includes(file._id);
                    return (
                      <TableRow key={file._id} hover selected={isSelected}>
                        <TableCell padding="checkbox">
                          <Checkbox
                            size="small"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(file._id)}
                            inputProps={{ 'aria-label': `select ${file.originalName}` }}
                          />
                        </TableCell>
                        <TableCell sx={{ maxWidth: 250 }}>
                          <Stack direction="row" spacing={1.25} alignItems="center">
                            <FileTypeBadge extension={file.fileExtension} fileName={file.originalName} size={30} />
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                                {file.originalName}
                              </Typography>
                              {(file.version || 1) > 1 && (
                                <Typography variant="caption" color="primary.main" sx={{ fontSize: '0.68rem' }}>
                                  v{file.version}
                                </Typography>
                              )}
                            </Box>
                          </Stack>
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={(file.fileExtension || 'file').toUpperCase()}
                            sx={{
                              bgcolor: (t) => (t.palette.mode === 'dark' ? 'rgba(148, 163, 184, 0.14)' : '#F1F5F9'),
                              color: 'text.secondary',
                            }}
                          />
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatBytes(file.sizeBytes)}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="caption" color="text.secondary">
                            {formatDateTime(file.uploadedAt || file.createdAt)}
                          </Typography>
                        </TableCell>
                        <TableCell>{getOwnerLabel(file)}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            icon={<LockOutlinedIcon sx={{ fontSize: '12px !important' }} />}
                            label={getProtectionLabel(file.isEncrypted)}
                            color={file.isEncrypted ? 'primary' : 'default'}
                            variant="outlined"
                          />
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Tooltip title="View">
                            <IconButton size="small" color="primary" onClick={() => setViewerFile(file)}>
                              <VisibilityOutlinedIcon sx={{ fontSize: 17 }} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Download">
                            <IconButton
                              size="small"
                              disabled={downloadingId === file._id}
                              onClick={() => handleDownload(file)}
                            >
                              {downloadingId === file._id ? (
                                <CircularProgress size={14} />
                              ) : (
                                <DownloadOutlinedIcon sx={{ fontSize: 17 }} />
                              )}
                            </IconButton>
                          </Tooltip>
                          <Tooltip
                            title={
                              !canWriteFile(file)
                                ? 'Edit permission not granted'
                                : isDocxFile(file)
                                ? 'Edit Document'
                                : isExcelFile(file)
                                ? 'Edit Spreadsheet'
                                : 'Edit / Update'
                            }
                          >
                            <span>
                              <IconButton
                                size="small"
                                color={(isDocxFile(file) || isExcelFile(file)) && canWriteFile(file) ? 'primary' : 'default'}
                                disabled={!canWriteFile(file)}
                                onClick={() => handleOpenEdit(file)}
                                aria-label={`edit ${file.originalName}`}
                              >
                                <EditOutlinedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Details">
                            <IconButton size="small" onClick={() => handleOpenDetails(file)}>
                              <InfoOutlinedIcon sx={{ fontSize: 17 }} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete">
                            <IconButton size="small" color="error" onClick={() => requestDelete(file)}>
                              <DeleteOutlineOutlinedIcon sx={{ fontSize: 17 }} />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Box
              sx={{
                p: { xs: 1.5, sm: 2.5 },
                display: 'grid',
                gridTemplateColumns: {
                  xs: 'repeat(2, minmax(0, 1fr))',
                  sm: 'repeat(3, minmax(0, 1fr))',
                  md: 'repeat(4, minmax(0, 1fr))',
                  lg: 'repeat(5, minmax(0, 1fr))',
                  xl: 'repeat(6, minmax(0, 1fr))',
                },
                gap: 1.75,
              }}
            >
              {files.map((file) => {
                const isSelected = selectedIds.includes(file._id);
                const isMenuOpen = Boolean(menuAnchor) && menuFile?._id === file._id;
                return (
                  <Tooltip
                    key={file._id}
                    title={file.originalName}
                    placement="bottom"
                    enterDelay={400}
                  >
                    <Box
                      role="button"
                      tabIndex={0}
                      onClick={() => setViewerFile(file)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setViewerFile(file);
                        }
                      }}
                      sx={{
                        position: 'relative',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'flex-start',
                        minWidth: 0,
                        height: 162,
                        px: 1.5,
                        pt: 3.25,
                        pb: 1.75,
                        borderRadius: 2,
                        cursor: 'pointer',
                        userSelect: 'none',
                        border: '1px solid',
                        borderColor: isSelected || isMenuOpen ? 'primary.main' : 'transparent',
                        bgcolor: isSelected
                          ? 'rgba(79, 107, 237, 0.08)'
                          : isMenuOpen
                          ? 'rgba(16, 24, 40, 0.04)'
                          : 'transparent',
                        transition: 'background-color 0.14s ease, border-color 0.14s ease',
                        '&:hover': {
                          bgcolor: isSelected ? 'rgba(79, 107, 237, 0.11)' : 'action.hover',
                          borderColor: isSelected ? 'primary.main' : 'divider',
                        },
                        '&:hover .cv-file-control, &:focus-within .cv-file-control': {
                          opacity: 1,
                        },
                      }}
                    >
                      {/* Top-left selection checkbox */}
                      <Checkbox
                        size="small"
                        className="cv-file-control"
                        checked={isSelected}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelectOne(file._id)}
                        inputProps={{ 'aria-label': `select ${file.originalName}` }}
                        sx={{
                          position: 'absolute',
                          top: 4,
                          left: 4,
                          p: 0.5,
                          opacity: isSelected ? 1 : 0,
                          transition: 'opacity 0.14s ease',
                        }}
                      />

                      {/* Top-right three-dot actions menu (always subtly visible so Edit is discoverable) */}
                      <IconButton
                        size="small"
                        className="cv-file-control"
                        title="Actions (View, Edit, Download)"
                        aria-label={`actions for ${file.originalName}`}
                        onClick={(e) => handleOpenFileMenu(e, file)}
                        sx={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          p: 0.5,
                          opacity: isMenuOpen || isSelected ? 1 : 0.72,
                          transition: 'opacity 0.14s ease',
                        }}
                      >
                        <MoreVertIcon sx={{ fontSize: 17 }} />
                      </IconButton>

                      {/* Large File Explorer Icon */}
                      <ExplorerFileIcon extension={file.fileExtension} fileName={file.originalName} />

                      {/* Centered Filename (2-line clamp) */}
                      <Typography
                        variant="body2"
                        sx={{
                          mt: 1.5,
                          width: '100%',
                          textAlign: 'center',
                          fontSize: '0.8rem',
                          fontWeight: 500,
                          lineHeight: 1.3,
                          color: 'text.primary',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          wordBreak: 'break-word',
                        }}
                      >
                        {file.originalName}
                      </Typography>
                    </Box>
                  </Tooltip>
                );
              })}
            </Box>
          )}

          {total > 0 && (
            <TablePagination
              component="div"
              count={total}
              page={page}
              onPageChange={(_e, nextPage) => setPage(nextPage)}
              rowsPerPage={rowsPerPage}
              onRowsPerPageChange={(e) => {
                setRowsPerPage(parseInt(e.target.value, 10));
                setPage(0);
              }}
              rowsPerPageOptions={[5, 10, 20, 50]}
            />
          )}
        </CardContent>
      </Card>

      {/* Grid View Three-Dot Context Menu */}
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor && menuFile)}
        onClose={handleCloseFileMenu}
        PaperProps={{ sx: { minWidth: 168 } }}
      >
        <MenuItem
          onClick={() => {
            const target = menuFile;
            handleCloseFileMenu();
            if (target) setViewerFile(target);
          }}
        >
          <ListItemIcon><VisibilityOutlinedIcon fontSize="small" color="primary" /></ListItemIcon>
          <ListItemText primary="View" primaryTypographyProps={{ fontSize: '0.84rem' }} />
        </MenuItem>
        <MenuItem
          disabled={Boolean(menuFile && downloadingId === menuFile._id)}
          onClick={() => {
            const target = menuFile;
            handleCloseFileMenu();
            if (target) handleDownload(target);
          }}
        >
          <ListItemIcon><DownloadOutlinedIcon fontSize="small" /></ListItemIcon>
          <ListItemText primary="Download" primaryTypographyProps={{ fontSize: '0.84rem' }} />
        </MenuItem>
        <MenuItem
          disabled={!canWriteFile(menuFile)}
          onClick={() => {
            const target = menuFile;
            handleCloseFileMenu();
            if (target) handleOpenEdit(target);
          }}
        >
          <ListItemIcon><EditOutlinedIcon fontSize="small" /></ListItemIcon>
          <ListItemText
            primary={
              isDocxFile(menuFile)
                ? 'Edit Document'
                : isExcelFile(menuFile)
                ? 'Edit Spreadsheet'
                : 'Edit / Update'
            }
            primaryTypographyProps={{ fontSize: '0.84rem' }}
          />
        </MenuItem>
        <MenuItem
          onClick={() => {
            const target = menuFile;
            handleCloseFileMenu();
            if (target) handleOpenDetails(target);
          }}
        >
          <ListItemIcon><InfoOutlinedIcon fontSize="small" /></ListItemIcon>
          <ListItemText primary="Details" primaryTypographyProps={{ fontSize: '0.84rem' }} />
        </MenuItem>
        <Divider />
        <MenuItem
          sx={{ color: 'error.main' }}
          onClick={() => {
            const target = menuFile;
            handleCloseFileMenu();
            if (target) requestDelete(target);
          }}
        >
          <ListItemIcon sx={{ color: 'error.main' }}><DeleteOutlineOutlinedIcon fontSize="small" /></ListItemIcon>
          <ListItemText primary="Delete" primaryTypographyProps={{ fontSize: '0.84rem' }} />
        </MenuItem>
      </Menu>

      <FileUploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={() => loadFiles()}
      />

      <FileDetailsDialog
        open={detailsOpen}
        file={detailsFile}
        loading={detailsLoading}
        error={detailsError}
        onClose={() => setDetailsOpen(false)}
        onView={(file) => {
          setDetailsOpen(false);
          setViewerFile(file);
        }}
        onEdit={(file) => {
          setDetailsOpen(false);
          handleOpenEdit(file);
        }}
        onDownload={(file) => handleDownload(file)}
        onDelete={(file) => requestDelete(file)}
      />

      <FileViewerDialog
        open={Boolean(viewerFile)}
        file={viewerFile}
        onClose={() => setViewerFile(null)}
        onEdited={() => loadFiles()}
        onEditDocx={(file) => setEditFileTarget(file)}
        onEditExcel={(file) => setEditFileTarget(file)}
      />

      <FileEditDialog
        open={Boolean(editFileTarget)}
        file={editFileTarget}
        onClose={() => setEditFileTarget(null)}
        onUpdated={(updated) => {
          setFeedback(`${updated?.originalName || 'File'} updated (v${updated?.version || 2}) successfully.`);
          if (updated) {
            setEditFileTarget((prev) => ({ ...(prev || {}), ...updated }));
          }
          loadFiles();
        }}
      />

      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete File"
        message={
          deleteTarget
            ? `Permanently delete "${deleteTarget.originalName}"? Both the stored file and its sharing permissions will be removed.`
            : ''
        }
        loading={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <DeleteConfirmDialog
        open={bulkDeleteOpen}
        title={`Delete ${selectedIds.length} Selected File(s)`}
        message={`Permanently delete ${selectedIds.length} selected file(s) and their sharing permissions?`}
        loading={deleting}
        onClose={() => setBulkDeleteOpen(false)}
        onConfirm={handleConfirmBulkDelete}
      />
    </Box>
  );
}

export default MyFilesPage;
