import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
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
  Stack,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  IconButton,
  Tooltip,
} from '@mui/material';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import RefreshOutlinedIcon from '@mui/icons-material/RefreshOutlined';
import auditService from '../services/auditService.js';
import EmptyState from '../components/dashboard/EmptyState.jsx';
import StatCard from '../components/dashboard/StatCard.jsx';
import { formatDateTime } from '../utils/formatters.js';
import { sanitizeSecurityText } from '../utils/displayText.js';

const CATEGORY_LABELS = {
  auth: 'Account',
  file: 'File',
  encryption: 'Protection',
  access: 'Access',
  security: 'Security',
};

function ActivityLogsPage() {
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({
    totalEvents: 0,
    successCount: 0,
    failureCount: 0,
    securityAlerts: 0,
  });
  const [availableActions, setAvailableActions] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(15);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await auditService.listLogs({
        search,
        category: categoryFilter,
        status: statusFilter,
        action: actionFilter,
        page: page + 1,
        limit: rowsPerPage,
      });
      setLogs(res.logs || []);
      setTotal(res.pagination?.total || 0);
      setSummary(
        res.summary || {
          totalEvents: 0,
          successCount: 0,
          failureCount: 0,
          securityAlerts: 0,
        }
      );
      setAvailableActions(res.availableActions || []);
    } catch (err) {
      setError(err.message || 'Failed to load activity logs.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter, actionFilter, page, rowsPerPage]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const hasFilters =
    Boolean(search) || categoryFilter !== 'all' || statusFilter !== 'all' || actionFilter !== 'all';

  return (
    <Box>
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
          <Typography variant="h4">Activity Logs</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Review account sign-ins, file updates, sharing changes, and security events.
          </Typography>
        </Box>
        <Tooltip title="Refresh Activity Logs">
          <span style={{ display: 'inline-flex', flexShrink: 0 }}>
            <IconButton
              aria-label="Refresh Activity Logs"
              onClick={loadLogs}
              disabled={loading}
              sx={(theme) => {
                const isDark = theme.palette.mode === 'dark';
                return {
                  width: 36,
                  height: 36,
                  borderRadius: '8px',
                  border: '1px solid',
                  borderColor: isDark ? '#334155' : '#E2E8F0',
                  backgroundColor: isDark ? 'rgba(148, 163, 184, 0.1)' : '#F1F5F9',
                  color: isDark ? '#E2E8F0' : '#334155',
                  boxShadow: isDark ? 'none' : '0 1px 2px rgba(16, 24, 40, 0.04)',
                  transition:
                    'transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease',
                  '&:hover': {
                    backgroundColor: isDark ? 'rgba(148, 163, 184, 0.18)' : '#E2E8F0',
                    borderColor: isDark ? '#475569' : '#CBD5E1',
                    color: theme.palette.primary.main,
                    transform: 'translateY(-1px)',
                    boxShadow: isDark ? 'none' : '0 2px 6px rgba(16, 24, 40, 0.08)',
                  },
                  '&:active': {
                    transform: 'translateY(0)',
                    boxShadow: 'none',
                  },
                  '&:focus-visible': {
                    outline: '2px solid',
                    outlineColor: isDark ? '#93A7FA' : '#4F6BED',
                    outlineOffset: '2px',
                  },
                  '&.Mui-disabled': {
                    backgroundColor: isDark ? 'rgba(148, 163, 184, 0.06)' : '#F8FAFC',
                    borderColor: isDark ? '#1E293B' : '#E5E7EB',
                    color: isDark ? '#64748B' : '#94A3B8',
                    boxShadow: 'none',
                    transform: 'none',
                  },
                  '@media (prefers-reduced-motion: reduce)': {
                    transition: 'none',
                    '&:hover': {
                      transform: 'none',
                    },
                  },
                };
              }}
            >
              <RefreshOutlinedIcon
                sx={{
                  fontSize: 18,
                  ...(loading && {
                    animation: 'cvRefreshSpin 0.85s linear infinite',
                    '@keyframes cvRefreshSpin': {
                      '0%': { transform: 'rotate(0deg)' },
                      '100%': { transform: 'rotate(360deg)' },
                    },
                    '@media (prefers-reduced-motion: reduce)': {
                      animation: 'none',
                    },
                  }),
                }}
              />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>

      {/* Compact Summary Cards */}
      <Grid container spacing={2} alignItems="stretch" sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }} sx={{ display: 'flex', minWidth: 0 }}>
          <StatCard
            title="Total Events"
            value={summary.totalEvents}
            icon={<HistoryOutlinedIcon sx={{ fontSize: 18, color: '#4F6BED' }} />}
            loading={loading}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }} sx={{ display: 'flex', minWidth: 0 }}>
          <StatCard
            title="Successful"
            value={summary.successCount}
            icon={<CheckCircleOutlinedIcon sx={{ fontSize: 18, color: '#059669' }} />}
            iconBg="rgba(5, 150, 105, 0.08)"
            loading={loading}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }} sx={{ display: 'flex', minWidth: 0 }}>
          <StatCard
            title="Failures"
            value={summary.failureCount}
            icon={<ErrorOutlineOutlinedIcon sx={{ fontSize: 18, color: '#DC2626' }} />}
            iconBg="rgba(220, 38, 38, 0.08)"
            loading={loading}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }} sx={{ display: 'flex', minWidth: 0 }}>
          <StatCard
            title="Security Alerts"
            value={summary.securityAlerts}
            icon={<ShieldOutlinedIcon sx={{ fontSize: 18, color: 'text.primary' }} />}
            iconBg="rgba(16, 24, 40, 0.06)"
            loading={loading}
          />
        </Grid>
      </Grid>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* Search & Filters */}
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={1.25}
        alignItems={{ xs: 'stretch', md: 'center' }}
        sx={{ mb: 2 }}
      >
        <TextField
          size="small"
          placeholder="Search by action, file name, user, or description..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          sx={{ flexGrow: 1 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchOutlinedIcon sx={{ fontSize: 17, color: 'text.secondary' }} />
              </InputAdornment>
            ),
          }}
        />

        <FormControl size="small" sx={{ minWidth: 135 }}>
          <InputLabel>Category</InputLabel>
          <Select
            label="Category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(0);
            }}
          >
            <MenuItem value="all">All Categories</MenuItem>
            <MenuItem value="auth">Account</MenuItem>
            <MenuItem value="file">File</MenuItem>
            <MenuItem value="encryption">Protection</MenuItem>
            <MenuItem value="access">Access</MenuItem>
            <MenuItem value="security">Security</MenuItem>
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 165 }}>
          <InputLabel>Activity Type</InputLabel>
          <Select
            label="Activity Type"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(0);
            }}
          >
            <MenuItem value="all">All Activities</MenuItem>
            {availableActions.map((act) => (
              <MenuItem key={act} value={act}>
                {sanitizeSecurityText(act)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 115 }}>
          <InputLabel>Status</InputLabel>
          <Select
            label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
          >
            <MenuItem value="all">All</MenuItem>
            <MenuItem value="success">Success</MenuItem>
            <MenuItem value="failure">Failure</MenuItem>
          </Select>
        </FormControl>
      </Stack>

      {/* Activity Table */}
      <Card>
        <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
          {loading ? (
            <Box sx={{ p: 2.5 }}>
              <Skeleton height={42} />
              <Skeleton height={42} />
              <Skeleton height={42} />
            </Box>
          ) : logs.length === 0 ? (
            <EmptyState
              icon={<HistoryOutlinedIcon />}
              title={hasFilters ? 'No matching activity logs' : 'No activity logs yet'}
              description={
                hasFilters
                  ? 'Try adjusting your search or filter selections.'
                  : 'Important account, file, and access events will be recorded here automatically.'
              }
              actionLabel={hasFilters ? 'Clear Filters' : undefined}
              onAction={
                hasFilters
                  ? () => {
                      setSearchInput('');
                      setSearch('');
                      setCategoryFilter('all');
                      setStatusFilter('all');
                      setActionFilter('all');
                    }
                  : undefined
              }
            />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Activity</TableCell>
                    <TableCell>User</TableCell>
                    <TableCell>File Name</TableCell>
                    <TableCell>Description</TableCell>
                    <TableCell>Date &amp; Time</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log._id} hover>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {sanitizeSecurityText(log.action)}
                        </Typography>
                        <Stack direction="row" spacing={0.5} sx={{ mt: 0.35 }} flexWrap="wrap">
                          <Chip
                            size="small"
                            label={CATEGORY_LABELS[log.category] || log.category}
                            sx={{
                              height: 19,
                              fontSize: '0.66rem',
                              bgcolor: (t) => (t.palette.mode === 'dark' ? 'rgba(148, 163, 184, 0.14)' : '#F1F5F9'),
                              color: 'text.secondary',
                            }}
                          />
                          {log.metadata?.source && (
                            <Chip
                              size="small"
                              label={
                                log.metadata.source === 'PDF_VIEWER'
                                  ? 'PDF Viewer'
                                  : log.metadata.source === 'DOCX_VIEWER'
                                  ? 'Document Viewer'
                                  : log.metadata.source === 'DOCX_EDITOR'
                                  ? 'Word Editor'
                                  : log.metadata.source === 'DOCX_EDITOR_NEW'
                                  ? 'Word Editor (New)'
                                  : log.metadata.source === 'DOCX_EDITOR_UPLOAD'
                                  ? 'Word Editor (Upload)'
                                  : log.metadata.source === 'EXCEL_VIEWER'
                                  ? 'Excel Viewer'
                                  : log.metadata.source === 'EXCEL_EDITOR'
                                  ? 'Excel Editor'
                                  : 'File List'
                              }
                              variant="outlined"
                              sx={{ height: 19, fontSize: '0.66rem' }}
                            />
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                          {log.user?.fullName || log.actorEmail || 'Unknown'}
                        </Typography>
                        {log.user?.email && (
                          <Typography variant="caption" color="text.secondary">
                            {log.user.email}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>{log.fileName || '—'}</TableCell>
                      <TableCell sx={{ maxWidth: 280 }}>
                        <Typography variant="caption" color="text.secondary">
                          {sanitizeSecurityText(log.description)}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Typography variant="caption" color="text.secondary">
                          {formatDateTime(log.timestamp)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={log.status === 'failure' ? 'Failed' : 'Success'}
                          color={log.status === 'failure' ? 'error' : 'success'}
                          variant="outlined"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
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
              rowsPerPageOptions={[10, 15, 25, 50]}
            />
          )}
        </CardContent>
      </Card>

      <Alert severity="info" sx={{ mt: 2 }} icon={<ShieldOutlinedIcon sx={{ fontSize: 16 }} />}>
        Activity records are read-only and generated automatically by the server for your security. Passwords,
        security keys, and file contents are never recorded.
      </Alert>
    </Box>
  );
}

export default ActivityLogsPage;
