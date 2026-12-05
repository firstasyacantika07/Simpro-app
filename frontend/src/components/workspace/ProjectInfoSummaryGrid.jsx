import {
    Building2,
    Calendar,
    ClipboardCheck,
    Clock,
    FileCheck2,
    Image as ImageIcon,
    Layers,
    MapPin,
    Package,
    TrendingUp,
    UserCheck,
    Users,
} from 'lucide-react';
import { formatDateId, formatDateTimeId } from '../../utils/formatters';

function getStatusBadgeClass(status) {
    const clean = String(status || '').trim().toLowerCase();
    if (clean === 'berjalan' || clean === 'aktif') {
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    }
    if (clean === 'selesai') {
        return 'bg-blue-500/15 text-blue-300 border-blue-500/30';
    }
    if (clean === 'tertunda') {
        return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    }
    return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
}

function computeDurationLabel(startDate, endDate) {
    if (!startDate || !endDate) return null;
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return null;
    const diffDays = Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
    if (diffDays >= 60) {
        const months = Math.round((diffDays / 30) * 10) / 10;
        return `${diffDays} hari (~${months} bulan)`;
    }
    return `${diffDays} hari`;
}

export default function ProjectInfoSummaryGrid({
    project,
    projectId,
    buildings = [],
    members = [],
    activitySummary = null,
    assignedProjects = [],
}) {
    const progressPct = Math.min(Math.max(Number(project?.persentase_progres || 0), 0), 100);
    const projectCode =
        project?.kode_proyek && String(project.kode_proyek).trim() !== ''
            ? project.kode_proyek
            : `PRJ-${String(project?.id || projectId || 0).padStart(3, '0')}`;
    const durationLabel = computeDurationLabel(project?.tanggal_mulai, project?.target_selesai);

    const resolvedPmName =
        project?.pm_nama ||
        members.find((m) => String(m.role_code || '').toLowerCase().includes('manager'))?.nama ||
        null;

    const totalBangunan = Number(activitySummary?.total_bangunan ?? buildings.length ?? 0);
    const totalAnggota = Number(activitySummary?.total_anggota ?? project?.total_anggota ?? members.length ?? 0);
    const totalMos = Number(activitySummary?.total_mos ?? project?.total_mos ?? 0);
    const totalProgress = Number(activitySummary?.total_progress ?? project?.total_progress ?? 0);
    const totalDok = Number(activitySummary?.total_dokumentasi ?? 0);
    const lastUpdated =
        activitySummary?.last_activity_at ||
        project?.last_activity_at ||
        project?.updated_at ||
        project?.created_at ||
        null;

    const hasBudgetData =
        (project?.nilai_anggaran !== undefined && project?.nilai_anggaran !== null) ||
        (project?.nilai_kontrak !== undefined && project?.nilai_kontrak !== null);

    return (
        <div className="space-y-6">
            {/* Baris 1: A. Identitas Proyek & B. Informasi Pelaksanaan */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2 text-white font-bold text-sm">
                            <Building2 className="w-4 h-4 text-blue-400" />
                            <span>Identitas Proyek</span>
                        </div>
                        <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusBadgeClass(
                                project?.status
                            )}`}
                        >
                            {project?.status || 'Perencanaan'}
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                            <span className="text-slate-400 block">Kode Proyek</span>
                            <div className="text-sm font-mono font-bold text-cyan-300 mt-1">
                                {projectCode}
                            </div>
                        </div>
                        <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                            <span className="text-slate-400 block">Nama Proyek</span>
                            <div className="text-sm font-bold text-white mt-1">
                                {project?.nama_proyek || `Proyek #${projectId}`}
                            </div>
                        </div>
                        <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5 sm:col-span-2">
                            <span className="text-slate-400 flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                                <span>Lokasi Proyek</span>
                            </span>
                            <div className="text-slate-200 font-medium mt-1">
                                {project?.lokasi || 'Lokasi belum diisi'}
                            </div>
                        </div>
                        {project?.jenis_proyek && (
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                <span className="text-slate-400 block">Jenis Proyek</span>
                                <div className="text-slate-200 font-medium mt-1">
                                    {project.jenis_proyek}
                                </div>
                            </div>
                        )}
                        {project?.nomor_kontrak && (
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                <span className="text-slate-400 block">Nomor Kontrak</span>
                                <div className="text-slate-200 font-medium mt-1">
                                    {project.nomor_kontrak}
                                </div>
                            </div>
                        )}
                        {project?.deskripsi && (
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5 sm:col-span-2">
                                <span className="text-slate-400 block">Deskripsi Proyek</span>
                                <div className="text-slate-300 mt-1 leading-relaxed">
                                    {project.deskripsi}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* B. Informasi Pelaksanaan */}
                <div className="lg:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2 text-white font-bold text-sm">
                            <Calendar className="w-4 h-4 text-emerald-400" />
                            <span>Informasi Pelaksanaan</span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                            {totalBangunan} Zona / Bangunan
                        </span>
                    </div>

                    <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-4 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-400 flex items-center gap-1.5">
                                <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Progres Fisik Proyek</span>
                            </span>
                            <span className="text-sm font-bold text-emerald-400 tabular-nums">
                                {progressPct}%
                            </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-blue-500 to-emerald-400 rounded-full transition-all duration-300"
                                style={{ width: `${progressPct}%` }}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                            <span className="text-slate-400 block">Tanggal Mulai</span>
                            <div className="text-slate-100 font-semibold mt-1">
                                {project?.tanggal_mulai
                                    ? formatDateId(project.tanggal_mulai)
                                    : 'Belum ditentukan'}
                            </div>
                        </div>
                        <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                            <span className="text-slate-400 block">Target Selesai</span>
                            <div className="text-slate-100 font-semibold mt-1">
                                {project?.target_selesai
                                    ? formatDateId(project.target_selesai)
                                    : 'Belum ditentukan'}
                            </div>
                        </div>
                        {project?.tanggal_selesai_aktual && (
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                <span className="text-slate-400 block">Tanggal Selesai Aktual</span>
                                <div className="text-emerald-300 font-semibold mt-1">
                                    {formatDateId(project.tanggal_selesai_aktual)}
                                </div>
                            </div>
                        )}
                        <div
                            className={`bg-[#131c2e] border border-slate-800 rounded-xl p-3.5 ${
                                project?.tanggal_selesai_aktual ? '' : 'sm:col-span-2'
                            }`}
                        >
                            <span className="text-slate-400 flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-slate-500" />
                                <span>Durasi Pelaksanaan</span>
                            </span>
                            <div className="text-slate-100 font-semibold mt-1">
                                {durationLabel || 'Menunggu tanggal mulai & target selesai'}
                            </div>
                        </div>
                    </div>

                    {hasBudgetData && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                            {project?.nilai_anggaran != null && (
                                <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                    <span className="text-slate-400 block">Nilai Anggaran</span>
                                    <div className="text-slate-100 font-bold mt-1">
                                        {new Intl.NumberFormat('id-ID', {
                                            style: 'currency',
                                            currency: 'IDR',
                                            maximumFractionDigits: 0,
                                        }).format(Number(project.nilai_anggaran))}
                                    </div>
                                </div>
                            )}
                            {project?.nilai_kontrak != null && (
                                <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                    <span className="text-slate-400 block">Nilai Kontrak</span>
                                    <div className="text-slate-100 font-bold mt-1">
                                        {new Intl.NumberFormat('id-ID', {
                                            style: 'currency',
                                            currency: 'IDR',
                                            maximumFractionDigits: 0,
                                        }).format(Number(project.nilai_kontrak))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Baris 2: D. Tim Proyek & E. Ringkasan Aktivitas + Zona Bangunan */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2 text-white font-bold text-sm">
                            <Users className="w-4 h-4 text-purple-400" />
                            <span>Informasi Tim Proyek</span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                            {totalAnggota} Anggota Aktif
                        </span>
                    </div>

                    <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5 flex items-center justify-between text-xs">
                        <span className="text-slate-400 flex items-center gap-1.5">
                            <UserCheck className="w-4 h-4 text-cyan-400" />
                            <span>Project Manager</span>
                        </span>
                        <strong className="text-white">
                            {resolvedPmName || 'Belum ditetapkan'}
                        </strong>
                    </div>

                    <div className="space-y-2 max-h-60 overflow-y-auto">
                        {members.map((m) => (
                            <div
                                key={m.id || m.user_id}
                                className="flex items-center justify-between gap-2 bg-[#131c2e] border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs"
                            >
                                <div className="min-w-0">
                                    <div className="font-semibold text-white truncate">
                                        {m.nama}
                                    </div>
                                    <div className="text-[11px] text-slate-400 truncate">
                                        {m.email}
                                    </div>
                                </div>
                                <span className="px-2.5 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[11px] font-medium text-cyan-300 shrink-0">
                                    {m.role_code || 'Anggota'}
                                </span>
                            </div>
                        ))}
                        {members.length === 0 && (
                            <div className="text-xs text-slate-500 py-6 text-center">
                                Belum ada daftar anggota aktif pada proyek ini.
                            </div>
                        )}
                    </div>
                </div>

                {/* E. Ringkasan Aktivitas Proyek & Zona Bangunan */}
                <div className="lg:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2 text-white font-bold text-sm">
                            <ClipboardCheck className="w-4 h-4 text-cyan-400" />
                            <span>Ringkasan Aktivitas &amp; Zona Proyek</span>
                        </div>
                        {lastUpdated && (
                            <span className="text-[11px] text-slate-400">
                                Update: {formatDateTimeId(lastUpdated)}
                            </span>
                        )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3">
                            <div className="text-slate-400 flex items-center gap-1">
                                <Layers className="w-3.5 h-3.5 text-blue-400" />
                                <span>Zona</span>
                            </div>
                            <div className="text-lg font-bold text-white mt-1 tabular-nums">
                                {totalBangunan}
                            </div>
                        </div>
                        <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3">
                            <div className="text-slate-400 flex items-center gap-1">
                                <Package className="w-3.5 h-3.5 text-cyan-400" />
                                <span>Data MOS</span>
                            </div>
                            <div className="text-lg font-bold text-cyan-300 mt-1 tabular-nums">
                                {totalMos}
                            </div>
                        </div>
                        <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3">
                            <div className="text-slate-400 flex items-center gap-1">
                                <FileCheck2 className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Laporan</span>
                            </div>
                            <div className="text-lg font-bold text-emerald-400 mt-1 tabular-nums">
                                {totalProgress}
                            </div>
                        </div>
                        <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3">
                            <div className="text-slate-400 flex items-center gap-1">
                                <ImageIcon className="w-3.5 h-3.5 text-purple-400" />
                                <span>Foto</span>
                            </div>
                            <div className="text-lg font-bold text-purple-300 mt-1 tabular-nums">
                                {totalDok}
                            </div>
                        </div>
                    </div>

                    <div className="space-y-2 max-h-48 overflow-y-auto">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Daftar Bangunan / Zona ({buildings.length})
                        </div>
                        {buildings.map((b) => {
                            const bProg = Math.min(Math.max(Number(b.persentase_progres || 0), 0), 100);
                            return (
                                <div
                                    key={b.id}
                                    className="bg-[#131c2e] border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs space-y-1.5"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="font-medium text-white">{b.nama_bangunan}</span>
                                        <span className="font-bold text-emerald-400 tabular-nums">
                                            {bProg}%
                                        </span>
                                    </div>
                                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-emerald-400 rounded-full"
                                            style={{ width: `${bProg}%` }}
                                        />
                                    </div>
                                </div>
                            );
                        })}
                        {buildings.length === 0 && (
                            <p className="text-xs text-slate-500 py-3 text-center">
                                Belum ada zona/bangunan terdaftar pada proyek ini.
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {Array.isArray(assignedProjects) && assignedProjects.length > 1 && (
                <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Proyek Penugasan Anda ({assignedProjects.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {assignedProjects.map((p) => (
                            <div
                                key={p.id || projectId}
                                className="flex items-center justify-between bg-[#131c2e] border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs"
                            >
                                <span className="font-medium text-white truncate">
                                    {p.nama_proyek || `Proyek #${projectId}`}
                                </span>
                                <span className="text-cyan-400 text-[11px] shrink-0 ml-2">
                                    {Number(p.id) === Number(projectId)
                                        ? 'Aktif'
                                        : p.status || 'Ditugaskan'}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
