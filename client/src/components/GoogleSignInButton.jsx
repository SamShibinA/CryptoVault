import React from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { Box, Alert, Button } from '@mui/material';
import GoogleIcon from '@mui/icons-material/Google';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

function GoogleSignInButton({ onSuccess, onError, text = 'continue_with', disabled = false }) {
  if (!GOOGLE_CLIENT_ID) {
    return (
      <Box sx={{ width: '100%' }}>
        <Button
          fullWidth
          variant="outlined"
          disabled
          startIcon={<GoogleIcon />}
          sx={{
            py: 1.2,
            borderColor: '#E2E8F0',
            color: '#64748B',
          }}
        >
          Continue with Google
        </Button>
        <Alert severity="info" sx={{ mt: 1, py: 0.25, fontSize: '0.78rem' }}>
          Set <code>VITE_GOOGLE_CLIENT_ID</code> in <code>client/.env</code> to enable Google Sign-In.
        </Alert>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: '100%',
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: disabled ? 'none' : 'auto',
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <GoogleLogin
        onSuccess={(credentialResponse) => {
          if (credentialResponse?.credential) {
            onSuccess?.(credentialResponse.credential);
          } else {
            onError?.('Google did not return an ID token.');
          }
        }}
        onError={() => onError?.('Google Sign-In failed. Please try again.')}
        text={text}
        shape="rectangular"
        size="large"
        theme="outline"
      />
    </Box>
  );
}

export default GoogleSignInButton;

