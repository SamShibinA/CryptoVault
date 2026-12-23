import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  Drawer,
  AppBar,
  Toolbar,
  Typography,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  Avatar,
  Menu,
  MenuItem,
  Popover,
  Badge,
  Tooltip,
  Stack,
  CircularProgress,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import MenuIcon from '@mui/icons-material/Menu';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlined';
import { useLocation, useNavigate } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import useAuth from '../hooks/useAuth.js';
import dashboardService from '../services/dashboardService.js';
import { formatRelativeTime } from '../utils/formatters.js';
import { sanitizeSecurityText } from '../utils/displayText.js';

const DRAWER_WIDTH = 228;
const COLLAPSED_WIDTH = 68;

const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: <DashboardOutlinedIcon sx={{ fontSize: 18 }} /> },
  { label: 'My Files', path: '/dashboard/files', icon: <FolderOutlinedIcon sx={{ fontSize: 18 }} /> },
  { label: 'Shared Files', path: '/dashboard/shared', icon: <GroupOutlinedIcon sx={{ fontSize: 18 }} /> },
  { label: 'Access Management', path: '/dashboard/access', icon: <AdminPanelSettingsOutlinedIcon sx={{ fontSize: 18 }} /> },
  { label: 'Activity Logs', path: '/dashboard/activity', icon: <HistoryOutlinedIcon sx={{ fontSize: 18 }} /> },
  { label: 'Settings', path: '/dashboard/settings', icon: <SettingsOutlinedIcon sx={{ fontSize: 18 }} /> },
];

function DashboardLayout({ children }) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [profileAnchor, setProfileAnchor] = useState(null);
  const [notifAnchor, setNotifAnchor] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifError, setNotifError] = useState('');
  const [markingAllRead, setMarkingAllRead] = useState(false);

  const fetchSeqRef = useRef(0);
  const pendingReadIdsRef = useRef(new Set());
  const skipNextFetchRef = useRef(false);
  const lastFetchedAtRef = useRef(0);

  const fetchNotifications = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    try {
      const res = await dashboardService.getNotifications();
      if (seq !== fetchSeqRef.current) return;

      const pendingIds = pendingReadIdsRef.current;
      const incoming = (res.notifications || []).map((n) =>
        pendingIds.has(String(n.id)) ? { ...n, isRead: true } : n
      );
      const serverUnread = Number.isFinite(res.unreadCount)
        ? res.unreadCount
        : incoming.filter((n) => !n.isRead).length;
      const pendingUnreadOverlap = (res.notifications || []).filter(
        (n) => !n.isRead && pendingIds.has(String(n.id))
      ).length;

      setNotifications(incoming);
      setUnreadCount(Math.max(0, serverUnread - pendingUnreadOverlap));
      setNotifError('');
      lastFetchedAtRef.current = Date.now();
    } catch {
      if (seq !== fetchSeqRef.current) return;
      setNotifError('Unable to load notifications.');
    }
  }, []);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    fetchNotifications();
  }, [location.pathname, fetchNotifications]);

  const handleOpenNotifications = (event) => {
    setNotifAnchor(event.currentTarget);
    setNotifError('');
    // Refresh quietly only if data is stale (> 30s) to avoid duplicate requests
    if (Date.now() - lastFetchedAtRef.current > 30000) {
      fetchNotifications();
    }
  };

  const handleNotificationClick = async (notification) => {
    const idKey = String(notification.id);
    const wasUnread = !notification.isRead;

    setNotifAnchor(null);

    if (wasUnread && !pendingReadIdsRef.current.has(idKey)) {
      pendingReadIdsRef.current.add(idKey);
      setNotifications((prev) =>
        prev.map((item) => (String(item.id) === idKey ? { ...item, isRead: true } : item))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));

      if (location.pathname !== '/dashboard/activity') {
        skipNextFetchRef.current = true;
      }

      dashboardService
        .markNotificationRead(notification.id)
        .then((res) => {
          pendingReadIdsRef.current.delete(idKey);
          if (Number.isFinite(res?.unreadCount)) {
            setUnreadCount(res.unreadCount);
          }
          setNotifError('');
        })
        .catch(() => {
          pendingReadIdsRef.current.delete(idKey);
          setNotifications((prev) =>
            prev.map((item) => (String(item.id) === idKey ? { ...item, isRead: false } : item))
          );
          setUnreadCount((prev) => prev + 1);
          setNotifError('Could not update notification status.');
        });
    }

    if (location.pathname !== '/dashboard/activity') {
      handleNavigate('/dashboard/activity');
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAllRead || unreadCount === 0) return;

    const previousNotifications = notifications;
    const previousUnreadCount = unreadCount;

    setMarkingAllRead(true);
    setNotifError('');
    fetchSeqRef.current += 1;
    setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(0);

    try {
      const res = await dashboardService.markAllNotificationsRead();
      if (Number.isFinite(res?.unreadCount)) {
        setUnreadCount(res.unreadCount);
      }
      lastFetchedAtRef.current = Date.now();
    } catch {
      setNotifications(previousNotifications);
      setUnreadCount(previousUnreadCount);
      setNotifError('Failed to mark all notifications as read.');
    } finally {
      setMarkingAllRead(false);
    }
  };

  const drawerWidth = isMobile ? DRAWER_WIDTH : collapsed ? COLLAPSED_WIDTH : DRAWER_WIDTH;

  const handleLogout = () => {
    setProfileAnchor(null);
    logout();
    navigate('/login', { replace: true });
  };

  const handleNavigate = (path) => {
    navigate(path);
    if (isMobile) setMobileOpen(false);
  };

  const activeItem = navItems.find((item) => item.path === location.pathname) || navItems[0];

  const sidebarContent = (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: '#101828',
        color: '#CBD5E1',
      }}
    >
      {/* Brand header */}
      <Box
        sx={{
          minHeight: 56,
          px: collapsed && !isMobile ? 1 : 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed && !isMobile ? 'center' : 'space-between',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <Box
          onClick={() => handleNavigate('/dashboard')}
          sx={{ cursor: 'pointer', display: 'flex', alignItems: 'center', overflow: 'hidden' }}
        >
          {collapsed && !isMobile ? (
            <Box
              sx={{
                width: 30,
                height: 30,
                borderRadius: 1.5,
                bgcolor: '#4F6BED',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.78rem',
              }}
            >
              CV
            </Box>
          ) : (
            <Logo light size="small" />
          )}
        </Box>
        {!isMobile && !collapsed && (
          <IconButton
            size="small"
            onClick={() => setCollapsed(true)}
            sx={{ color: '#94A3B8', p: 0.5, '&:hover': { color: '#FFFFFF', bgcolor: 'rgba(255,255,255,0.08)' } }}
            aria-label="collapse sidebar"
          >
            <ChevronLeftIcon sx={{ fontSize: 18 }} />
          </IconButton>
        )}
      </Box>

      {!isMobile && collapsed && (
        <Box sx={{ display: 'flex', justifyContent: 'center', pt: 1 }}>
          <IconButton
            size="small"
            onClick={() => setCollapsed(false)}
            sx={{ color: '#94A3B8', p: 0.5, '&:hover': { color: '#FFFFFF', bgcolor: 'rgba(255,255,255,0.08)' } }}
            aria-label="expand sidebar"
          >
            <ChevronRightIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Box>
      )}

      {/* Navigation items */}
      <List sx={{ px: 1.25, py: 1.75, flexGrow: 1 }}>
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          const button = (
            <ListItemButton
              onClick={() => handleNavigate(item.path)}
              sx={{
                borderRadius: 1.5,
                mb: 0.4,
                minHeight: 36,
                justifyContent: collapsed && !isMobile ? 'center' : 'flex-start',
                px: collapsed && !isMobile ? 1 : 1.25,
                color: isActive ? '#FFFFFF' : '#94A3B8',
                bgcolor: isActive ? '#4F6BED' : 'transparent',
                '&:hover': {
                  bgcolor: isActive ? '#4F6BED' : 'rgba(255,255,255,0.06)',
                  color: '#FFFFFF',
                },
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: collapsed && !isMobile ? 0 : 28,
                  color: 'inherit',
                  justifyContent: 'center',
                }}
              >
                {item.icon}
              </ListItemIcon>
              {(!collapsed || isMobile) && (
                <ListItemText
                  primary={item.label}
                  primaryTypographyProps={{
                    fontSize: '0.82rem',
                    fontWeight: isActive ? 600 : 500,
                    noWrap: true,
                  }}
                />
              )}
            </ListItemButton>
          );

          return (
            <ListItem key={item.path} disablePadding sx={{ display: 'block' }}>
              {collapsed && !isMobile ? (
                <Tooltip title={item.label} placement="right">
                  {button}
                </Tooltip>
              ) : (
                button
              )}
            </ListItem>
          );
        })}
      </List>

      <Divider sx={{ borderColor: 'rgba(255,255,255,0.08)' }} />

      {/* Logout */}
      <Box sx={{ p: 1.25 }}>
        <Tooltip title={collapsed && !isMobile ? 'Logout' : ''} placement="right">
          <ListItemButton
            onClick={handleLogout}
            sx={{
              borderRadius: 1.5,
              minHeight: 36,
              justifyContent: collapsed && !isMobile ? 'center' : 'flex-start',
              px: collapsed && !isMobile ? 1 : 1.25,
              color: '#FCA5A5',
              '&:hover': { bgcolor: 'rgba(239,68,68,0.14)', color: '#FECACA' },
            }}
          >
            <ListItemIcon
              sx={{ minWidth: collapsed && !isMobile ? 0 : 28, color: 'inherit', justifyContent: 'center' }}
            >
              <LogoutOutlinedIcon sx={{ fontSize: 18 }} />
            </ListItemIcon>
            {(!collapsed || isMobile) && (
              <ListItemText primary="Logout" primaryTypographyProps={{ fontSize: '0.82rem', fontWeight: 500 }} />
            )}
          </ListItemButton>
        </Tooltip>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      {/* Top Bar */}
      <AppBar
        position="fixed"
        sx={{
          width: { md: `calc(100% - ${drawerWidth}px)` },
          ml: { md: `${drawerWidth}px` },
          bgcolor: 'background.paper',
          color: 'text.primary',
          borderBottom: '1px solid',
          borderColor: 'divider',
          transition: theme.transitions.create(['width', 'margin', 'background-color'], {
            duration: theme.transitions.duration.shorter,
          }),
        }}
      >
        <Toolbar sx={{ minHeight: '56px !important', justifyContent: 'space-between', px: { xs: 2, sm: 3 } }}>
          <Stack direction="row" spacing={1.25} alignItems="center">
            {isMobile && (
              <IconButton edge="start" size="small" onClick={() => setMobileOpen(true)} aria-label="open menu" sx={{ color: 'text.primary' }}>
                <MenuIcon fontSize="small" />
              </IconButton>
            )}
            <Typography variant="subtitle1" sx={{ fontWeight: 600, color: 'text.primary' }}>
              {activeItem.label}
            </Typography>
          </Stack>

          <Stack direction="row" spacing={1} alignItems="center">
            <Tooltip title="Notifications">
              <IconButton
                size="small"
                onClick={handleOpenNotifications}
                sx={{
                  color: 'text.secondary',
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: 1.5,
                  p: 0.75,
                  '&:hover': { bgcolor: 'action.hover', color: 'text.primary' },
                }}
                aria-label="notifications"
              >
                <Badge badgeContent={unreadCount} color="primary" max={99}>
                  <NotificationsOutlinedIcon sx={{ fontSize: 18 }} />
                </Badge>
              </IconButton>
            </Tooltip>

            <Box
              onClick={(e) => setProfileAnchor(e.currentTarget)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                cursor: 'pointer',
                pl: 0.5,
                pr: { xs: 0.5, sm: 1.25 },
                py: 0.35,
                borderRadius: 99,
                border: '1px solid',
                borderColor: 'divider',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <Avatar
                src={user?.avatar || undefined}
                alt={user?.fullName}
                sx={{
                  width: 26,
                  height: 26,
                  bgcolor: theme.palette.mode === 'dark' ? 'primary.main' : '#101828',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                }}
              >
                {user?.fullName?.[0]?.toUpperCase() || 'U'}
              </Avatar>
              <Typography
                variant="caption"
                sx={{ display: { xs: 'none', sm: 'block' }, fontWeight: 600, color: 'text.primary' }}
              >
                {user?.fullName || 'User'}
              </Typography>
            </Box>
          </Stack>
        </Toolbar>
      </AppBar>

      {/* Notifications Popover */}
      <Popover
        anchorEl={notifAnchor}
        open={Boolean(notifAnchor)}
        onClose={() => setNotifAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              width: 340,
              maxWidth: 'calc(100vw - 24px)',
              maxHeight: 'min(440px, calc(100vh - 84px))',
              mt: 1,
              borderRadius: 2.5,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
              boxShadow:
                theme.palette.mode === 'dark'
                  ? '0 14px 36px rgba(0, 0, 0, 0.48)'
                  : '0 10px 28px rgba(16, 24, 40, 0.12)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            },
          },
        }}
      >
        {/* Fixed Header */}
        <Box
          sx={{
            px: 2,
            py: 1.25,
            borderBottom: '1px solid',
            borderColor: 'divider',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
          }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }} noWrap>
              Recent Notifications
            </Typography>
            {unreadCount > 0 && (
              <Box
                component="span"
                sx={{
                  px: 0.75,
                  py: 0.15,
                  borderRadius: 99,
                  fontSize: '0.67rem',
                  fontWeight: 600,
                  lineHeight: 1.4,
                  color: 'primary.main',
                  bgcolor:
                    theme.palette.mode === 'dark'
                      ? 'rgba(107, 131, 242, 0.16)'
                      : 'rgba(79, 107, 237, 0.1)',
                  flexShrink: 0,
                }}
              >
                {unreadCount} unread
              </Box>
            )}
          </Stack>
          <Button
            size="small"
            disabled={unreadCount === 0 || markingAllRead}
            onClick={handleMarkAllRead}
            sx={{
              minHeight: 24,
              px: 0.75,
              py: 0.25,
              fontSize: '0.72rem',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {markingAllRead ? (
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                <CircularProgress size={11} color="inherit" />
                <span>Marking...</span>
              </Stack>
            ) : (
              'Mark all as read'
            )}
          </Button>
        </Box>

        {notifError && (
          <Box
            sx={{
              px: 2,
              py: 0.75,
              flexShrink: 0,
              borderBottom: '1px solid',
              borderColor: 'divider',
              bgcolor:
                theme.palette.mode === 'dark'
                  ? 'rgba(248, 113, 113, 0.1)'
                  : '#FEF2F2',
            }}
          >
            <Typography variant="caption" color="error.main">
              {notifError}
            </Typography>
          </Box>
        )}

        {/* Scrollable Notification List */}
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
            overscrollBehavior: 'contain',
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'thin',
            scrollbarColor:
              theme.palette.mode === 'dark' ? '#334155 transparent' : '#CBD5E1 transparent',
            '&::-webkit-scrollbar': {
              width: 6,
            },
            '&::-webkit-scrollbar-track': {
              background: 'transparent',
            },
            '&::-webkit-scrollbar-thumb': {
              backgroundColor: theme.palette.mode === 'dark' ? '#334155' : '#CBD5E1',
              borderRadius: 99,
            },
            '&::-webkit-scrollbar-thumb:hover': {
              backgroundColor: theme.palette.mode === 'dark' ? '#475569' : '#94A3B8',
            },
          }}
        >
          {notifications.length === 0 ? (
            <Box sx={{ px: 2, py: 3.5, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                No notifications yet.
              </Typography>
            </Box>
          ) : (
            notifications.map((n) => (
              <Box
                key={n.id}
                role="button"
                tabIndex={0}
                onClick={() => handleNotificationClick(n)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleNotificationClick(n);
                  }
                }}
                sx={{
                  px: 2,
                  py: 1.15,
                  cursor: 'pointer',
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  bgcolor: n.isRead
                    ? 'transparent'
                    : theme.palette.mode === 'dark'
                    ? 'rgba(107, 131, 242, 0.1)'
                    : 'rgba(79, 107, 237, 0.05)',
                  transition: 'background-color 0.14s ease',
                  '&:last-of-type': {
                    borderBottom: 0,
                  },
                  '&:hover': {
                    bgcolor:
                      theme.palette.mode === 'dark'
                        ? 'rgba(148, 163, 184, 0.1)'
                        : 'rgba(15, 23, 42, 0.04)',
                  },
                  '&:focus-visible': {
                    outline: '2px solid',
                    outlineColor: 'primary.main',
                    outlineOffset: '-2px',
                  },
                }}
              >
                <Stack direction="row" spacing={1.1} sx={{ alignItems: 'flex-start', width: '100%' }}>
                  <Box
                    sx={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      mt: 0.75,
                      bgcolor: n.status === 'failure' ? 'error.main' : 'success.main',
                      opacity: n.isRead ? 0.55 : 1,
                      flexShrink: 0,
                    }}
                  />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                    >
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: n.isRead ? 500 : 600,
                          fontSize: '0.8rem',
                          color: n.isRead ? 'text.secondary' : 'text.primary',
                          minWidth: 0,
                        }}
                        noWrap
                      >
                        {sanitizeSecurityText(n.title)}
                      </Typography>
                      {!n.isRead && (
                        <Box
                          component="span"
                          aria-label="Unread"
                          sx={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            bgcolor: 'primary.main',
                            flexShrink: 0,
                          }}
                        />
                      )}
                    </Stack>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      display="block"
                      sx={{
                        mt: 0.2,
                        wordBreak: 'break-word',
                        opacity: n.isRead ? 0.8 : 1,
                      }}
                    >
                      {sanitizeSecurityText(n.message)}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{
                        color: n.isRead ? 'text.secondary' : 'primary.main',
                        fontSize: '0.68rem',
                        mt: 0.25,
                        display: 'block',
                      }}
                    >
                      {formatRelativeTime(n.createdAt)}
                    </Typography>
                  </Box>
                </Stack>
              </Box>
            ))
          )}
        </Box>

        {/* Fixed Footer */}
        <Box
          sx={{
            px: 1.5,
            py: 0.75,
            borderTop: '1px solid',
            borderColor: 'divider',
            flexShrink: 0,
          }}
        >
          <Button
            fullWidth
            size="small"
            onClick={() => {
              setNotifAnchor(null);
              handleNavigate('/dashboard/activity');
            }}
            sx={{ minHeight: 30, fontSize: '0.78rem', fontWeight: 600 }}
          >
            View all activity
          </Button>
        </Box>
      </Popover>

      {/* Profile Menu */}
      <Menu
        anchorEl={profileAnchor}
        open={Boolean(profileAnchor)}
        onClose={() => setProfileAnchor(null)}
        PaperProps={{ sx: { width: 228, mt: 1 } }}
      >
        <Box sx={{ px: 2, py: 1.25 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }} noWrap>
            {user?.fullName}
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" noWrap>
            {user?.email}
          </Typography>
        </Box>
        <Divider />
        <MenuItem
          onClick={() => {
            setProfileAnchor(null);
            handleNavigate('/dashboard/settings');
          }}
          sx={{ fontSize: '0.83rem', py: 1 }}
        >
          <ListItemIcon sx={{ minWidth: 30 }}>
            <PersonOutlineOutlinedIcon sx={{ fontSize: 17 }} />
          </ListItemIcon>
          Settings
        </MenuItem>
        <MenuItem onClick={handleLogout} sx={{ color: 'error.main', fontSize: '0.83rem', py: 1 }}>
          <ListItemIcon sx={{ color: 'error.main', minWidth: 30 }}>
            <LogoutOutlinedIcon sx={{ fontSize: 17 }} />
          </ListItemIcon>
          Logout
        </MenuItem>
      </Menu>

      {/* Sidebar */}
      <Box component="nav" sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}>
        {isMobile ? (
          <Drawer
            variant="temporary"
            open={mobileOpen}
            onClose={() => setMobileOpen(false)}
            ModalProps={{ keepMounted: true }}
            PaperProps={{ sx: { width: DRAWER_WIDTH, border: 'none' } }}
          >
            {sidebarContent}
          </Drawer>
        ) : (
          <Drawer
            variant="permanent"
            open
            PaperProps={{
              sx: {
                width: drawerWidth,
                border: 'none',
                borderRight: theme.palette.mode === 'dark' ? '1px solid #243047' : 'none',
                overflowX: 'hidden',
                transition: theme.transitions.create('width', {
                  duration: theme.transitions.duration.shorter,
                }),
              },
            }}
          >
            {sidebarContent}
          </Drawer>
        )}
      </Box>

      {/* Main Content */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: { md: `calc(100% - ${drawerWidth}px)` },
          pt: '78px',
          pb: 4,
          px: { xs: 2, sm: 3 },
          minWidth: 0,
        }}
      >
        <Box sx={{ maxWidth: 1240, mx: 'auto' }}>{children}</Box>
      </Box>
    </Box>
  );
}

export default DashboardLayout;
