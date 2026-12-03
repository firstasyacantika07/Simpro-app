import { NavLink, Link } from 'react-router-dom';
import {
    LayoutDashboard,
    Building2,
    Users,
    TrendingUp,
    Package,
    FileSpreadsheet,
    ClipboardCheck,
    History,
    Truck,
    Image,
    Activity,
    LogOut,
    ArrowLeftRight,
    X,
} from 'lucide-react';
import { useProjectWorkspace } from '../../context/ProjectWorkspaceContext';
import ProjectIdentityCard from './ProjectIdentityCard';

const ICON_MAP = {
    LayoutDashboard,
    Building2,
    Users,
    TrendingUp,
    Package,
    FileSpreadsheet,
    ClipboardCheck,
    History,
    Truck,
    Image,
    Activity,
};

export default function DynamicSidebar({ mobileOpen, onCloseMobile, onLogout }) {
    const { projectId, project, roleCode, roleKey, navItems, currentUser } = useProjectWorkspace();

    return (
        <>
            {mobileOpen && (
                <div
                    onClick={onCloseMobile}
                    className="fixed inset-0 bg-black/60 z-30 lg:hidden"
                />
            )}

            <aside
                className={`fixed lg:sticky lg:top-0 inset-y-0 left-0 z-40 w-68 shrink-0 min-h-screen bg-[#0a101d] border-r border-slate-800/80 flex flex-col justify-between transition-transform duration-200 ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
                    }`}
            >
                <div className="p-4 space-y-4 overflow-y-auto">
                    <div className="flex items-center justify-between">
                        <Link to="/portal" className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white">
                                <Building2 className="w-4 h-4" />
                            </div>
                            <span className="text-sm font-extrabold tracking-wide text-white">
                                SIMPRO <span className="text-blue-400">ERP</span>
                            </span>
                        </Link>
                        <button
                            type="button"
                            onClick={onCloseMobile}
                            className="lg:hidden p-1.5 text-slate-400 hover:text-white"
                            aria-label="Tutup sidebar"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <ProjectIdentityCard
                        project={project}
                        roleCode={roleCode}
                        roleKey={roleKey}
                    />

                    <nav className="space-y-1">
                        <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Menu Workspace ({roleCode})
                        </div>
                        {navItems.map((item) => {
                            const Icon = ICON_MAP[item.icon] || LayoutDashboard;
                            return (
                                <NavLink
                                    key={item.id}
                                    to={`/projects/${projectId}/${item.path}`}
                                    onClick={onCloseMobile}
                                    className={({ isActive }) =>
                                        `w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition ${isActive
                                            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                                            : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                                        }`
                                    }
                                >
                                    <Icon className="w-4 h-4 shrink-0" />
                                    <span className="truncate">{item.label}</span>
                                </NavLink>
                            );
                        })}
                    </nav>
                </div>

                <div className="p-4 border-t border-slate-800/80 space-y-2">
                    <Link
                        to="/portal"
                        onClick={onCloseMobile}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#11192b] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 transition"
                    >
                        <ArrowLeftRight className="w-4 h-4 text-blue-400" />
                        <span>Ganti Proyek</span>
                    </Link>

                    <div className="flex items-center justify-between gap-2 px-2 pt-1">
                        <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                                {currentUser?.nama || 'Pengguna'}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                                {currentUser?.email || ''}
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={onLogout}
                            className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 transition cursor-pointer"
                            title="Logout"
                        >
                            <LogOut className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </aside>
        </>
    );
}