import { useEffect, useState, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import {
    Building2,
    Download,
    Eye,
    RefreshCw,
    X,
    Calendar,
    TrendingUp,
    ArrowUpRight,
    ArrowDownRight,
    FileText,
    Loader2,
} from 'lucide-react';
import apiClient from '../../api/axiosClient';
import { useToast } from '../../context/toastContext';
import StableTableWrapper from '../StableTableWrapper';
import TablePagination from '../TablePagination';
import useTablePagination from '../../hooks/useTablePagination';
import { formatDateId } from '../../utils/formatters';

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
 * Komponen Rekap Progress Setiap Bangunan bersama untuk Dashboard Project Manager & QS:
 * - Rekap keseluruhan (total bangunan, progress keseluruhan proyek, tertinggi, terendah)
 * - Filter periode laporan
 * - Tabel rekap per bangunan (total progress, progress terakhir, jumlah laporan, update terakhir, status, keterangan)
 * - Modal detail histori progress per bangunan
 * - Download PDF rekap progress bangunan dari backend
 */
export default function BuildingProgressTableCard({
    project,
    projectId,
    buildings = [],
    memberships = [],
    subtitle = 'Rekap progres terverifikasi (submitted) setiap bangunan beserta histori dan unduh PDF.',
}) {
    const navigate = useNavigate();
    const location = useLocation();
    const { showSuccess, showWarning, notifyApiError } = useToast();

    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [recapData, setRecapData] = useState(null);
    const [loadingRecap, setLoadingRecap] = useState(false);
    const [downloadingPdf, setDownloadingPdf] = useState(false);
    const [selectedBuilding, setSelectedBuilding] = useState(null);

    const availableProjects = Array.isArray(memberships)
        ? memberships.filter((m) => m && m.project_id)
        : [];

    const handleSwitchProject = (nextId) => {
        if (!nextId || String(nextId) === String(projectId)) return;
        const nextPath = location.pathname.replace(/\/projects\/\d+/, `/projects/${nextId}`);
        navigate(nextPath !== location.pathname ? nextPath : `/projects/${nextId}/overview`);
    };

    const loadRecap = useCallback(
        async (signal) => {
            if (!projectId) return;
            if (dateFrom && dateTo && dateFrom > dateTo) {
                showWarning('Tanggal awal periode tidak boleh lebih besar dari tanggal akhir.');
                return;
            }
            setLoadingRecap(true);
            try {
                const params = new URLSearchParams();
                if (dateFrom) params.set('date_from', dateFrom);
                if (dateTo) params.set('date_to', dateTo);
                const query = params.toString() ? `?${params.toString()}` : '';
                const res = await apiClient.get(
                    `/api/proyek/${projectId}/progress-recap${query}`,
                    signal ? { signal } : undefined
                );
                if (signal?.aborted) return;
                setRecapData(res.data?.data || null);
            } catch (err) {
                if (signal?.aborted || err?.code === 'ERR_CANCELED') return;
                // Tetap gunakan fallback prop buildings tanpa mengganggu halaman
            } finally {
                if (!signal?.aborted) {
                    setLoadingRecap(false);
                }
            }
        },
        [projectId, dateFrom, dateTo, showWarning]
    );

    useEffect(() => {
        const controller = new AbortController();
        loadRecap(controller.signal);
        return () => controller.abort();
    }, [loadRecap, buildings]);

    const effectiveBuildings = useMemo(() => {
        if (Array.isArray(recapData?.buildings)) {
            return recapData.buildings;
        }
        return (buildings || []).map((b) => ({
            ...b,
            last_progress_increment: b.last_progress_increment ?? 0,
            last_work_description: b.last_work_description || '-',
            report_count: Number(b.report_count || 0),
            history: Array.isArray(b.history) ? b.history : [],
        }));
    }, [recapData, buildings]);

    const summary = useMemo(() => {
        if (recapData?.summary) return recapData.summary;
        const total = effectiveBuildings.length;
        const avg =
            total > 0
                ? Number(
                      (
                          effectiveBuildings.reduce(
                              (acc, b) =>
                                  acc +
                                  Math.min(100, Math.max(0, Number(b.persentase_progres || 0))),
                              0
                          ) / total
                      ).toFixed(2)
                  )
                : 0;
        const sorted = [...effectiveBuildings].sort(
            (a, b) => Number(b.persentase_progres || 0) - Number(a.persentase_progres || 0)
        );
        return {
            total_bangunan: total,
            total_laporan: effectiveBuildings.reduce(
                (acc, b) => acc + Number(b.report_count || 0),
                0
            ),
            overall_progress: avg,
            highest_building: sorted[0] || null,
            lowest_building: sorted[sorted.length - 1] || null,
            last_updated_at: null,
        };
    }, [recapData, effectiveBuildings]);

    const buildingPagination = useTablePagination(effectiveBuildings, {
        resetKey: `${projectId}-${dateFrom}-${dateTo}`,
    });

    const handleDownloadPdf = async () => {
        if (!projectId || downloadingPdf) return;
        if (dateFrom && dateTo && dateFrom > dateTo) {
            showWarning('Tanggal awal periode tidak boleh lebih besar dari tanggal akhir.');
            return;
        }
        setDownloadingPdf(true);
        try {
            const params = new URLSearchParams();
            if (dateFrom) params.set('date_from', dateFrom);
            if (dateTo) params.set('date_to', dateTo);
            const query = params.toString() ? `?${params.toString()}` : '';
            const res = await apiClient.get(
                `/api/proyek/${projectId}/progress-recap/pdf${query}`,
                { responseType: 'blob' }
            );
            const safeProj = String(project?.nama_proyek || `Proyek_${projectId}`)
                .replace(/[^a-zA-Z0-9_-]+/g, '_')
                .replace(/^_+|_+$/g, '');
            const todayStr = new Date().toISOString().slice(0, 10);
            const url = window.URL.createObjectURL(
                new Blob([res.data], { type: 'application/pdf' })
            );
            const a = document.createElement('a');
            a.href = url;
            a.download = `Rekap_Progress_Bangunan_${safeProj}_${todayStr}.pdf`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
            showSuccess('Laporan PDF Rekap Progress Bangunan berhasil diunduh.');
        } catch (err) {
            notifyApiError(err, 'Gagal mengunduh PDF rekap progress bangunan.');
        } finally {
            setDownloadingPdf(false);
        }
    };

    return (
        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
            {/* Header & Controls */}
            <div className="px-5 py-4 border-b border-slate-800 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center shrink-0">
                            <Building2 className="w-4 h-4 text-blue-400" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-sm font-bold text-white">
                                    Rekap Progress Setiap Bangunan
                                </h2>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 tabular-nums">
                                    {summary.total_bangunan} bangunan · Progress Proyek {summary.overall_progress}%
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                                {project?.nama_proyek ? `${project.nama_proyek} — ` : ''}
                                {subtitle}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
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
                        <button
                            type="button"
                            onClick={() => loadRecap()}
                            disabled={loadingRecap}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-xs text-slate-200 cursor-pointer"
                            title="Muat ulang rekap progress"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loadingRecap ? 'animate-spin' : ''}`} />
                            <span>Refresh</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleDownloadPdf}
                            disabled={downloadingPdf}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer transition"
                        >
                            {downloadingPdf ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <Download className="w-3.5 h-3.5" />
                            )}
                            <span>{downloadingPdf ? 'Menyiapkan PDF...' : 'Download PDF'}</span>
                        </button>
                    </div>
                </div>

                {/* Filter Periode */}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                    <div className="inline-flex items-center gap-1.5 text-slate-400">
                        <Calendar className="w-3.5 h-3.5 text-blue-400" />
                        <span>Periode:</span>
                    </div>
                    <input
                        type="date"
                        aria-label="Tanggal awal periode rekap"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                        className="bg-[#131c2e] border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                    <span className="text-slate-500">s/d</span>
                    <input
                        type="date"
                        aria-label="Tanggal akhir periode rekap"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                        className="bg-[#131c2e] border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                    {(dateFrom || dateTo) && (
                        <button
                            type="button"
                            onClick={() => {
                                setDateFrom('');
                                setDateTo('');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] cursor-pointer"
                        >
                            Reset Periode
                        </button>
                    )}
                </div>
            </div>

            {/* Rekap Progress Keseluruhan */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-5 py-3.5 bg-[#0b1220]/70 border-b border-slate-800">
                <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Total Bangunan</span>
                        <Building2 className="w-3.5 h-3.5 text-blue-400" />
                    </div>
                    <div className="text-lg font-bold text-white mt-0.5 tabular-nums">
                        {summary.total_bangunan}
                    </div>
                    <div className="text-[11px] text-slate-500">
                        {summary.total_laporan} laporan terverifikasi
                    </div>
                </div>

                <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Progress Keseluruhan</span>
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                    </div>
                    <div className="text-lg font-bold text-emerald-400 mt-0.5 tabular-nums">
                        {summary.overall_progress}%
                    </div>
                    <div className="text-[11px] text-slate-500">
                        Rata-rata progres bangunan proyek
                    </div>
                </div>

                <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Progress Tertinggi</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-sky-400" />
                    </div>
                    <div className="text-sm font-bold text-sky-300 mt-1 break-words">
                        {summary.highest_building
                            ? `${summary.highest_building.nama_bangunan} (${summary.highest_building.persentase_progres}%)`
                            : '-'}
                    </div>
                </div>

                <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Progress Terendah</span>
                        <ArrowDownRight className="w-3.5 h-3.5 text-amber-400" />
                    </div>
                    <div className="text-sm font-bold text-amber-300 mt-1 break-words">
                        {summary.lowest_building
                            ? `${summary.lowest_building.nama_bangunan} (${summary.lowest_building.persentase_progres}%)`
                            : '-'}
                    </div>
                </div>
            </div>

            {/* Tabel Rekap Per Bangunan */}
            <StableTableWrapper
                compact
                limit={buildingPagination.limit}
                totalItems={buildingPagination.total}
                totalPages={buildingPagination.totalPages}
            >
                <table className="simpro-table simpro-table-compact min-w-[920px] text-left text-xs text-slate-300">
                    <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                        <tr>
                            <th className="px-3 py-2.5 w-[5%]">No.</th>
                            <th className="px-3 py-2.5 w-[18%]">Nama Bangunan</th>
                            <th className="px-3 py-2.5 w-[20%]">Total Progress</th>
                            <th className="px-3 py-2.5 w-[10%] text-right">Terakhir</th>
                            <th className="px-3 py-2.5 w-[8%] text-center">Laporan</th>
                            <th className="px-3 py-2.5 w-[11%] text-center">Update</th>
                            <th className="px-3 py-2.5 w-[10%] text-center">Status</th>
                            <th className="px-3 py-2.5 w-[13%]">Keterangan Terakhir</th>
                            <th className="px-3 py-2.5 w-[5%] text-right">Detail</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                        {buildingPagination.paginatedItems.map((b, idx) => {
                            const pct = Number(
                                Math.min(100, Math.max(0, Number(b.persentase_progres || 0))).toFixed(2)
                            );
                            const status = resolveBuildingStatus(pct, b.status_progres);
                            const rowNum =
                                (buildingPagination.currentPage - 1) * buildingPagination.limit +
                                idx +
                                1;

                            return (
                                <tr key={b.id} className="hover:bg-slate-900/40 transition-colors">
                                    <td className="px-3 py-2.5 text-slate-400 tabular-nums">
                                        {rowNum}
                                    </td>
                                    <td className="px-3 py-2.5 font-semibold text-white">
                                        <div className="break-words">{b.nama_bangunan}</div>
                                    </td>
                                    <td className="px-3 py-2.5">
                                        <div className="flex items-center gap-2.5">
                                            <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full transition-all duration-300 ${getBarColorClass(pct)}`}
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                            <span className="w-12 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                                {pct}%
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap text-sky-300 font-semibold">
                                        +{Number(b.last_progress_increment || 0)}%
                                    </td>
                                    <td className="px-3 py-2.5 text-center tabular-nums text-slate-200">
                                        {Number(b.report_count || 0)}
                                    </td>
                                    <td className="px-3 py-2.5 text-center whitespace-nowrap tabular-nums text-slate-300">
                                        {b.last_report_date ? formatDateId(b.last_report_date) : '-'}
                                    </td>
                                    <td className="px-3 py-2.5 text-center">
                                        <span
                                            className={`inline-flex items-center justify-center min-w-[84px] h-6 px-2 rounded-full text-[11px] font-semibold border whitespace-nowrap ${getStatusBadgeClass(status)}`}
                                        >
                                            {status}
                                        </span>
                                    </td>
                                    <td className="px-3 py-2.5 text-slate-300">
                                        <div className="break-words text-[11px]">
                                            {b.last_work_description || '-'}
                                        </div>
                                    </td>
                                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                        <button
                                            type="button"
                                            onClick={() => setSelectedBuilding(b)}
                                            title={`Lihat histori progress ${b.nama_bangunan}`}
                                            aria-label={`Lihat histori progress ${b.nama_bangunan}`}
                                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-blue-600/25 border border-slate-700 hover:border-blue-500/40 text-slate-200 hover:text-blue-300 cursor-pointer transition-colors"
                                        >
                                            <Eye className="w-3.5 h-3.5" />
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                        {effectiveBuildings.length === 0 && (
                            <tr>
                                <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                                    Proyek ini belum memiliki data bangunan.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </StableTableWrapper>
            <TablePagination {...buildingPagination.paginationProps} />

            {/* Modal Detail Histori Per Bangunan */}
            {selectedBuilding &&
                createPortal(
                    <div
                        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                        onClick={() => setSelectedBuilding(null)}
                    >
                        <div
                            className="bg-[#0e1626] border border-slate-700 rounded-2xl w-full max-w-5xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden text-left"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0">
                                        <FileText className="w-4 h-4 text-blue-400" />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-sm font-bold text-white">
                                            Detail Histori Progress — {selectedBuilding.nama_bangunan}
                                        </h3>
                                        <p className="text-[11px] text-slate-400">
                                            Total Progress:{' '}
                                            <strong className="text-emerald-400">
                                                {selectedBuilding.persentase_progres}%
                                            </strong>{' '}
                                            · {selectedBuilding.report_count || 0} laporan
                                            terverifikasi
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSelectedBuilding(null)}
                                    aria-label="Tutup modal detail histori bangunan"
                                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="p-5 overflow-y-auto flex-1">
                                <div className="overflow-x-auto border border-slate-800 rounded-xl">
                                    <table className="simpro-table simpro-table-compact min-w-[780px] text-left text-xs text-slate-300">
                                        <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                            <tr>
                                                <th className="px-3 py-2.5 w-[5%]">No.</th>
                                                <th className="px-3 py-2.5 w-[12%]">Tanggal</th>
                                                <th className="px-3 py-2.5 w-[15%]">Nama Bangunan</th>
                                                <th className="px-3 py-2.5 w-[25%]">Keterangan Pekerjaan</th>
                                                <th className="px-3 py-2.5 w-[9%] text-right">Progress</th>
                                                <th className="px-3 py-2.5 w-[16%]">Kendala / Catatan</th>
                                                <th className="px-3 py-2.5 w-[8%] text-center">Cuaca</th>
                                                <th className="px-3 py-2.5 w-[10%]">Petugas</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-800/80">
                                            {(selectedBuilding.history || []).map((log, i) => (
                                                <tr key={log.id || i} className="hover:bg-slate-900/40">
                                                    <td className="px-3 py-2.5 text-slate-400 tabular-nums">
                                                        {i + 1}
                                                    </td>
                                                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-slate-200">
                                                        {formatDateId(log.tanggal_laporan)}
                                                    </td>
                                                    <td className="px-3 py-2.5 font-medium text-white">
                                                        <div className="break-words">
                                                            {log.nama_bangunan}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-slate-200">
                                                        <div className="break-words">
                                                            {log.uraian_pekerjaan || '-'}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                                        +{log.bobot_realisasi}%
                                                    </td>
                                                    <td className="px-3 py-2.5 text-slate-300">
                                                        <div className="break-words">
                                                            {log.catatan || '-'}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-center text-slate-300">
                                                        {log.cuaca || '-'}
                                                    </td>
                                                    <td className="px-3 py-2.5 text-slate-200">
                                                        <div className="break-words">
                                                            {log.petugas || '-'}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                            {(!selectedBuilding.history ||
                                                selectedBuilding.history.length === 0) && (
                                                <tr>
                                                    <td
                                                        colSpan={8}
                                                        className="px-4 py-8 text-center text-slate-500"
                                                    >
                                                        Belum ada histori laporan progress untuk
                                                        bangunan ini pada periode yang dipilih.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
}
