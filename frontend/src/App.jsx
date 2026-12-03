import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Register from './pages/Register';
import SuperAdminPanel from './components/SuperAdminPanel';
import GlobalPortalPage from './pages/GlobalPortalPage';
import ProjectWorkspaceLayout from './components/workspace/ProjectWorkspaceLayout';
import ProjectManagerPages from './pages/workspace/ProjectManagerPages';
import WorkspaceOverviewRouter from './pages/workspace/WorkspaceOverviewRouter';
import QsWorkspacePages from './pages/workspace/QsWorkspacePages';
import LogistikWorkspacePages from './pages/workspace/LogistikWorkspacePages';
import StaffProyekPages from './pages/workspace/StaffProyekPages';
import {
  getAccessToken,
  getStoredUser,
  refreshAccessToken,
  clearAuthSession,
} from './api/axiosClient';

function isSuperAdminUser(user) {
  return String(user?.role || '').trim().toLowerCase() === 'superadmin';
}

function ProtectedRoute({ children, requireSuperAdmin = false, allowSuperAdminInWorkspace = false }) {
  const [status, setStatus] = useState(() => {
    const token = getAccessToken();
    const user = getStoredUser();
    if (token && user) return 'authenticated';
    if (!user) return 'unauthenticated';
    return 'checking';
  });

  useEffect(() => {
    let active = true;

    async function verifyOrRefresh() {
      const token = getAccessToken();
      const user = getStoredUser();

      if (!user) {
        clearAuthSession();
        if (active) setStatus('unauthenticated');
        return;
      }

      if (token) {
        if (active) setStatus('authenticated');
        return;
      }

      try {
        await refreshAccessToken();
        if (!active) return;
        setStatus(getStoredUser() ? 'authenticated' : 'unauthenticated');
      } catch {
        if (!active) return;
        if (getStoredUser()) {
          setStatus('authenticated');
        } else {
          clearAuthSession();
          setStatus('unauthenticated');
        }
      }
    }

    if (status === 'checking') {
      verifyOrRefresh();
    }

    return () => {
      active = false;
    };
  }, [status]);

  if (status === 'checking') {
    return (
      <div className="min-h-screen bg-[#070c16] text-slate-300 flex items-center justify-center text-sm">
        Memeriksa sesi autentikasi...
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace />;
  }

  const currentUser = getStoredUser();

  if (requireSuperAdmin && !isSuperAdminUser(currentUser)) {
    return <Navigate to="/portal" replace />;
  }

  if (!requireSuperAdmin && !allowSuperAdminInWorkspace && isSuperAdminUser(currentUser)) {
    return <Navigate to="/superadmin" replace />;
  }

  return children;
}

function SuperAdminRouteElement() {
  return <SuperAdminPanel currentUser={getStoredUser()} />;
}

function GlobalPortalRouteElement() {
  return <GlobalPortalPage currentUser={getStoredUser()} />;
}

function ProjectWorkspaceRouteElement() {
  return <ProjectWorkspaceLayout currentUser={getStoredUser()} />;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* SuperAdmin Control Center */}
        <Route
          path="/superadmin"
          element={
            <ProtectedRoute requireSuperAdmin>
              <SuperAdminRouteElement />
            </ProtectedRoute>
          }
        />

        {/* Global Portal Pemilihan Proyek */}
        <Route
          path="/portal"
          element={
            <ProtectedRoute allowSuperAdminInWorkspace>
              <GlobalPortalRouteElement />
            </ProtectedRoute>
          }
        />

        {/* Redirect rute lama /dashboard ke /portal */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowSuperAdminInWorkspace>
              <Navigate to="/portal" replace />
            </ProtectedRoute>
          }
        />

        {/* Project Workspace (/projects/:projectId/*) */}
        <Route
          path="/projects/:projectId"
          element={
            <ProtectedRoute allowSuperAdminInWorkspace>
              <ProjectWorkspaceRouteElement />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview" element={<WorkspaceOverviewRouter section="overview" />} />
          <Route path="project-info" element={<WorkspaceOverviewRouter section="project-info" />} />
          <Route path="members" element={<ProjectManagerPages section="members" />} />
          <Route path="progress" element={<ProjectManagerPages section="progress" />} />
          <Route path="mos" element={<WorkspaceOverviewRouter section="mos" />} />
          <Route path="reports" element={<WorkspaceOverviewRouter section="reports" />} />

          {/* Rute QS */}
          <Route path="progress-input" element={<QsWorkspacePages section="input" />} />
          <Route path="progress-history" element={<QsWorkspacePages section="history" />} />

          {/* Rute Logistik */}
          <Route path="material-in" element={<LogistikWorkspacePages section="material-in" />} />
          <Route path="mos-history" element={<LogistikWorkspacePages section="mos-history" />} />

          {/* Rute Staff Proyek */}
          <Route path="documentation" element={<StaffProyekPages section="documentation" />} />
          <Route path="activities" element={<StaffProyekPages section="activities" />} />
          <Route path="mos-readonly" element={<StaffProyekPages section="mos-readonly" />} />
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;