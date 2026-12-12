import { useNavigate, useLocation } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import StableTableWrapper from '../StableTableWrapper';

function resolveBuildingStatus(progress, explicitStatus) {
    if (explicitStatus) return explicitStatus;
    const pct = Number(progress || 0);
    if (pct >= 100) return 'Selesai';
    if (pct > 0) return 'Berjalan';
    return 'Belum Dimulai';
}

function getStatusBadgeClass(status) {
    if (status === 'Selesai') {
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    }
    if (status === 'Berjalan') {
        return 'bg-blue-500/15 text-blue-300 border-blue-500/30';
    }
    return 'bg-slate-800/80 text-slate-400 border-slate-700/70';
}

function getBarColorClass(progress) {
    if (progress >= 100) return 'bg-emerald-500';
    if (progress >= 50) return 'bg-blue-500';
    if (progress > 0) return 'bg-sky-500';
    return 'bg-slate-600';
}

/**
 * Tabel ringkas persentase progres setiap bangunan dalam proyek.
 * Digunakan bersama oleh Dashboard Project Manager dan Dashboard QS agar perhitungan
 * dan tampilan 100% konsisten dari sumber database yang sama.
 */
export default function BuildingProgressTableCard({
    project,
    projectId,
    buildings = [],
    memberships = [],
    subtitle = 'Persentase progres terbaru berdasarkan laporan progres harian terverifikasi (submitted).',
}) {
    const navigate = useNavigate();
    const location = useLocation();

    const availableProjects = Array.isArray(memberships)
        ? memberships.filter((m) => m && m.project_id)
        : [];

    const handleSwitchProject = (nextId) => {
        if (!nextId || String(nextId) === String(projectId)) return;
        const nextPath = location.pathname.replace(
            /\/projects\/\d+/,
            `/projects/${nextId}`
        );
        navigate(nextPath !== location.pathname ? nextPath : `/projects/${nextId}/overview`);
    };

    const avgProgress =
        buildings.length > 0
            ? Number(
                  (
                      buildings.reduce(
                          (acc, b) =>
                              acc + Math.min(100, Math.max(0, Number(b.persentase_progres || 0))),
                          0
                      ) / buildings.length
                  ).toFixed(2)
              )
            : 0;

    return (
        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4 text-blue-400" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-sm font-bold text-white">
                                Progres Setiap Bangunan
                            </h2>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 tabular-nums">
                                {buildings.length} bangunan · Rata-rata {avgProgress}%
                            </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            {project?.nama_proyek ? `${project.nama_proyek} — ` : ''}
                            {subtitle}
                        </p>
                    </div>
                </div>

                {availableProjects.length > 1 && (
                    <select
                        aria-label="Pilih proyek untuk melihat progres bangunan"
                        value={String(projectId || '')}
                        onChange={(e) => handleSwitchProject(e.target.value)}
                        className="bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                    >
                        {availableProjects.map((m) => (
                            <option key={m.project_id} value={String(m.project_id)}>
                                {m.nama_proyek || `Proyek #${m.project_id}`}
                            </option>
                        ))}
                    </select>
                )}
            </div>

            <StableTableWrapper
                compact
                limit={Math.max(buildings.length, 1)}
                totalItems={buildings.length}
                totalPages={1}
            >
                <table className="simpro-table simpro-table-compact min-w-[600px] text-left text-xs text-slate-300">
                    <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                        <tr>
                            <th className="px-4 py-2.5 w-[8%]">No.</th>
                            <th className="px-4 py-2.5 w-[34%]">Nama Bangunan</th>
                            <th className="px-4 py-2.5 w-[38%]">Progres</th>
                            <th className="px-4 py-2.5 w-[20%] text-center">Status</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                        {buildings.map((b, idx) => {
                            const pct = Number(
                                Math.min(100, Math.max(0, Number(b.persentase_progres || 0))).toFixed(2)
                            );
                            const status = resolveBuildingStatus(pct, b.status_progres);
                            return (
                                <tr key={b.id} className="hover:bg-slate-900/40 transition-colors">
                                    <td className="px-4 py-2.5 text-slate-400 tabular-nums">
                                        {idx + 1}
                                    </td>
                                    <td className="px-4 py-2.5 font-semibold text-white">
                                        <div className="break-words">{b.nama_bangunan}</div>
                                    </td>
                                    <td className="px-4 py-2.5">
                                        <div className="flex items-center gap-3">
                                            <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full transition-all duration-300 ${getBarColorClass(pct)}`}
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                            <span className="w-14 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                                {pct}%
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-2.5 text-center">
                                        <span
                                            className={`inline-flex items-center justify-center min-w-[92px] h-6 px-2.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${getStatusBadgeClass(status)}`}
                                        >
                                            {status}
                                        </span>
                                    </td>
                                </tr>
                            );
                        })}
                        {buildings.length === 0 && (
                            <tr>
                                <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                                    Proyek ini belum memiliki data bangunan.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </StableTableWrapper>
        </div>
    );
}
