import { useEffect, useState, useMemo, useCallback } from 'react';
import {
    ClipboardCheck,
    History,
    Plus,
    Trash2,
    Save,
    Send,
    Eye,
    Edit3,
    FileText,
    TrendingUp,
    CheckCircle2,
    Clock,
    X,
    RefreshCw,
    Building2,
    MapPin,
    Layers,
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

function createRepeaterRow(buildings = []) {
    const firstBuilding = buildings[0] || null;
    return {
        uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        bangunan_id: firstBuilding ? String(firstBuilding.id) : '',
        nama_bangunan: firstBuilding ? firstBuilding.nama_bangunan : '',
        uraian_pekerjaan: '',
        bobot_realisasi: '',
        catatan: '',
    };
}

export default function QsWorkspacePages({
    section = 'overview',
    onEditReport = null,
}) {
    const {
        projectId,
        project,
        buildings,
        currentUser,
        refreshWorkspace,
    } = useProjectWorkspace();

    const [reports, setReports] = useState([]);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    // Form header & multi-building repeater
    const [tanggalLaporan, setTanggalLaporan] = useState(
        new Date().toISOString().slice(0, 10)
    );
    const [cuaca, setCuaca] = useState('Cerah');
    const [dokumentasi, setDokumentasi] = useState('');
    const [editingReportId, setEditingReportId] = useState(null);
    const [revisionNote, setRevisionNote] = useState('');
    const [rows, setRows] = useState(() => [createRepeaterRow([])]);

    // Filter riwayat & modal detail + revisi
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [detailReport, setDetailReport] = useState(null);
    const [revisions, setRevisions] = useState([]);
    const [loadingRevisions, setLoadingRevisions] = useState(false);

    useEffect(() => {
        if (!editingReportId && buildings.length > 0 && rows.length === 1 && !rows[0].bangunan_id) {
            setRows([createRepeaterRow(buildings)]);
        }
    }, [buildings, editingReportId, rows]);

    const loadReports = useCallback(async () => {
        if (!projectId) return;
        setLoading(true);
        try {
            const res = await apiClient.get(`/api/progress?proyek_id=${projectId}`);
            const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
            setReports(list);
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal memuat laporan progress.',
            });
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        loadReports();
    }, [loadReports]);

    // Kalkulasi Progress pada Multi-Building Repeater
    const progressCalc = useMemo(() => {
        const validBobots = rows
            .filter(
                (r) =>
                    r.bobot_realisasi !== '' &&
                    r.bobot_realisasi !== null &&
                    r.bobot_realisasi !== undefined &&
                    String(r.bobot_realisasi).trim() !== ''
            )
            .map((r) => Number(r.bobot_realisasi))
            .filter((n) => !Number.isNaN(n) && Number.isFinite(n));

        const avgBatchBobot =
            rows.length > 0
                ? Number(
                      (
                          rows.reduce(
                              (sum, r) =>
                                  sum + Math.min(Math.max(Number(r.bobot_realisasi) || 0, 0), 100),
                              0
                          ) / rows.length
                      ).toFixed(2)
                  )
                : 0;

        // Estimasi rata-rata baru seluruh bangunan proyek jika baris ini disubmit
        const buildingMap = new Map();
        buildings.forEach((b) => {
            buildingMap.set(String(b.id), Number(b.persentase_progres || 0));
        });
        rows.forEach((r) => {
            if (r.bangunan_id && String(r.bobot_realisasi ?? '').trim() !== '') {
                buildingMap.set(
                    String(r.bangunan_id),
                    Math.min(Math.max(Number(r.bobot_realisasi) || 0, 0), 100)
                );
            }
        });

        const vals = Array.from(buildingMap.values());
        const projectedProjectProgress =
            vals.length > 0
                ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2))
                : avgBatchBobot;

        return {
            itemCount: rows.length,
            avgBatchBobot,
            projectedProjectProgress,
            validBobotsCount: validBobots.length,
        };
    }, [rows, buildings]);

    const stats = useMemo(() => {
        const submitted = reports.filter((r) => (r.status || 'submitted') === 'submitted');
        const drafts = reports.filter((r) => r.status === 'draft');
        const avgBobot =
            submitted.length > 0
                ? Number(
                      (
                          submitted.reduce((s, r) => s + Number(r.bobot_realisasi || 0), 0) /
                          submitted.length
                      ).toFixed(2)
                  )
                : 0;

        const byDate = new Map();
        [...submitted]
            .sort((a, b) =>
                String(a.tanggal_laporan || '').localeCompare(String(b.tanggal_laporan || ''))
            )
            .forEach((item) => {
                const tgl = String(item.tanggal_laporan || '').slice(0, 10);
                if (!tgl) return;
                const curr = byDate.get(tgl) || { tanggal: tgl, total: 0, count: 0 };
                curr.total += Number(item.bobot_realisasi || 0);
                curr.count += 1;
                byDate.set(tgl, curr);
            });

        const trendData = Array.from(byDate.values()).map((d) => ({
            tanggal: d.tanggal,
            bobot: Number((d.total / d.count).toFixed(2)),
        }));

        const buildingChartData = buildings.map((b) => ({
            bangunan: b.nama_bangunan,
            progres: Number(b.persentase_progres || 0),
        }));

        return {
            totalReports: reports.length,
            submittedCount: submitted.length,
            draftCount: drafts.length,
            avgBobot,
            trendData,
            buildingChartData,
        };
    }, [reports, buildings]);

    const filteredReports = useMemo(() => {
        if (statusFilter === 'ALL') return reports;
        return reports.filter((r) => (r.status || 'submitted') === statusFilter);
    }, [reports, statusFilter]);

    const addRepeaterRow = () => {
        setRows((prev) => [...prev, createRepeaterRow(buildings)]);
    };

    const removeRepeaterRow = (uid) => {
        if (rows.length <= 1) return;
        setRows((prev) => prev.filter((r) => r.uid !== uid));
    };

    const updateRepeaterRow = (uid, field, value) => {
        setRows((prev) =>
            prev.map((r) => {
                if (r.uid !== uid) return r;
                if (field === 'bangunan_id') {
                    const found = buildings.find((b) => String(b.id) === String(value));
                    return {
                        ...r,
                        bangunan_id: value,
                        nama_bangunan: found ? found.nama_bangunan : '',
                    };
                }
                return { ...r, [field]: value };
            })
        );
    };

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            setDokumentasi(String(reader.result || ''));
        };
        reader.readAsDataURL(file);
    };

    const resetForm = () => {
        setEditingReportId(null);
        setRevisionNote('');
        setTanggalLaporan(new Date().toISOString().slice(0, 10));
        setCuaca('Cerah');
        setDokumentasi('');
        setRows([createRepeaterRow(buildings)]);
    };

    const handleSaveProgress = async (targetStatus) => {
        const invalidRow = rows.find((r) => !String(r.uraian_pekerjaan || '').trim());
        if (invalidRow) {
            setFeedback({
                type: 'error',
                text: 'Setiap baris bangunan pada form wajib memiliki uraian pekerjaan.',
            });
            return;
        }

        setSubmitting(true);
        setFeedback({ type: '', text: '' });

        try {
            if (editingReportId) {
                const first = rows[0];
                await apiClient.put(`/api/progress/${editingReportId}`, {
                    proyek_id: Number(projectId),
                    bangunan_id: first.bangunan_id ? Number(first.bangunan_id) : null,
                    nama_bangunan: first.nama_bangunan || null,
                    pelaksana: currentUser?.nama || null,
                    uraian_pekerjaan: first.uraian_pekerjaan.trim(),
                    tanggal_laporan: tanggalLaporan,
                    bobot_realisasi: Math.min(Math.max(Number(first.bobot_realisasi) || 0, 0), 100),
                    catatan: first.catatan?.trim() || null,
                    cuaca,
                    ...(dokumentasi ? { dokumentasi } : {}),
                    status: targetStatus,
                    revision_note:
                        revisionNote.trim() ||
                        (targetStatus === 'submitted'
                            ? 'Submit revisi laporan progress'
                            : 'Simpan pembaruan draft'),
                });
                setFeedback({
                    type: 'success',
                    text:
                        targetStatus === 'draft'
                            ? 'Draft laporan progress berhasil diperbarui.'
                            : 'Laporan progress berhasil disubmit dan dicatat ke histori revisi.',
                });
            } else {
                for (const r of rows) {
                    await apiClient.post('/api/progress', {
                        proyek_id: Number(projectId),
                        bangunan_id: r.bangunan_id ? Number(r.bangunan_id) : null,
                        nama_bangunan: r.nama_bangunan || null,
                        pelaksana: currentUser?.nama || null,
                        uraian_pekerjaan: r.uraian_pekerjaan.trim(),
                        tanggal_laporan: tanggalLaporan,
                        bobot_realisasi: Math.min(Math.max(Number(r.bobot_realisasi) || 0, 0), 100),
                        catatan: r.catatan?.trim() || null,
                        cuaca,
                        dokumentasi: dokumentasi || null,
                        status: targetStatus,
                    });
                }
                setFeedback({
                    type: 'success',
                    text:
                        targetStatus === 'draft'
                            ? `${rows.length} baris laporan disimpan sebagai Draft.`
                            : `${rows.length} baris laporan progress harian berhasil disubmit.`,
                });
            }

            resetForm();
            await loadReports();
            if (targetStatus === 'submitted') {
                await refreshWorkspace();
            }
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal menyimpan laporan progress.',
            });
        } finally {
            setSubmitting(false);
        }
    };

    const startEditReport = (report) => {
        if (typeof onEditReport === 'function') {
            onEditReport(report);
            return;
        }
        setEditingReportId(report.id);
        setTanggalLaporan(
            report.tanggal_laporan
                ? String(report.tanggal_laporan).slice(0, 10)
                : new Date().toISOString().slice(0, 10)
        );
        setCuaca(report.cuaca || 'Cerah');
        setDokumentasi(report.dokumentasi || '');
        setRevisionNote('');
        setRows([
            {
                uid: `edit-${report.id}`,
                bangunan_id: report.bangunan_id ? String(report.bangunan_id) : '',
                nama_bangunan: report.nama_bangunan || '',
                uraian_pekerjaan: report.uraian_pekerjaan || '',
                bobot_realisasi: String(report.bobot_realisasi ?? ''),
                catatan: report.catatan || '',
            },
        ]);
    };

    const openReportDetail = async (report) => {
        setDetailReport(report);
        setRevisions([]);
        setLoadingRevisions(true);
        try {
            const res = await apiClient.get(`/api/progress/${report.id}/revisions`);
            setRevisions(res.data?.data || []);
        } catch {
            setRevisions([]);
        } finally {
            setLoadingRevisions(false);
        }
    };

    return (
        <div className="space-y-6">
            {feedback.text && (
                <div
                    className={`px-4 py-3 rounded-xl text-xs border ${
                        feedback.type === 'error'
                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    }`}
                >
                    {feedback.text}
                </div>
            )}

            {/* INFORMASI PROYEK */}
            {section === 'project-info' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4">
                        <div className="flex items-center gap-2 text-white font-bold text-sm">
                            <Building2 className="w-4 h-4 text-blue-400" />
                            <span>Informasi Proyek</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                <span className="text-slate-400 block">Nama Proyek</span>
                                <strong className="text-sm text-white mt-1 block">
                                    {project?.nama_proyek || `Proyek #${projectId}`}
                                </strong>
                            </div>
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                <span className="text-slate-400 block">Status</span>
                                <strong className="text-sm text-emerald-400 mt-1 block">
                                    {project?.status || 'Berjalan'}
                                </strong>
                            </div>
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5 sm:col-span-2">
                                <span className="text-slate-400 flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Lokasi</span>
                                </span>
                                <div className="text-slate-200 mt-1">{project?.lokasi || '-'}</div>
                            </div>
                            {project?.nomor_kontrak && (
                                <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5 sm:col-span-2">
                                    <span className="text-slate-400 block">Nomor Kontrak</span>
                                    <div className="text-slate-200 mt-1">{project.nomor_kontrak}</div>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="lg:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-white font-bold text-sm">
                                <Layers className="w-4 h-4 text-emerald-400" />
                                <span>Daftar Bangunan / Zona ({buildings.length})</span>
                            </div>
                        </div>
                        <div className="space-y-2 max-h-72 overflow-y-auto">
                            {buildings.map((b) => (
                                <div
                                    key={b.id}
                                    className="flex items-center justify-between bg-[#131c2e] border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs"
                                >
                                    <span className="font-medium text-white">
                                        {b.nama_bangunan}
                                    </span>
                                    <span className="font-bold text-emerald-400 tabular-nums">
                                        {Number(b.persentase_progres || 0)}%
                                    </span>
                                </div>
                            ))}
                            {buildings.length === 0 && (
                                <div className="text-xs text-slate-500 py-6 text-center">
                                    Belum ada data bangunan pada proyek ini.
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* DASHBOARD OVERVIEW & PROGRESS ANALYTICS */}
            {section === 'overview' && (
                <div className="space-y-6">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Total Laporan QS</span>
                                <FileText className="w-4 h-4 text-blue-400" />
                            </div>
                            <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                                {stats.totalReports}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Pada {project?.nama_proyek || 'proyek ini'}
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Submitted</span>
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            </div>
                            <div className="text-2xl font-bold text-emerald-400 mt-1 tabular-nums">
                                {stats.submittedCount}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Tersinkron ke progres proyek
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Draft Tersimpan</span>
                                <Clock className="w-4 h-4 text-amber-400" />
                            </div>
                            <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">
                                {stats.draftCount}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Siap dilengkapi &amp; disubmit
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Rata-Rata Bobot</span>
                                <TrendingUp className="w-4 h-4 text-cyan-400" />
                            </div>
                            <div className="text-2xl font-bold text-cyan-300 mt-1 tabular-nums">
                                {stats.avgBobot}%
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Dari laporan submitted
                            </div>
                        </div>
                    </div>

                    {/* Progress Analytics */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                        <div className="xl:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                            <h2 className="text-sm font-bold text-white mb-1">
                                Progress Analytics — Capaian per Bangunan (%)
                            </h2>
                            <p className="text-xs text-slate-400 mb-4">
                                Realisasi bobot terkini di setiap bangunan/zona proyek.
                            </p>
                            {stats.buildingChartData.length === 0 ? (
                                <div className="h-60 flex items-center justify-center text-xs text-slate-500">
                                    Belum ada data bangunan.
                                </div>
                            ) : (
                                <div className="h-60 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={stats.buildingChartData}>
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
                                Tren Bobot Harian (Submitted)
                            </h2>
                            <p className="text-xs text-slate-400 mb-4">
                                Perkembangan bobot pekerjaan harian yang telah disubmit.
                            </p>
                            {stats.trendData.length === 0 ? (
                                <div className="h-60 flex items-center justify-center text-xs text-slate-500">
                                    Belum ada laporan submitted untuk tren harian.
                                </div>
                            ) : (
                                <div className="h-60 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={stats.trendData}>
                                            <defs>
                                                <linearGradient id="qsGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                                                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                                </linearGradient>
                                            </defs>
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
                                                dataKey="bobot"
                                                name="Bobot (%)"
                                                stroke="#3b82f6"
                                                fillOpacity={1}
                                                fill="url(#qsGrad)"
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* DAILY PROGRESS FORM + MULTI-BUILDING REPEATER + DRAFT & SUBMIT */}
            {section === 'input' && (
                <PermissionGuard permission="progress.create">
                    <div className="space-y-6">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-5">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                                <div className="flex items-center gap-2">
                                    <ClipboardCheck className="w-5 h-5 text-blue-400" />
                                    <div>
                                        <h2 className="text-sm font-bold text-white">
                                            {editingReportId
                                                ? `Revisi Laporan Progress #${editingReportId}`
                                                : 'Daily Progress Form — Multi-Building Repeater'}
                                        </h2>
                                        <p className="text-xs text-slate-400">
                                            Catat kemajuan harian satu atau beberapa bangunan sekaligus, simpan sebagai Draft atau Submit langsung.
                                        </p>
                                    </div>
                                </div>

                                {editingReportId && (
                                    <button
                                        type="button"
                                        onClick={resetForm}
                                        className="text-xs text-slate-400 hover:text-white cursor-pointer"
                                    >
                                        Batal Revisi
                                    </button>
                                )}
                            </div>

                            {/* Metadata Harian */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Tanggal Laporan *
                                    </label>
                                    <input
                                        type="date"
                                        value={tanggalLaporan}
                                        onChange={(e) => setTanggalLaporan(e.target.value)}
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Kondisi Cuaca
                                    </label>
                                    <select
                                        value={cuaca}
                                        onChange={(e) => setCuaca(e.target.value)}
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    >
                                        <option value="Cerah">Cerah</option>
                                        <option value="Berawan">Berawan</option>
                                        <option value="Gerimis">Gerimis</option>
                                        <option value="Hujan">Hujan</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Foto / Dokumentasi Lapangan
                                    </label>
                                    <input
                                        type="file"
                                        accept="image/*,.pdf"
                                        onChange={handleFileChange}
                                        className="w-full text-xs text-slate-400 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 cursor-pointer"
                                    />
                                </div>
                            </div>

                            {/* Multi-Building Repeater */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                        Daftar Bangunan / Item Pekerjaan ({rows.length})
                                    </span>
                                    {!editingReportId && (
                                        <button
                                            type="button"
                                            onClick={addRepeaterRow}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 text-xs font-semibold cursor-pointer"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                            <span>Tambah Baris Bangunan</span>
                                        </button>
                                    )}
                                </div>

                                {rows.map((row, idx) => (
                                    <div
                                        key={row.uid}
                                        className="bg-[#131c2e] border border-slate-800 rounded-xl p-4 space-y-3"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="text-[11px] font-bold text-blue-400">
                                                Bangunan #{idx + 1}
                                            </span>
                                            {rows.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => removeRepeaterRow(row.uid)}
                                                    className="p-1 rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                                                    title="Hapus baris"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                                            <div className="md:col-span-4">
                                                <label className="block text-[11px] text-slate-400 mb-1">
                                                    Bangunan / Zona
                                                </label>
                                                <select
                                                    value={row.bangunan_id}
                                                    onChange={(e) =>
                                                        updateRepeaterRow(
                                                            row.uid,
                                                            'bangunan_id',
                                                            e.target.value
                                                        )
                                                    }
                                                    className="w-full bg-[#0e1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                                >
                                                    <option value="">-- Umum / Tanpa Bangunan --</option>
                                                    {buildings.map((b) => (
                                                        <option key={b.id} value={b.id}>
                                                            {b.nama_bangunan} (Saat ini:{' '}
                                                            {Number(b.persentase_progres || 0)}%)
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div className="md:col-span-5">
                                                <label className="block text-[11px] text-slate-400 mb-1">
                                                    Uraian Pekerjaan *
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={row.uraian_pekerjaan}
                                                    onChange={(e) =>
                                                        updateRepeaterRow(
                                                            row.uid,
                                                            'uraian_pekerjaan',
                                                            e.target.value
                                                        )
                                                    }
                                                    placeholder="Contoh: Pengecoran kolom lantai 2"
                                                    className="w-full bg-[#0e1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                                />
                                            </div>

                                            <div className="md:col-span-3">
                                                <label className="block text-[11px] text-slate-400 mb-1">
                                                    Bobot Realisasi (%) *
                                                </label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    max="100"
                                                    step="0.01"
                                                    value={row.bobot_realisasi}
                                                    onChange={(e) =>
                                                        updateRepeaterRow(
                                                            row.uid,
                                                            'bobot_realisasi',
                                                            e.target.value
                                                        )
                                                    }
                                                    placeholder="0 - 100"
                                                    className="w-full bg-[#0e1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                                />
                                            </div>

                                            <div className="md:col-span-12">
                                                <label className="block text-[11px] text-slate-400 mb-1">
                                                    Catatan / Kendala Lapangan
                                                </label>
                                                <input
                                                    type="text"
                                                    value={row.catatan}
                                                    onChange={(e) =>
                                                        updateRepeaterRow(
                                                            row.uid,
                                                            'catatan',
                                                            e.target.value
                                                        )
                                                    }
                                                    placeholder="Opsional: kendala material, cuaca, atau catatan QS"
                                                    className="w-full bg-[#0e1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {editingReportId && (
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Catatan Revisi (untuk Revision History)
                                    </label>
                                    <input
                                        type="text"
                                        value={revisionNote}
                                        onChange={(e) => setRevisionNote(e.target.value)}
                                        placeholder="Jelaskan alasan revisi laporan ini..."
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>
                            )}

                            {/* Kalkulasi Progress & Tombol Draft / Submit */}
                            <div className="bg-[#0b1220] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                                <div className="flex flex-wrap gap-6 text-xs">
                                    <div>
                                        <span className="text-slate-400">Rata-Rata Input: </span>
                                        <strong className="text-emerald-400 tabular-nums">
                                            {progressCalc.avgBatchBobot}%
                                        </strong>
                                    </div>
                                    <div>
                                        <span className="text-slate-400">
                                            Estimasi Progres Proyek Setelah Submit:{' '}
                                        </span>
                                        <strong className="text-blue-400 tabular-nums">
                                            {progressCalc.projectedProjectProgress}%
                                        </strong>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2.5">
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => handleSaveProgress('draft')}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-300 text-xs font-semibold cursor-pointer"
                                    >
                                        <Save className="w-4 h-4" />
                                        <span>{submitting ? 'Menyimpan...' : 'Simpan Draft'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => handleSaveProgress('submitted')}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                                    >
                                        <Send className="w-4 h-4" />
                                        <span>{submitting ? 'Mengirim...' : 'Submit Laporan'}</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </PermissionGuard>
            )}

            {/* REPORT HISTORY, REPORT DETAIL, & REVISION HISTORY */}
            {section === 'history' && (
                <div className="space-y-4">
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <History className="w-4 h-4 text-blue-400" />
                            <span className="text-xs font-bold text-white">
                                Riwayat Laporan Progress QS ({filteredReports.length})
                            </span>
                        </div>

                        <div className="flex items-center gap-2">
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                            >
                                <option value="ALL">Semua Status</option>
                                <option value="submitted">Submitted</option>
                                <option value="draft">Draft</option>
                            </select>
                            <button
                                type="button"
                                onClick={loadReports}
                                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                            </button>
                        </div>
                    </div>

                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-4 py-3">Tanggal</th>
                                    <th className="px-4 py-3">Bangunan</th>
                                    <th className="px-4 py-3">Uraian Pekerjaan</th>
                                    <th className="px-4 py-3">Bobot</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3">Revisi</th>
                                    <th className="px-4 py-3">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {filteredReports.map((r) => {
                                    const st = r.status || 'submitted';
                                    return (
                                        <tr key={r.id} className="hover:bg-slate-900/40">
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                {String(r.tanggal_laporan || '').slice(0, 10)}
                                            </td>
                                            <td className="px-4 py-3 font-medium text-white">
                                                {r.nama_bangunan || '-'}
                                            </td>
                                            <td className="px-4 py-3">{r.uraian_pekerjaan}</td>
                                            <td className="px-4 py-3 font-bold text-emerald-400 tabular-nums">
                                                {Number(r.bobot_realisasi || 0)}%
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                                        st === 'draft'
                                                            ? 'bg-amber-500/15 text-amber-300'
                                                            : 'bg-emerald-500/15 text-emerald-300'
                                                    }`}
                                                >
                                                    {st}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 tabular-nums">
                                                {Number(r.revision_count || 0)}x
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => openReportDetail(r)}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" />
                                                        <span>Detail</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => startEditReport(r)}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 cursor-pointer"
                                                    >
                                                        <Edit3 className="w-3.5 h-3.5" />
                                                        <span>Revisi</span>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                                {filteredReports.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                                            Belum ada laporan progress tersimpan.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Modal Report Detail + Revision History */}
                    {detailReport && (
                        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
                            <div className="bg-[#0e1626] border border-slate-700 rounded-2xl p-6 max-w-2xl w-full space-y-5 my-8">
                                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                                    <div>
                                        <h3 className="text-base font-bold text-white">
                                            Detail Laporan Progress #{detailReport.id}
                                        </h3>
                                        <p className="text-xs text-slate-400">
                                            Tanggal:{' '}
                                            {String(detailReport.tanggal_laporan || '').slice(0, 10)}{' '}
                                            · Cuaca: {detailReport.cuaca || '-'}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setDetailReport(null)}
                                        className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                    <div className="bg-[#131c2e] rounded-xl p-3">
                                        <span className="text-slate-400">Bangunan / Zona:</span>
                                        <div className="font-semibold text-white mt-0.5">
                                            {detailReport.nama_bangunan || '-'}
                                        </div>
                                    </div>
                                    <div className="bg-[#131c2e] rounded-xl p-3">
                                        <span className="text-slate-400">Bobot Realisasi:</span>
                                        <div className="font-bold text-emerald-400 mt-0.5">
                                            {Number(detailReport.bobot_realisasi || 0)}%
                                        </div>
                                    </div>
                                    <div className="bg-[#131c2e] rounded-xl p-3 sm:col-span-2">
                                        <span className="text-slate-400">Uraian Pekerjaan:</span>
                                        <div className="text-white mt-0.5">
                                            {detailReport.uraian_pekerjaan}
                                        </div>
                                    </div>
                                    <div className="bg-[#131c2e] rounded-xl p-3 sm:col-span-2">
                                        <span className="text-slate-400">Catatan / Kendala:</span>
                                        <div className="text-slate-200 mt-0.5">
                                            {detailReport.catatan || '-'}
                                        </div>
                                    </div>
                                </div>

                                {detailReport.dokumentasi &&
                                    String(detailReport.dokumentasi).startsWith('data:image') && (
                                        <div className="space-y-1">
                                            <span className="text-xs text-slate-400">
                                                Dokumentasi Foto:
                                            </span>
                                            <img
                                                src={detailReport.dokumentasi}
                                                alt="Dokumentasi progres"
                                                className="w-full max-h-60 object-contain rounded-xl border border-slate-800 bg-[#070c16]"
                                            />
                                        </div>
                                    )}

                                {/* Revision History */}
                                <div className="space-y-2 border-t border-slate-800 pt-4">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-blue-400">
                                        Revision History ({revisions.length})
                                    </h4>
                                    {loadingRevisions ? (
                                        <p className="text-xs text-slate-400">
                                            Memuat histori revisi...
                                        </p>
                                    ) : revisions.length === 0 ? (
                                        <p className="text-xs text-slate-500">
                                            Belum ada catatan revisi tambahan pada laporan ini.
                                        </p>
                                    ) : (
                                        <div className="space-y-2 max-h-48 overflow-y-auto">
                                            {revisions.map((rev) => (
                                                <div
                                                    key={rev.id}
                                                    className="bg-[#131c2e] border border-slate-800 rounded-xl p-3 text-xs space-y-1"
                                                >
                                                    <div className="flex items-center justify-between">
                                                        <span className="font-bold text-white">
                                                            Revisi #{rev.revision_no} ({rev.status_snapshot})
                                                        </span>
                                                        <span className="text-emerald-400 font-semibold">
                                                            Bobot: {Number(rev.bobot_realisasi || 0)}%
                                                        </span>
                                                    </div>
                                                    <div className="text-slate-300">
                                                        {rev.revision_note || rev.uraian_pekerjaan}
                                                    </div>
                                                    <div className="text-[11px] text-slate-500">
                                                        Oleh: {rev.direvisi_oleh || 'Sistem'} ·{' '}
                                                        {rev.created_at
                                                            ? new Date(rev.created_at).toLocaleString(
                                                                  'id-ID'
                                                              )
                                                            : ''}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
