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
  Grid,
  Paper,
  Divider,
  CircularProgress,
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
import {
  listFiles,
  getFileDetails,
  deleteFile,
  bulkDeleteFiles,
  triggerFileDownload,
} from '../services/fileService.js';
import EmptyState from '../components/dashboard/EmptyState.jsx';
import FileTypeBadge from '../components/dashboard/FileTypeBadge.jsx';
import FileUploadDialog from '../components/dashboard/FileUploadDialog.jsx';
import FileDetailsDialog from '../components/dashboard/FileDetailsDialog.jsx';
import FileViewerDialog from '../components/dashboard/FileViewerDialog.jsx';
import FileEditDialog from '../components/dashboard/FileEditDialog.jsx';
import DeleteConfirmDialog from '../components/dashboard/DeleteConfirmDialog.jsx';
import { formatBytes, formatDateTime } from '../utils/formatters.js';
import { getProtectionLabel } from '../utils/displayText.js';

function MyFilesPage() {
  const [files, setFiles] = useState([]);
  const [availableTypes, setAvailableTypes] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [viewMode, setViewMode] = useState('list');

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

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      const res = await deleteFile(deleteTarget._id);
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
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={1.5}
        sx={{ mb: 2.5 }}
      >
        <Box>
          <Typography variant="h4">My Files</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Browse, view, download, update, and organize your protected files.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          {selectedIds.length > 0 && (
            <Button
              size="small"
              variant="outlined"
              color="error"
              startIcon={<DeleteOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
              onClick={() => setBulkDeleteOpen(true)}
            >
              Delete ({selectedIds.length})
            </Button>
          )}
          <Button
            size="small"
            variant="contained"
            startIcon={<CloudUploadOutlinedIcon sx={{ fontSize: 16 }} />}
            onClick={() => setUploadOpen(true)}
          >
            Upload File
          </Button>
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
              onChange={(_e, nextView) => {
                if (nextView) setViewMode(nextView);
              }}
              aria-label="view mode"
            >
              <ToggleButton value="list" aria-label="list view" sx={{ py: 0.7 }}>
                <ViewListOutlinedIcon sx={{ fontSize: 17 }} />
              </ToggleButton>
              <ToggleButton value="grid" aria-label="grid view" sx={{ py: 0.7 }}>
                <GridViewOutlinedIcon sx={{ fontSize: 17 }} />
              </ToggleButton>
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
                            sx={{ bgcolor: '#F1F5F9', color: '#475569' }}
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
                          <Tooltip title="Edit / Update">
                            <IconButton size="small" onClick={() => setEditFileTarget(file)}>
                              <EditOutlinedIcon sx={{ fontSize: 17 }} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Details">
                            <IconButton size="small" onClick={() => handleOpenDetails(file)}>
                              <InfoOutlinedIcon sx={{ fontSize: 17 }} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete">
                            <IconButton size="small" color="error" onClick={() => setDeleteTarget(file)}>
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
            <Box sx={{ p: 2 }}>
              <Grid container spacing={2} alignItems="stretch">
                {files.map((file) => {
                  const isSelected = selectedIds.includes(file._id);
                  return (
                    <Grid size={{ xs: 12, sm: 6, lg: 4 }} key={file._id} sx={{ display: 'flex', minWidth: 0 }}>
                      <Paper
                        variant="outlined"
                        sx={{
                          p: 2,
                          width: '100%',
                          borderRadius: 2,
                          height: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          borderColor: isSelected ? '#4F6BED' : '#E5E7EB',
                          bgcolor: isSelected ? 'rgba(79, 107, 237, 0.03)' : '#FFFFFF',
                        }}
                      >
                        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }}>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <Checkbox
                              size="small"
                              checked={isSelected}
                              onChange={() => toggleSelectOne(file._id)}
                              sx={{ p: 0 }}
                            />
                            <FileTypeBadge extension={file.fileExtension} fileName={file.originalName} size={34} />
                          </Stack>
                          <Chip
                            size="small"
                            icon={<LockOutlinedIcon sx={{ fontSize: '12px !important' }} />}
                            label={getProtectionLabel(file.isEncrypted)}
                            color={file.isEncrypted ? 'primary' : 'default'}
                            variant="outlined"
                          />
                        </Stack>

                        <Typography variant="subtitle2" sx={{ color: '#101828', mb: 0.25 }} noWrap>
                          {file.originalName}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ mb: 1.5 }}>
                          {(file.fileExtension || 'file').toUpperCase()} • {formatBytes(file.sizeBytes)}
                          {(file.version || 1) > 1 ? ` • v${file.version}` : ''}
                        </Typography>

                        <Divider sx={{ mt: 'auto', mb: 0.75 }} />
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Stack direction="row" spacing={0.25}>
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
                            <Tooltip title="Edit">
                              <IconButton size="small" onClick={() => setEditFileTarget(file)}>
                                <EditOutlinedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Details">
                              <IconButton size="small" onClick={() => handleOpenDetails(file)}>
                                <InfoOutlinedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                          <Tooltip title="Delete">
                            <IconButton size="small" color="error" onClick={() => setDeleteTarget(file)}>
                              <DeleteOutlineOutlinedIcon sx={{ fontSize: 17 }} />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </Paper>
                    </Grid>
                  );
                })}
              </Grid>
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
          setEditFileTarget(file);
        }}
        onDownload={(file) => handleDownload(file)}
        onDelete={(file) => setDeleteTarget(file)}
      />

      <FileViewerDialog
        open={Boolean(viewerFile)}
        file={viewerFile}
        onClose={() => setViewerFile(null)}
        onEdited={() => loadFiles()}
      />

      <FileEditDialog
        open={Boolean(editFileTarget)}
        file={editFileTarget}
        onClose={() => setEditFileTarget(null)}
        onUpdated={(updated) => {
          setFeedback(`${updated?.originalName || 'File'} updated (v${updated?.version || 2}) successfully.`);
          setEditFileTarget(updated);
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
