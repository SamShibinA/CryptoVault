import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './layouts/MainLayout.jsx';
import DashboardLayout from './layouts/DashboardLayout.jsx';
import LandingPage from './pages/LandingPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx';
import ResetPasswordPage from './pages/ResetPasswordPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import MyFilesPage from './pages/MyFilesPage.jsx';
import SharedFilesPage from './pages/SharedFilesPage.jsx';
import AccessManagementPage from './pages/AccessManagementPage.jsx';
import ActivityLogsPage from './pages/ActivityLogsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';

function ProtectedDashboardRoute({ children }) {
  return (
    <ProtectedRoute>
      <DashboardLayout>{children}</DashboardLayout>
    </ProtectedRoute>
  );
}

function App() {
  return (
    <Routes>
      {/* Standalone Auth Pages */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password/:token" element={<ResetPasswordPage />} />

      {/* Public Landing Page */}
      <Route
        path="/"
        element={
          <MainLayout>
            <LandingPage />
          </MainLayout>
        }
      />

      {/* Protected Dashboard Routes */}
      <Route
        path="/dashboard"
        element={
          <ProtectedDashboardRoute>
            <DashboardPage />
          </ProtectedDashboardRoute>
        }
      />
      <Route
        path="/dashboard/files"
        element={
          <ProtectedDashboardRoute>
            <MyFilesPage />
          </ProtectedDashboardRoute>
        }
      />
      <Route
        path="/dashboard/shared"
        element={
          <ProtectedDashboardRoute>
            <SharedFilesPage />
          </ProtectedDashboardRoute>
        }
      />
      <Route
        path="/dashboard/access"
        element={
          <ProtectedDashboardRoute>
            <AccessManagementPage />
          </ProtectedDashboardRoute>
        }
      />
      <Route
        path="/dashboard/activity"
        element={
          <ProtectedDashboardRoute>
            <ActivityLogsPage />
          </ProtectedDashboardRoute>
        }
      />
      <Route
        path="/dashboard/settings"
        element={
          <ProtectedDashboardRoute>
            <SettingsPage />
          </ProtectedDashboardRoute>
        }
      />

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
