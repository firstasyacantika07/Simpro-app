import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, Mail, Menu, RefreshCw, LogOut, Bell } from 'lucide-react';
import apiClient, { getStoredUser, setAuthSession, logoutRequest } from '../api/axiosClient';
import AppSidebar from '../components/AppSidebar';
import InvitationModal from '../components/InvitationModal';
import { resolvePostLoginPath } from '../utils/roleRouting';

export default function WaitingInvitationPage({ currentUser, onUserUpdated }) {
    const navigate = useNavigate();
    const [userState, setUserState] = useState(() => currentUser || getStoredUser());
    const [pendingInvitations, setPendingInvitations] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [inviteModalOpen, setInviteModalOpen] = useState(false);
    const autoOpenedRef = useRef(false);

    const checkStatus = useCallback(async () => {
        setLoading(true);
        try {
            const [meRes, invRes, notifRes] = await Promise.all([
                apiClient.get('/api/auth/me').catch(() => ({ data: null })),
                apiClient.get('/api/invitations/mine').catch(() => ({ data: { data: [] } })),
                apiClient.get('/api/invitations/notifications').catch(() => ({ data: { data: [] } })),
            ]);

            const freshUser = meRes.data?.user;
            if (freshUser) {
                setUserState(freshUser);
                setAuthSession({ user: freshUser });
                onUserUpdated?.(freshUser);

                const nextPath = resolvePostLoginPath(freshUser);
                if (nextPath !== '/waiting-invitation') {
                    navigate(nextPath, { replace: true });
                    return;
                }
            }

            const nextPending = invRes.data?.data || [];
            setPendingInvitations(nextPending);
            setNotifications(notifRes.data?.data || []);

            if (nextPending.length > 0 && !autoOpenedRef.current) {
                autoOpenedRef.current = true;
                setInviteModalOpen(true);
            }
        } finally {
            setLoading(false);
        }
    }, [navigate, onUserUpdated]);

    useEffect(() => {
        checkStatus();
    }, [checkStatus]);

    const handleAccepted = async (acceptRes) => {
        if (acceptRes?.user) {
            setUserState(acceptRes.user);
            setAuthSession({ user: acceptRes.user });
            onUserUpdated?.(acceptRes.user);
            const target = resolvePostLoginPath(acceptRes.user);
            navigate(target, { replace: true });
            return;
        }
        await checkStatus();
    };

    const handleLogout = async () => {
        await logoutRequest();
        navigate('/login', { replace: true });
    };

    const unreadNotifCount = notifications.filter((n) => !n.is_read).length;
    const badgeCount = Math.max(pendingInvitations.length, unreadNotifCount);

    return (
        <div className="min-h-screen bg-[#070c16] text-slate-100 flex items-stretch text-left">
            <AppSidebar
                mode="global"
                currentUser={userState}
                projects={[]}
                pendingCount={badgeCount}
                onOpenNotifications={() => setInviteModalOpen(true)}
                mobileOpen={mobileMenuOpen}
                onCloseMobile={() => setMobileMenuOpen(false)}
                onLogout={handleLogout}
            />

            <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 flex flex-col">
                <div className="max-w-4xl w-full mx-auto space-y-6">
                    {/* Top Bar */}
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
                                    Status Akun · Role: {userState?.role || 'user'}
                                </div>
                                <h1 className="text-lg font-bold text-white">
                                    Menunggu Undangan & Penetapan Posisi
                                </h1>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setInviteModalOpen(true)}
                                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                            >
                                <Bell className="w-4 h-4 text-amber-400" />
                                <span>Undangan</span>
                                {badgeCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500 text-slate-950">
                                        {badgeCount}
                                    </span>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={handleLogout}
                                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 text-xs font-medium cursor-pointer"
                            >
                                <LogOut className="w-4 h-4" />
                                <span>Logout</span>
                            </button>
                        </div>
                    </div>

                    {/* Empty State Card */}
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-10 text-center space-y-5">
                        <div className="w-16 h-16 rounded-2xl bg-blue-500/10 border border-blue-500/25 text-blue-400 flex items-center justify-center mx-auto">
                            <Clock className="w-8 h-8" />
                        </div>

                        <div className="space-y-2">
                            <h2 className="text-xl font-bold text-white">
                                Akun Anda Belum Memiliki Posisi Proyek
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-400 max-w-lg mx-auto leading-relaxed">
                                Akun Anda aktif dengan kategori <strong className="text-slate-200">user</strong>, namun posisi pekerjaan Anda belum ditetapkan dan Anda belum tergabung ke proyek mana pun. Silakan tunggu undangan dari <strong className="text-white">Project Manager</strong> atau penetapan posisi oleh <strong className="text-white">Super Admin</strong>.
                            </p>
                        </div>

                        <div className="inline-flex flex-wrap items-center justify-center gap-3 bg-[#131c2e] border border-slate-800 rounded-xl px-5 py-3 text-xs text-slate-300">
                            <span>Email: <strong className="text-white">{userState?.email}</strong></span>
                            <span className="text-slate-600">•</span>
                            <span>Posisi: <strong className="text-amber-300">Belum Ditentukan</strong></span>
                        </div>

                        <div className="flex flex-wrap justify-center gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => setInviteModalOpen(true)}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition cursor-pointer"
                            >
                                <Mail className="w-4 h-4" />
                                <span>
                                    Lihat Undangan Masuk ({pendingInvitations.length})
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={checkStatus}
                                disabled={loading}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
                            >
                                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                                <span>{loading ? 'Memeriksa...' : 'Periksa Status Terbaru'}</span>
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
                onRefresh={checkStatus}
                onAccepted={handleAccepted}
            />
        </div>
    );
}
