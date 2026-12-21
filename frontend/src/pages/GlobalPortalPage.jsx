import { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Building2,
    MapPin,
    ArrowRight,
    Plus,
    LogOut,
    Shield,
    Loader2,
    Menu,
    Bell,
    Mail,
    Clock,
    UserPen,
} from 'lucide-react';
import apiClient, { getStoredUser } from '../api/axiosClient';
import { useLogoutConfirmation } from '../context/logoutConfirmContext';
import { useProfileModal } from '../context/profileModalContext';
import { useToast } from '../context/toastContext';
import AppSidebar from '../components/AppSidebar';
import InvitationModal from '../components/InvitationModal';
import PmProjectCrudPanel from '../components/workspace/PmProjectCrudPanel';
import RoleBadge from '../components/workspace/RoleBadge';
import { normalizeWorkspaceRole } from '../context/ProjectWorkspaceContext';
import { isSuperAdminUser, normalizePosisiKey, getPositionDashboardPath, resolvePostLoginPath } from '../utils/roleRouting';

export default function GlobalPortalPage({ currentUser }) {
    const navigate = useNavigate();
    const requestLogout = useLogoutConfirmation();
    const { openProfileModal } = useProfileModal();
    const { showSuccess, showWarning, notifyApiError } = useToast();
    const [acceptedUser, setAcceptedUser] = useState(null);
    const userState = acceptedUser || currentUser || getStoredUser();
    const [projects, setProjects] = useState([]);
    const [pendingInvitations, setPendingInvitations] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [inviteModalOpen, setInviteModalOpen] = useState(false);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [creating, setCreating] = useState(false);
    const autoOpenedRef = useRef(false);

    const [form, setForm] = useState({
        nama_proyek: '',
        lokasi: '',
        tanggal_mulai: '',
        target_selesai: '',
    });

    const isSuperAdmin = isSuperAdminUser(userState);
    const isPurePm =
        !isSuperAdmin &&
        normalizeWorkspaceRole(userState?.posisi || userState?.role) === 'pm';
    const isPm = isSuperAdmin || isPurePm;

    const loadPortalData = useCallback(async (signal) => {
        setLoading(true);
        setLoadError('');
        try {
            const reqCfg = signal ? { signal } : undefined;
            const [projRes, invRes, notifRes] = await Promise.all([
                apiClient.get('/api/proyek', reqCfg),
                apiClient.get('/api/invitations/mine', reqCfg).catch(() => ({ data: { data: [] } })),
                apiClient
                    .get('/api/invitations/notifications', reqCfg)
                    .catch(() => ({ data: { data: [], unread_count: 0 } })),
            ]);

            if (signal?.aborted) return;

            const nextProjects = Array.isArray(projRes.data) ? projRes.data : projRes.data?.data || [];
            const nextPending = invRes.data?.data || [];
            const nextNotifs = notifRes.data?.data || [];

            setProjects(nextProjects);
            setPendingInvitations(nextPending);
            setNotifications(nextNotifs);
            setHasLoadedOnce(true);

            if (nextPending.length > 0 && !autoOpenedRef.current) {
                autoOpenedRef.current = true;
                setInviteModalOpen(true);
            }
        } catch (err) {
            if (signal?.aborted || err?.code === 'ERR_CANCELED') return;
            setLoadError(
                err?.response?.data?.message ||
                    'Gagal memuat daftar proyek Anda. Silakan muat ulang.'
            );
            setHasLoadedOnce(true);
        } finally {
            if (!signal?.aborted) {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        setHasLoadedOnce(false);
        loadPortalData(controller.signal);
        return () => controller.abort();
    }, [loadPortalData, userState?.id]);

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
            if (res.data?.id) {
                navigate(`/projects/${res.data.id}/overview`);
            } else {
                await loadPortalData();
            }
        } catch (err) {
            notifyApiError(err, 'Gagal membuat proyek baru.');
        } finally {
            setCreating(false);
        }
    };

    const handleInvitationAccepted = async (acceptRes) => {
        if (acceptRes?.user) {
            setAcceptedUser(acceptRes.user);
            const target = resolvePostLoginPath(acceptRes.user);
            if (target && target !== '/waiting-invitation') {
                navigate(target, { replace: true });
                return;
            }
        }
        await loadPortalData();
    };

    const handleLogout = () => {
        requestLogout();
    };

    const unreadNotifCount = notifications.filter((n) => !n.is_read).length;
    const badgeCount = Math.max(pendingInvitations.length, unreadNotifCount);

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
                <div className="max-w-6xl mx-auto space-y-6">
                    {/* Top Bar */}
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setMobileMenuOpen(true)}
                                className="lg:hidden p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                                aria-label="Buka menu navigasi"
                            >
                                <Menu className="w-4 h-4" />
                            </button>
                            <div className="w-11 h-11 rounded-2xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-600/20">
                                <Building2 className="w-6 h-6" />
                            </div>
                            <div>
                                <div className="text-xs font-bold uppercase tracking-wider text-blue-400">
                                    SIMPRO ERP · Global Portal
                                </div>
                                <h1 className="text-xl font-bold text-white">
                                    Selamat Datang, {userState?.nama || 'Pengguna'}
                                </h1>
                                <p className="text-xs text-slate-400">
                                    {!hasLoadedOnce || loading
                                        ? 'Memuat daftar proyek dan status akses Anda...'
                                        : projects.length > 0 || isPurePm
                                          ? 'Pilih proyek untuk membuka Project Workspace sesuai peran Anda.'
                                          : 'Pantau undangan proyek masuk atau tunggu undangan dari Project Manager.'}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <button
                                type="button"
                                onClick={() => setInviteModalOpen(true)}
                                className="relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
                            >
                                <Bell className="w-4 h-4 text-amber-400" />
                                <span>Undangan & Notifikasi</span>
                                {badgeCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500 text-slate-950">
                                        {badgeCount}
                                    </span>
                                )}
                            </button>

                            {isSuperAdmin ? (
                                <Link
                                    to="/super-admin/dashboard"
                                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-300 text-xs font-semibold transition"
                                >
                                    <Shield className="w-4 h-4" />
                                    <span>Dashboard Super Admin</span>
                                </Link>
                            ) : normalizePosisiKey(userState?.posisi) ? (
                                <Link
                                    to={getPositionDashboardPath(userState?.posisi)}
                                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition"
                                >
                                    <span>Dashboard Posisi</span>
                                </Link>
                            ) : null}
                            {isSuperAdmin && isPm && (
                                <button
                                    type="button"
                                    onClick={() => setShowCreateModal(true)}
                                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>Proyek Baru</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={openProfileModal}
                                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
                            >
                                <UserPen className="w-4 h-4 text-blue-400" />
                                <span>Profil Saya</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 text-xs font-medium transition cursor-pointer"
                            >
                                <LogOut className="w-4 h-4" />
                                <span>Logout</span>
                            </button>
                        </div>
                    </div>

                    {/* Banner Undangan Pending */}
                    {pendingInvitations.length > 0 && (
                        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
                                    <Mail className="w-4 h-4" />
                                </div>
                                <div>
                                    <div className="text-xs font-bold text-amber-200">
                                        Anda Memiliki {pendingInvitations.length} Undangan Proyek Menunggu Konfirmasi
                                    </div>
                                    <div className="text-[11px] text-amber-300/80">
                                        Klik tombol di samping untuk meninjau nama proyek, pengundang, dan memilih Accept atau Reject.
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setInviteModalOpen(true)}
                                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition cursor-pointer"
                            >
                                Lihat Undangan
                            </button>
                        </div>
                    )}

                    {/* Manajemen Proyek PM atau Daftar Proyek / Empty State */}
                    {isPurePm ? (
                        <PmProjectCrudPanel
                            onSelectProject={(proj) => {
                                if (proj?.id) {
                                    navigate(`/projects/${proj.id}/overview`);
                                }
                            }}
                            onOpenWorkspace={(proj) => {
                                if (proj?.id) {
                                    navigate(`/projects/${proj.id}/overview`);
                                }
                            }}
                            onProjectsChanged={async () => {
                                await loadPortalData();
                            }}
                        />
                    ) : loading || !hasLoadedOnce ? (
                        <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                            <Loader2 className="w-7 h-7 text-blue-500 animate-spin" />
                            <span>Memuat daftar proyek Anda...</span>
                        </div>
                    ) : loadError && projects.length === 0 ? (
                        <div className="bg-[#0e1626] border border-rose-500/30 rounded-2xl p-8 text-center space-y-3">
                            <h2 className="text-base font-bold text-white">
                                Gagal Memuat Daftar Proyek
                            </h2>
                            <p className="text-xs text-slate-400 max-w-md mx-auto">
                                {loadError}
                            </p>
                            <button
                                type="button"
                                onClick={() => loadPortalData()}
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
                            >
                                <span>Muat Ulang</span>
                            </button>
                        </div>
                    ) : projects.length === 0 ? (
                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-10 text-center space-y-4">
                            <div className="w-14 h-14 rounded-2xl bg-slate-800/80 border border-slate-700 text-blue-400 flex items-center justify-center mx-auto">
                                <Clock className="w-7 h-7" />
                            </div>
                            <div className="space-y-2">
                                <h2 className="text-lg font-bold text-white">
                                    Anda Belum Tergabung dalam Proyek
                                </h2>
                                <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
                                    Akun SIMPRO Anda sudah aktif, namun saat ini Anda belum tergabung ke proyek konstruksi mana pun. Silakan tunggu undangan dari <strong className="text-slate-200">Project Manager</strong> melalui email atau notifikasi aplikasi ini.
                                </p>
                            </div>
                            <div className="inline-flex flex-wrap items-center justify-center gap-2 bg-[#131c2e] border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-300">
                                <span>Email Akun Anda:</span>
                                <strong className="text-white">{userState?.email}</strong>
                            </div>
                            <div className="pt-2 flex flex-wrap justify-center gap-3">
                                <button
                                    type="button"
                                    onClick={() => setInviteModalOpen(true)}
                                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition cursor-pointer"
                                >
                                    <Mail className="w-4 h-4" />
                                    <span>
                                        Periksa Undangan ({pendingInvitations.length})
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => loadPortalData()}
                                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
                                >
                                    <span>Muat Ulang Status</span>
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                            {projects.map((p) => {
                                const roleLabel =
                                    p.role_di_proyek ||
                                    (isSuperAdmin ? 'SuperAdmin' : userState?.posisi || 'Staff Proyek');
                                const rKey = normalizeWorkspaceRole(roleLabel);
                                const prog = Number(p.persentase_progres || 0);

                                return (
                                    <div
                                        key={p.id}
                                        className="bg-[#0e1626] border border-slate-800 hover:border-blue-500/40 rounded-2xl p-5 flex flex-col justify-between gap-4 transition"
                                    >
                                        <div className="space-y-3">
                                            <div className="flex items-start justify-between gap-2">
                                                <RoleBadge roleCode={roleLabel} roleKey={rKey} />
                                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300">
                                                    {p.status || 'Berjalan'}
                                                </span>
                                            </div>

                                            <div>
                                                <h2 className="text-base font-bold text-white line-clamp-2">
                                                    {p.nama_proyek}
                                                </h2>
                                                <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-1">
                                                    <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                                    <span className="truncate">{p.lokasi || '-'}</span>
                                                </div>
                                            </div>

                                            <div className="space-y-1">
                                                <div className="flex justify-between text-xs">
                                                    <span className="text-slate-400">Realisasi Fisik</span>
                                                    <span className="font-bold text-emerald-400">
                                                        {prog}%
                                                    </span>
                                                </div>
                                                <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                                                    <div
                                                        className="h-full bg-gradient-to-r from-blue-500 to-emerald-400 rounded-full"
                                                        style={{ width: `${Math.min(Math.max(prog, 0), 100)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        <Link
                                            to={`/projects/${p.id}/overview`}
                                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition"
                                        >
                                            <span>Masuk Workspace</span>
                                            <ArrowRight className="w-4 h-4" />
                                        </Link>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Modal Tambah Proyek (PM / SuperAdmin) */}
                    {showCreateModal && (
                        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
                            <form
                                onSubmit={handleCreateProject}
                                className="bg-[#0e1626] border border-slate-700 rounded-2xl p-6 max-w-md w-full space-y-4"
                            >
                                <h2 className="text-base font-bold text-white">Tambah Proyek Baru</h2>
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Nama Proyek *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={form.nama_proyek}
                                        onChange={(e) =>
                                            setForm((prev) => ({ ...prev, nama_proyek: e.target.value }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">Lokasi *</label>
                                    <input
                                        type="text"
                                        required
                                        value={form.lokasi}
                                        onChange={(e) =>
                                            setForm((prev) => ({ ...prev, lokasi: e.target.value }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">
                                            Tanggal Mulai
                                        </label>
                                        <input
                                            type="date"
                                            value={form.tanggal_mulai}
                                            onChange={(e) =>
                                                setForm((prev) => ({
                                                    ...prev,
                                                    tanggal_mulai: e.target.value,
                                                }))
                                            }
                                            className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">
                                            Target Selesai
                                        </label>
                                        <input
                                            type="date"
                                            value={form.target_selesai}
                                            onChange={(e) =>
                                                setForm((prev) => ({
                                                    ...prev,
                                                    target_selesai: e.target.value,
                                                }))
                                            }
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
                                        {creating ? 'Menyimpan...' : 'Simpan & Buka'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}
                </div>
            </div>

            <InvitationModal
                open={inviteModalOpen}
                onClose={() => setInviteModalOpen(false)}
                pendingInvitations={pendingInvitations}
                notifications={notifications}
                onRefresh={loadPortalData}
                onAccepted={handleInvitationAccepted}
            />
        </div>
    );
}
