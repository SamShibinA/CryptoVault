import React from 'react';
import { Card, CardContent, Box, Typography, Skeleton, Stack } from '@mui/material';

function StatCard({
  title,
  value,
  subtitle,
  icon,
  iconBg = 'rgba(79, 107, 237, 0.08)',
  loading = false,
}) {
  return (
    <Card
      sx={{
        width: '100%',
        height: '100%',
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <CardContent
        sx={{
          p: 2.25,
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          '&:last-child': { pb: 2.25 },
        }}
      >
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1.5} sx={{ width: '100%', minWidth: 0 }}>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ fontWeight: 500, display: 'block', mb: 0.5 }}>
              {title}
            </Typography>
            {loading ? (
              <Skeleton variant="text" width={64} height={30} />
            ) : (
              <Typography
                noWrap
                sx={{
                  fontSize: '1.375rem',
                  fontWeight: 700,
                  color: 'text.primary',
                  lineHeight: 1.2,
                  letterSpacing: '-0.02em',
                }}
              >
                {value}
              </Typography>
            )}
            {subtitle && !loading && (
              <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', mt: 0.35, fontSize: '0.72rem' }}>
                {subtitle}
              </Typography>
            )}
          </Box>
          <Box
            sx={{
              width: 36,
              height: 36,
              borderRadius: 2,
              bgcolor: iconBg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {icon}
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

export default StatCard;
