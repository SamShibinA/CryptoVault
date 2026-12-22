import React from 'react';
import { Box, Container, Paper, Typography, Stack, Link } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { Link as RouterLink } from 'react-router-dom';
import Logo from '../components/Logo.jsx';

const highlights = [
  {
    icon: <LockOutlinedIcon sx={{ fontSize: 17, color: '#4F6BED' }} />,
    title: 'Protected File Storage',
    text: 'Files are secured before leaving your workspace.',
  },
  {
    icon: <AdminPanelSettingsOutlinedIcon sx={{ fontSize: 17, color: '#4F6BED' }} />,
    title: 'Controlled Permissions',
    text: 'Grant View, Download, or Edit access per user.',
  },
  {
    icon: <VerifiedUserOutlinedIcon sx={{ fontSize: 17, color: '#4F6BED' }} />,
    title: 'Verified Sign-In',
    text: 'Secure email login or Google Sign-In.',
  },
];

function AuthLayout({ title, subtitle, children }) {
  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        bgcolor: '#F8FAFC',
        py: { xs: 4, md: 6 },
      }}
    >
      <Container maxWidth="md">
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '1fr 420px' },
            gap: { xs: 4, md: 6 },
            alignItems: 'center',
          }}
        >
          {/* Left branding panel */}
          <Box sx={{ display: { xs: 'none', md: 'block' } }}>
            <Box component={RouterLink} to="/" sx={{ textDecoration: 'none', display: 'inline-block', mb: 3 }}>
              <Logo />
            </Box>
            <Typography variant="h1" sx={{ fontSize: '1.85rem', mb: 1.5 }}>
              Secure access to your cloud workspace.
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3.5, maxWidth: 380, lineHeight: 1.65 }}>
              Sign in to store, share, and manage protected files with clear permissions and full activity visibility.
            </Typography>

            <Stack spacing={2}>
              {highlights.map((item) => (
                <Stack key={item.title} direction="row" spacing={1.5} alignItems="flex-start">
                  <Box
                    sx={{
                      width: 32,
                      height: 32,
                      borderRadius: 1.5,
                      bgcolor: 'rgba(79, 107, 237, 0.08)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      mt: 0.25,
                    }}
                  >
                    {item.icon}
                  </Box>
                  <Box>
                    <Typography variant="subtitle2" sx={{ color: '#101828', lineHeight: 1.3 }}>
                      {item.title}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {item.text}
                    </Typography>
                  </Box>
                </Stack>
              ))}
            </Stack>

            <Link
              component={RouterLink}
              to="/"
              underline="none"
              sx={{
                mt: 4,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.6,
                color: '#64748B',
                fontSize: '0.82rem',
                fontWeight: 500,
                '&:hover': { color: '#101828' },
              }}
            >
              <ArrowBackIcon sx={{ fontSize: 15 }} />
              Back to home
            </Link>
          </Box>

          {/* Right auth card */}
          <Paper
            elevation={0}
            sx={{
              p: { xs: 3, sm: 3.75 },
              borderRadius: 2.5,
              bgcolor: '#FFFFFF',
              border: '1px solid #E5E7EB',
              boxShadow: '0 4px 16px rgba(16, 24, 40, 0.05)',
            }}
          >
            <Box
              sx={{
                display: { xs: 'flex', md: 'none' },
                justifyContent: 'center',
                mb: 2.5,
              }}
            >
              <Box component={RouterLink} to="/" sx={{ textDecoration: 'none' }}>
                <Logo size="small" />
              </Box>
            </Box>

            <Typography variant="h4" sx={{ fontSize: '1.25rem', mb: 0.5 }}>
              {title}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2.75 }}>
              {subtitle}
            </Typography>

            {children}
          </Paper>
        </Box>
      </Container>
    </Box>
  );
}

export default AuthLayout;
