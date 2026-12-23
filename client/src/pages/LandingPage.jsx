import React from 'react';
import {
  Box,
  Container,
  Typography,
  Button,
  Grid,
  Card,
  CardContent,
  Chip,
  Stack,
  Paper,
  Divider,
  Avatar,
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import PersonAddOutlinedIcon from '@mui/icons-material/PersonAddOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import FolderSharedOutlinedIcon from '@mui/icons-material/FolderSharedOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import { Link as RouterLink } from 'react-router-dom';

const trustedFeatures = [
  {
    icon: <LockOutlinedIcon sx={{ fontSize: 20, color: '#4F6BED' }} />,
    title: 'Secure File Storage',
    description: 'Protect your files before storing them in the cloud.',
  },
  {
    icon: <AdminPanelSettingsOutlinedIcon sx={{ fontSize: 20, color: '#4F6BED' }} />,
    title: 'Controlled File Access',
    description: 'Decide who can view, download and edit your files.',
  },
  {
    icon: <VerifiedUserOutlinedIcon sx={{ fontSize: 20, color: '#4F6BED' }} />,
    title: 'File Integrity',
    description: 'Verify file authenticity and detect unauthorized modifications.',
  },
  {
    icon: <HistoryOutlinedIcon sx={{ fontSize: 20, color: '#4F6BED' }} />,
    title: 'Activity Monitoring',
    description: 'Track file access and important account activities.',
  },
];

const howItWorksSteps = [
  {
    step: '1',
    icon: <PersonAddOutlinedIcon sx={{ fontSize: 19, color: '#4F6BED' }} />,
    title: 'Create Your Account',
    description: 'Register securely with your email address or Google Sign-In.',
  },
  {
    step: '2',
    icon: <CloudUploadOutlinedIcon sx={{ fontSize: 19, color: '#4F6BED' }} />,
    title: 'Upload Your Files',
    description: 'Documents and images are automatically protected before cloud storage.',
  },
  {
    step: '3',
    icon: <AdminPanelSettingsOutlinedIcon sx={{ fontSize: 19, color: '#4F6BED' }} />,
    title: 'Manage Access Permissions',
    description: 'Share files with registered users and assign View, Download, or Edit rights.',
  },
  {
    step: '4',
    icon: <FolderSharedOutlinedIcon sx={{ fontSize: 19, color: '#4F6BED' }} />,
    title: 'Access Your Files Securely',
    description: 'View, download, or update authorized files anytime with verified integrity.',
  },
];

const securityPillars = [
  {
    title: 'Secure User Authentication',
    description: 'Strong account sign-in with email credentials or verified Google Sign-In and protected sessions.',
  },
  {
    title: 'Protected File Storage',
    description: 'Files are safeguarded with advanced file encryption and protected security keys before cloud upload.',
  },
  {
    title: 'Controlled File Access',
    description: 'Every request verifies file ownership and active View, Download, or Edit permissions on the server.',
  },
  {
    title: 'Secure File Retrieval',
    description: 'File integrity verification runs on every preview and download to reject unauthorized changes.',
  },
  {
    title: 'Activity Tracking',
    description: 'Important sign-in, sharing, update, and access events are logged in a read-only activity history.',
  },
];

function VaultIllustration() {
  const sampleFiles = [
    {
      name: 'Board_Presentation.pdf',
      meta: '2.4 MB • Protected',
      icon: <PictureAsPdfOutlinedIcon sx={{ fontSize: 18, color: '#DC2626' }} />,
      bg: '#FEF2F2',
      access: 'View, Download',
    },
    {
      name: 'Project_Roadmap.docx',
      meta: '840 KB • Protected',
      icon: <DescriptionOutlinedIcon sx={{ fontSize: 18, color: '#4F6BED' }} />,
      bg: '#EEF2FF',
      access: 'View, Edit',
    },
  ];

  return (
    <Paper
      elevation={0}
      sx={{
        borderRadius: 3,
        border: '1px solid #E5E7EB',
        bgcolor: '#FFFFFF',
        overflow: 'hidden',
        boxShadow: '0 12px 32px -12px rgba(16, 24, 40, 0.12)',
      }}
    >
      {/* Window header */}
      <Stack
        direction="row"
        spacing={1.5}
        sx={{
          width: '100%',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1.25,
          bgcolor: '#F8FAFC',
          borderBottom: '1px solid #E5E7EB',
        }}
      >
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
          <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#CBD5E1' }} />
          <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#CBD5E1' }} />
          <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#CBD5E1' }} />
        </Stack>
        <Chip
          size="small"
          icon={<ShieldOutlinedIcon sx={{ fontSize: '13px !important', color: '#059669 !important' }} />}
          label="Protected Workspace"
          sx={{
            height: 21,
            fontSize: '0.68rem',
            bgcolor: '#ECFDF5',
            color: '#065F46',
            border: '1px solid #A7F3D0',
            flexShrink: 0,
            ml: 'auto',
          }}
        />
      </Stack>

      <Box sx={{ p: 2.25 }}>
        <Stack spacing={1.25} sx={{ mb: 2 }}>
          {sampleFiles.map((file) => (
            <Stack
              key={file.name}
              direction="row"
              spacing={1.5}
              sx={{
                width: '100%',
                alignItems: 'center',
                justifyContent: 'space-between',
                p: 1.25,
                borderRadius: 2,
                border: '1px solid #E5E7EB',
                bgcolor: '#FFFFFF',
              }}
            >
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
                <Box
                  sx={{
                    width: 34,
                    height: 34,
                    borderRadius: 1.5,
                    bgcolor: file.bg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {file.icon}
                </Box>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: '#101828', lineHeight: 1.25 }} noWrap>
                    {file.name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" noWrap display="block">
                    {file.meta}
                  </Typography>
                </Box>
              </Stack>
              <Chip
                size="small"
                label={file.access}
                variant="outlined"
                sx={{ height: 22, fontSize: '0.68rem', flexShrink: 0, ml: 'auto' }}
              />
            </Stack>
          ))}
        </Stack>

        <Divider sx={{ my: 1.75 }} />

        <Stack
          direction="row"
          spacing={1.5}
          sx={{ width: '100%', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
            <Stack direction="row" sx={{ flexShrink: 0, '& > *': { ml: -0.75 }, '& > *:first-of-type': { ml: 0 } }}>
              <Avatar sx={{ width: 24, height: 24, fontSize: '0.68rem', bgcolor: '#101828', border: '2px solid #FFF' }}>
                A
              </Avatar>
              <Avatar sx={{ width: 24, height: 24, fontSize: '0.68rem', bgcolor: '#4F6BED', border: '2px solid #FFF' }}>
                M
              </Avatar>
              <Avatar sx={{ width: 24, height: 24, fontSize: '0.68rem', bgcolor: '#059669', border: '2px solid #FFF' }}>
                S
              </Avatar>
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }} noWrap>
              Access permissions verified
            </Typography>
          </Stack>
          <CheckCircleOutlinedIcon sx={{ fontSize: 17, color: '#059669', flexShrink: 0, ml: 'auto' }} />
        </Stack>
      </Box>
    </Paper>
  );
}

function LandingPage() {
  return (
    <Box id="home">
      {/* Hero Section */}
      <Box
        sx={{
          bgcolor: '#FFFFFF',
          pt: { xs: 7, md: 9.5 },
          pb: { xs: 8, md: 10 },
          borderBottom: '1px solid #E5E7EB',
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 4, md: 6 }} alignItems="center">
            <Grid size={{ xs: 12, md: 6 }} sx={{ minWidth: 0 }}>
              <Chip
                size="small"
                icon={<LockOutlinedIcon sx={{ fontSize: '13px !important', color: '#4F6BED !important' }} />}
                label="Secure Cloud File Storage & Access Management"
                sx={{
                  mb: 2.5,
                  bgcolor: 'rgba(79, 107, 237, 0.08)',
                  color: '#3D56D4',
                  border: '1px solid rgba(79, 107, 237, 0.2)',
                  fontSize: '0.72rem',
                }}
              />
              <Typography
                variant="h1"
                sx={{
                  fontSize: { xs: '1.9rem', sm: '2.25rem', md: '2.5rem' },
                  fontWeight: 700,
                  lineHeight: 1.15,
                  letterSpacing: '-0.03em',
                  color: '#101828',
                  mb: 2,
                }}
              >
                Your Files. Your Control. Your Security.
              </Typography>
              <Typography
                variant="body1"
                sx={{
                  color: '#475569',
                  fontSize: '0.98rem',
                  lineHeight: 1.65,
                  maxWidth: 480,
                  mb: 3.5,
                }}
              >
                Store, protect and manage your files in one secure cloud platform. Control who can view, download
                and edit your files with flexible access permissions.
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <Button
                  component={RouterLink}
                  to="/register"
                  variant="contained"
                  color="primary"
                  size="large"
                  endIcon={<ArrowForwardIcon sx={{ fontSize: 17 }} />}
                >
                  Get Started
                </Button>
                <Button
                  component="a"
                  href="#features"
                  variant="outlined"
                  size="large"
                >
                  Explore Features
                </Button>
              </Stack>
            </Grid>

            <Grid size={{ xs: 12, md: 6 }} sx={{ minWidth: 0 }}>
              <VaultIllustration />
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Trusted Security Features */}
      <Box id="features" sx={{ py: { xs: 7, md: 9 }, bgcolor: '#F8FAFC' }}>
        <Container maxWidth="lg">
          <Box sx={{ maxWidth: 540, mb: 4.5 }}>
            <Typography variant="overline" sx={{ color: '#4F6BED' }}>
              Trusted Security Features
            </Typography>
            <Typography variant="h2" sx={{ mt: 0.75, mb: 1 }}>
              Everything you need to keep files safe
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Simple, reliable tools that protect your documents and keep sharing under your control.
            </Typography>
          </Box>

          <Grid container spacing={2.5} alignItems="stretch">
            {trustedFeatures.map((feature) => (
              <Grid size={{ xs: 12, sm: 6, md: 3 }} key={feature.title} sx={{ display: 'flex', minWidth: 0 }}>
                <Card
                  sx={{
                    width: '100%',
                    height: '100%',
                    bgcolor: '#FFFFFF',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <CardContent
                    sx={{
                      p: 2.5,
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                      '&:last-child': { pb: 2.5 },
                    }}
                  >
                    <Box
                      sx={{
                        width: 38,
                        height: 38,
                        borderRadius: 2,
                        bgcolor: 'rgba(79, 107, 237, 0.08)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        mb: 1.75,
                        flexShrink: 0,
                      }}
                    >
                      {feature.icon}
                    </Box>
                    <Typography variant="h6" sx={{ fontSize: '0.94rem', mb: 0.75 }}>
                      {feature.title}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                      {feature.description}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* How It Works */}
      <Box
        id="how-it-works"
        sx={{
          py: { xs: 7, md: 9 },
          bgcolor: '#FFFFFF',
          borderTop: '1px solid #E5E7EB',
          borderBottom: '1px solid #E5E7EB',
        }}
      >
        <Container maxWidth="lg">
          <Box sx={{ maxWidth: 540, mb: 4.5 }}>
            <Typography variant="overline" sx={{ color: '#4F6BED' }}>
              How It Works
            </Typography>
            <Typography variant="h2" sx={{ mt: 0.75, mb: 1 }}>
              Protected file sharing in four simple steps
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Get started in minutes with a straightforward workflow built for everyday cloud storage.
            </Typography>
          </Box>

          <Grid container spacing={2.5} alignItems="stretch">
            {howItWorksSteps.map((item, index) => (
              <Grid
                size={{ xs: 12, sm: 6, md: 3 }}
                key={item.step}
                sx={{ display: 'flex', minWidth: 0, position: 'relative' }}
              >
                <Box
                  sx={{
                    p: 2.5,
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    borderRadius: 2.5,
                    bgcolor: '#F8FAFC',
                    border: '1px solid #E5E7EB',
                  }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.75 }}>
                    <Typography
                      variant="caption"
                      sx={{
                        fontWeight: 700,
                        color: '#4F6BED',
                        bgcolor: 'rgba(79, 107, 237, 0.1)',
                        px: 1,
                        py: 0.25,
                        borderRadius: 1,
                      }}
                    >
                      Step {item.step}
                    </Typography>
                    {item.icon}
                  </Stack>
                  <Typography variant="h6" sx={{ fontSize: '0.94rem', mb: 0.5 }}>
                    {item.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                    {item.description}
                  </Typography>
                </Box>
                {index < howItWorksSteps.length - 1 && (
                  <Box
                    aria-hidden="true"
                    sx={{
                      display: { xs: 'none', md: 'flex' },
                      position: 'absolute',
                      top: '50%',
                      right: -20,
                      transform: 'translateY(-50%)',
                      width: 20,
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#94A3B8',
                      zIndex: 1,
                      pointerEvents: 'none',
                    }}
                  >
                    <ChevronRightIcon sx={{ fontSize: 18 }} />
                  </Box>
                )}
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* Security Section */}
      <Box id="security" sx={{ py: { xs: 7, md: 9 }, bgcolor: '#F8FAFC' }}>
        <Container maxWidth="lg">
          <Grid container spacing={4} alignItems="flex-start">
            <Grid size={{ xs: 12, md: 4 }} sx={{ minWidth: 0 }}>
              <Typography variant="overline" sx={{ color: '#4F6BED' }}>
                Security
              </Typography>
              <Typography variant="h2" sx={{ mt: 0.75, mb: 1.25 }}>
                Security at Every Step
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
                Privacy and access control are built into every stage of how your files are stored, shared,
                retrieved, and monitored.
              </Typography>
            </Grid>

            <Grid size={{ xs: 12, md: 8 }} sx={{ minWidth: 0 }}>
              <Paper variant="outlined" sx={{ borderRadius: 2.5, overflow: 'hidden', bgcolor: '#FFFFFF' }}>
                {securityPillars.map((pillar, index) => (
                  <Box key={pillar.title}>
                    <Stack
                      direction="row"
                      spacing={1.75}
                      alignItems="flex-start"
                      sx={{ px: 2.75, py: 2 }}
                    >
                      <CheckCircleOutlinedIcon sx={{ fontSize: 18, color: '#059669', mt: 0.25, flexShrink: 0 }} />
                      <Box>
                        <Typography variant="subtitle2" sx={{ color: '#101828', mb: 0.25 }}>
                          {pillar.title}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {pillar.description}
                        </Typography>
                      </Box>
                    </Stack>
                    {index < securityPillars.length - 1 && <Divider />}
                  </Box>
                ))}
              </Paper>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Final CTA */}
      <Box sx={{ py: { xs: 7, md: 8 }, bgcolor: '#F8FAFC' }}>
        <Container maxWidth="lg">
          <Paper
            elevation={0}
            sx={{
              px: { xs: 3, md: 5 },
              py: { xs: 4.5, md: 5.5 },
              borderRadius: 3,
              bgcolor: '#101828',
              color: '#FFFFFF',
              display: 'flex',
              flexDirection: { xs: 'column', md: 'row' },
              alignItems: { xs: 'flex-start', md: 'center' },
              justifyContent: 'space-between',
              gap: 3,
            }}
          >
            <Box sx={{ maxWidth: 540 }}>
              <Typography variant="h2" sx={{ color: '#FFFFFF', mb: 1 }}>
                Take Control of Your Files Today
              </Typography>
              <Typography variant="body2" sx={{ color: '#CBD5E1', lineHeight: 1.65 }}>
                Experience secure file management with simple and flexible access control.
              </Typography>
            </Box>
            <Button
              component={RouterLink}
              to="/register"
              variant="contained"
              color="primary"
              size="large"
              endIcon={<ArrowForwardIcon sx={{ fontSize: 17 }} />}
              sx={{ flexShrink: 0 }}
            >
              Get Started
            </Button>
          </Paper>
        </Container>
      </Box>
    </Box>
  );
}

export default LandingPage;
