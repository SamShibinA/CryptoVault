import React from 'react';
import { Card, CardContent, Typography, Box, Stack, Skeleton, Divider, useTheme } from '@mui/material';
import { formatBytes } from '../../utils/formatters.js';

function StorageCard({
  usedBytes = 0,
  quotaBytes = 1024 * 1024 * 1024,
  encryptedCount = 0,
  totalCount = 0,
  loading = false,
}) {
  const theme = useTheme();
  const safeQuota = quotaBytes > 0 ? quotaBytes : 1;
  const percentUsed = Math.min((usedBytes / safeQuota) * 100, 100);
  const remainingBytes = Math.max(quotaBytes - usedBytes, 0);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (percentUsed / 100) * circumference;

  return (
    <Card sx={{ width: '100%', height: '100%', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
      <CardContent sx={{ p: 2.5, flex: 1, display: 'flex', flexDirection: 'column' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.25 }}>
          Storage Usage
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ mb: 2 }}>
          Protected cloud space
        </Typography>

        {loading ? (
          <Stack spacing={1.5} alignItems="center" sx={{ my: 'auto' }}>
            <Skeleton variant="circular" width={112} height={112} />
            <Skeleton variant="text" width="60%" />
          </Stack>
        ) : (
          <>
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', my: 1, position: 'relative' }}>
              <svg width="116" height="116" viewBox="0 0 116 116">
                <circle cx="58" cy="58" r={radius} fill="none" stroke={theme.palette.divider} strokeWidth="9" />
                <circle
                  cx="58"
                  cy="58"
                  r={radius}
                  fill="none"
                  stroke="#4F6BED"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={percentUsed > 0 ? dashOffset : circumference}
                  transform="rotate(-90 58 58)"
                  style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                />
              </svg>
              <Box sx={{ position: 'absolute', textAlign: 'center' }}>
                <Typography sx={{ fontSize: '0.98rem', fontWeight: 700, color: 'text.primary', lineHeight: 1.1 }}>
                  {formatBytes(usedBytes)}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.68rem' }}>
                  {percentUsed < 0.1 && usedBytes > 0 ? '<0.1' : percentUsed.toFixed(1)}%
                </Typography>
              </Box>
            </Box>

            <Divider sx={{ my: 1.75 }} />

            <Box
              sx={{
                mt: 'auto',
                display: 'grid',
                gridTemplateColumns: '104px 12px minmax(0, 1fr)',
                columnGap: 1.25,
                rowGap: 1,
                alignItems: 'center',
              }}
            >
              <Typography variant="caption" color="text.secondary">
                Total Quota
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
                :
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.primary', justifySelf: 'start' }}>
                {formatBytes(quotaBytes)}
              </Typography>

              <Typography variant="caption" color="text.secondary">
                Available
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
                :
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.primary', justifySelf: 'start' }}>
                {formatBytes(remainingBytes)}
              </Typography>

              <Typography variant="caption" color="text.secondary">
                Protected Files
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
                :
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.primary', justifySelf: 'start' }}>
                {totalCount > 0 ? `${encryptedCount} of ${totalCount}` : 'None yet'}
              </Typography>
            </Box>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default StorageCard;
