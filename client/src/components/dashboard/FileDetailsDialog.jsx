import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Stack,
  Box,
  Chip,
  Divider,
  IconButton,
  CircularProgress,
  Alert,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import FileTypeBadge from './FileTypeBadge.jsx';
import { formatBytes, formatDateTime } from '../../utils/formatters.js';
import { getProtectionLabel } from '../../utils/displayText.js';

function DetailRow({ label, value }) {
  return (
    <Stack direction="row" justifyContent="space-between" spacing={2} alignItems="flex-start">
      <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0, fontWeight: 500 }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.8rem', textAlign: 'right', wordBreak: 'break-word' }}>
        {value}
      </Typography>
    </Stack>
  );
}

function FileDetailsDialog({ open, file, loading = false, error = '', onClose, onDelete, onView, onDownload, onEdit }) {
  const ownerName =
    typeof file?.owner === 'object' && file?.owner !== null
      ? `${file.owner.fullName || ''} (${file.owner.email || ''})`.trim()
      : 'You';
  const lastEditedByName =
    typeof file?.lastEditedBy === 'object' && file?.lastEditedBy !== null
      ? file.lastEditedBy.fullName || file.lastEditedBy.email
      : null;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid', borderColor: 'divider' }}>
        File Details
        <IconButton size="small" onClick={onClose} aria-label="close">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent>
        {loading ? (
          <Box sx={{ py: 4, display: 'flex', justifyContent: 'center' }}>
            <CircularProgress size={28} />
          </Box>
        ) : error ? (
          <Alert severity="error">{error}</Alert>
        ) : file ? (
          <Stack spacing={2}>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <FileTypeBadge extension={file.fileExtension} fileName={file.originalName} size={40} />
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="subtitle2" sx={{ color: 'text.primary', wordBreak: 'break-word' }}>
                  {file.originalName}
                </Typography>
                <Stack direction="row" spacing={0.75} sx={{ mt: 0.5 }}>
                  <Chip size="small" label={(file.fileExtension || 'file').toUpperCase()} />
                  <Chip
                    size="small"
                    icon={<LockOutlinedIcon sx={{ fontSize: '12px !important' }} />}
                    label={getProtectionLabel(file.isEncrypted)}
                    color={file.isEncrypted ? 'primary' : 'default'}
                    variant="outlined"
                  />
                </Stack>
              </Box>
            </Stack>

            <Divider />

            <Stack spacing={1.2}>
              <DetailRow label="Protection Method" value={file.isEncrypted ? 'Advanced File Encryption' : 'Standard'} />
              <DetailRow label="File Size" value={formatBytes(file.sizeBytes)} />
              <DetailRow label="Version" value={`v${file.version || 1}`} />
              <DetailRow label="Owner" value={ownerName} />
              {lastEditedByName && <DetailRow label="Last Updated By" value={lastEditedByName} />}
              {file.lastEditedAt && <DetailRow label="Last Updated" value={formatDateTime(file.lastEditedAt)} />}
              <DetailRow label="Uploaded" value={formatDateTime(file.uploadedAt || file.createdAt)} />
              <DetailRow label="Shared With" value={`${file.sharedCount ?? file.sharedWith?.length ?? 0} user(s)`} />
            </Stack>

            <Alert severity="info" icon={<LockOutlinedIcon sx={{ fontSize: 16 }} />}>
              Your file stays securely protected in cloud storage until an authorized user chooses to view, download,
              or edit it.
            </Alert>
          </Stack>
        ) : null}
      </DialogContent>

      <DialogActions sx={{ borderTop: '1px solid', borderColor: 'divider', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        {file && onDelete ? (
          <Button size="small" color="error" startIcon={<DeleteOutlineOutlinedIcon sx={{ fontSize: 16 }} />} onClick={() => onDelete(file)}>
            Delete
          </Button>
        ) : (
          <Box />
        )}
        <Stack direction="row" spacing={0.75}>
          {file && onView && (
            <Button size="small" variant="outlined" startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />} onClick={() => onView(file)}>
              View
            </Button>
          )}
          {file && onEdit && (!file.permissions || file.permissions.canWrite) && (
            <Button size="small" variant="outlined" startIcon={<EditOutlinedIcon sx={{ fontSize: 15 }} />} onClick={() => onEdit(file)}>
              Edit
            </Button>
          )}
          {file && onDownload && (
            <Button size="small" variant="outlined" startIcon={<DownloadOutlinedIcon sx={{ fontSize: 15 }} />} onClick={() => onDownload(file)}>
              Download
            </Button>
          )}
        </Stack>
      </DialogActions>
    </Dialog>
  );
}

export default FileDetailsDialog;
