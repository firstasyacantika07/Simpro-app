import { useEffect, useState, useMemo, useCallback } from 'react';
import {
    Building2,
    Image as ImageIcon,
    Activity,
    Package,
    TrendingUp,
    Eye,
    X,
    RefreshCw,
    Search,
} from 'lucide-react';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
} from 'recharts';
import apiClient from '../../api/axiosClient';
import { useProjectWorkspace } from '../../context/ProjectWorkspaceContext';
import PermissionGuard from '../../components/workspace/PermissionGuard';
import ProjectInfoSummaryGrid from '../../components/workspace/ProjectInfoSummaryGrid';
import TablePagination from '../../components/TablePagination';
import StableTableWrapper from '../../components/StableTableWrapper';
import useTablePagination from '../../hooks/useTablePagination';
import {
    ProtectedReportImage,
    ReportImageLightbox,
} from '../../components/ReportImageGallery';
import { useToast } from '../../context/toastContext';

export default function StaffProyekPages({ section = 'overview' }) {
    const { projectId, project, buildings, members, activitySummary, hasPermission } =
        useProjectWorkspace();
    const { notifyApiError } = useToast();

    const [progressList, setProgressList] = useState([]);
    const [mosList, setMosList] = useState([]);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    // Filter dokumentasi & MOS read-only
    const [docBuildingFilter, setDocBuildingFilter] = useState('ALL');
    const [docPage, setDocPage] = useState(1);
    const [previewDoc, setPreviewDoc] = useState(null);
    const [lightboxImage, setLightboxImage] = useState(null);
    const [mosSearch, setMosSearch] = useState('');

    const loadStaffData = useCallback(
        async (signal) => {
            if (!projectId) return;
            setLoading(true);
            setErrorMsg('');
            const reqConfig = signal ? { signal } : undefined;
            try {
                const requests = [
                    apiClient
                        .get(`/api/proyek/${projectId}/progress-harian`, reqConfig)
                        .catch((err) => {
                            if (err?.code === 'ERR_CANCELED') throw err;
                            return { data: [] };
                        }),
                ];

                if (hasPermission('mos.view')) {
                    requests.push(
                        apiClient
                            .get(`/api/fitur/mos?proyek_id=${projectId}`, reqConfig)
                            .catch((err) => {
                                if (err?.code === 'ERR_CANCELED') throw err;
                                return { data: [] };
                            })
                    );
                } else {
                    requests.push(Promise.resolve({ data: [] }));
                }

                const [progRes, mosRes] = await Promise.all(requests);
                if (signal?.aborted) return;
                setProgressList(Array.isArray(progRes.data) ? progRes.data : progRes.data?.data || []);
                setMosList(Array.isArray(mosRes.data) ? mosRes.data : mosRes.data?.data || []);
            } catch (err) {
                if (signal?.aborted || err?.code === 'ERR_CANCELED') return;
                const errMsg = err?.response?.data?.message || 'Gagal memuat data proyek.';
                setErrorMsg(errMsg);
                notifyApiError(err, errMsg, { replaceKey: 'staff-data-load' });
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [projectId, hasPermission, notifyApiError]
    );

    useEffect(() => {
        const controller = new AbortController();
        loadStaffData(controller.signal);
        return () => controller.abort();
    }, [loadStaffData]);

    const documentationItems = useMemo(() => {
        return progressList
            .filter(
                (item) =>
                    (Array.isArray(item.images) && item.images.length > 0) ||
                    Boolean(item.dokumentasi)
            )
            .filter((item) =>
                docBuildingFilter === 'ALL'
                    ? true
                    : String(item.bangunan_id) === String(docBuildingFilter)
            );
    }, [progressList, docBuildingFilter]);

    const DOC_PAGE_SIZE = 9;
    const totalDocPages = Math.max(1, Math.ceil(documentationItems.length / DOC_PAGE_SIZE));
    const safeDocPage = Math.min(docPage, totalDocPages);
    const paginatedDocItems = useMemo(() => {
        const start = (safeDocPage - 1) * DOC_PAGE_SIZE;
        return documentationItems.slice(start, start + DOC_PAGE_SIZE);
    }, [documentationItems, safeDocPage]);

    useEffect(() => {
        setDocPage(1);
    }, [docBuildingFilter, projectId]);

    const mosSummary = useMemo(() => {
        const map = new Map();
        mosList.forEach((row) => {
            const key = `${row.kode_material || ''}|${row.nama_material}|${row.satuan || 'Unit'}`;
            const masuk = Number(row.jumlah_masuk ?? row.jumlah ?? 0);
            const terpakai = Number(row.jumlah_terpakai ?? 0);
            const curr = map.get(key) || {
                key,
                kode_material: row.kode_material || '-',
                nama_material: row.nama_material,
                satuan: row.satuan || 'Unit',
                total_masuk: 0,
                total_terpakai: 0,
                sisa: 0,
            };
            curr.total_masuk += masuk;
            curr.total_terpakai += terpakai;
            curr.sisa = Math.max(curr.total_masuk - curr.total_terpakai, 0);
            map.set(key, curr);
        });
        return Array.from(map.values());
    }, [mosList]);

    const filteredMos = useMemo(() => {
        const q = mosSearch.trim().toLowerCase();
        if (!q) return mosSummary;
        return mosSummary.filter(
            (m) =>
                String(m.nama_material || '').toLowerCase().includes(q) ||
                String(m.kode_material || '').toLowerCase().includes(q)
        );
    }, [mosSummary, mosSearch]);

    const staffMosPagination = useTablePagination(filteredMos, {
        resetKey: `${projectId}-${mosSearch}`,
    });

    const analytics = useMemo(() => {
        const byDate = new Map();
        [...progressList]
            .sort((a, b) =>
                String(a.tanggal_laporan || '').localeCompare(String(b.tanggal_laporan || ''))
            )
            .forEach((p) => {
                const tgl = String(p.tanggal_laporan || '').slice(0, 10);
                if (!tgl) return;
                const curr = byDate.get(tgl) || { tanggal: tgl, total: 0, count: 0 };
                curr.total += Number(p.bobot_realisasi || 0);
                curr.count += 1;
                byDate.set(tgl, curr);
            });

        return {
            buildingChart: buildings.map((b) => ({
                bangunan: b.nama_bangunan,
                progres: Number(b.persentase_progres || 0),
            })),
            trendChart: Array.from(byDate.values()).map((d) => ({
                tanggal: d.tanggal,
                progres: Number((d.total / d.count).toFixed(2)),
            })),
        };
    }, [buildings, progressList]);

    return (
        <div className="space-y-6">
            {errorMsg && (
                <div className="px-4 py-3 rounded-xl text-xs bg-rose-500/10 border border-rose-500/30 text-rose-300">
                    {errorMsg}
                </div>
            )}

            {/* DASHBOARD OVERVIEW & READ-ONLY ANALYTICS */}
            {section === 'overview' && (
                <div className="space-y-6">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Progres Keseluruhan</span>
                                <TrendingUp className="w-4 h-4 text-emerald-400" />
                            </div>
                            <div className="text-2xl font-bold text-emerald-400 mt-1 tabular-nums">
                                {Number(project?.persentase_progres || 0)}%
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Status: {project?.status || 'Berjalan'}
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Bangunan / Zona</span>
                                <Building2 className="w-4 h-4 text-blue-400" />
                            </div>
                            <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                                {buildings.length}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Area pemantauan aktif
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Dokumentasi Foto</span>
                                <ImageIcon className="w-4 h-4 text-purple-400" />
                            </div>
                            <div className="text-2xl font-bold text-purple-300 mt-1 tabular-nums">
                                {documentationItems.length}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Lampiran laporan lapangan
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Aktivitas Tercatat</span>
                                <Activity className="w-4 h-4 text-cyan-400" />
                            </div>
                            <div className="text-2xl font-bold text-cyan-300 mt-1 tabular-nums">
                                {progressList.length}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Pembaruan progress harian
                            </div>
                        </div>
                    </div>

                    {/* Read-only Analytics */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                        <div className="xl:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                            <h2 className="text-sm font-bold text-white mb-1">
                                Capaian Progres per Bangunan (Read-Only)
                            </h2>
                            <p className="text-xs text-slate-400 mb-4">
                                Realisasi fisik terkini pada setiap bangunan/zona proyek.
                            </p>
                            {analytics.buildingChart.length === 0 ? (
                                <div className="h-60 flex items-center justify-center text-xs text-slate-500">
                                    Belum ada data bangunan.
                                </div>
                            ) : (
                                <div className="h-60 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={analytics.buildingChart}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                                            <XAxis dataKey="bangunan" stroke="#94a3b8" fontSize={11} />
                                            <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                                            <Tooltip
                                                contentStyle={{
                                                    backgroundColor: '#0b1220',
                                                    borderColor: '#334155',
                                                    borderRadius: '12px',
                                                    fontSize: '12px',
                                                }}
                                            />
                                            <Bar
                                                dataKey="progres"
                                                name="Progres (%)"
                                                fill="#10b981"
                                                radius={[6, 6, 0, 0]}
                                            />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>

                        <div className="xl:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                            <h2 className="text-sm font-bold text-white mb-1">
                                Tren Progres Harian (Read-Only)
                            </h2>
                            <p className="text-xs text-slate-400 mb-4">
                                Grafik perkembangan rata-rata bobot harian proyek.
                            </p>
                            {analytics.trendChart.length === 0 ? (
                                <div className="h-60 flex items-center justify-center text-xs text-slate-500">
                                    Belum ada riwayat tren harian.
                                </div>
                            ) : (
                                <div className="h-60 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={analytics.trendChart}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                                            <XAxis dataKey="tanggal" stroke="#94a3b8" fontSize={11} />
                                            <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                                            <Tooltip
                                                contentStyle={{
                                                    backgroundColor: '#0b1220',
                                                    borderColor: '#334155',
                                                    borderRadius: '12px',
                                                    fontSize: '12px',
                                                }}
                                            />
                                            <Legend wrapperStyle={{ fontSize: '12px' }} />
                                            <Area
                                                type="monotone"
                                                dataKey="progres"
                                                name="Progres (%)"
                                                stroke="#3b82f6"
                                                fill="#3b82f6"
                                                fillOpacity={0.25}
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* PROJECT INFORMATION & BUILDING INFORMATION */}
            {section === 'project-info' && (
                <ProjectInfoSummaryGrid
                    project={project}
                    projectId={projectId}
                    buildings={buildings}
                    members={members}
                    activitySummary={activitySummary}
                />
            )}

            {/* PROJECT DOCUMENTATION */}
            {section === 'documentation' && (
                <div className="space-y-4">
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-white">
                            <ImageIcon className="w-4 h-4 text-purple-400" />
                            <span>
                                Project Documentation ({documentationItems.length} lampiran)
                            </span>
                        </div>
                        <select
                            value={docBuildingFilter}
                            onChange={(e) => setDocBuildingFilter(e.target.value)}
                            className="bg-[#131c2e] border border-slate-700 rounded-xl px-3.5 py-1.5 text-xs text-white"
                        >
                            <option value="ALL">Semua Bangunan / Zona</option>
                            {buildings.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.nama_bangunan}
                                </option>
                            ))}
                        </select>
                    </div>

                    {documentationItems.length === 0 ? (
                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-10 text-center text-xs text-slate-500">
                            Belum ada dokumentasi foto/lampiran pada proyek ini.
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {paginatedDocItems.map((doc) => {
                                    const webpImages = Array.isArray(doc.images) ? doc.images : [];
                                    const firstWebp = webpImages[0] || null;
                                    const isLegacyImage = String(doc.dokumentasi || '').startsWith(
                                        'data:image'
                                    );
                                    return (
                                        <div
                                            key={doc.id}
                                            className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between"
                                        >
                                            <div
                                                onClick={() => setPreviewDoc(doc)}
                                                className="relative bg-[#070c16] h-44 flex items-center justify-center overflow-hidden cursor-pointer"
                                            >
                                                {firstWebp ? (
                                                    <ProtectedReportImage
                                                        srcUrl={firstWebp.thumb_url}
                                                        alt={doc.uraian_pekerjaan || 'Dokumentasi'}
                                                        className="w-full h-full object-cover"
                                                    />
                                                ) : isLegacyImage ? (
                                                    <ProtectedReportImage
                                                        legacyDataUrl={doc.dokumentasi}
                                                        alt={doc.uraian_pekerjaan || 'Dokumentasi'}
                                                        className="w-full h-full object-cover"
                                                    />
                                                ) : (
                                                    <div className="text-xs text-slate-400 px-4 text-center">
                                                        Lampiran Dokumen Lapangan
                                                    </div>
                                                )}
                                                {webpImages.length > 1 && (
                                                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/75 border border-slate-700 text-[10px] font-semibold text-white">
                                                        {webpImages.length} foto
                                                    </span>
                                                )}
                                            </div>
                                            <div className="p-4 space-y-2">
                                                <div className="flex items-center justify-between text-[11px] text-slate-400">
                                                    <span>
                                                        {String(doc.tanggal_laporan || '').slice(
                                                            0,
                                                            10
                                                        )}
                                                    </span>
                                                    <span className="text-blue-400 font-semibold">
                                                        {doc.nama_bangunan || 'Umum'}
                                                    </span>
                                                </div>
                                                <div className="text-xs font-semibold text-white line-clamp-2">
                                                    {doc.uraian_pekerjaan || 'Dokumentasi Proyek'}
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setPreviewDoc(doc)}
                                                    className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 cursor-pointer pt-1"
                                                >
                                                    <Eye className="w-3.5 h-3.5" />
                                                    <span>Lihat Detail</span>
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {totalDocPages > 1 && (
                                <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                                    <span>
                                        Halaman {safeDocPage} dari {totalDocPages} (
                                        {documentationItems.length} laporan)
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={safeDocPage <= 1}
                                            onClick={() =>
                                                setDocPage((p) => Math.max(1, p - 1))
                                            }
                                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                                        >
                                            Sebelumnya
                                        </button>
                                        <button
                                            type="button"
                                            disabled={safeDocPage >= totalDocPages}
                                            onClick={() =>
                                                setDocPage((p) => Math.min(totalDocPages, p + 1))
                                            }
                                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                                        >
                                            Berikutnya
                                        </button>
                                    </div>
                                </div>
                            )}
                        </>
                    )}

                    {previewDoc && (
                        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
                            <div className="bg-[#0e1626] border border-slate-700 rounded-2xl p-5 max-w-3xl w-full max-h-[90vh] overflow-y-auto space-y-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-sm font-bold text-white">
                                        {previewDoc.uraian_pekerjaan || 'Detail Dokumentasi'}
                                    </h3>
                                    <button
                                        type="button"
                                        onClick={() => setPreviewDoc(null)}
                                        className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                                {Array.isArray(previewDoc.images) &&
                                    previewDoc.images.length > 0 && (
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                            {previewDoc.images.map((img) => (
                                                <div
                                                    key={img.id}
                                                    onClick={() => setLightboxImage(img)}
                                                    className="relative h-36 rounded-xl overflow-hidden border border-slate-800 bg-[#070c16] cursor-pointer"
                                                >
                                                    <ProtectedReportImage
                                                        srcUrl={img.thumb_url}
                                                        alt={img.original_name || 'Dokumentasi'}
                                                        className="w-full h-full object-cover"
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                {String(previewDoc.dokumentasi || '').startsWith('data:image') && (
                                    <div
                                        onClick={() =>
                                            setLightboxImage({
                                                legacyDataUrl: previewDoc.dokumentasi,
                                                original_name:
                                                    previewDoc.uraian_pekerjaan ||
                                                    'Dokumentasi Legacy',
                                            })
                                        }
                                        className="cursor-pointer rounded-xl overflow-hidden bg-[#070c16]"
                                    >
                                        <img
                                            src={previewDoc.dokumentasi}
                                            alt="Preview dokumentasi"
                                            loading="lazy"
                                            className="w-full max-h-96 object-contain"
                                        />
                                    </div>
                                )}
                                <div className="text-xs text-slate-400 flex flex-wrap gap-4">
                                    <span>
                                        Tanggal:{' '}
                                        {String(previewDoc.tanggal_laporan || '').slice(0, 10)}
                                    </span>
                                    <span>Bangunan: {previewDoc.nama_bangunan || '-'}</span>
                                    <span>
                                        Bobot: {Number(previewDoc.bobot_realisasi || 0)}%
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}

                    <ReportImageLightbox
                        image={lightboxImage}
                        onClose={() => setLightboxImage(null)}
                    />
                </div>
            )}

            {/* PROJECT ACTIVITIES */}
            {section === 'activities' && (
                <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2">
                            <Activity className="w-4 h-4 text-cyan-400" />
                            <h2 className="text-sm font-bold text-white">
                                Project Activities — Linimasa Pembaruan Lapangan ({progressList.length})
                            </h2>
                        </div>
                        <button
                            type="button"
                            onClick={() => loadStaffData()}
                            disabled={loading}
                            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white disabled:opacity-60 cursor-pointer"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                            <span>Refresh</span>
                        </button>
                    </div>

                    <div className="space-y-3">
                        {progressList.map((act) => (
                            <div
                                key={act.id}
                                className="bg-[#131c2e] border border-slate-800 rounded-xl p-4 flex flex-wrap items-start justify-between gap-3"
                            >
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                        <span className="font-bold text-white">
                                            {act.nama_bangunan || 'Proyek Umum'}
                                        </span>
                                        <span className="text-slate-500">·</span>
                                        <span className="text-slate-400">
                                            {String(act.tanggal_laporan || '').slice(0, 10)}
                                        </span>
                                        {act.cuaca && (
                                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-slate-300">
                                                {act.cuaca}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-200">{act.uraian_pekerjaan}</p>
                                    {act.catatan && (
                                        <p className="text-[11px] text-amber-300/90">
                                            Catatan: {act.catatan}
                                        </p>
                                    )}
                                    <div className="text-[11px] text-slate-500">
                                        Dilaporkan oleh: {act.dibuat_oleh || act.pelaksana || 'Tim Lapangan'}
                                    </div>
                                </div>

                                <span className="px-3 py-1 rounded-xl text-xs font-bold bg-emerald-500/15 text-emerald-400 tabular-nums">
                                    {Number(act.bobot_realisasi || 0)}%
                                </span>
                            </div>
                        ))}
                        {progressList.length === 0 && (
                            <p className="text-xs text-slate-500 text-center py-6">
                                Belum ada aktivitas progress tercatat pada proyek ini.
                            </p>
                        )}
                    </div>
                </div>
            )}

            {/* DATA MOS READ-ONLY */}
            {section === 'mos-readonly' && (
                <PermissionGuard permission="mos.view">
                    <div className="space-y-4">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-xs font-bold text-white">
                                <Package className="w-4 h-4 text-emerald-400" />
                                <span>Data MOS Read-Only ({filteredMos.length} material)</span>
                            </div>
                            <div className="relative min-w-[220px]">
                                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={mosSearch}
                                    onChange={(e) => setMosSearch(e.target.value)}
                                    placeholder="Cari material..."
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white"
                                />
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                            <StableTableWrapper
                                limit={staffMosPagination.limit}
                                totalItems={staffMosPagination.total}
                                totalPages={staffMosPagination.totalPages}
                            >
                            <table className="simpro-table min-w-[780px] text-left text-xs text-slate-300">
                                <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                    <tr>
                                        <th className="px-4 py-3 w-[14%]">Kode</th>
                                        <th className="px-4 py-3 w-[34%]">Nama Material</th>
                                        <th className="px-4 py-3 w-[14%] text-right">Masuk</th>
                                        <th className="px-4 py-3 w-[14%] text-right">Terpakai</th>
                                        <th className="px-4 py-3 w-[14%] text-right">Sisa Stok</th>
                                        <th className="px-4 py-3 w-[10%] text-center">Satuan</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {staffMosPagination.paginatedItems.map((m) => (
                                        <tr key={m.key} className="hover:bg-slate-900/40 transition-colors">
                                            <td className="px-4 py-3 font-mono text-[11px] text-cyan-300/90">
                                                <div className="break-words">
                                                    {m.kode_material || '-'}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 font-semibold text-white">
                                                <div className="break-words">
                                                    {m.nama_material || '-'}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-right font-semibold text-sky-300 tabular-nums whitespace-nowrap">
                                                {Number(m.total_masuk || 0).toLocaleString('id-ID', {
                                                    maximumFractionDigits: 2,
                                                })}
                                            </td>
                                            <td className="px-4 py-3 text-right text-amber-300 tabular-nums whitespace-nowrap">
                                                {Number(m.total_terpakai || 0).toLocaleString('id-ID', {
                                                    maximumFractionDigits: 2,
                                                })}
                                            </td>
                                            <td className="px-4 py-3 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                                {Number(m.sisa || 0).toLocaleString('id-ID', {
                                                    maximumFractionDigits: 2,
                                                })}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700/80 text-[11px] font-medium text-slate-200 whitespace-nowrap">
                                                    {m.satuan || 'Unit'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                    {filteredMos.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                                                Belum ada data MOS pada proyek ini.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                            </StableTableWrapper>
                            <TablePagination {...staffMosPagination.paginationProps} />
                        </div>
                    </div>
                </PermissionGuard>
            )}
        </div>
    );
}