import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import ToastProvider from './context/ToastProvider';
import IdleSessionManager from './components/IdleSessionManager';
import { useToast } from './context/toastContext';
import LogoutConfirmProvider from './context/LogoutConfirmProvider';
import ProfileModalProvider from './context/ProfileModalProvider';
import apiClient, {
  getAccessToken,
  getStoredUser,
  refreshAccessToken,
  setAuthSession,
  clearAuthSession,
} from './api/axiosClient';
import {
  normalizeSystemRole,
  normalizePosisiKey,
  isRecognizedRole,
  resolvePostLoginPath,
} from './utils/roleRouting';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const SuperAdminPanel = lazy(() => import('./components/SuperAdminPanel'));
const GlobalPortalPage = lazy(() => import('./pages/GlobalPortalPage'));
const WaitingInvitationPage = lazy(() => import('./pages/WaitingInvitationPage'));
const PositionDashboardPage = lazy(() => import('./pages/PositionDashboardPage'));
const AccessDeniedPage = lazy(() => import('./components/AccessDeniedPage'));
const ProjectWorkspaceLayout = lazy(() => import('./components/workspace/ProjectWorkspaceLayout'));
const ProjectManagerPages = lazy(() => import('./pages/workspace/ProjectManagerPages'));
const WorkspaceOverviewRouter = lazy(() => import('./pages/workspace/WorkspaceOverviewRouter'));
const QsWorkspacePages = lazy(() => import('./pages/workspace/QsWorkspacePages'));
const LogistikWorkspacePages = lazy(() => import('./pages/workspace/LogistikWorkspacePages'));
const StaffProyekPages = lazy(() => import('./pages/workspace/StaffProyekPages'));

const AUTH_VERIFY_TTL_MS = 30 * 1000;
let verifiedAuthCache = {
  token: null,
  user: null,
  verifiedAt: 0,
};

function getFreshCachedUser() {
  const token = getAccessToken();
  if (!token) {
    verifiedAuthCache = { token: null, user: null, verifiedAt: 0 };
    return null;
  }
  if (
    verifiedAuthCache.token === token &&
    verifiedAuthCache.user &&
    Date.now() - verifiedAuthCache.verifiedAt < AUTH_VERIFY_TTL_MS
  ) {
    return verifiedAuthCache.user;
  }
  return null;
}

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen bg-[#070c16] text-slate-300 flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-blue-500/30 border-t-blue-500 animate-spin" />
        <span className="text-xs text-slate-400">Memuat halaman SIMPRO...</span>
      </div>
    </div>
  );
}

/**
 * Guard Autentikasi & Otorisasi Berbasis Verifikasi Backend:
 * - Tidak hanya mengandalkan localStorage: memverifikasi sesi melalui /api/auth/me atau /api/auth/refresh
 * - Memeriksa role ('super_admin' | 'user') terlebih dahulu
 * - Jika role = 'super_admin', tidak memeriksa posisi
 * - Jika role = 'user', memeriksa posisi ('project_manager' | 'admin_proyek' | 'qs' | 'logistik' | 'staff_proyek')
 * - Jika role tidak dikenali -> tampilkan halaman Access Denied
 * - Jika role = 'user' namun posisi belum ditentukan -> arahkan ke /waiting-invitation
 */
function AuthAndRoleGuard({
  children,
  allowedRoles = ['super_admin', 'user'],
  allowedPosisi = null,
  requirePosisi = false,
  renderWithUser = null,
}) {
  const [authState, setAuthState] = useState(() => {
    const freshUser = getFreshCachedUser();
    if (freshUser) {
      return { status: 'authenticated', user: freshUser };
    }
    const token = getAccessToken();
    const stored = getStoredUser();
    if (token && stored) {
      return { status: 'authenticated', user: stored };
    }
    return { status: 'checking', user: null };
  });

  useEffect(() => {
    let active = true;

    async function verifySessionFromBackend({ force = false } = {}) {
      const existingToken = getAccessToken();

      if (!force && existingToken) {
        const freshUser = getFreshCachedUser();
        if (freshUser) {
          if (active) {
            setAuthState((prev) =>
              prev.status === 'authenticated' && prev.user === freshUser
                ? prev
                : { status: 'authenticated', user: freshUser }
            );
          }
          return;
        }
      }

      try {
        let activeToken = existingToken;
        if (!activeToken) {
          const refreshed = await refreshAccessToken();
          if (!active) return;
          if (!refreshed?.accessToken) {
            verifiedAuthCache = { token: null, user: null, verifiedAt: 0 };
            clearAuthSession();
            setAuthState({ status: 'unauthenticated', user: null });
            return;
          }
          activeToken = refreshed.accessToken;
        }

        const meRes = await apiClient.get('/api/auth/me');
        if (!active) return;
        const verifiedUser = meRes.data?.user;
        if (!verifiedUser) {
          verifiedAuthCache = { token: null, user: null, verifiedAt: 0 };
          clearAuthSession();
          setAuthState({ status: 'unauthenticated', user: null });
          return;
        }

        verifiedAuthCache = {
          token: getAccessToken() || activeToken,
          user: verifiedUser,
          verifiedAt: Date.now(),
        };

        if (typeof window !== 'undefined') {
          const prevStr = localStorage.getItem('user');
          const nextStr = JSON.stringify(verifiedUser);
          if (prevStr !== nextStr) {
            setAuthSession({ user: verifiedUser });
          }
        }
        setAuthState({ status: 'authenticated', user: verifiedUser });
      } catch {
        if (!active) return;
        verifiedAuthCache = { token: null, user: null, verifiedAt: 0 };
        clearAuthSession();
        setAuthState({ status: 'unauthenticated', user: null });
      }
    }

    verifySessionFromBackend();

    const handleFocus = () => {
      if (Date.now() - verifiedAuthCache.verifiedAt >= AUTH_VERIFY_TTL_MS) {
        verifySessionFromBackend({ force: true });
      }
    };
    const handleUserUpdatedEvent = (event) => {
      const nextUser = event?.detail;
      if (nextUser && active) {
        verifiedAuthCache = {
          token: getAccessToken(),
          user: nextUser,
          verifiedAt: Date.now(),
        };
        setAuthState((prev) =>
          prev.status === 'authenticated' ? { status: 'authenticated', user: nextUser } : prev
        );
      }
    };
    window.addEventListener('focus', handleFocus);
    window.addEventListener('simpro:user-updated', handleUserUpdatedEvent);

    return () => {
      active = false;
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('simpro:user-updated', handleUserUpdatedEvent);
    };
  }, []);

  const handleUserUpdated = useCallback((updatedUser) => {
    verifiedAuthCache = {
      token: getAccessToken(),
      user: updatedUser,
      verifiedAt: Date.now(),
    };
    setAuthSession({ user: updatedUser });
    setAuthState({ status: 'authenticated', user: updatedUser });
  }, []);

  if (authState.status === 'checking') {
    return (
      <div className="min-h-screen bg-[#070c16] text-slate-300 flex items-center justify-center text-sm">
        Memverifikasi autentikasi, role, dan posisi...
      </div>
    );
  }

  if (authState.status === 'unauthenticated' || !authState.user) {
    return <Navigate to="/login" replace />;
  }

  const verifiedUser = authState.user;
  const sysRole = normalizeSystemRole(verifiedUser.role);

  // 1. Jika role tidak dikenali -> halaman akses ditolak
  if (!isRecognizedRole(verifiedUser)) {
    return (
      <AccessDeniedPage
        title="Role Tidak Dikenali"
        message={`Kategori role "${verifiedUser.role || '-'}" tidak terdaftar pada sistem SIMPRO.`}
      />
    );
  }

  // 2. Cek izin role untuk rute ini
  const normalizedAllowedRoles = allowedRoles.map(normalizeSystemRole);
  if (!normalizedAllowedRoles.includes(sysRole)) {
    return (
      <AccessDeniedPage
        title="Akses Ditolak (403)"
        message="Kategori role akun Anda tidak diizinkan mengakses halaman ini."
      />
    );
  }

  // 3. Jika role = 'user', lanjutkan pengecekan atribut posisi (jangan cek posisi untuk super_admin)
  if (sysRole === 'user') {
    const userPosisi = normalizePosisiKey(verifiedUser.posisi);

    if (requirePosisi && !userPosisi) {
      return <Navigate to="/waiting-invitation" replace />;
    }

    if (Array.isArray(allowedPosisi) && allowedPosisi.length > 0) {
      const normalizedAllowedPosisi = allowedPosisi.map(normalizePosisiKey);
      if (!userPosisi) {
        return <Navigate to="/waiting-invitation" replace />;
      }
      if (!normalizedAllowedPosisi.includes(userPosisi)) {
        return (
          <AccessDeniedPage
            title="Akses Posisi Ditolak (403)"
            message="Halaman ini hanya tersedia untuk posisi pekerjaan tertentu."
          />
        );
      }
    }
  }

  if (typeof renderWithUser === 'function') {
    return renderWithUser(verifiedUser, handleUserUpdated);
  }

  return children;
}

function DashboardRedirectElement({ user }) {
  return <Navigate to={resolvePostLoginPath(user || getStoredUser())} replace />;
}

function ToastRouteCleaner() {
  const location = useLocation();
  const { clearStaleToasts } = useToast();

  useEffect(() => {
    clearStaleToasts(800);
  }, [location.pathname, clearStaleToasts]);

  return null;
}

function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <ToastRouteCleaner />
        <IdleSessionManager />
        <LogoutConfirmProvider>
          <ProfileModalProvider>
            <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/unauthorized" element={<AccessDeniedPage />} />

        {/* Dashboard Super Admin (role = super_admin, tanpa cek posisi) */}
        <Route
          path="/super-admin/dashboard"
          element={
            <AuthAndRoleGuard
              allowedRoles={['super_admin']}
              renderWithUser={(user) => <SuperAdminPanel currentUser={user} />}
            />
          }
        />
        <Route
          path="/superadmin"
          element={<Navigate to="/super-admin/dashboard" replace />}
        />

        {/* Dashboard Khusus per Posisi (role = user + switch posisi) */}
        <Route
          path="/project-manager/dashboard"
          element={
            <AuthAndRoleGuard
              allowedRoles={['user']}
              allowedPosisi={['project_manager']}
              requirePosisi
              renderWithUser={(user) => (
                <PositionDashboardPage currentUser={user} expectedPosisi="project_manager" />
              )}
            />
          }
        />
        <Route
          path="/admin-proyek/dashboard"
          element={
            <AuthAndRoleGuard
              allowedRoles={['user']}
              allowedPosisi={['admin_proyek']}
              requirePosisi
              renderWithUser={(user) => (
                <PositionDashboardPage currentUser={user} expectedPosisi="admin_proyek" />
              )}
            />
          }
        />
        <Route
          path="/qs/dashboard"
          element={
            <AuthAndRoleGuard
              allowedRoles={['user']}
              allowedPosisi={['qs']}
              requirePosisi
              renderWithUser={(user) => (
                <PositionDashboardPage currentUser={user} expectedPosisi="qs" />
              )}
            />
          }
        />
        <Route
          path="/logistik/dashboard"
          element={
            <AuthAndRoleGuard
              allowedRoles={['user']}
              allowedPosisi={['logistik']}
              requirePosisi
              renderWithUser={(user) => (
                <PositionDashboardPage currentUser={user} expectedPosisi="logistik" />
              )}
            />
          }
        />
        <Route
          path="/staff-proyek/dashboard"
          element={
            <AuthAndRoleGuard
              allowedRoles={['user']}
              allowedPosisi={['staff_proyek']}
              requirePosisi
              renderWithUser={(user) => (
                <PositionDashboardPage currentUser={user} expectedPosisi="staff_proyek" />
              )}
            />
          }
        />

        {/* Halaman Menunggu Undangan (role = user, posisi belum ditentukan) */}
        <Route
          path="/waiting-invitation"
          element={
            <AuthAndRoleGuard
              allowedRoles={['user']}
              renderWithUser={(user, onUpdated) => (
                <WaitingInvitationPage currentUser={user} onUserUpdated={onUpdated} />
              )}
            />
          }
        />

        {/* Global Portal Pemilihan Proyek */}
        <Route
          path="/portal"
          element={
            <AuthAndRoleGuard
              allowedRoles={['super_admin', 'user']}
              renderWithUser={(user) => <GlobalPortalPage currentUser={user} />}
            />
          }
        />

        {/* Redirect rute /dashboard sesuai role & posisi aktif */}
        <Route
          path="/dashboard"
          element={
            <AuthAndRoleGuard
              allowedRoles={['super_admin', 'user']}
              renderWithUser={(user) => <DashboardRedirectElement user={user} />}
            />
          }
        />

        {/* Project Workspace (/projects/:projectId/*) */}
        <Route
          path="/projects/:projectId"
          element={
            <AuthAndRoleGuard
              allowedRoles={['super_admin', 'user']}
              requirePosisi
              renderWithUser={(user) => <ProjectWorkspaceLayout currentUser={user} />}
            />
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

          {/* Rute Logistik & Admin Proyek (MOS) */}
          <Route path="material-in" element={<LogistikWorkspacePages section="material-in" />} />
          <Route path="materials" element={<LogistikWorkspacePages section="materials" />} />
          <Route path="mos-history" element={<WorkspaceOverviewRouter section="mos-history" />} />

          {/* Rute Staff Proyek */}
          <Route path="documentation" element={<StaffProyekPages section="documentation" />} />
          <Route path="activities" element={<StaffProyekPages section="activities" />} />
          <Route path="mos-readonly" element={<StaffProyekPages section="mos-readonly" />} />
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
            </Suspense>
          </ProfileModalProvider>
        </LogoutConfirmProvider>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
