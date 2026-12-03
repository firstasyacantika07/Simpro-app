import { Building2, MapPin, Calendar } from 'lucide-react';
import RoleBadge from './RoleBadge';

export default function ProjectIdentityCard({ project, roleCode, roleKey }) {
    if (!project) return null;

    const progress = Number(project.persentase_progres || 0);

    return (
        <div className="bg-[#11192b] border border-slate-800/90 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-start gap-2.5">
                {project.gambar ? (
                    <img
                        src={project.gambar}
                        alt={project.nama_proyek}
                        className="w-10 h-10 rounded-lg object-cover border border-slate-700 shrink-0"
                    />
                ) : (
                    <div className="w-10 h-10 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                        <Building2 className="w-5 h-5" />
                    </div>
                )}
                <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white leading-snug line-clamp-2">
                        {project.nama_proyek}
                    </div>
                    {project.lokasi && (
                        <div className="flex items-center gap-1 text-[11px] text-slate-400 mt-0.5 truncate">
                            <MapPin className="w-3 h-3 shrink-0 text-slate-500" />
                            <span className="truncate">{project.lokasi}</span>
                        </div>
                    )}
                </div>
            </div>

            <div className="flex items-center justify-between gap-2">
                <RoleBadge roleCode={roleCode} roleKey={roleKey} />
                <span className="text-[11px] font-semibold text-emerald-400 tabular-nums">
                    {progress}%
                </span>
            </div>

            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                    className="h-full bg-gradient-to-r from-blue-500 to-emerald-400 rounded-full transition-all"
                    style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }}
                />
            </div>

            {(project.tanggal_mulai || project.target_selesai) && (
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400 pt-0.5">
                    <Calendar className="w-3 h-3 text-slate-500 shrink-0" />
                    <span className="truncate">
                        {project.tanggal_mulai
                            ? new Date(project.tanggal_mulai).toLocaleDateString('id-ID')
                            : '-'}{' '}
                        s/d{' '}
                        {project.target_selesai
                            ? new Date(project.target_selesai).toLocaleDateString('id-ID')
                            : '-'}
                    </span>
                </div>
            )}
        </div>
    );
}