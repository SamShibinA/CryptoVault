import React from 'react';
import { Box, Typography } from '@mui/material';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import SlideshowOutlinedIcon from '@mui/icons-material/SlideshowOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import FolderZipOutlinedIcon from '@mui/icons-material/FolderZipOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';

const TYPE_STYLES = {
  pdf: { color: '#DC2626', bg: '#FEF2F2', label: 'PDF', Icon: PictureAsPdfOutlinedIcon },
  docx: { color: '#2563EB', bg: '#EFF6FF', label: 'DOCX', Icon: DescriptionOutlinedIcon },
  doc: { color: '#1D4ED8', bg: '#EFF6FF', label: 'DOC', Icon: DescriptionOutlinedIcon },
  xlsx: { color: '#059669', bg: '#ECFDF5', label: 'XLSX', Icon: TableChartOutlinedIcon },
  xls: { color: '#047857', bg: '#ECFDF5', label: 'XLS', Icon: TableChartOutlinedIcon },
  csv: { color: '#0D9488', bg: '#F0FDFA', label: 'CSV', Icon: TableChartOutlinedIcon },
  pptx: { color: '#EA580C', bg: '#FFF7ED', label: 'PPTX', Icon: SlideshowOutlinedIcon },
  ppt: { color: '#C2410C', bg: '#FFF7ED', label: 'PPT', Icon: SlideshowOutlinedIcon },
  jpg: { color: '#4F6BED', bg: '#EEF2FF', label: 'JPG', Icon: ImageOutlinedIcon },
  jpeg: { color: '#4F6BED', bg: '#EEF2FF', label: 'JPG', Icon: ImageOutlinedIcon },
  png: { color: '#7C3AED', bg: '#F5F3FF', label: 'PNG', Icon: ImageOutlinedIcon },
  txt: { color: '#475569', bg: '#F1F5F9', label: 'TXT', Icon: ArticleOutlinedIcon },
  zip: { color: '#CA8A04', bg: '#FEFCE8', label: 'ZIP', Icon: FolderZipOutlinedIcon },
};

const DEFAULT_STYLE = {
  color: '#4F6BED',
  bg: '#EEF2FF',
  label: 'FILE',
  Icon: InsertDriveFileOutlinedIcon,
};

export function getFileTypeMeta(extension = '', fileName = '') {
  const ext = (extension || fileName?.split('.').pop() || '').toLowerCase();
  const matched = TYPE_STYLES[ext];
  if (matched) return matched;
  return {
    ...DEFAULT_STYLE,
    label: ext ? ext.slice(0, 4).toUpperCase() : 'FILE',
  };
}

/**
 * Windows File Explorer-style large file icon tile (document silhouette + folded corner + type pill).
 */
export function ExplorerFileIcon({ extension = '', fileName = '' }) {
  const { color, bg, label, Icon } = getFileTypeMeta(extension, fileName);

  return (
    <Box
      sx={{
        position: 'relative',
        width: 66,
        height: 78,
        borderRadius: 1.5,
        bgcolor: bg,
        border: `1.5px solid ${color}33`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 0.75,
        boxShadow: '0 2px 6px rgba(16, 24, 40, 0.06)',
        overflow: 'hidden',
        flexShrink: 0,
        '&::after': {
          content: '""',
          position: 'absolute',
          top: 0,
          right: 0,
          width: 14,
          height: 14,
          bgcolor: '#FFFFFF',
          borderLeft: `1.5px solid ${color}33`,
          borderBottom: `1.5px solid ${color}33`,
          borderBottomLeftRadius: 3,
        },
      }}
    >
      <Icon sx={{ fontSize: 30, color, mt: 0.75 }} />
      <Typography
        component="span"
        sx={{
          px: 0.75,
          py: 0.1,
          borderRadius: 0.75,
          bgcolor: color,
          color: '#FFFFFF',
          fontSize: '0.62rem',
          fontWeight: 700,
          letterSpacing: '0.03em',
          lineHeight: 1.35,
        }}
      >
        {label}
      </Typography>
    </Box>
  );
}

function FileTypeBadge({ extension = '', fileName = '', size = 32 }) {
  const { color, bg, Icon } = getFileTypeMeta(extension, fileName);

  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: 1.5,
        bgcolor: bg,
        color,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <Icon sx={{ fontSize: Math.round(size * 0.54) }} />
    </Box>
  );
}

export default FileTypeBadge;
