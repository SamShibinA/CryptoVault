import React, { useState } from 'react';
import {
  Box,
  TextField,
  Button,
  Link,
  Typography,
  Alert,
  InputAdornment,
  CircularProgress,
  Stack,
} from '@mui/material';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { Link as RouterLink } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout.jsx';
import authService from '../services/authService.js';

function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [devResetUrl, setDevResetUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFieldError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');
    setFieldError('');
    setDevResetUrl('');

    try {
      const data = await authService.forgotPassword(email.trim());
      setSuccess(data.message);
      if (data.devResetUrl) {
        setDevResetUrl(data.devResetUrl);
      }
    } catch (err) {
      setError(err.message || 'Unable to process request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your email address and we'll generate a password reset link."
    >
      {error && (
        <Alert severity="error" sx={{ mb: 2.5 }}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 2.5 }}>
          {success}
          {devResetUrl && (
            <Box sx={{ mt: 1 }}>
              <Typography variant="caption" display="block" sx={{ fontWeight: 600 }}>
                Development reset link:
              </Typography>
              <Link
                component={RouterLink}
                to={new URL(devResetUrl).pathname}
                variant="caption"
                sx={{ wordBreak: 'break-all' }}
              >
                {devResetUrl}
              </Link>
            </Box>
          )}
        </Alert>
      )}

      <Box component="form" onSubmit={handleSubmit} noValidate>
        <Stack spacing={2.5}>
          <TextField
            fullWidth
            label="Email address"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setFieldError('');
              setError('');
            }}
            error={Boolean(fieldError)}
            helperText={fieldError}
            disabled={submitting}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <EmailOutlinedIcon fontSize="small" color="action" />
                </InputAdornment>
              ),
            }}
          />

          <Button
            type="submit"
            fullWidth
            variant="contained"
            size="large"
            disabled={submitting}
            sx={{ py: 1.35 }}
          >
            {submitting ? <CircularProgress size={22} color="inherit" /> : 'Send Reset Link'}
          </Button>
        </Stack>
      </Box>

      <Box sx={{ mt: 3, textAlign: 'center' }}>
        <Link
          component={RouterLink}
          to="/login"
          variant="body2"
          underline="hover"
          sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontWeight: 600 }}
        >
          <ArrowBackIcon sx={{ fontSize: 16 }} />
          Back to Login
        </Link>
      </Box>
    </AuthLayout>
  );
}

export default ForgotPasswordPage;

