import React from 'react';
import { Box, Typography } from '@mui/material';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';

function Logo({ light = false, size = 'medium' }) {
  const iconSize = size === 'small' ? 16 : 19;
  const boxSize = size === 'small' ? 28 : 32;
  const fontSize = size === 'small' ? '0.96rem' : '1.08rem';

  return (
    <Box
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 1,
        textDecoration: 'none',
        userSelect: 'none',
      }}
    >
      <Box
        sx={{
          width: boxSize,
          height: boxSize,
          borderRadius: 1.75,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: light ? '#4F6BED' : '#101828',
        }}
      >
        <ShieldOutlinedIcon sx={{ color: '#FFFFFF', fontSize: iconSize }} />
      </Box>
      <Typography
        component="span"
        sx={{
          fontSize,
          fontWeight: 700,
          letterSpacing: '-0.025em',
          color: light ? '#FFFFFF' : '#101828',
        }}
      >
        CryptoVault
      </Typography>
    </Box>
  );
}

export default Logo;
