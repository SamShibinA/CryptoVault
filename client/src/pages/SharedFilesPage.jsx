import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Alert,
  Skeleton,
  Stack,
  IconButton,
  Tooltip,
  CircularProgress,
  Button,
  Avatar,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Divider,
  ToggleButton,
  ToggleButtonGroup,
  Menu,
  ListItemIcon,
  ListItemText,
} from '@mui/material';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import ViewListOutlinedIcon from '@mui/icons-material/ViewListOutlined';
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import accessService from '../services/accessService.js';
import { triggerFileDownload } from '../services/fileService.js';
import EmptyState from '../components/dashboard/EmptyState.jsx';
import FileTypeBadge, { ExplorerFileIcon } from '../components/dashboard/FileTypeBadge.jsx';
import FileViewerDialog from '../components/dashboard/FileViewerDialog.jsx';
import FileEditDialog from '../components/dashboard/FileEditDialog.jsx';
import { formatBytes, formatDateTime } from '../utils/formatters.js';
import useAuth from '../hooks/useAuth.js';

const DOCUMENT_EXTENSIONS = new Set(['pdf', 'docx', 'doc', 'xlsx', 'xls', 'txt', 'csv']);
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png']);

function SharedFilesPage() {
  const { user } = useAuth();
  const userPrefs = user?.preferences || {};
  const [sharedFiles, setSharedFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [viewerFile, setViewerFile] = useState(null);
  const [editFileTarget, setEditFileTarget] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const [searchInput, setSearchInput] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState(() => userPrefs.defaultSortBy || 'date');
  const [sortOrder, setSortOrder] = useState(() => userPrefs.defaultSortOrder || 'desc');
  const [viewMode, setViewMode] = useState(() => {
    if (userPrefs.defaultFileView === 'grid' || userPrefs.defaultFileView === 'list') {
      return userPrefs.defaultFileView;
    }
    try {
      const saved = localStorage.getItem('cryptovault_shared_files_view');
      return saved === 'grid' || saved === 'list' ? saved : 'list';
    } catch {
      return 'list';
    }
  });
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [menuItem, setMenuItem] = useState(null);

  const handleViewModeChange = (_e, nextView) => {
    if (!nextView) return;
    setViewMode(nextView);
    try {
      localStorage.setItem('cryptovault_shared_files_view', nextView);
    } catch {
      // Ignore storage errors
    }
  };

  const handleOpenFileMenu = (event, item) => {
    event.stopPropagation();
    setMenuAnchor(event.currentTarget);
    setMenuItem(item);
  };

  const handleCloseFileMenu = () => {
    setMenuAnchor(null);
    setMenuItem(null);
  };

  const availableTypes = useMemo(() => {
    const extSet = new Set();
    sharedFiles.forEach((item) => {
      const ext = (item.file?.fileExtension || item.file?.originalName?.split('.').pop() || '').toLowerCase().trim();
      if (ext) extSet.add(ext);
    });
    return Array.from(extSet).sort();
  }, [sharedFiles]);

  const filteredFiles = useMemo(() => {
    const term = searchInput.trim().toLowerCase();
    const list = sharedFiles.filter((item) => {
      const file = item.file || {};
      const name = (file.originalName || '').toLowerCase();
      const ext = (file.fileExtension || file.originalName?.split('.').pop() || '').toLowerCase().trim();

      if (term && !name.includes(term)) return false;

      if (typeFilter === 'document') {
        if (!DOCUMENT_EXTENSIONS.has(ext)) return false;
      } else if (typeFilter === 'image') {
        if (!IMAGE_EXTENSIONS.has(ext)) return false;
      } else if (typeFilter !== 'all' && ext !== typeFilter) {
        return false;
      }

      return true;
    });

    const direction = sortOrder === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortBy === 'name') {
        const nameA = (a.file?.originalName || '').toLowerCase();
        const nameB = (b.file?.originalName || '').toLowerCase();
        return nameA.localeCompare(nameB) * direction;
      }
      if (sortBy === 'size') {
        return ((a.file?.sizeBytes || 0) - (b.file?.sizeBytes || 0)) * direction;
      }
      const dateA = new Date(a.sharedAt || a.file?.uploadedAt || a.file?.createdAt || 0).getTime();
      const dateB = new Date(b.sharedAt || b.file?.uploadedAt || b.file?.createdAt || 0).getTime();
      return (dateA - dateB) * direction;
    });
  }, [sharedFiles, searchInput, typeFilter, sortBy, sortOrder]);

  const isDocxFile = (file) =>
    (file?.fileExtension || file?.originalName?.split('.').pop() || '').toLowerCase() === 'docx';

  const isExcelFile = (file) => {
    const ext = (file?.fileExtension || file?.originalName?.split('.').pop() || '').toLowerCase();
    return ext === 'xlsx' || ext === 'xls';
  };

  const handleOpenEdit = (file, permissions) => {
    if (!file || !permissions?.canWrite) return;
    setEditFileTarget({ ...file, permissions });
  };

  const loadShared = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await accessService.getSharedWithMe();
      setSharedFiles(res.sharedFiles || []);
    } catch (err) {
      setError(err.message || 'Failed to load shared files.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShared();
  }, [loadShared]);

  const handleDownload = async (file) => {
    setDownloadingId(file._id);
    setError('');
    try {
      await triggerFileDownload(file);
    } catch (err) {
      setError(err.message || 'Unable to download shared file.');
    } finally {
      setDownloadingId(null);
    }
  };

  const hasFilters = Boolean(searchInput.trim()) || typeFilter !== 'all';

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.25}
        sx={{
          width: '100%',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', sm: 'center' },
          mb: 2.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h4">Shared Files</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Protected files shared with you based on your granted permissions.
          </Typography>
        </Box>
      </Stack>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          onClose={() => setError('')}
          action={<Button color="inherit" size="small" onClick={loadShared}>Retry</Button>}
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
        sx={{
          width: '100%',
          alignItems: { xs: 'stretch', md: 'center' },
          justifyContent: 'space-between',
          mb: 2,
        }}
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

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1}
          sx={{ alignItems: 'center', flexShrink: 0 }}
        >
          <FormControl size="small" sx={{ minWidth: 130, width: { xs: '100%', sm: 'auto' } }}>
            <InputLabel>File Type</InputLabel>
            <Select
              label="File Type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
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
              onChange={(e) => setSortBy(e.target.value)}
            >
              <MenuItem value="date">Shared Date</MenuItem>
              <MenuItem value="name">File Name</MenuItem>
              <MenuItem value="size">File Size</MenuItem>
            </Select>
          </FormControl>

          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <Tooltip title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}>
              <IconButton
                size="small"
                onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.5, p: 0.8 }}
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

      <Card>
        <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
          {loading ? (
            <Box sx={{ p: 2.5 }}>
              <Skeleton height={42} />
              <Skeleton height={42} />
            </Box>
          ) : filteredFiles.length === 0 ? (
            <EmptyState
              icon={<GroupOutlinedIcon />}
              title={hasFilters ? 'No matching files found' : 'No files shared with you yet'}
              description={
                hasFilters
                  ? 'Try adjusting your search or file type filter.'
                  : 'When another CryptoVault user shares a file with your email, it will appear here.'
              }
              actionLabel={hasFilters ? 'Clear Filters' : undefined}
              onAction={
                hasFilters
                  ? () => {
                      setSearchInput('');
                      setTypeFilter('all');
                    }
                  : undefined
              }
            />
          ) : viewMode === 'list' ? (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>File Name</TableCell>
                    <TableCell>Owner</TableCell>
                    <TableCell>Size</TableCell>
                    <TableCell>Permissions</TableCell>
                    <TableCell>Shared On</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredFiles.map((item) => {
                    const { file, owner, permissions, sharedAt } = item;
                    return (
                      <TableRow key={item.policyId} hover>
                        <TableCell>
                          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                            <FileTypeBadge extension={file.fileExtension} fileName={file.originalName} size={30} />
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {file.originalName}
                            </Typography>
                          </Stack>
                        </TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            <Avatar
                              src={owner?.avatar || undefined}
                              sx={{ width: 24, height: 24, bgcolor: '#101828', fontSize: '0.68rem' }}
                            >
                              {(owner?.fullName || 'O')[0].toUpperCase()}
                            </Avatar>
                            <Box>
                              <Typography variant="body2" sx={{ fontWeight: 500, lineHeight: 1.2 }}>
                                {owner?.fullName || '—'}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {owner?.email || ''}
                              </Typography>
                            </Box>
                          </Stack>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatBytes(file.sizeBytes)}</TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                            {permissions.canRead && <Chip size="small" label="View" color="primary" variant="outlined" />}
                            {permissions.canDownload && <Chip size="small" label="Download" variant="outlined" />}
                            {permissions.canWrite && <Chip size="small" label="Edit" color="success" variant="outlined" />}
                          </Stack>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="caption" color="text.secondary">
                            {formatDateTime(sharedAt)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Tooltip title={permissions.canRead ? 'View' : 'View permission not granted'}>
                            <span>
                              <IconButton size="small" color="primary" disabled={!permissions.canRead} onClick={() => setViewerFile({ ...file, permissions })}>
                                <VisibilityOutlinedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title={permissions.canDownload ? 'Download' : 'Download permission not granted'}>
                            <span>
                              <IconButton
                                size="small"
                                disabled={!permissions.canDownload || downloadingId === file._id}
                                onClick={() => handleDownload(file)}
                              >
                                {downloadingId === file._id ? (
                                  <CircularProgress size={14} />
                                ) : (
                                  <DownloadOutlinedIcon sx={{ fontSize: 17 }} />
                                )}
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip
                            title={
                              permissions.canWrite
                                ? isDocxFile(file)
                                  ? 'Edit Document'
                                  : isExcelFile(file)
                                  ? 'Edit Spreadsheet'
                                  : 'Edit / Update'
                                : 'Edit permission not granted'
                            }
                          >
                            <span>
                              <IconButton size="small" disabled={!permissions.canWrite} onClick={() => handleOpenEdit(file, permissions)}>
                                <EditOutlinedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </span>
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
              {filteredFiles.map((item) => {
                const { file, permissions } = item;
                const isMenuOpen = Boolean(menuAnchor) && menuItem?.policyId === item.policyId;
                const canOpen = Boolean(permissions?.canRead);
                return (
                  <Tooltip
                    key={item.policyId}
                    title={canOpen ? file.originalName : `${file.originalName} (View permission not granted)`}
                    placement="bottom"
                    enterDelay={400}
                  >
                    <Box
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (canOpen) setViewerFile({ ...file, permissions });
                      }}
                      onKeyDown={(e) => {
                        if ((e.key === 'Enter' || e.key === ' ') && canOpen) {
                          e.preventDefault();
                          setViewerFile({ ...file, permissions });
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
                        cursor: canOpen ? 'pointer' : 'default',
                        userSelect: 'none',
                        border: '1px solid',
                        borderColor: isMenuOpen ? 'primary.main' : 'transparent',
                        bgcolor: isMenuOpen ? 'action.selected' : 'transparent',
                        transition: 'background-color 0.14s ease, border-color 0.14s ease',
                        '&:hover': {
                          bgcolor: 'action.hover',
                          borderColor: 'divider',
                        },
                        '&:hover .cv-file-control, &:focus-within .cv-file-control': {
                          opacity: 1,
                        },
                      }}
                    >
                      <IconButton
                        size="small"
                        className="cv-file-control"
                        title="Actions (View, Download, Edit)"
                        aria-label={`actions for ${file.originalName}`}
                        onClick={(e) => handleOpenFileMenu(e, item)}
                        sx={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          p: 0.5,
                          opacity: isMenuOpen ? 1 : 0.72,
                          transition: 'opacity 0.14s ease',
                        }}
                      >
                        <MoreVertIcon sx={{ fontSize: 17 }} />
                      </IconButton>

                      <ExplorerFileIcon extension={file.fileExtension} fileName={file.originalName} />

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
        </CardContent>
      </Card>

      {/* Grid View Three-Dot Context Menu */}
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor && menuItem)}
        onClose={handleCloseFileMenu}
        PaperProps={{ sx: { minWidth: 168 } }}
      >
        <MenuItem
          disabled={!menuItem?.permissions?.canRead}
          onClick={() => {
            const target = menuItem;
            handleCloseFileMenu();
            if (target?.permissions?.canRead) {
              setViewerFile({ ...target.file, permissions: target.permissions });
            }
          }}
        >
          <ListItemIcon><VisibilityOutlinedIcon fontSize="small" color={menuItem?.permissions?.canRead ? 'primary' : 'disabled'} /></ListItemIcon>
          <ListItemText primary="View" primaryTypographyProps={{ fontSize: '0.84rem' }} />
        </MenuItem>
        <MenuItem
          disabled={!menuItem?.permissions?.canDownload || Boolean(menuItem?.file && downloadingId === menuItem.file._id)}
          onClick={() => {
            const target = menuItem;
            handleCloseFileMenu();
            if (target?.permissions?.canDownload) handleDownload(target.file);
          }}
        >
          <ListItemIcon><DownloadOutlinedIcon fontSize="small" /></ListItemIcon>
          <ListItemText primary="Download" primaryTypographyProps={{ fontSize: '0.84rem' }} />
        </MenuItem>
        <MenuItem
          disabled={!menuItem?.permissions?.canWrite}
          onClick={() => {
            const target = menuItem;
            handleCloseFileMenu();
            if (target?.permissions?.canWrite) handleOpenEdit(target.file, target.permissions);
          }}
        >
          <ListItemIcon><EditOutlinedIcon fontSize="small" /></ListItemIcon>
          <ListItemText
            primary={
              isDocxFile(menuItem?.file)
                ? 'Edit Document'
                : isExcelFile(menuItem?.file)
                ? 'Edit Spreadsheet'
                : 'Edit / Update'
            }
            primaryTypographyProps={{ fontSize: '0.84rem' }}
          />
        </MenuItem>
      </Menu>

      <FileViewerDialog
        open={Boolean(viewerFile)}
        file={viewerFile}
        onClose={() => setViewerFile(null)}
        onEdited={() => loadShared()}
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
          loadShared();
        }}
      />
    </Box>
  );
}

export default SharedFilesPage;
