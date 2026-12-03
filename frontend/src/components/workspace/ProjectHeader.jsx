import { Link } from 'react-router-dom';
import { Menu, ArrowLeft, RefreshCw, MapPin } from 'lucide-react';
import { useProjectWorkspace } from '../../context/ProjectWorkspaceContext';
import RoleBadge from './RoleBadge';

export default function ProjectHeader({ onOpenMobileMenu }) {
    const { project, roleCode, roleKey, refreshWorkspace, loading } = useProjectWorkspace();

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
                        to="/portal"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-xs font-medium text-slate-300 transition shrink-0"
                        title="Kembali ke Daftar Proyek"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Portal Proyek</span>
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
                    <RoleBadge roleCode={roleCode} roleKey={roleKey} />
                    <button
                        type="button"
                        onClick={refreshWorkspace}
                        disabled={loading}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                        title="Sinkronkan ulang data proyek"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                </div>
            </div>
        </header>
    );
}