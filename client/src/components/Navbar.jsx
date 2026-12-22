import React, { useState } from 'react';
import {
  AppBar,
  Toolbar,
  Container,
  Box,
  Button,
  IconButton,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Stack,
  Divider,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import CloseIcon from '@mui/icons-material/Close';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import Logo from './Logo.jsx';
import useAuth from '../hooks/useAuth.js';

const navLinks = [
  { label: 'Home', href: '/#home' },
  { label: 'Features', href: '/#features' },
  { label: 'How It Works', href: '/#how-it-works' },
  { label: 'Security', href: '/#security' },
];

function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();

  const toggleDrawer = () => setMobileOpen((prev) => !prev);

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/login', { replace: true });
  };

  return (
    <AppBar
      position="sticky"
      sx={{
        bgcolor: 'rgba(255, 255, 255, 0.92)',
        backdropFilter: 'blur(10px)',
        borderBottom: '1px solid #E5E7EB',
        color: '#1E293B',
      }}
    >
      <Container maxWidth="lg">
        <Toolbar disableGutters sx={{ minHeight: 62, justifyContent: 'space-between' }}>
          <Box component={RouterLink} to="/" sx={{ textDecoration: 'none', display: 'flex' }}>
            <Logo />
          </Box>

          {/* Desktop Navigation */}
          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ display: { xs: 'none', md: 'flex' } }}>
            {navLinks.map((link) => (
              <Button
                key={link.label}
                component="a"
                href={link.href}
                size="small"
                sx={{
                  color: '#475569',
                  fontWeight: 500,
                  px: 1.5,
                  '&:hover': {
                    color: '#101828',
                    bgcolor: '#F1F5F9',
                  },
                }}
              >
                {link.label}
              </Button>
            ))}
          </Stack>

          {/* Desktop Actions */}
          <Stack direction="row" spacing={1} alignItems="center" sx={{ display: { xs: 'none', md: 'flex' } }}>
            {isAuthenticated ? (
              <>
                <Button component={RouterLink} to="/dashboard" variant="outlined" size="small">
                  {user?.fullName ? user.fullName.split(' ')[0] : 'Dashboard'}
                </Button>
                <Button onClick={handleLogout} variant="contained" color="primary" size="small">
                  Logout
                </Button>
              </>
            ) : (
              <>
                <Button
                  component={RouterLink}
                  to="/login"
                  size="small"
                  sx={{ color: '#334155', px: 1.75, '&:hover': { bgcolor: '#F1F5F9' } }}
                >
                  Login
                </Button>
                <Button component={RouterLink} to="/register" variant="contained" color="primary" size="small">
                  Get Started
                </Button>
              </>
            )}
          </Stack>

          {/* Mobile Menu Button */}
          <IconButton
            aria-label="open navigation menu"
            onClick={toggleDrawer}
            size="small"
            sx={{
              display: { xs: 'inline-flex', md: 'none' },
              color: '#101828',
              border: '1px solid #E5E7EB',
              borderRadius: 1.5,
            }}
          >
            <MenuIcon fontSize="small" />
          </IconButton>
        </Toolbar>
      </Container>

      {/* Mobile Drawer */}
      <Drawer
        anchor="right"
        open={mobileOpen}
        onClose={toggleDrawer}
        PaperProps={{
          sx: {
            width: 268,
            bgcolor: '#FFFFFF',
            p: 2,
          },
        }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
          <Logo size="small" />
          <IconButton onClick={toggleDrawer} size="small" sx={{ color: '#64748B' }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
        <Divider sx={{ mb: 1 }} />
        <List dense>
          {navLinks.map((link) => (
            <ListItem key={link.label} disablePadding>
              <ListItemButton component="a" href={link.href} onClick={toggleDrawer} sx={{ borderRadius: 1.5 }}>
                <ListItemText primary={link.label} primaryTypographyProps={{ fontSize: '0.88rem', fontWeight: 500 }} />
              </ListItemButton>
            </ListItem>
          ))}
        </List>
        <Divider sx={{ my: 1.5 }} />
        <Stack spacing={1}>
          {isAuthenticated ? (
            <>
              <Button component={RouterLink} to="/dashboard" variant="outlined" fullWidth onClick={toggleDrawer}>
                Dashboard
              </Button>
              <Button onClick={handleLogout} variant="contained" color="primary" fullWidth>
                Logout
              </Button>
            </>
          ) : (
            <>
              <Button component={RouterLink} to="/login" variant="outlined" fullWidth onClick={toggleDrawer}>
                Login
              </Button>
              <Button component={RouterLink} to="/register" variant="contained" color="primary" fullWidth onClick={toggleDrawer}>
                Get Started
              </Button>
            </>
          )}
        </Stack>
      </Drawer>
    </AppBar>
  );
}

export default Navbar;
