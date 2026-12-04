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
    MailCheck,
    ShieldCheck,
    KeyRound,
    Globe,
    Bell,
    Clock,
    LogOut,
    ArrowLeftRight,
    ChevronDown,
    X,
} from 'lucide-react';
import { useProjectWorkspace } from '../context/ProjectWorkspaceContext';
import ProjectIdentityCard from './workspace/ProjectIdentityCard';
import {
    getSuperAdminNavGroups,
    getGlobalPortalNavGroups,
    resolveActiveRoleLabel,
    isSuperAdminUser,
} from '../utils/roleRouting';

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
    MailCheck,
    ShieldCheck,
    KeyRound,
    Globe,
    Bell,
    Clock,
};

function WorkspaceSidebarContent({
    mobileOpen,
    onCloseMobile,
    onLogout,
    onOpenNotifications,
    pendingCount = 0,
}) {
    const {
        projectId,
        project,
        roleCode,
        roleKey,
        navGroups,
        navItems,
        currentUser,
    } = useProjectWorkspace();

    const groups =
        Array.isArray(navGroups) && navGroups.length > 0
            ? navGroups
            : [{ groupLabel: `Menu Workspace (${roleCode})`, items: navItems || [] }];

    return (
        <SidebarShell
            mobileOpen={mobileOpen}
            onCloseMobile={onCloseMobile}
            onLogout={onLogout}
            currentUser={currentUser}
            roleSubtitle={roleCode || resolveActiveRoleLabel(currentUser)}
            brandTo="/portal"
            headerExtra={
                <ProjectIdentityCard
                    project={project}
                    roleCode={roleCode}
                    roleKey={roleKey}
                />
            }
            footerExtra={
                <div className="space-y-1.5">
                    {typeof onOpenNotifications === 'function' && (
                        <button
                            type="button"
                            onClick={() => {
                                onOpenNotifications();
                                onCloseMobile?.();
                            }}
                            className="w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#11192b] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 transition cursor-pointer"
                        >
                            <span className="flex items-center gap-2.5">
                                <Bell className="w-4 h-4 text-amber-400" />
                                <span>Undangan & Notifikasi</span>
                            </span>
                            {pendingCount > 0 && (
                                <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                    {pendingCount}
                                </span>
                            )}
                        </button>
                    )}
                    <Link
                        to="/portal"
                        onClick={onCloseMobile}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#11192b] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 transition"
                    >
                        <ArrowLeftRight className="w-4 h-4 text-blue-400" />
                        <span>Ganti Proyek</span>
                    </Link>
                </div>
            }
        >
            <nav className="space-y-4">
                {groups.map((grp) => (
                    <div key={grp.groupLabel} className="space-y-1">
                        <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            {grp.groupLabel}
                        </div>
                        {(grp.items || []).map((item) => {
                            const Icon = ICON_MAP[item.icon] || LayoutDashboard;
                            return (
                                <NavLink
                                    key={item.id}
                                    to={`/projects/${projectId}/${item.path}`}
                                    onClick={onCloseMobile}
                                    className={({ isActive }) =>
                                        `w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition ${
                                            isActive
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
                    </div>
                ))}
            </nav>
        </SidebarShell>
    );
}

function SidebarShell({
    mobileOpen = false,
    onCloseMobile,
    onLogout,
    currentUser,
    roleSubtitle,
    brandTo = '/portal',
    onBrandClick,
    headerExtra = null,
    footerExtra = null,
    onProfileClick,
    children,
}) {
    const profileUser = currentUser || { nama: 'Pengguna' };

    return (
        <>
            {mobileOpen && (
                <div
                    onClick={onCloseMobile}
                    className="fixed inset-0 bg-black/60 z-30 lg:hidden"
                />
            )}

            <aside
                className={`fixed lg:sticky lg:top-0 inset-y-0 left-0 z-40 w-68 shrink-0 min-h-screen max-h-screen bg-[#0a101d] border-r border-slate-800/80 flex flex-col justify-between transition-transform duration-200 ${
                    mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
                }`}
            >
                <div className="p-4 space-y-4 overflow-y-auto flex-1">
                    <div className="flex items-center justify-between">
                        {onBrandClick ? (
                            <button
                                type="button"
                                onClick={() => {
                                    onBrandClick();
                                    onCloseMobile?.();
                                }}
                                className="flex items-center gap-2.5 cursor-pointer text-left"
                            >
                                <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-600/20">
                                    <Building2 className="w-4 h-4" />
                                </div>
                                <span className="text-sm font-extrabold tracking-wide text-white">
                                    SIMPRO <span className="text-blue-400">ERP</span>
                                </span>
                            </button>
                        ) : (
                            <Link
                                to={brandTo}
                                onClick={onCloseMobile}
                                className="flex items-center gap-2.5"
                            >
                                <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-600/20">
                                    <Building2 className="w-4 h-4" />
                                </div>
                                <span className="text-sm font-extrabold tracking-wide text-white">
                                    SIMPRO <span className="text-blue-400">ERP</span>
                                </span>
                            </Link>
                        )}
                        <button
                            type="button"
                            onClick={onCloseMobile}
                            className="lg:hidden p-1.5 text-slate-400 hover:text-white cursor-pointer"
                            aria-label="Tutup sidebar"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {headerExtra}

                    {children}
                </div>

                <div className="p-4 border-t border-slate-800/80 space-y-2.5">
                    {footerExtra}

                    {onProfileClick ? (
                        <button
                            type="button"
                            onClick={() => {
                                onProfileClick();
                                onCloseMobile?.();
                            }}
                            className="w-full bg-[#11192b] hover:bg-[#162036] border border-slate-800/90 rounded-xl p-2.5 flex items-center justify-between gap-2 transition cursor-pointer text-left"
                        >
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-full bg-slate-700/80 border border-slate-600/50 flex items-center justify-center text-xs font-bold text-white shrink-0">
                                    {(profileUser.nama || 'U').charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                    <div className="text-xs font-semibold text-white truncate">
                                        {profileUser.nama || 'Pengguna'}
                                    </div>
                                    <div className="text-[11px] text-slate-400 truncate">
                                        {roleSubtitle}
                                    </div>
                                </div>
                            </div>
                            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                        </button>
                    ) : (
                        <div className="flex items-center justify-between gap-2 px-2 pt-1">
                            <div className="min-w-0">
                                <div className="text-xs font-semibold text-white truncate">
                                    {profileUser.nama || 'Pengguna'}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                    {roleSubtitle || profileUser.email || ''}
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
                    )}

                    {onProfileClick && (
                        <button
                            type="button"
                            onClick={onLogout}
                            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl bg-[#11192b]/70 hover:bg-red-500/10 border border-slate-800/80 hover:border-red-500/30 text-slate-300 hover:text-red-300 text-xs font-medium transition cursor-pointer"
                        >
                            <LogOut className="w-4 h-4 text-slate-400" />
                            <span>Logout</span>
                        </button>
                    )}
                </div>
            </aside>
        </>
    );
}

/**
 * Komponen Sidebar Tunggal yang Reusable untuk seluruh aplikasi SIMPRO:
 * - mode="workspace": di dalam /projects/:projectId/* (membaca ProjectWorkspaceContext)
 * - mode="superadmin": di halaman /superadmin
 * - mode="global": di halaman /portal (empty state & pemilih proyek)
 */
export default function AppSidebar({
    mode = 'global',
    currentUser = null,
    projects = [],
    activeTab = 'overview',
    onSelectTab,
    onOpenNotifications,
    pendingCount = 0,
    mobileOpen = false,
    onCloseMobile,
    onLogout,
}) {
    if (mode === 'workspace') {
        return (
            <WorkspaceSidebarContent
                mobileOpen={mobileOpen}
                onCloseMobile={onCloseMobile}
                onLogout={onLogout}
                onOpenNotifications={onOpenNotifications}
                pendingCount={pendingCount}
            />
        );
    }

    const isSuper = mode === 'superadmin' || isSuperAdminUser(currentUser);
    const groups =
        mode === 'superadmin'
            ? getSuperAdminNavGroups(pendingCount)
            : getGlobalPortalNavGroups({
                  user: currentUser,
                  projects,
                  pendingCount,
              });

    const roleSubtitle = resolveActiveRoleLabel(currentUser);

    return (
        <SidebarShell
            mobileOpen={mobileOpen}
            onCloseMobile={onCloseMobile}
            onLogout={onLogout}
            currentUser={currentUser}
            roleSubtitle={roleSubtitle}
            brandTo={isSuper && mode === 'superadmin' ? '/super-admin/dashboard' : '/portal'}
            onBrandClick={mode === 'superadmin' && onSelectTab ? () => onSelectTab('overview') : null}
            onProfileClick={mode === 'superadmin' && onSelectTab ? () => onSelectTab('roles') : null}
        >
            <nav className="space-y-4">
                {groups.map((grp) => (
                    <div key={grp.groupLabel} className="space-y-1">
                        <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            {grp.groupLabel}
                        </div>
                        {grp.items.map((item) => {
                            const Icon = ICON_MAP[item.icon] || LayoutDashboard;

                            if (item.to) {
                                return (
                                    <NavLink
                                        key={item.id}
                                        to={item.to}
                                        onClick={onCloseMobile}
                                        className={({ isActive }) =>
                                            `w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium transition ${
                                                isActive
                                                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                                                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                                            }`
                                        }
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <Icon className="w-4 h-4 shrink-0" />
                                            <div className="min-w-0">
                                                <div className="truncate">{item.label}</div>
                                                {item.sublabel && (
                                                    <div className="text-[10px] text-slate-500 truncate">
                                                        {item.sublabel}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        {item.badge != null && (
                                            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                                {item.badge}
                                            </span>
                                        )}
                                    </NavLink>
                                );
                            }

                            const isActive =
                                item.action === 'notifications' ? false : activeTab === item.id;

                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => {
                                        if (item.action === 'notifications' && onOpenNotifications) {
                                            onOpenNotifications();
                                        } else if (typeof onSelectTab === 'function') {
                                            onSelectTab(item.id);
                                        }
                                        onCloseMobile?.();
                                    }}
                                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left text-xs font-medium transition cursor-pointer ${
                                        isActive
                                            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                                            : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                                    }`}
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <Icon
                                            className={`w-4 h-4 shrink-0 ${
                                                isActive ? 'text-white' : 'text-slate-400'
                                            }`}
                                        />
                                        <span className="truncate">{item.label}</span>
                                    </div>
                                    {item.badge != null && (
                                        <span
                                            className={`px-2 py-0.5 text-[11px] font-bold rounded-full shrink-0 tabular-nums ${
                                                isActive
                                                    ? 'bg-white/20 text-white'
                                                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                            }`}
                                        >
                                            {item.badge}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                ))}
            </nav>

            {mode === 'global' && (
                <div className="pt-2">
                    <button
                        type="button"
                        onClick={onLogout}
                        className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[#11192b]/70 hover:bg-red-500/10 border border-slate-800/80 hover:border-red-500/30 text-slate-300 hover:text-red-300 text-xs font-medium transition cursor-pointer"
                    >
                        <LogOut className="w-4 h-4 text-slate-400" />
                        <span>Logout</span>
                    </button>
                </div>
            )}
        </SidebarShell>
    );
}
