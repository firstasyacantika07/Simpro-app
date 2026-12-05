import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    AlertCircle,
    Bell,
    Briefcase,
    CheckCircle2,
    Clock,
    FolderKanban,
    Info,
    Loader2,
    LogOut,
    Mail,
    Menu,
    RefreshCw,
    Shield,
    UserCheck,
    UserPen,
} from 'lucide-react';
import apiClient, {
    getStoredUser,
    setAuthSession,
} from '../api/axiosClient';
import { useLogoutConfirmation } from '../context/logoutConfirmContext';
import { useProfileModal } from '../context/profileModalContext';
import AppSidebar from '../components/AppSidebar';
import InvitationModal from '../components/InvitationModal';
import { useToast } from '../context/toastContext';
import { POSISI_LABELS, normalizePosisiKey, resolvePostLoginPath } from '../utils/roleRouting';

export default function WaitingInvitationPage({ currentUser, onUserUpdated }) {
    const navigate = useNavigate();
    const requestLogout = useLogoutConfirmation();
    const { openProfileModal } = useProfileModal();
    const { showSuccess, showInfo, notifyApiError } = useToast();
    const [syncedUser, setSyncedUser] = useState(null);
    const [syncedPendingInvitations, setSyncedPendingInvitations] = useState(null);
    const [notifications, setNotifications] = useState([]);
    const [checkingStatus, setCheckingStatus] = useState(false);
    const [statusNotice, setStatusNotice] = useState({ type: '', text: '' });
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [inviteModalOpen, setInviteModalOpen] = useState(false);

    const onUserUpdatedRef = useRef(onUserUpdated);
    const inFlightManualRef = useRef(false);
    const mountedRef = useRef(true);

    useEffect(() => {
        onUserUpdatedRef.current = onUserUpdated;
    }, [onUserUpdated]);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    // Sinkronisasi daftar undangan & notifikasi satu kali saat halaman dibuka
    // (Data akun utama sudah diverifikasi backend oleh AuthAndRoleGuard via /api/auth/me)
    useEffect(() => {
        const controller = new AbortController();

        Promise.all([
            apiClient.get('/api/invitations/mine', { signal: controller.signal }),
            apiClient
                .get('/api/invitations/notifications', { signal: controller.signal })
                .catch(() => ({ data: { data: [] } })),
        ])
            .then(([invRes, notifRes]) => {
                if (controller.signal.aborted || !mountedRef.current) return;
                setSyncedPendingInvitations(Array.isArray(invRes.data?.data) ? invRes.data.data : []);
                setNotifications(Array.isArray(notifRes.data?.data) ? notifRes.data.data : []);
            })
            .catch((err) => {
                if (controller.signal.aborted || err?.code === 'ERR_CANCELED' || !mountedRef.current) {
                    return;
                }
                setStatusNotice({
                    type: 'error',
                    text:
                        err?.response?.data?.message ||
                        'Gagal memuat daftar undangan terbaru. Tekan Periksa Status untuk mencoba kembali.',
                });
            });

        return () => {
            controller.abort();
        };
    }, []);

    const syncFromBackend = useCallback(
        async ({ isManual = false } = {}) => {
            const [meRes, invRes, notifRes] = await Promise.all([
                apiClient.get('/api/auth/me'),
                apiClient.get('/api/invitations/mine'),
                apiClient
                    .get('/api/invitations/notifications')
                    .catch(() => ({ data: { data: [] } })),
            ]);

            if (!mountedRef.current) return;

            const freshUser = meRes.data?.user;
            const nextPending = Array.isArray(invRes.data?.data) ? invRes.data.data : [];
            const nextNotifications = Array.isArray(notifRes.data?.data) ? notifRes.data.data : [];

            setSyncedPendingInvitations(nextPending);
            setNotifications(nextNotifications);

            if (freshUser) {
                setSyncedUser(freshUser);
                setAuthSession({ user: freshUser });

                const nextPath = resolvePostLoginPath(freshUser);
                if (nextPath !== '/waiting-invitation') {
                    onUserUpdatedRef.current?.(freshUser);
                    const msg = `Posisi Anda telah ditetapkan (${freshUser.posisi_label || freshUser.posisi}). Mengarahkan ke dashboard...`;
                    setStatusNotice({
                        type: 'success',
                        text: msg,
                    });
                    if (isManual) showSuccess(msg);
                    navigate(nextPath, { replace: true });
                    return;
                }

                onUserUpdatedRef.current?.(freshUser);
            }

            if (isManual) {
                if (nextPending.length > 0) {
                    const msg = `Ditemukan ${nextPending.length} undangan proyek berstatus Pending. Klik "Lihat Undangan Masuk" untuk merespons undangan.`;
                    setStatusNotice({
                        type: 'info',
                        text: msg,
                    });
                    showInfo(msg);
                } else {
                    const msg =
                        'Pemeriksaan selesai. Akun Anda saat ini masih menunggu undangan proyek dari Project Manager atau penetapan posisi oleh Super Admin.';
                    setStatusNotice({
                        type: 'neutral',
                        text: msg,
                    });
                    showInfo(msg);
                }
            }
        },
        [navigate, showSuccess, showInfo]
    );

    const handleManualCheckStatus = async () => {
        if (inFlightManualRef.current || checkingStatus) return;
        inFlightManualRef.current = true;
        setCheckingStatus(true);
        setStatusNotice({ type: '', text: '' });

        try {
            await syncFromBackend({ isManual: true });
        } catch (err) {
            if (!mountedRef.current) return;
            const msg =
                err?.response?.data?.message ||
                'Gagal memeriksa status terbaru dari server. Periksa koneksi Anda dan coba lagi.';
            setStatusNotice({
                type: 'error',
                text: msg,
            });
            notifyApiError(err, msg);
        } finally {
            inFlightManualRef.current = false;
            if (mountedRef.current) {
                setCheckingStatus(false);
            }
        }
    };

    const handleModalRefresh = useCallback(async () => {
        if (inFlightManualRef.current) return;
        try {
            await syncFromBackend({ isManual: false });
        } catch (err) {
            if (!mountedRef.current) return;
            setStatusNotice({
                type: 'error',
                text:
                    err?.response?.data?.message ||
                    'Gagal memperbarui data undangan dari server.',
            });
        }
    }, [syncFromBackend]);

    const handleAccepted = async (acceptRes) => {
        const nextToken = acceptRes?.accessToken || acceptRes?.token;
        if (acceptRes?.user) {
            setSyncedUser(acceptRes.user);
            setAuthSession({
                ...(nextToken ? { accessToken: nextToken } : {}),
                user: acceptRes.user,
            });
            onUserUpdatedRef.current?.(acceptRes.user);

            const target = resolvePostLoginPath(acceptRes.user);
            if (target !== '/waiting-invitation') {
                setStatusNotice({
                    type: 'success',
                    text: 'Undangan diterima. Mengarahkan ke dashboard proyek sesuai posisi Anda...',
                });
                navigate(target, { replace: true });
                return;
            }
        }
        await handleModalRefresh();
    };

    const handleLogout = () => {
        requestLogout();
    };

    const userState = syncedUser || currentUser || getStoredUser();
    const pendingInvitations =
        syncedPendingInvitations ??
        (Array.isArray(userState?.pending_invitations) ? userState.pending_invitations : []);

    const unreadNotifCount = notifications.filter((n) => !n.is_read).length;
    const badgeCount = Math.max(pendingInvitations.length, unreadNotifCount);

    const posisiKey = normalizePosisiKey(userState?.posisi);
    const posisiLabel = posisiKey ? POSISI_LABELS[posisiKey] || posisiKey : 'Belum Ditentukan';
    const membershipCount = Array.isArray(userState?.memberships) ? userState.memberships.length : 0;

    return (
        <div className="min-h-screen bg-[#080d17] text-slate-100 flex items-stretch text-left overflow-x-hidden">
            <AppSidebar
                mode="global"
                currentUser={userState}
                projects={userState?.memberships || []}
                pendingCount={badgeCount}
                onOpenNotifications={() => setInviteModalOpen(true)}
                mobileOpen={mobileMenuOpen}
                onCloseMobile={() => setMobileMenuOpen(false)}
                onLogout={handleLogout}
            />

            <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 flex flex-col">
                <div className="max-w-4xl w-full mx-auto space-y-5">
                    {/* Top Header */}
                    <div className="bg-[#0e1523] border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-lg shadow-black/20">
                        <div className="flex items-center gap-3 min-w-0">
                            <button
                                type="button"
                                onClick={() => setMobileMenuOpen(true)}
                                className="lg:hidden p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
                                aria-label="Buka menu"
                            >
                                <Menu className="w-4 h-4" />
                            </button>
                            <div className="w-9 h-9 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                                <Clock className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <div className="text-xs font-medium text-blue-400">
                                    Status Akun Pengguna
                                </div>
                                <h1 className="text-base sm:text-lg font-bold text-white truncate">
                                    Menunggu Undangan & Penetapan Posisi
                                </h1>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={openProfileModal}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition"
                            >
                                <UserPen className="w-3.5 h-3.5 text-blue-400" />
                                <span className="hidden sm:inline">Profil Saya</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setInviteModalOpen(true)}
                                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition cursor-pointer"
                            >
                                <Bell className="w-4 h-4 text-amber-400" />
                                <span>Undangan</span>
                                {badgeCount > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[11px] font-bold leading-none">
                                        {badgeCount}
                                    </span>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={handleLogout}
                                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-rose-500/15 border border-slate-700 hover:border-rose-500/30 text-slate-300 hover:text-rose-300 text-xs font-medium transition cursor-pointer"
                            >
                                <LogOut className="w-4 h-4" />
                                <span>Logout</span>
                            </button>
                        </div>
                    </div>

                    {/* Main Account Status Card */}
                    <div className="bg-[#0e1523] border border-slate-800 rounded-xl p-6 sm:p-8 shadow-lg shadow-black/25 space-y-6">
                        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                            <div className="w-12 h-12 rounded-xl bg-blue-600/15 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
                                <UserCheck className="w-6 h-6" />
                            </div>
                            <div className="space-y-1.5 min-w-0">
                                <h2 className="text-lg sm:text-xl font-bold text-white">
                                    Akun Anda Belum Memiliki Posisi Proyek
                                </h2>
                                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                                    Akun Anda aktif dengan kategori{' '}
                                    <strong className="text-slate-200">
                                        {userState?.role || 'user'}
                                    </strong>
                                    , namun posisi pekerjaan Anda belum ditetapkan dan Anda belum
                                    tergabung ke proyek mana pun. Silakan tunggu undangan dari{' '}
                                    <strong className="text-white">Project Manager</strong> atau
                                    penetapan posisi oleh{' '}
                                    <strong className="text-white">Super Admin</strong>.
                                </p>
                            </div>
                        </div>

                        {/* Account & Membership Summary Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="bg-[#131c2e] border border-slate-800 rounded-lg p-3.5">
                                <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mb-1">
                                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Email Akun</span>
                                </div>
                                <div className="text-xs font-semibold text-white break-all">
                                    {userState?.email || '-'}
                                </div>
                            </div>

                            <div className="bg-[#131c2e] border border-slate-800 rounded-lg p-3.5">
                                <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mb-1">
                                    <Shield className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Kategori Role</span>
                                </div>
                                <div className="text-xs font-semibold text-slate-100">
                                    {userState?.role || 'user'}
                                </div>
                            </div>

                            <div className="bg-[#131c2e] border border-slate-800 rounded-lg p-3.5">
                                <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mb-1">
                                    <Briefcase className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Status Posisi</span>
                                </div>
                                <div
                                    className={`text-xs font-semibold ${
                                        posisiKey ? 'text-emerald-400' : 'text-amber-300'
                                    }`}
                                >
                                    {posisiLabel}
                                </div>
                            </div>

                            <div className="bg-[#131c2e] border border-slate-800 rounded-lg p-3.5">
                                <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mb-1">
                                    <FolderKanban className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Keanggotaan Proyek</span>
                                </div>
                                <div
                                    className={`text-xs font-semibold ${
                                        membershipCount > 0 ? 'text-emerald-400' : 'text-slate-300'
                                    }`}
                                >
                                    {membershipCount > 0
                                        ? `${membershipCount} Proyek Aktif`
                                        : 'Belum Tergabung'}
                                </div>
                            </div>
                        </div>

                        {/* Status / Pending Invitation / Feedback Banner */}
                        {pendingInvitations.length > 0 && statusNotice.type !== 'error' && (
                            <div className="px-4 py-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-start gap-2.5">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                                    <span>
                                        Terdapat <strong>{pendingInvitations.length}</strong>{' '}
                                        undangan proyek berstatus <strong>Pending</strong> untuk akun
                                        Anda. Silakan tinjau dan terima undangan untuk mengakses
                                        dashboard proyek.
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setInviteModalOpen(true)}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer shrink-0 self-start sm:self-center"
                                >
                                    Buka Undangan
                                </button>
                            </div>
                        )}

                        {statusNotice.text && (
                            <div
                                role="status"
                                className={`px-4 py-3 rounded-lg text-xs border flex items-start gap-2.5 ${
                                    statusNotice.type === 'error'
                                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                                        : statusNotice.type === 'success'
                                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                                          : statusNotice.type === 'info'
                                            ? 'bg-blue-500/10 border-blue-500/30 text-blue-200'
                                            : 'bg-[#131c2e] border-slate-700 text-slate-300'
                                }`}
                            >
                                {statusNotice.type === 'error' ? (
                                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                                ) : statusNotice.type === 'success' ? (
                                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                                ) : (
                                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-400" />
                                )}
                                <span>{statusNotice.text}</span>
                            </div>
                        )}

                        {/* Action Buttons */}
                        <div className="pt-2 border-t border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setInviteModalOpen(true)}
                                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
                            >
                                <Mail className="w-4 h-4" />
                                <span>Lihat Undangan Masuk ({pendingInvitations.length})</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleManualCheckStatus}
                                disabled={checkingStatus}
                                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-60 disabled:cursor-not-allowed border border-slate-700 text-slate-200 text-xs sm:text-sm font-medium transition cursor-pointer"
                            >
                                {checkingStatus ? (
                                    <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                                ) : (
                                    <RefreshCw className="w-4 h-4" />
                                )}
                                <span>
                                    {checkingStatus ? 'Memeriksa Status...' : 'Periksa Status'}
                                </span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <InvitationModal
                open={inviteModalOpen}
                onClose={() => setInviteModalOpen(false)}
                pendingInvitations={pendingInvitations}
                notifications={notifications}
                onRefresh={handleModalRefresh}
                onAccepted={handleAccepted}
            />
        </div>
    );
}
