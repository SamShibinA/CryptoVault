import React from 'react';
import { Box } from '@mui/material';
import Navbar from '../components/Navbar.jsx';
import Footer from '../components/Footer.jsx';

function MainLayout({ children }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <Navbar />
      <Box component="main" sx={{ flexGrow: 1 }}>
        {children}
      </Box>
      <Footer />
    </Box>
  );
}

export default MainLayout;

