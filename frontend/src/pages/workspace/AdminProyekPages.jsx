import { useEffect, useState, useMemo, useCallback } from 'react';
import {
    Package,
    Building2,
    FileSpreadsheet,
    Plus,
    Edit3,
    Trash2,
    Save,
    Download,
    Search,
    RefreshCw,
    MapPin,
    Calendar,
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
    const { projectId, project, buildings } = useProjectWorkspace();

    const [mosRows, setMosRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [exportingFormat, setExportingFormat] = useState('');
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    const [searchQuery, setSearchQuery] = useState('');
    const [form, setForm] = useState(() => createEmptyForm());
    const [editingId, setEditingId] = useState(null);
    const [pendingDeleteRow, setPendingDeleteRow] = useState(null);

    const loadMosData = useCallback(async () => {
        if (!projectId) return;
        setLoading(true);
        try {
            const res = await apiClient.get(`/api/fitur/mos?proyek_id=${encodeURIComponent(projectId)}`);
            const rows = Array.isArray(res.data) ? res.data : res.data?.data || [];
            setMosRows(rows);
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal memuat data MOS proyek.',
            });
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        setEditingId(null);
        setPendingDeleteRow(null);
        setForm(createEmptyForm());
        setFeedback({ type: '', text: '' });
        loadMosData();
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

    const summary = useMemo(() => {
        const totalMasuk = enrichedMosRows.reduce((s, r) => s + r.jumlah_masuk_num, 0);
        const totalTerpakai = enrichedMosRows.reduce((s, r) => s + r.jumlah_terpakai_num, 0);
        const totalSisa = enrichedMosRows.reduce((s, r) => s + r.sisa_num, 0);

        const byMaterialMap = new Map();
        enrichedMosRows.forEach((r) => {
            const label = r.nama_material || r.kode_material || 'Material';
            const curr = byMaterialMap.get(label) || {
                material: label,
                masuk: 0,
                terpakai: 0,
                sisa: 0,
            };
            curr.masuk += r.jumlah_masuk_num;
            curr.terpakai += r.jumlah_terpakai_num;
            curr.sisa = Number(Math.max(curr.masuk - curr.terpakai, 0).toFixed(2));
            byMaterialMap.set(label, curr);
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
        if (!projectId) {
            setFeedback({ type: 'error', text: 'ID proyek tidak ditemukan.' });
            return;
        }
        if (!form.nama_material.trim()) {
            setFeedback({ type: 'error', text: 'Nama material wajib diisi.' });
            return;
        }

        const masukVal = Number(form.jumlah_masuk);
        const terpakaiVal = Number(form.jumlah_terpakai);

        if (!Number.isFinite(masukVal) || masukVal < 0) {
            setFeedback({ type: 'error', text: 'Jumlah masuk harus berupa angka valid (>= 0).' });
            return;
        }
        if (!Number.isFinite(terpakaiVal) || terpakaiVal < 0) {
            setFeedback({ type: 'error', text: 'Jumlah terpakai harus berupa angka valid (>= 0).' });
            return;
        }
        if (terpakaiVal > masukVal) {
            setFeedback({
                type: 'error',
                text: 'Jumlah terpakai tidak boleh melebihi jumlah material masuk.',
            });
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

        try {
            if (editingId) {
                await apiClient.put(`/api/mos/${editingId}`, payload);
                setFeedback({ type: 'success', text: 'Data MOS berhasil diperbarui.' });
            } else {
                await apiClient.post('/api/fitur/mos', payload);
                setFeedback({ type: 'success', text: 'Data MOS baru berhasil ditambahkan.' });
            }
            resetForm();
            await loadMosData();
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal menyimpan data MOS.',
            });
        } finally {
            setSubmitting(false);
        }
    };

    const confirmDeleteMos = async () => {
        if (!pendingDeleteRow) return;
        const { id, nama_material: namaMaterial } = pendingDeleteRow;
        setPendingDeleteRow(null);
        setFeedback({ type: '', text: '' });

        try {
            await apiClient.delete(`/api/mos/${id}`);
            if (editingId === id) resetForm();
            setFeedback({ type: 'success', text: `Data MOS "${namaMaterial}" berhasil dihapus.` });
            await loadMosData();
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal menghapus data MOS.',
            });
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

            setFeedback({
                type: 'success',
                text: `Laporan MOS (${format.toUpperCase()}) berhasil diunduh.`,
            });
        } catch (err) {
            setFeedback({
                type: 'error',
                text:
                    err?.response?.data?.message ||
                    `Gagal mengunduh laporan MOS (${format.toUpperCase()}).`,
            });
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
            {feedback.text && (
                <div
                    role="status"
                    className={`px-4 py-3 rounded-xl text-xs border ${
                        feedback.type === 'error'
                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    }`}
                >
                    {feedback.text}
                </div>
            )}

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
                                onClick={loadMosData}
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
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4">
                        <div className="flex items-center gap-2 text-white font-bold text-sm">
                            <Building2 className="w-4 h-4 text-blue-400" />
                            <span>Informasi Proyek</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                <div className="text-slate-400">Nama Proyek</div>
                                <div className="text-sm font-bold text-white mt-1">
                                    {project?.nama_proyek || '-'}
                                </div>
                            </div>
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                <div className="text-slate-400">Status Proyek</div>
                                <div className="text-sm font-bold text-emerald-400 mt-1">
                                    {project?.status || 'Berjalan'}
                                </div>
                            </div>
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5 sm:col-span-2">
                                <div className="text-slate-400 flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Lokasi Proyek</span>
                                </div>
                                <div className="text-xs font-medium text-slate-200 mt-1">
                                    {project?.lokasi || '-'}
                                </div>
                            </div>
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                <div className="text-slate-400 flex items-center gap-1">
                                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Jadwal Pelaksanaan</span>
                                </div>
                                <div className="text-xs font-medium text-slate-200 mt-1">
                                    {project?.tanggal_mulai
                                        ? new Date(project.tanggal_mulai).toLocaleDateString('id-ID')
                                        : '-'}{' '}
                                    s/d{' '}
                                    {project?.target_selesai
                                        ? new Date(project.target_selesai).toLocaleDateString('id-ID')
                                        : '-'}
                                </div>
                            </div>
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                <div className="text-slate-400">Progres Fisik Terkini</div>
                                <div className="text-sm font-bold text-blue-400 mt-1">
                                    {Number(project?.persentase_progres || 0)}%
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-5 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-3">
                        <h3 className="text-sm font-bold text-white">
                            Daftar Bangunan / Zona ({buildings?.length || 0})
                        </h3>
                        <div className="space-y-2 max-h-72 overflow-y-auto">
                            {(buildings || []).map((b) => (
                                <div
                                    key={b.id}
                                    className="flex items-center justify-between bg-[#131c2e] border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs"
                                >
                                    <span className="font-medium text-white">
                                        {b.nama_bangunan}
                                    </span>
                                    <span className="font-semibold text-emerald-400 tabular-nums">
                                        {Number(b.persentase_progres || 0)}%
                                    </span>
                                </div>
                            ))}
                            {(!buildings || buildings.length === 0) && (
                                <p className="text-xs text-slate-500 py-4 text-center">
                                    Belum ada zona/bangunan terdaftar.
                                </p>
                            )}
                        </div>
                    </div>
                </div>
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

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs text-slate-300">
                                <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                    <tr>
                                        <th className="px-4 py-3">Kode</th>
                                        <th className="px-4 py-3">Nama Material</th>
                                        <th className="px-4 py-3">Masuk</th>
                                        <th className="px-4 py-3">Terpakai</th>
                                        <th className="px-4 py-3">Sisa</th>
                                        <th className="px-4 py-3">Satuan</th>
                                        <th className="px-4 py-3">Tanggal</th>
                                        <th className="px-4 py-3">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {filteredMosRows.map((row) => (
                                        <tr key={row.id} className="hover:bg-slate-900/40">
                                            <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                                                {row.kode_material || '-'}
                                            </td>
                                            <td className="px-4 py-3 font-medium text-white">
                                                {row.nama_material}
                                            </td>
                                            <td className="px-4 py-3 text-sky-300 tabular-nums">
                                                {row.jumlah_masuk_num}
                                            </td>
                                            <td className="px-4 py-3 text-amber-300 tabular-nums">
                                                {row.jumlah_terpakai_num}
                                            </td>
                                            <td className="px-4 py-3 font-bold text-emerald-400 tabular-nums">
                                                {row.sisa_num}
                                            </td>
                                            <td className="px-4 py-3">{row.satuan || 'Unit'}</td>
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                {row.tanggal_update
                                                    ? String(row.tanggal_update).slice(0, 10)
                                                    : '-'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <PermissionGuard permission="mos.manage" silent>
                                                    <div className="flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => startEdit(row)}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 cursor-pointer"
                                                        >
                                                            <Edit3 className="w-3.5 h-3.5" />
                                                            <span>Edit</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setPendingDeleteRow(row)}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 cursor-pointer"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                            <span>Hapus</span>
                                                        </button>
                                                    </div>
                                                </PermissionGuard>
                                            </td>
                                        </tr>
                                    ))}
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
                        </div>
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

                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-4 py-3">Kode</th>
                                    <th className="px-4 py-3">Nama Material</th>
                                    <th className="px-4 py-3">Masuk</th>
                                    <th className="px-4 py-3">Terpakai</th>
                                    <th className="px-4 py-3">Sisa</th>
                                    <th className="px-4 py-3">Satuan</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {enrichedMosRows.map((row) => (
                                    <tr key={row.id}>
                                        <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                                            {row.kode_material || '-'}
                                        </td>
                                        <td className="px-4 py-3 font-medium text-white">
                                            {row.nama_material}
                                        </td>
                                        <td className="px-4 py-3 text-sky-300 tabular-nums">
                                            {row.jumlah_masuk_num}
                                        </td>
                                        <td className="px-4 py-3 text-amber-300 tabular-nums">
                                            {row.jumlah_terpakai_num}
                                        </td>
                                        <td className="px-4 py-3 font-bold text-emerald-400 tabular-nums">
                                            {row.sisa_num}
                                        </td>
                                        <td className="px-4 py-3">{row.satuan || 'Unit'}</td>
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
