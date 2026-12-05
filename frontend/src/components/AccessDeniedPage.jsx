import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, LogOut } from 'lucide-react';
import { getStoredUser } from '../api/axiosClient';
import { useLogoutConfirmation } from '../context/logoutConfirmContext';
import { isRecognizedRole, resolvePostLoginPath, resolveActiveRoleLabel } from '../utils/roleRouting';

export default function AccessDeniedPage({
    title = 'Akses Ditolak (403)',
    message = 'Anda tidak memiliki hak akses untuk membuka halaman ini.',
}) {
    const requestLogout = useLogoutConfirmation();
    const user = getStoredUser();
    const canRedirectHome = user && isRecognizedRole(user);
    const safeHome = canRedirectHome ? resolvePostLoginPath(user) : '/login';

    const handleLogout = () => {
        requestLogout();
    };

    return (
        <div className="min-h-screen bg-[#070c16] text-slate-100 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-[#0e1626] border border-rose-500/30 rounded-2xl p-7 text-center space-y-4 shadow-2xl">
                <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
                    <ShieldAlert className="w-7 h-7" />
                </div>

                <div className="space-y-1.5">
                    <h1 className="text-lg font-bold text-white">{title}</h1>
                    <p className="text-xs text-slate-400 leading-relaxed">{message}</p>
                </div>

                {user && (
                    <div className="bg-[#131c2e] border border-slate-800 rounded-xl px-4 py-2.5 text-[11px] text-slate-300 space-y-0.5">
                        <div>
                            Role Akun: <strong className="text-white">{user.role || '-'}</strong>
                        </div>
                        {user.role === 'user' && (
                            <div>
                                Posisi Aktif:{' '}
                                <strong className="text-blue-300">{resolveActiveRoleLabel(user)}</strong>
                            </div>
                        )}
                    </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    {canRedirectHome && safeHome !== '/unauthorized' && (
                        <Link
                            to={safeHome}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            <span>Kembali ke Dashboard Saya</span>
                        </Link>
                    )}

                    <button
                        type="button"
                        onClick={handleLogout}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-200 hover:text-rose-300 text-xs font-medium transition cursor-pointer"
                    >
                        <LogOut className="w-4 h-4" />
                        <span>Logout</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
