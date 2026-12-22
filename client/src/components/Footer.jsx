import React from 'react';
import { Box, Container, Grid, Typography, Link, Divider, Stack } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import Logo from './Logo.jsx';

function Footer() {
  return (
    <Box
      component="footer"
      sx={{
        bgcolor: '#FFFFFF',
        color: '#475569',
        pt: 6,
        pb: 4,
        borderTop: '1px solid #E5E7EB',
      }}
    >
      <Container maxWidth="lg">
        <Grid container spacing={4}>
          <Grid size={{ xs: 12, md: 5 }} sx={{ minWidth: 0 }}>
            <Logo size="small" />
            <Typography variant="body2" sx={{ mt: 1.5, color: '#64748B', maxWidth: 340, lineHeight: 1.65 }}>
              Secure cloud file storage and access management platform designed to protect your documents and keep
              you in full control.
            </Typography>
          </Grid>

          <Grid size={{ xs: 6, sm: 4, md: 2 }} sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ color: '#101828', mb: 1.5 }}>
              Product
            </Typography>
            <Stack spacing={1}>
              <Link href="/#features" underline="none" sx={{ color: '#64748B', fontSize: '0.84rem', '&:hover': { color: '#101828' } }}>
                Features
              </Link>
              <Link href="/#how-it-works" underline="none" sx={{ color: '#64748B', fontSize: '0.84rem', '&:hover': { color: '#101828' } }}>
                How It Works
              </Link>
              <Link href="/#security" underline="none" sx={{ color: '#64748B', fontSize: '0.84rem', '&:hover': { color: '#101828' } }}>
                Security
              </Link>
            </Stack>
          </Grid>

          <Grid size={{ xs: 6, sm: 4, md: 2 }} sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ color: '#101828', mb: 1.5 }}>
              Account
            </Typography>
            <Stack spacing={1}>
              <Link component={RouterLink} to="/login" underline="none" sx={{ color: '#64748B', fontSize: '0.84rem', '&:hover': { color: '#101828' } }}>
                Login
              </Link>
              <Link component={RouterLink} to="/register" underline="none" sx={{ color: '#64748B', fontSize: '0.84rem', '&:hover': { color: '#101828' } }}>
                Register
              </Link>
            </Stack>
          </Grid>

          <Grid size={{ xs: 12, sm: 4, md: 3 }} sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ color: '#101828', mb: 1.5 }}>
              Platform Promise
            </Typography>
            <Typography variant="body2" sx={{ color: '#64748B', lineHeight: 1.65 }}>
              Private cloud storage, flexible sharing permissions, and complete activity visibility for every file.
            </Typography>
          </Grid>
        </Grid>

        <Divider sx={{ my: 3.5 }} />

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          spacing={1}
        >
          <Typography variant="caption" sx={{ color: '#64748B' }}>
            © {new Date().getFullYear()} CryptoVault. All rights reserved.
          </Typography>
          <Typography variant="caption" sx={{ color: '#64748B' }}>
            Secure Cloud File Storage and Access Management
          </Typography>
        </Stack>
      </Container>
    </Box>
  );
}

export default Footer;
