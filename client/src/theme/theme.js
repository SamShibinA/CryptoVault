import { createTheme } from '@mui/material/styles';

export function createAppTheme(mode = 'light') {
  const isDark = mode === 'dark';

  const baseTheme = createTheme({
    palette: {
      mode: isDark ? 'dark' : 'light',
      primary: {
        main: isDark ? '#6B83F2' : '#4F6BED',
        light: '#8EA1F5',
        dark: '#3D56D4',
        contrastText: '#FFFFFF',
      },
      secondary: {
        main: isDark ? '#E2E8F0' : '#101828',
        light: '#344054',
        dark: '#0A0F1A',
        contrastText: isDark ? '#0F172A' : '#FFFFFF',
      },
      success: {
        main: '#059669',
        light: '#34D399',
        dark: '#047857',
      },
      warning: {
        main: '#D97706',
        light: '#FBBF24',
        dark: '#B45309',
      },
      error: {
        main: '#DC2626',
        light: '#F87171',
        dark: '#B91C1C',
      },
      info: {
        main: '#0284C7',
        light: '#38BDF8',
        dark: '#0369A1',
      },
      background: {
        default: isDark ? '#0B1220' : '#F8FAFC',
        paper: isDark ? '#111A2C' : '#FFFFFF',
      },
      text: {
        primary: isDark ? '#E2E8F0' : '#1E293B',
        secondary: isDark ? '#94A3B8' : '#64748B',
      },
      navy: {
        main: '#101828',
        surface: '#162033',
        border: '#243047',
      },
      divider: isDark ? '#243047' : '#E5E7EB',
    },
  typography: {
    fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontFamilyMonospace: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    h1: {
      fontSize: '2rem',
      fontWeight: 700,
      letterSpacing: '-0.025em',
      lineHeight: 1.18,
      color: '#101828',
    },
    h2: {
      fontSize: '1.5rem',
      fontWeight: 700,
      letterSpacing: '-0.02em',
      lineHeight: 1.25,
      color: '#101828',
    },
    h3: {
      fontSize: '1.25rem',
      fontWeight: 600,
      letterSpacing: '-0.015em',
      lineHeight: 1.3,
      color: '#101828',
    },
    h4: {
      fontSize: '1.375rem',
      fontWeight: 700,
      letterSpacing: '-0.02em',
      lineHeight: 1.28,
      color: '#101828',
    },
    h5: {
      fontSize: '1.125rem',
      fontWeight: 700,
      letterSpacing: '-0.015em',
      lineHeight: 1.3,
      color: '#101828',
    },
    h6: {
      fontSize: '0.975rem',
      fontWeight: 600,
      letterSpacing: '-0.01em',
      lineHeight: 1.35,
      color: '#101828',
    },
    subtitle1: {
      fontSize: '0.95rem',
      fontWeight: 600,
      lineHeight: 1.4,
      color: '#101828',
    },
    subtitle2: {
      fontSize: '0.85rem',
      fontWeight: 600,
      lineHeight: 1.4,
    },
    body1: {
      fontSize: '0.9375rem',
      lineHeight: 1.6,
    },
    body2: {
      fontSize: '0.84rem',
      lineHeight: 1.55,
    },
    caption: {
      fontSize: '0.75rem',
      lineHeight: 1.45,
    },
    button: {
      textTransform: 'none',
      fontWeight: 600,
      fontSize: '0.84rem',
      letterSpacing: '-0.005em',
    },
    overline: {
      fontWeight: 600,
      letterSpacing: '0.08em',
      fontSize: '0.6875rem',
    },
  },
  shape: {
    borderRadius: 8,
  },
  shadows: [
    'none',
    '0 1px 2px rgba(16, 24, 40, 0.04)',
    '0 1px 3px rgba(16, 24, 40, 0.06), 0 1px 2px rgba(16, 24, 40, 0.04)',
    '0 4px 8px -2px rgba(16, 24, 40, 0.06), 0 2px 4px -2px rgba(16, 24, 40, 0.04)',
    '0 6px 14px -4px rgba(16, 24, 40, 0.08)',
    '0 10px 22px -6px rgba(16, 24, 40, 0.1)',
    ...Array(19).fill('0 16px 32px -8px rgba(16, 24, 40, 0.12)'),
  ],
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        html: {
          scrollBehavior: 'smooth',
        },
        body: {
          backgroundColor: '#F8FAFC',
          color: '#1E293B',
          WebkitFontSmoothing: 'antialiased',
          MozOsxFontSmoothing: 'grayscale',
        },
        '*, *::before, *::after': {
          boxSizing: 'border-box',
        },
        '::selection': {
          backgroundColor: 'rgba(79, 107, 237, 0.16)',
          color: '#101828',
        },
        '::-webkit-scrollbar': {
          width: 7,
          height: 7,
        },
        '::-webkit-scrollbar-track': {
          background: 'transparent',
        },
        '::-webkit-scrollbar-thumb': {
          backgroundColor: '#CBD5E1',
          borderRadius: 99,
        },
        '::-webkit-scrollbar-thumb:hover': {
          backgroundColor: '#94A3B8',
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          borderRadius: 8,
          padding: '7px 14px',
          minHeight: 36,
          transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease',
        },
        sizeSmall: {
          padding: '5px 11px',
          minHeight: 30,
          fontSize: '0.79rem',
          borderRadius: 7,
        },
        sizeLarge: {
          padding: '9px 18px',
          minHeight: 42,
          fontSize: '0.9rem',
          borderRadius: 8,
        },
        containedPrimary: {
          backgroundColor: '#4F6BED',
          '&:hover': {
            backgroundColor: '#3D56D4',
            boxShadow: '0 2px 6px rgba(79, 107, 237, 0.25)',
          },
          '&.Mui-disabled': {
            backgroundColor: '#E2E8F0',
            color: '#94A3B8',
          },
        },
        containedSecondary: {
          backgroundColor: '#101828',
          '&:hover': {
            backgroundColor: '#1F2937',
          },
        },
        outlined: {
          borderColor: '#D1D5DB',
          color: '#1E293B',
          '&:hover': {
            borderColor: '#9CA3AF',
            backgroundColor: '#F8FAFC',
          },
        },
      },
    },
    MuiCard: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          borderRadius: 10,
          border: '1px solid #E5E7EB',
          boxShadow: '0 1px 2px rgba(16, 24, 40, 0.03)',
          backgroundImage: 'none',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
        },
        outlined: {
          borderColor: '#E5E7EB',
        },
      },
    },
    MuiAppBar: {
      defaultProps: {
        elevation: 0,
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          fontWeight: 500,
          borderRadius: 6,
          fontSize: '0.73rem',
        },
        sizeSmall: {
          height: 22,
          fontSize: '0.71rem',
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          backgroundColor: '#FFFFFF',
          fontSize: '0.86rem',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: '#D1D5DB',
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: '#9CA3AF',
          },
          '&.Mui-focused': {
            boxShadow: '0 0 0 3px rgba(79, 107, 237, 0.12)',
          },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: '#4F6BED',
            borderWidth: 1,
          },
        },
        inputSizeSmall: {
          paddingTop: 8,
          paddingBottom: 8,
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          fontSize: '0.84rem',
        },
      },
    },
    MuiTableHead: {
      styleOverrides: {
        root: {
          '& .MuiTableCell-head': {
            backgroundColor: '#F8FAFC',
            color: '#64748B',
            fontWeight: 600,
            fontSize: '0.72rem',
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
            borderBottom: '1px solid #E5E7EB',
            padding: '10px 16px',
            whiteSpace: 'nowrap',
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderBottom: '1px solid #F1F5F9',
          padding: '11px 16px',
          fontSize: '0.83rem',
          color: '#1E293B',
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          '&:last-child td': {
            borderBottom: 0,
          },
          '&.MuiTableRow-hover:hover': {
            backgroundColor: '#F8FAFC',
          },
          '&.Mui-selected': {
            backgroundColor: 'rgba(79, 107, 237, 0.05) !important',
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 12,
          border: '1px solid #E5E7EB',
          boxShadow: '0 20px 48px rgba(16, 24, 40, 0.16)',
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          fontSize: '1rem',
          fontWeight: 600,
          padding: '16px 20px',
          color: '#101828',
        },
      },
    },
    MuiDialogContent: {
      styleOverrides: {
        root: {
          padding: '16px 20px',
        },
      },
    },
    MuiDialogActions: {
      styleOverrides: {
        root: {
          padding: '12px 20px',
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          fontSize: '0.82rem',
          fontWeight: 500,
          paddingTop: 6,
          paddingBottom: 6,
        },
        standardSuccess: {
          backgroundColor: '#ECFDF5',
          color: '#065F46',
          border: '1px solid #A7F3D0',
        },
        standardError: {
          backgroundColor: '#FEF2F2',
          color: '#991B1B',
          border: '1px solid #FECACA',
        },
        standardWarning: {
          backgroundColor: '#FFFBEB',
          color: '#92400E',
          border: '1px solid #FDE68A',
        },
        standardInfo: {
          backgroundColor: '#EFF6FF',
          color: '#1E3A8A',
          border: '1px solid #BFDBFE',
        },
      },
    },
    MuiSwitch: {
      styleOverrides: {
        switchBase: {
          '&.Mui-checked': {
            color: '#4F6BED',
            '& + .MuiSwitch-track': {
              backgroundColor: '#4F6BED',
              opacity: 0.45,
            },
          },
        },
      },
    },
    MuiTabs: {
      styleOverrides: {
        root: {
          minHeight: 40,
        },
        indicator: {
          height: 2,
          backgroundColor: '#4F6BED',
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 500,
          fontSize: '0.84rem',
          minHeight: 40,
          padding: '8px 14px',
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          borderRadius: 10,
          border: '1px solid #E5E7EB',
          boxShadow: '0 10px 28px rgba(16, 24, 40, 0.1)',
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: '#101828',
          fontSize: '0.73rem',
          fontWeight: 500,
          padding: '5px 9px',
          borderRadius: 6,
        },
      },
    },
  },
  });

  if (!isDark) {
    return baseTheme;
  }

  return createTheme(baseTheme, {
    typography: {
      h1: { color: '#F8FAFC' },
      h2: { color: '#F8FAFC' },
      h3: { color: '#F8FAFC' },
      h4: { color: '#F8FAFC' },
      h5: { color: '#F8FAFC' },
      h6: { color: '#F8FAFC' },
      subtitle1: { color: '#F1F5F9' },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: { backgroundColor: '#0B1220', color: '#E2E8F0' },
          '::selection': {
            backgroundColor: 'rgba(107, 131, 242, 0.32)',
            color: '#F8FAFC',
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: { borderColor: '#243047', backgroundColor: '#111A2C' },
        },
      },
      MuiPaper: {
        styleOverrides: {
          outlined: { borderColor: '#243047' },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: '#0F172A',
            color: '#E2E8F0',
            '& .MuiOutlinedInput-notchedOutline': { borderColor: '#334155' },
          },
        },
      },
      MuiTableHead: {
        styleOverrides: {
          root: {
            '& .MuiTableCell-head': {
              backgroundColor: '#0F172A',
              color: '#94A3B8',
              borderBottom: '1px solid #243047',
            },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderBottom: '1px solid #1E293B',
            color: '#E2E8F0',
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            '&.MuiTableRow-hover:hover': { backgroundColor: 'rgba(148, 163, 184, 0.08)' },
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: { borderColor: '#243047', backgroundColor: '#111A2C' },
        },
      },
      MuiDialogTitle: {
        styleOverrides: {
          root: { color: '#F8FAFC', borderColor: '#243047' },
        },
      },
      MuiButton: {
        styleOverrides: {
          outlined: {
            borderColor: '#334155',
            color: '#E2E8F0',
            '&:hover': { borderColor: '#475569', backgroundColor: 'rgba(148, 163, 184, 0.08)' },
          },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            backgroundColor: '#111A2C',
            borderColor: '#243047',
            backgroundImage: 'none',
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          standardInfo: {
            backgroundColor: 'rgba(56, 189, 248, 0.12)',
            color: '#BAE6FD',
            borderColor: 'rgba(56, 189, 248, 0.3)',
          },
          standardSuccess: {
            backgroundColor: 'rgba(52, 211, 153, 0.12)',
            color: '#A7F3D0',
            borderColor: 'rgba(52, 211, 153, 0.3)',
          },
          standardWarning: {
            backgroundColor: 'rgba(251, 191, 36, 0.12)',
            color: '#FDE68A',
            borderColor: 'rgba(251, 191, 36, 0.3)',
          },
          standardError: {
            backgroundColor: 'rgba(248, 113, 113, 0.12)',
            color: '#FECACA',
            borderColor: 'rgba(248, 113, 113, 0.3)',
          },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            color: '#CBD5E1',
            borderColor: '#334155',
          },
        },
      },
      MuiTabs: {
        styleOverrides: {
          root: {
            '& .MuiTab-root': { color: '#94A3B8' },
            '& .MuiTab-root.Mui-selected': { color: '#8EA1F5' },
          },
        },
      },
    },
  });
}

const theme = createAppTheme('light');

export default theme;
