import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { DonorDashboard } from './pages/DonorDashboard';
import { PatientDashboard } from './pages/PatientDashboard';
import { HospitalDashboard } from './pages/HospitalDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { TeamPartnersPage } from './pages/TeamPartnersPage';
import { FacilitationsPage } from './pages/FacilitationsPage';
import type { UserRole } from './types/database';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, profile, loading } = useAuth();
  if (loading) return <p className="text-sm text-slate-500">Loading...</p>;
  if (!user || !profile) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

function RoleRoute({ role, children }: { role: UserRole; children: React.ReactNode }) {
  const { user, profile, loading } = useAuth();
  if (loading) return <p className="text-sm text-slate-500">Loading...</p>;
  if (!user || !profile) return <Navigate to="/auth" replace />;
  if (profile.role !== role) return <Navigate to={`/${profile.role}`} replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename="/Life-Saver">
        <Layout>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/team-partners" element={<TeamPartnersPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route
              path="/facilitations"
              element={
                <ProtectedRoute>
                  <FacilitationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/donor"
              element={
                <RoleRoute role="donor">
                  <DonorDashboard />
                </RoleRoute>
              }
            />
            <Route
              path="/patient"
              element={
                <RoleRoute role="patient">
                  <PatientDashboard />
                </RoleRoute>
              }
            />
            <Route
              path="/hospital"
              element={
                <RoleRoute role="hospital">
                  <HospitalDashboard />
                </RoleRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <RoleRoute role="admin">
                  <AdminDashboard />
                </RoleRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AuthProvider>
  );
}
