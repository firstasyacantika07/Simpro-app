import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Plus, Loader2, Menu, Bell, LogOut, UserPen } from 'lucide-react';
import { ProjectWorkspaceProvider } from '../context/ProjectWorkspaceContext';
import ProjectAccessGuard from '../components/workspace/ProjectAccessGuard';
import AppSidebar from '../components/AppSidebar';
import ProjectHeader from '../components/workspace/ProjectHeader';
import MobileNavigation from '../components/workspace/MobileNavigation';
import InvitationModal from '../components/InvitationModal';
import ProjectManagerPages from './workspace/ProjectManagerPages';
import QsWorkspacePages from './workspace/QsWorkspacePages';
import LogistikWorkspacePages from './workspace/LogistikWorkspacePages';
import StaffProyekPages from './workspace/StaffProyekPages';
import apiClient, { getStoredUser } from '../api/axiosClient';
import { useLogoutConfirmation } from '../context/logoutConfirmContext';
import { useProfileModal } from '../context/profileModalContext';
import { useToast } from '../context/toastContext';
import { POSISI_LABELS, resolvePostLoginPath } from '../utils/roleRouting';

function renderPositionComponent(posisiKey) {
    switch (posisiKey) {
        case 'project_manager':
            return <ProjectManagerPages section="overview" />;
        case 'admin_proyek':
        case 'logistik':
            return <LogistikWorkspacePages section="overview" />;
        case 'qs':
            return <QsWorkspacePages section="overview" />;
        case 'staff_proyek':
        default:
            return <StaffProyekPages section="documentation" />;
    }
}

export default function PositionDashboardPage({ currentUser, expectedPosisi }) {
    const navigate = useNavigate();
    const requestLogout = useLogoutConfirmation();
    const { openProfileModal } = useProfileModal();
    const { showSuccess, showWarning, notifyApiError } = useToast();
    const userState = currentUser || getStoredUser();

    const [projects, setProjects] = useState([]);
    const [selectedProjectId, setSelectedProjectId] = useState(
        () => userState?.active_project_id || userState?.memberships?.[0]?.project_id || null
    );
    const [loadingProjects, setLoadingProjects] = useState(true);
    const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [inviteModalOpen, setInviteModalOpen] = useState(false);
    const [pendingInvitations, setPendingInvitations] = useState([]);
    const [notifications, setNotifications] = useState([]);

    const [showCreateModal, setShowCreateModal] = useState(false);
    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState({
        nama_proyek: '',
        lokasi: '',
        tanggal_mulai: '',
        target_selesai: '',
    });

    const loadData = useCallback(async (signal) => {
        setLoadingProjects(true);
        setLoadError('');
        try {
            const reqCfg = signal ? { signal } : undefined;
            const [projRes, invRes, notifRes] = await Promise.all([
                apiClient.get('/api/proyek', reqCfg),
                apiClient.get('/api/invitations/mine', reqCfg).catch(() => ({ data: { data: [] } })),
                apiClient
                    .get('/api/invitations/notifications', reqCfg)
                    .catch(() => ({ data: { data: [] } })),
            ]);

            if (signal?.aborted) return;

            const list = Array.isArray(projRes.data) ? projRes.data : projRes.data?.data || [];
            setProjects(list);
            setPendingInvitations(invRes.data?.data || []);
            setNotifications(notifRes.data?.data || []);

            if (list.length > 0) {
                setSelectedProjectId((prev) => {
                    if (prev && list.some((p) => Number(p.id) === Number(prev))) return prev;
                    return list[0].id;
                });
            } else {
                setSelectedProjectId(null);
            }
            setHasLoadedOnce(true);
        } catch (err) {
            if (signal?.aborted || err?.code === 'ERR_CANCELED') return;
            setLoadError(
                err?.response?.data?.message ||
                    'Gagal memuat daftar proyek Anda. Periksa koneksi lalu coba lagi.'
            );
            setHasLoadedOnce(true);
        } finally {
            if (!signal?.aborted) {
                setLoadingProjects(false);
            }
        }
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        setHasLoadedOnce(false);
        loadData(controller.signal);
        return () => controller.abort();
    }, [loadData, userState?.id]);

    const handleLogout = () => {
        requestLogout();
    };

    const handleCreateProject = async (e) => {
        e.preventDefault();
        if (!form.nama_proyek.trim() || !form.lokasi.trim()) {
            showWarning('Nama proyek dan lokasi wajib diisi.');
            return;
        }
        setCreating(true);
        try {
            const res = await apiClient.post('/api/proyek', form);
            setShowCreateModal(false);
            setForm({ nama_proyek: '', lokasi: '', tanggal_mulai: '', target_selesai: '' });
            showSuccess('Proyek baru berhasil dibuat.');
            await loadData();
            if (res.data?.id) {
                setSelectedProjectId(res.data.id);
            }
        } catch (err) {
            notifyApiError(err, 'Gagal membuat proyek baru.');
        } finally {
            setCreating(false);
        }
    };

    const unreadCount = notifications.filter((n) => !n.is_read).length;
    const badgeCount = Math.max(pendingInvitations.length, unreadCount);
    const posisiLabel = POSISI_LABELS[expectedPosisi] || expectedPosisi;

    if (!hasLoadedOnce || (loadingProjects && projects.length === 0)) {
        return (
            <div className="min-h-screen bg-[#070c16] text-slate-200 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                <p className="text-xs text-slate-400">Memuat Dashboard {posisiLabel}...</p>
            </div>
        );
    }

    if (loadError && projects.length === 0) {
        return (
            <div className="min-h-screen bg-[#070c16] text-slate-200 flex flex-col items-center justify-center gap-4 p-6 text-center">
                <div className="bg-[#0e1626] border border-rose-500/30 rounded-2xl p-6 max-w-md w-full space-y-3">
                    <h2 className="text-base font-bold text-white">Gagal Memuat Daftar Proyek</h2>
                    <p className="text-xs text-slate-400">{loadError}</p>
                    <button
                        type="button"
                        onClick={() => loadData()}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                    >
                        Muat Ulang
                    </button>
                </div>
            </div>
        );
    }

    // Jika posisi sudah ditetapkan namun belum ada proyek aktif
    if (!selectedProjectId || projects.length === 0) {
        return (
            <div className="min-h-screen bg-[#070c16] text-slate-100 flex items-stretch text-left">
                <AppSidebar
                    mode="global"
                    currentUser={userState}
                    projects={projects}
                    pendingCount={badgeCount}
                    onOpenNotifications={() => setInviteModalOpen(true)}
                    mobileOpen={mobileMenuOpen}
                    onCloseMobile={() => setMobileMenuOpen(false)}
                    onLogout={handleLogout}
                />

                <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
                    <div className="max-w-4xl mx-auto space-y-6">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                                <button
                                    type="button"
                                    onClick={() => setMobileMenuOpen(true)}
                                    className="lg:hidden p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                                    aria-label="Buka menu"
                                >
                                    <Menu className="w-4 h-4" />
                                </button>
                                <div>
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                                        Dashboard {posisiLabel}
                                    </div>
                                    <h1 className="text-lg font-bold text-white">
                                        Selamat Datang, {userState?.nama}
                                    </h1>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setInviteModalOpen(true)}
                                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                                >
                                    <Bell className="w-4 h-4 text-amber-400" />
                                    <span>Undangan ({pendingInvitations.length})</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={openProfileModal}
                                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                                >
                                    <UserPen className="w-4 h-4 text-blue-400" />
                                    <span>Profil Saya</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-xs text-slate-300 cursor-pointer"
                                >
                                    <LogOut className="w-4 h-4" />
                                    <span>Logout</span>
                                </button>
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-10 text-center space-y-4">
                            <Building2 className="w-12 h-12 text-blue-400 mx-auto" />
                            <h2 className="text-lg font-bold text-white">
                                Belum Ada Proyek Aktif untuk Posisi {posisiLabel}
                            </h2>
                            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                                {expectedPosisi === 'project_manager'
                                    ? 'Anda dapat membuat proyek konstruksi baru untuk mulai mengelola tim, bangunan, MOS, dan progres.'
                                    : 'Silakan tunggu atau terima undangan proyek dari Project Manager untuk membuka workspace proyek.'}
                            </p>

                            <div className="flex flex-wrap justify-center gap-3 pt-2">
                                {expectedPosisi === 'project_manager' && (
                                    <button
                                        type="button"
                                        onClick={() => setShowCreateModal(true)}
                                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
                                    >
                                        <Plus className="w-4 h-4" />
                                        <span>Buat Proyek Pertama</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setInviteModalOpen(true)}
                                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
                                >
                                    <Bell className="w-4 h-4 text-amber-400" />
                                    <span>Periksa Undangan Masuk</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {showCreateModal && (
                    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
                        <form
                            onSubmit={handleCreateProject}
                            className="bg-[#0e1626] border border-slate-700 rounded-2xl p-6 max-w-md w-full space-y-4"
                        >
                            <h2 className="text-base font-bold text-white">Tambah Proyek Baru</h2>
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Nama Proyek *</label>
                                <input
                                    type="text"
                                    required
                                    value={form.nama_proyek}
                                    onChange={(e) => setForm((p) => ({ ...p, nama_proyek: e.target.value }))}
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Lokasi *</label>
                                <input
                                    type="text"
                                    required
                                    value={form.lokasi}
                                    onChange={(e) => setForm((p) => ({ ...p, lokasi: e.target.value }))}
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">Tanggal Mulai</label>
                                    <input
                                        type="date"
                                        value={form.tanggal_mulai}
                                        onChange={(e) => setForm((p) => ({ ...p, tanggal_mulai: e.target.value }))}
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">Target Selesai</label>
                                    <input
                                        type="date"
                                        value={form.target_selesai}
                                        onChange={(e) => setForm((p) => ({ ...p, target_selesai: e.target.value }))}
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setShowCreateModal(false)}
                                    className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-300 cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={creating}
                                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                                >
                                    {creating ? 'Menyimpan...' : 'Simpan Proyek'}
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                <InvitationModal
                    open={inviteModalOpen}
                    onClose={() => setInviteModalOpen(false)}
                    pendingInvitations={pendingInvitations}
                    notifications={notifications}
                    onRefresh={loadData}
                    onAccepted={(res) => {
                        setInviteModalOpen(false);
                        if (res?.user) {
                            navigate(resolvePostLoginPath(res.user), { replace: true });
                        }
                        loadData();
                    }}
                />
            </div>
        );
    }

    return (
        <ProjectWorkspaceProvider currentUser={userState} overrideProjectId={selectedProjectId}>
            <ProjectAccessGuard>
                <div className="min-h-screen bg-[#070c16] text-slate-100 flex items-stretch text-left">
                    <AppSidebar
                        mode="workspace"
                        mobileOpen={mobileMenuOpen}
                        onCloseMobile={() => setMobileMenuOpen(false)}
                        onOpenNotifications={() => setInviteModalOpen(true)}
                        pendingCount={badgeCount}
                        onLogout={handleLogout}
                    />

                    <div className="flex-1 min-w-0 flex flex-col pb-16 lg:pb-0">
                        <ProjectHeader onOpenMobileMenu={() => setMobileMenuOpen(true)} />
                        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-5">
                            {(projects.length > 1 || expectedPosisi === 'project_manager') && (
                                <div className="bg-[#0e1626] border border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex flex-wrap items-center gap-3">
                                        <span className="text-xs text-slate-400">
                                            Dashboard <strong className="text-white">{posisiLabel}</strong> · Proyek Aktif:
                                        </span>
                                        <select
                                            value={selectedProjectId || ''}
                                            onChange={(e) => setSelectedProjectId(Number(e.target.value))}
                                            className="bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                                        >
                                            {projects.map((p) => (
                                                <option key={p.id} value={p.id}>
                                                    {p.nama_proyek}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {expectedPosisi === 'project_manager' && (
                                        <button
                                            type="button"
                                            onClick={() => navigate('/portal')}
                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition cursor-pointer"
                                        >
                                            <Building2 className="w-3.5 h-3.5 text-blue-400" />
                                            <span>Kelola Proyek di Portal ({projects.length})</span>
                                        </button>
                                    )}
                                </div>
                            )}

                            {renderPositionComponent(expectedPosisi)}
                        </main>
                    </div>

                    <MobileNavigation />
                </div>

                <InvitationModal
                    open={inviteModalOpen}
                    onClose={() => setInviteModalOpen(false)}
                    pendingInvitations={pendingInvitations}
                    notifications={notifications}
                    onRefresh={loadData}
                    onAccepted={(res) => {
                        setInviteModalOpen(false);
                        if (res?.project_id) {
                            setSelectedProjectId(res.project_id);
                        }
                        loadData();
                    }}
                />
            </ProjectAccessGuard>
        </ProjectWorkspaceProvider>
    );
}
