import React from 'react';
import { Button } from '@mui/material';

/**
 * Shared primary action button matching CryptoVault's blue-to-indigo SaaS action style.
 */
function PrimaryActionButton({ children, sx, ...props }) {
  return (
    <Button
      variant="contained"
      disableElevation
      {...props}
      sx={[
        (theme) => {
          const isDark = theme.palette.mode === 'dark';
          return {
            height: 36,
            minHeight: 36,
            px: 2,
            borderRadius: '8px',
            fontSize: '0.84rem',
            fontWeight: 600,
            lineHeight: 1.2,
            letterSpacing: '-0.005em',
            textTransform: 'none',
            whiteSpace: 'nowrap',
            flexShrink: 0,
            color: '#FFFFFF',
            backgroundImage: 'linear-gradient(135deg, #4F6BED 0%, #4338CA 55%, #3730A3 100%)',
            backgroundSize: '180% 180%',
            backgroundPosition: '0% 50%',
            boxShadow: isDark
              ? '0 1px 2px rgba(0, 0, 0, 0.35), 0 4px 12px rgba(79, 107, 237, 0.3)'
              : '0 1px 2px rgba(16, 24, 40, 0.08), 0 4px 12px rgba(79, 107, 237, 0.24)',
            transition:
              'transform 0.16s ease, box-shadow 0.16s ease, background-position 0.24s ease, color 0.16s ease',
            '& .MuiButton-startIcon': {
              mr: 0.85,
              '& > *:nth-of-type(1)': {
                fontSize: 18,
              },
            },
            '& .MuiButton-endIcon': {
              ml: 0.85,
              '& > *:nth-of-type(1)': {
                fontSize: 18,
              },
            },
            '&:hover': {
              backgroundPosition: '100% 50%',
              transform: 'translateY(-1px)',
              boxShadow: isDark
                ? '0 2px 4px rgba(0, 0, 0, 0.4), 0 6px 16px rgba(79, 107, 237, 0.38)'
                : '0 2px 4px rgba(16, 24, 40, 0.1), 0 6px 16px rgba(79, 107, 237, 0.32)',
            },
            '&:active': {
              transform: 'translateY(0)',
              boxShadow: isDark
                ? '0 1px 2px rgba(0, 0, 0, 0.32), 0 2px 6px rgba(79, 107, 237, 0.24)'
                : '0 1px 2px rgba(16, 24, 40, 0.08), 0 2px 6px rgba(79, 107, 237, 0.2)',
            },
            '&:focus-visible': {
              outline: '2px solid',
              outlineColor: isDark ? '#93A7FA' : '#4F6BED',
              outlineOffset: '2px',
            },
            '&.Mui-disabled': {
              backgroundImage: 'none',
              backgroundColor: isDark ? 'rgba(148, 163, 184, 0.14)' : '#E2E8F0',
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
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Button>
  );
}

export default PrimaryActionButton;

