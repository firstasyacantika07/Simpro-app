import { useEffect, useState, useMemo, useCallback } from 'react';
import {
    Package,
    FileSpreadsheet,
    Plus,
    Edit3,
    Trash2,
    Save,
    Download,
    Search,
    RefreshCw,
    TrendingUp,
} from 'lucide-react';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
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
import { useToast } from '../../context/toastContext';
import TablePagination from '../../components/TablePagination';
import StableTableWrapper from '../../components/StableTableWrapper';
import useTablePagination from '../../hooks/useTablePagination';

function getTodayDateString() {
    return new Date().toISOString().slice(0, 10);
}

function createEmptyForm() {
    const today = getTodayDateString();
    return {
        kode_material: '',
        nama_material: '',
        satuan: 'Unit',
        jumlah_masuk: '',
        jumlah_terpakai: '0',
        tanggal_masuk: today,
        tanggal_update: today,
    };
}

export default function AdminProyekPages({ section = 'overview' }) {
    const { projectId, project, buildings, members, activitySummary } = useProjectWorkspace();
    const { showSuccess, showWarning, notifyApiError } = useToast();

    const [mosRows, setMosRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [exportingFormat, setExportingFormat] = useState('');
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    const [searchQuery, setSearchQuery] = useState('');
    const [form, setForm] = useState(() => createEmptyForm());
    const [editingId, setEditingId] = useState(null);
    const [pendingDeleteRow, setPendingDeleteRow] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const loadMosData = useCallback(
        async (signal) => {
            if (!projectId) return;
            setLoading(true);
            try {
                const res = await apiClient.get(
                    `/api/fitur/mos?proyek_id=${encodeURIComponent(projectId)}`,
                    signal ? { signal } : undefined
                );
                if (signal?.aborted) return;
                const rows = Array.isArray(res.data) ? res.data : res.data?.data || [];
                setMosRows(rows);
            } catch (err) {
                if (signal?.aborted || err?.code === 'ERR_CANCELED') return;
                const errMsg = err?.response?.data?.message || 'Gagal memuat data MOS proyek.';
                setFeedback({
                    type: 'error',
                    text: errMsg,
                });
                notifyApiError(err, errMsg, { replaceKey: 'admin-mos-load' });
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [projectId, notifyApiError]
    );

    useEffect(() => {
        const controller = new AbortController();
        setEditingId(null);
        setPendingDeleteRow(null);
        setForm(createEmptyForm());
        setFeedback({ type: '', text: '' });
        loadMosData(controller.signal);
        return () => controller.abort();
    }, [projectId, loadMosData]);

    const enrichedMosRows = useMemo(() => {
        return mosRows.map((row) => {
            const masuk = Number(row.jumlah_masuk ?? row.jumlah ?? 0);
            const terpakai = Number(row.jumlah_terpakai ?? 0);
            const safeMasuk = Number.isFinite(masuk) ? masuk : 0;
            const safeTerpakai = Number.isFinite(terpakai) ? terpakai : 0;
            const sisa = Number(Math.max(safeMasuk - safeTerpakai, 0).toFixed(2));
            return {
                ...row,
                jumlah_masuk_num: safeMasuk,
                jumlah_terpakai_num: safeTerpakai,
                sisa_num: sisa,
            };
        });
    }, [mosRows]);

    const filteredMosRows = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return enrichedMosRows;
        return enrichedMosRows.filter(
            (r) =>
                String(r.nama_material || '').toLowerCase().includes(q) ||
                String(r.kode_material || '').toLowerCase().includes(q) ||
                String(r.satuan || '').toLowerCase().includes(q)
        );
    }, [enrichedMosRows, searchQuery]);

    const mosTablePagination = useTablePagination(filteredMosRows, {
        resetKey: `${projectId}-${searchQuery}`,
    });
    const reportMosPagination = useTablePagination(enrichedMosRows, {
        resetKey: `${projectId}`,
    });

    const summary = useMemo(() => {
        const totalMasuk = enrichedMosRows.reduce((s, r) => s + r.jumlah_masuk_num, 0);
        const totalTerpakai = enrichedMosRows.reduce((s, r) => s + r.jumlah_terpakai_num, 0);
        const totalSisa = enrichedMosRows.reduce((s, r) => s + r.sisa_num, 0);

        const byMaterialMap = new Map();
        enrichedMosRows.forEach((r) => {
            const satuan = String(r.satuan || 'Unit').trim() || 'Unit';
            const rawName = r.nama_material || r.kode_material || 'Material';
            const groupKey = `${String(rawName).trim().toLowerCase()}__${satuan.toLowerCase()}`;
            const curr = byMaterialMap.get(groupKey) || {
                material: `${rawName} (${satuan})`,
                masuk: 0,
                terpakai: 0,
                sisa: 0,
            };
            curr.masuk += r.jumlah_masuk_num;
            curr.terpakai += r.jumlah_terpakai_num;
            curr.sisa = Number(Math.max(curr.masuk - curr.terpakai, 0).toFixed(2));
            byMaterialMap.set(groupKey, curr);
        });

        return {
            totalItems: enrichedMosRows.length,
            totalMasuk: Number(totalMasuk.toFixed(2)),
            totalTerpakai: Number(totalTerpakai.toFixed(2)),
            totalSisa: Number(totalSisa.toFixed(2)),
            chartData: Array.from(byMaterialMap.values()).slice(0, 10),
        };
    }, [enrichedMosRows]);

    const resetForm = () => {
        setEditingId(null);
        setForm(createEmptyForm());
    };

    const startEdit = (row) => {
        const today = getTodayDateString();
        setPendingDeleteRow(null);
        setEditingId(row.id);
        setForm({
            kode_material: row.kode_material || '',
            nama_material: row.nama_material || '',
            satuan: row.satuan || 'Unit',
            jumlah_masuk: String(row.jumlah_masuk_num ?? ''),
            jumlah_terpakai: String(row.jumlah_terpakai_num ?? '0'),
            tanggal_masuk: row.tanggal_masuk ? String(row.tanggal_masuk).slice(0, 10) : today,
            tanggal_update: row.tanggal_update ? String(row.tanggal_update).slice(0, 10) : today,
        });
        setFeedback({ type: '', text: '' });
    };

    const handleSubmitMos = async (e) => {
        e.preventDefault();
        if (submitting) return;
        if (!projectId) {
            const msg = 'ID proyek tidak ditemukan.';
            setFeedback({ type: 'error', text: msg });
            showWarning(msg);
            return;
        }
        if (!form.nama_material.trim()) {
            const msg = 'Nama material wajib diisi.';
            setFeedback({ type: 'error', text: msg });
            showWarning(msg);
            return;
        }

        const masukVal = Number(form.jumlah_masuk);
        const terpakaiVal = Number(form.jumlah_terpakai);

        if (!Number.isFinite(masukVal) || masukVal < 0) {
            const msg = 'Jumlah masuk harus berupa angka valid (>= 0).';
            setFeedback({ type: 'error', text: msg });
            showWarning(msg);
            return;
        }
        if (!Number.isFinite(terpakaiVal) || terpakaiVal < 0) {
            const msg = 'Jumlah terpakai harus berupa angka valid (>= 0).';
            setFeedback({ type: 'error', text: msg });
            showWarning(msg);
            return;
        }
        if (terpakaiVal > masukVal) {
            const msg = 'Jumlah terpakai tidak boleh melebihi jumlah material masuk.';
            setFeedback({
                type: 'error',
                text: msg,
            });
            showWarning(msg);
            return;
        }

        setSubmitting(true);
        setFeedback({ type: '', text: '' });

        const today = getTodayDateString();
        const payload = {
            proyek_id: Number(projectId),
            kode_material: form.kode_material.trim() || null,
            nama_material: form.nama_material.trim(),
            satuan: form.satuan.trim() || 'Unit',
            jumlah_masuk: masukVal,
            jumlah_terpakai: terpakaiVal,
            tanggal_masuk: form.tanggal_masuk || today,
            tanggal_update: form.tanggal_update || today,
        };

        const isEditMode = Boolean(editingId);
        try {
            if (isEditMode) {
                await apiClient.put(`/api/mos/${editingId}`, payload);
                showSuccess('Data MOS berhasil diperbarui.', { replaceKey: 'admin-mos-crud' });
            } else {
                await apiClient.post('/api/fitur/mos', payload);
                showSuccess('Data MOS berhasil ditambahkan.', { replaceKey: 'admin-mos-crud' });
            }
            resetForm();
            await loadMosData();
        } catch (err) {
            const fallbackMsg = isEditMode
                ? 'Gagal memperbarui data MOS. Silakan coba kembali.'
                : 'Gagal menambahkan data MOS. Silakan coba kembali.';
            const errMsg = err?.response?.data?.message || fallbackMsg;
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, fallbackMsg, { replaceKey: 'admin-mos-crud' });
        } finally {
            setSubmitting(false);
        }
    };

    const confirmDeleteMos = async () => {
        if (!pendingDeleteRow || deleting) return;
        const { id } = pendingDeleteRow;
        setDeleting(true);
        setPendingDeleteRow(null);
        setFeedback({ type: '', text: '' });

        try {
            await apiClient.delete(`/api/mos/${id}`);
            if (editingId === id) resetForm();
            showSuccess('Data MOS berhasil dihapus.', { replaceKey: 'admin-mos-crud' });
            await loadMosData();
        } catch (err) {
            const fallbackMsg = 'Gagal menghapus data MOS. Silakan coba kembali.';
            const errMsg = err?.response?.data?.message || fallbackMsg;
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, fallbackMsg, { replaceKey: 'admin-mos-crud' });
        } finally {
            setDeleting(false);
        }
    };

    const handleExport = async (format) => {
        if (!projectId) return;
        setExportingFormat(format);
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.get(
                `/api/fitur/mos/export/${format}?proyek_id=${encodeURIComponent(projectId)}`,
                { responseType: 'blob' }
            );
            const blob = new Blob([res.data]);
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            const safeName = String(project?.nama_proyek || `Proyek_${projectId}`)
                .replace(/[^a-zA-Z0-9_-]+/g, '_')
                .replace(/^_+|_+$/g, '') || `Proyek_${projectId}`;
            link.setAttribute(
                'download',
                `Material_MOS_${safeName}.${format === 'excel' ? 'xlsx' : 'pdf'}`
            );
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);

            const okMsg = `Laporan MOS (${format.toUpperCase()}) berhasil diunduh.`;
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg);
        } catch (err) {
            const errMsg =
                err?.response?.data?.message ||
                `Gagal mengunduh laporan MOS (${format.toUpperCase()}).`;
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        } finally {
            setExportingFormat('');
        }
    };

    const previewSisa = Math.max(
        (Number(form.jumlah_masuk) || 0) - (Number(form.jumlah_terpakai) || 0),
        0
    );

    const activeSection = ['overview', 'project-info', 'mos', 'reports'].includes(section)
        ? section
        : 'overview';

    return (
        <div className="space-y-6">
            {activeSection === 'overview' && (
                <div className="space-y-6">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Total Transaksi MOS</span>
                                <Package className="w-4 h-4 text-blue-400" />
                            </div>
                            <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                                {summary.totalItems}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Pada proyek {project?.nama_proyek || `#${projectId}`}
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Total Material Masuk</span>
                                <TrendingUp className="w-4 h-4 text-sky-400" />
                            </div>
                            <div className="text-2xl font-bold text-sky-300 mt-1 tabular-nums">
                                {summary.totalMasuk}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Akumulasi kuantitas masuk
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Total Terpakai</span>
                                <Package className="w-4 h-4 text-amber-400" />
                            </div>
                            <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">
                                {summary.totalTerpakai}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Realisasi pemakaian lapangan
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Sisa Stok On-Site</span>
                                <Package className="w-4 h-4 text-emerald-400" />
                            </div>
                            <div className="text-2xl font-bold text-emerald-400 mt-1 tabular-nums">
                                {summary.totalSisa}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Stok tersedia di lokasi
                            </div>
                        </div>
                    </div>

                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h2 className="text-sm font-bold text-white">
                                    MOS Analytics — Masuk vs Terpakai vs Sisa per Material
                                </h2>
                                <p className="text-xs text-slate-400">
                                    Visualisasi rekonsiliasi kuantitas material utama pada proyek.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => loadMosData()}
                                disabled={loading}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-xs text-slate-200 cursor-pointer"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                                <span>Refresh</span>
                            </button>
                        </div>

                        {summary.chartData.length === 0 ? (
                            <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                                {loading
                                    ? 'Memuat data grafik MOS...'
                                    : 'Belum ada data MOS untuk ditampilkan pada grafik.'}
                            </div>
                        ) : (
                            <div className="h-64 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={summary.chartData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                                        <XAxis dataKey="material" stroke="#94a3b8" fontSize={11} />
                                        <YAxis stroke="#94a3b8" fontSize={11} />
                                        <Tooltip
                                            contentStyle={{
                                                backgroundColor: '#0b1220',
                                                borderColor: '#334155',
                                                borderRadius: '12px',
                                                fontSize: '12px',
                                            }}
                                        />
                                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                                        <Bar
                                            dataKey="masuk"
                                            name="Masuk"
                                            fill="#38bdf8"
                                            radius={[4, 4, 0, 0]}
                                        />
                                        <Bar
                                            dataKey="terpakai"
                                            name="Terpakai"
                                            fill="#f59e0b"
                                            radius={[4, 4, 0, 0]}
                                        />
                                        <Bar
                                            dataKey="sisa"
                                            name="Sisa"
                                            fill="#10b981"
                                            radius={[4, 4, 0, 0]}
                                        />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {activeSection === 'project-info' && (
                <ProjectInfoSummaryGrid
                    project={project}
                    projectId={projectId}
                    buildings={buildings}
                    members={members}
                    activitySummary={activitySummary}
                />
            )}

            {activeSection === 'mos' && (
                <div className="space-y-6">
                    <PermissionGuard permission="mos.manage">
                        <form
                            onSubmit={handleSubmitMos}
                            className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4"
                        >
                            <div className="flex items-center justify-between">
                                <h2 className="text-sm font-bold text-white">
                                    {editingId ? `Edit Data MOS #${editingId}` : 'Tambah Data MOS Baru'}
                                </h2>
                                {editingId && (
                                    <button
                                        type="button"
                                        onClick={resetForm}
                                        className="text-xs text-slate-400 hover:text-white cursor-pointer"
                                    >
                                        Batal Edit
                                    </button>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Kode Material
                                    </label>
                                    <input
                                        type="text"
                                        value={form.kode_material}
                                        onChange={(e) =>
                                            setForm((p) => ({ ...p, kode_material: e.target.value }))
                                        }
                                        placeholder="MAT-001"
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>

                                <div className="lg:col-span-2">
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Nama Material *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={form.nama_material}
                                        onChange={(e) =>
                                            setForm((p) => ({ ...p, nama_material: e.target.value }))
                                        }
                                        placeholder="Contoh: Semen Portland 50kg"
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Satuan
                                    </label>
                                    <input
                                        type="text"
                                        value={form.satuan}
                                        onChange={(e) =>
                                            setForm((p) => ({ ...p, satuan: e.target.value }))
                                        }
                                        placeholder="Zak / Batang / M3 / Unit"
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Jumlah Masuk *
                                    </label>
                                    <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        required
                                        value={form.jumlah_masuk}
                                        onChange={(e) =>
                                            setForm((p) => ({ ...p, jumlah_masuk: e.target.value }))
                                        }
                                        placeholder="0"
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Jumlah Terpakai
                                    </label>
                                    <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={form.jumlah_terpakai}
                                        onChange={(e) =>
                                            setForm((p) => ({
                                                ...p,
                                                jumlah_terpakai: e.target.value,
                                            }))
                                        }
                                        placeholder="0"
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Tanggal Update
                                    </label>
                                    <input
                                        type="date"
                                        value={form.tanggal_update}
                                        onChange={(e) =>
                                            setForm((p) => ({
                                                ...p,
                                                tanggal_update: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">
                                        Estimasi Sisa Stok
                                    </label>
                                    <div className="w-full bg-[#0b1220] border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-emerald-400 tabular-nums">
                                        {Number(previewSisa.toFixed(2))} {form.satuan || 'Unit'}
                                    </div>
                                </div>
                            </div>

                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                                >
                                    {editingId ? (
                                        <Save className="w-4 h-4" />
                                    ) : (
                                        <Plus className="w-4 h-4" />
                                    )}
                                    <span>
                                        {submitting
                                            ? 'Menyimpan...'
                                            : editingId
                                              ? 'Simpan Perubahan'
                                              : 'Tambah Data MOS'}
                                    </span>
                                </button>
                            </div>
                        </form>
                    </PermissionGuard>

                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                            <div className="relative flex-1 min-w-[220px] max-w-md">
                                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Cari kode, nama material, atau satuan..."
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white"
                                />
                            </div>
                            <span className="text-xs text-slate-400">
                                {filteredMosRows.length} data ditampilkan
                            </span>
                        </div>

                        <StableTableWrapper
                            limit={mosTablePagination.limit}
                            totalItems={mosTablePagination.total}
                            totalPages={mosTablePagination.totalPages}
                        >
                            <table className="simpro-table min-w-[1000px] text-left text-xs text-slate-300">
                                <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                    <tr>
                                        <th className="px-4 py-3 w-[11%]">Kode</th>
                                        <th className="px-4 py-3 w-[23%]">Nama Material</th>
                                        <th className="px-4 py-3 w-[10%] text-right">Masuk</th>
                                        <th className="px-4 py-3 w-[10%] text-right">Terpakai</th>
                                        <th className="px-4 py-3 w-[10%] text-right">Sisa</th>
                                        <th className="px-4 py-3 w-[9%] text-center">Satuan</th>
                                        <th className="px-4 py-3 w-[11%]">Tanggal</th>
                                        <th className="px-4 py-3 w-[16%] text-right">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {mosTablePagination.paginatedItems.map((row) => {
                                        const rawDate = row.tanggal_update
                                            ? String(row.tanggal_update).slice(0, 10)
                                            : '';
                                        const formattedDate = rawDate
                                            ? new Date(`${rawDate}T00:00:00`).toLocaleDateString('id-ID', {
                                                  day: '2-digit',
                                                  month: 'short',
                                                  year: 'numeric',
                                              })
                                            : '-';
                                        return (
                                            <tr key={row.id} className="hover:bg-slate-900/40 transition-colors">
                                                <td className="px-4 py-3 font-mono text-[11px] text-cyan-300/90">
                                                    <div className="break-words">
                                                        {row.kode_material || '-'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 font-semibold text-white">
                                                    <div className="break-words">
                                                        {row.nama_material || '-'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-right font-semibold text-sky-300 tabular-nums whitespace-nowrap">
                                                    {Number(row.jumlah_masuk_num || 0).toLocaleString('id-ID', {
                                                        maximumFractionDigits: 2,
                                                    })}
                                                </td>
                                                <td className="px-4 py-3 text-right text-amber-300 tabular-nums whitespace-nowrap">
                                                    {Number(row.jumlah_terpakai_num || 0).toLocaleString('id-ID', {
                                                        maximumFractionDigits: 2,
                                                    })}
                                                </td>
                                                <td className="px-4 py-3 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                                    {Number(row.sisa_num || 0).toLocaleString('id-ID', {
                                                        maximumFractionDigits: 2,
                                                    })}
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700/80 text-[11px] font-medium text-slate-200 whitespace-nowrap">
                                                        {row.satuan || 'Unit'}
                                                    </span>
                                                </td>
                                                <td
                                                    className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-300"
                                                    title={rawDate}
                                                >
                                                    {formattedDate}
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <PermissionGuard permission="mos.manage" silent>
                                                        <div className="inline-flex items-center justify-end gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => startEdit(row)}
                                                                title="Edit data material"
                                                                aria-label={`Edit material ${row.nama_material || ''}`}
                                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 cursor-pointer transition"
                                                            >
                                                                <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setPendingDeleteRow(row)}
                                                                title="Hapus data material"
                                                                aria-label={`Hapus material ${row.nama_material || ''}`}
                                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 cursor-pointer transition"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                                            </button>
                                                        </div>
                                                    </PermissionGuard>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {filteredMosRows.length === 0 && (
                                        <tr>
                                            <td
                                                colSpan={8}
                                                className="px-4 py-6 text-center text-slate-500"
                                            >
                                                {loading
                                                    ? 'Memuat data MOS...'
                                                    : 'Belum ada data MOS pada proyek ini.'}
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </StableTableWrapper>
                        <TablePagination {...mosTablePagination.paginationProps} />
                    </div>
                </div>
            )}

            {activeSection === 'reports' && (
                <div className="space-y-6">
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <div className="flex items-center gap-2 text-white font-bold text-sm">
                                <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                                <span>Material Report — {project?.nama_proyek || 'Proyek'}</span>
                            </div>
                            <p className="text-xs text-slate-400 mt-1">
                                Unduh laporan rekonsiliasi stok MOS dalam format Excel (.xlsx) atau PDF.
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-2.5">
                            <button
                                type="button"
                                onClick={() => handleExport('excel')}
                                disabled={Boolean(exportingFormat)}
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                            >
                                <Download className="w-4 h-4" />
                                <span>
                                    {exportingFormat === 'excel'
                                        ? 'Mengunduh...'
                                        : 'Export Excel (.xlsx)'}
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => handleExport('pdf')}
                                disabled={Boolean(exportingFormat)}
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                            >
                                <Download className="w-4 h-4" />
                                <span>
                                    {exportingFormat === 'pdf' ? 'Mengunduh...' : 'Export PDF'}
                                </span>
                            </button>
                        </div>
                    </div>

                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <StableTableWrapper
                            limit={reportMosPagination.limit}
                            totalItems={reportMosPagination.total}
                            totalPages={reportMosPagination.totalPages}
                        >
                        <table className="simpro-table min-w-[780px] text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 w-[14%]">Kode</th>
                                    <th className="px-4 py-3 w-[34%]">Nama Material</th>
                                    <th className="px-4 py-3 w-[14%] text-right">Masuk</th>
                                    <th className="px-4 py-3 w-[14%] text-right">Terpakai</th>
                                    <th className="px-4 py-3 w-[14%] text-right">Sisa</th>
                                    <th className="px-4 py-3 w-[10%] text-center">Satuan</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {reportMosPagination.paginatedItems.map((row) => (
                                    <tr key={row.id} className="hover:bg-slate-900/40 transition-colors">
                                        <td className="px-4 py-3 font-mono text-[11px] text-cyan-300/90">
                                            <div className="break-words">
                                                {row.kode_material || '-'}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 font-semibold text-white">
                                            <div className="break-words">
                                                {row.nama_material || '-'}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-right font-semibold text-sky-300 tabular-nums whitespace-nowrap">
                                            {Number(row.jumlah_masuk_num || 0).toLocaleString('id-ID', {
                                                maximumFractionDigits: 2,
                                            })}
                                        </td>
                                        <td className="px-4 py-3 text-right text-amber-300 tabular-nums whitespace-nowrap">
                                            {Number(row.jumlah_terpakai_num || 0).toLocaleString('id-ID', {
                                                maximumFractionDigits: 2,
                                            })}
                                        </td>
                                        <td className="px-4 py-3 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                            {Number(row.sisa_num || 0).toLocaleString('id-ID', {
                                                maximumFractionDigits: 2,
                                            })}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700/80 text-[11px] font-medium text-slate-200 whitespace-nowrap">
                                                {row.satuan || 'Unit'}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                                {enrichedMosRows.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-4 py-6 text-center text-slate-500"
                                        >
                                            Belum ada data MOS untuk dilaporkan.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                        </StableTableWrapper>
                        <TablePagination {...reportMosPagination.paginationProps} />
                    </div>
                </div>
            )}

            {pendingDeleteRow && (
                <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                    <div className="bg-[#111724] border border-slate-800 w-full max-w-md p-6 rounded-2xl shadow-2xl text-left space-y-4">
                        <h3 className="text-base font-bold text-white">Konfirmasi Hapus Data MOS</h3>
                        <p className="text-xs text-slate-300 leading-relaxed">
                            Apakah Anda yakin ingin menghapus data MOS{' '}
                            <strong className="text-white">
                                &ldquo;{pendingDeleteRow.nama_material}&rdquo;
                            </strong>
                            ? Tindakan ini tidak dapat dibatalkan.
                        </p>
                        <div className="flex justify-end gap-2.5 pt-2">
                            <button
                                type="button"
                                onClick={() => setPendingDeleteRow(null)}
                                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                onClick={confirmDeleteMos}
                                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                            >
                                Ya, Hapus
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
