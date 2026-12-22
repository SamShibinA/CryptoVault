import React from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Avatar,
  Chip,
  Stack,
  Divider,
} from '@mui/material';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import useAuth from '../hooks/useAuth.js';
import { formatDateTime } from '../utils/formatters.js';

function SettingsPage() {
  const { user } = useAuth();

  return (
    <Box>
      <Box sx={{ mb: 2.5 }}>
        <Typography variant="h4">Settings</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
          Review your account profile and active protection features.
        </Typography>
      </Box>

      <Grid container spacing={2.5} alignItems="stretch">
        <Grid size={{ xs: 12, md: 7 }} sx={{ display: 'flex', minWidth: 0 }}>
          <Card sx={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
            <CardContent sx={{ p: 3 }}>
              <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2.5 }}>
                <Avatar
                  src={user?.avatar || undefined}
                  alt={user?.fullName}
                  sx={{ width: 56, height: 56, bgcolor: '#101828', fontSize: '1.25rem', fontWeight: 700 }}
                >
                  {user?.fullName?.[0]?.toUpperCase() || 'U'}
                </Avatar>
                <Box>
                  <Typography variant="h6">{user?.fullName}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {user?.email}
                  </Typography>
                  <Stack direction="row" spacing={0.75} sx={{ mt: 0.75 }}>
                    <Chip
                      icon={<VerifiedUserOutlinedIcon sx={{ fontSize: '13px !important' }} />}
                      label={user?.authProvider === 'google' ? 'Google Sign-In' : 'Email & Password'}
                      size="small"
                      color="primary"
                      variant="outlined"
                    />
                    <Chip label={`Role: ${(user?.role || 'user').toUpperCase()}`} size="small" />
                  </Stack>
                </Box>
              </Stack>

              <Divider sx={{ my: 2 }} />

              <Stack spacing={1.5}>
                <Stack direction="row" justifyContent="space-between" spacing={2}>
                  <Typography variant="caption" color="text.secondary">Full Name</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{user?.fullName || '—'}</Typography>
                </Stack>
                <Stack direction="row" justifyContent="space-between" spacing={2}>
                  <Typography variant="caption" color="text.secondary">Email Address</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{user?.email || '—'}</Typography>
                </Stack>
                <Stack direction="row" justifyContent="space-between" spacing={2}>
                  <Typography variant="caption" color="text.secondary">Account Created</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatDateTime(user?.createdAt)}</Typography>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }} sx={{ display: 'flex', minWidth: 0 }}>
          <Card sx={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.25 }}>
                Account Protection
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                Safeguards automatically enabled for your workspace
              </Typography>

              <Stack spacing={1.25}>
                {[
                  'Advanced File Encryption',
                  'Protected Security Keys',
                  'File Integrity Verification',
                  'Permission-Based Sharing',
                  'Read-Only Activity History',
                ].map((label) => (
                  <Stack
                    key={label}
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    sx={{
                      px: 1.5,
                      py: 1,
                      borderRadius: 1.5,
                      bgcolor: '#F8FAFC',
                      border: '1px solid #E5E7EB',
                    }}
                  >
                    <CheckCircleOutlinedIcon sx={{ fontSize: 16, color: 'success.main' }} />
                    <Typography variant="body2" sx={{ fontSize: '0.82rem', fontWeight: 500 }}>
                      {label}
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}

export default SettingsPage;
