import React from 'react';
import { Box } from '@mui/material';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';

const TYPE_STYLES = {
  pdf: { color: '#DC2626', bg: '#FEF2F2', Icon: PictureAsPdfOutlinedIcon },
  docx: { color: '#2563EB', bg: '#EFF6FF', Icon: DescriptionOutlinedIcon },
  xlsx: { color: '#059669', bg: '#ECFDF5', Icon: TableChartOutlinedIcon },
  csv: { color: '#0D9488', bg: '#F0FDFA', Icon: TableChartOutlinedIcon },
  jpg: { color: '#4F6BED', bg: '#EEF2FF', Icon: ImageOutlinedIcon },
  jpeg: { color: '#4F6BED', bg: '#EEF2FF', Icon: ImageOutlinedIcon },
  png: { color: '#4F6BED', bg: '#EEF2FF', Icon: ImageOutlinedIcon },
  txt: { color: '#475569', bg: '#F1F5F9', Icon: ArticleOutlinedIcon },
};

const DEFAULT_STYLE = {
  color: '#4F6BED',
  bg: '#EEF2FF',
  Icon: InsertDriveFileOutlinedIcon,
};

function FileTypeBadge({ extension = '', fileName = '', size = 32 }) {
  const ext = (extension || fileName?.split('.').pop() || '').toLowerCase();
  const { color, bg, Icon } = TYPE_STYLES[ext] || DEFAULT_STYLE;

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
