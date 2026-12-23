import React, { useEffect, useState } from 'react';
import {
  Box,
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
  Badge,
  Tooltip,
  Stack,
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

  useEffect(() => {
    let active = true;
    dashboardService
      .getNotifications()
      .then((res) => {
        if (active) setNotifications(res.notifications || []);
      })
      .catch(() => {
        if (active) setNotifications([]);
      });
    return () => {
      active = false;
    };
  }, [location.pathname]);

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
                onClick={(e) => setNotifAnchor(e.currentTarget)}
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
                <Badge badgeContent={notifications.length} color="primary" max={9}>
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

      {/* Notifications Menu */}
      <Menu
        anchorEl={notifAnchor}
        open={Boolean(notifAnchor)}
        onClose={() => setNotifAnchor(null)}
        PaperProps={{ sx: { width: 320, mt: 1 } }}
      >
        <Box sx={{ px: 2, py: 1.25, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            Recent Notifications
          </Typography>
        </Box>
        {notifications.length === 0 ? (
          <Box sx={{ px: 2, py: 3, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              No notifications yet.
            </Typography>
          </Box>
        ) : (
          notifications.map((n) => (
            <MenuItem
              key={n.id}
              onClick={() => {
                setNotifAnchor(null);
                handleNavigate('/dashboard/activity');
              }}
              sx={{ py: 1.1, px: 2, alignItems: 'flex-start', whiteSpace: 'normal', borderBottom: '1px solid', borderColor: 'divider' }}
            >
              <Stack direction="row" spacing={1} alignItems="flex-start">
                <Box
                  sx={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    mt: 0.8,
                    bgcolor: n.status === 'failure' ? 'error.main' : 'success.main',
                    flexShrink: 0,
                  }}
                />
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.8rem' }}>
                    {sanitizeSecurityText(n.title)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" display="block">
                    {sanitizeSecurityText(n.message)}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'primary.main', fontSize: '0.68rem' }}>
                    {formatRelativeTime(n.createdAt)}
                  </Typography>
                </Box>
              </Stack>
            </MenuItem>
          ))
        )}
      </Menu>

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
