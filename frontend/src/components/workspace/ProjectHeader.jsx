import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Menu, ArrowLeft, RefreshCw, MapPin, ChevronDown, UserPen, LogOut } from 'lucide-react';
import { useProjectWorkspace } from '../../context/ProjectWorkspaceContext';
import { useProfileModal } from '../../context/profileModalContext';
import { useLogoutConfirmation } from '../../context/logoutConfirmContext';
import RoleBadge from './RoleBadge';

export default function ProjectHeader({ onOpenMobileMenu }) {
    const { project, roleCode, roleKey, isSuperAdmin, currentUser, refreshWorkspace, loading } =
        useProjectWorkspace();
    const { openProfileModal } = useProfileModal();
    const requestLogout = useLogoutConfirmation();
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        const handleOutside = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) {
                setMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, []);

    const initials = (currentUser?.nama || 'U')
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

    return (
        <header className="sticky top-0 z-20 bg-[#0b1220]/95 backdrop-blur border-b border-slate-800/80 px-4 sm:px-6 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <button
                        type="button"
                        onClick={onOpenMobileMenu}
                        className="lg:hidden p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                        aria-label="Buka menu workspace"
                    >
                        <Menu className="w-4 h-4" />
                    </button>

                    <Link
                        to={isSuperAdmin ? '/super-admin/dashboard' : '/portal'}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-xs font-medium text-slate-300 transition shrink-0"
                        title={isSuperAdmin ? 'Kembali ke Dashboard Super Admin' : 'Kembali ke Daftar Proyek'}
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                            {isSuperAdmin ? 'Dashboard Super Admin' : 'Portal Proyek'}
                        </span>
                    </Link>

                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h1 className="text-sm sm:text-base font-bold text-white truncate">
                                {project?.nama_proyek || 'Workspace Proyek'}
                            </h1>
                            <span className="hidden md:inline-flex px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                {project?.status || 'Berjalan'}
                            </span>
                        </div>
                        {project?.lokasi && (
                            <div className="flex items-center gap-1 text-[11px] text-slate-400 truncate">
                                <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                                <span className="truncate">{project.lokasi}</span>
                            </div>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-2.5">
                    <div className="hidden sm:block">
                        <RoleBadge roleCode={roleCode} roleKey={roleKey} />
                    </div>
                    <button
                        type="button"
                        onClick={() => refreshWorkspace?.()}
                        disabled={loading}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                        title="Sinkronkan ulang data proyek"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    </button>

                    <div className="relative" ref={menuRef}>
                        <button
                            type="button"
                            onClick={() => setMenuOpen((v) => !v)}
                            className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#131c2e] hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 cursor-pointer transition"
                            aria-label="Menu akun pengguna"
                        >
                            {currentUser?.avatar ? (
                                <img
                                    src={currentUser.avatar}
                                    alt={currentUser.nama || 'Avatar'}
                                    className="w-6 h-6 rounded-full object-cover border border-slate-600"
                                />
                            ) : (
                                <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center">
                                    {initials}
                                </span>
                            )}
                            <span className="hidden md:inline max-w-[120px] truncate font-medium">
                                {currentUser?.nama || 'Profil'}
                            </span>
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        </button>

                        {menuOpen && (
                            <div className="absolute right-0 mt-2 w-56 bg-[#0e1626] border border-slate-700 rounded-xl shadow-2xl py-1.5 z-40">
                                <div className="px-3.5 py-2 border-b border-slate-800">
                                    <div className="text-xs font-semibold text-white truncate">
                                        {currentUser?.nama || 'Pengguna'}
                                    </div>
                                    <div className="text-[11px] text-slate-400 truncate">
                                        {currentUser?.email || roleCode}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMenuOpen(false);
                                        openProfileModal();
                                    }}
                                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-200 hover:bg-slate-800/80 transition cursor-pointer"
                                >
                                    <UserPen className="w-3.5 h-3.5 text-blue-400" />
                                    <span>Edit Profile</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMenuOpen(false);
                                        requestLogout();
                                    }}
                                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                                >
                                    <LogOut className="w-3.5 h-3.5" />
                                    <span>Logout</span>
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </header>
    );
}