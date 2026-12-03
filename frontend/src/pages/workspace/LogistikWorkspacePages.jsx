import { useEffect, useState, useMemo, useCallback } from 'react';
import {
    Truck,
    Package,
    Plus,
    Trash2,
    UserPlus,
    Boxes,
    History,
    Layers,
    TrendingUp,
    X,
    RefreshCw,
    Search,
    Building2,
    MapPin,
    Calendar,
    FileCheck2,
    Activity,
    Eye,
    BarChart3,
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

function formatTodayDate() {
    return new Date().toISOString().slice(0, 10);
}

function createLineItem(masterMaterials = []) {
    const first = masterMaterials[0] || null;
    return {
        uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kode_material: first ? first.kode_material || '' : '',
        nama_material: first ? first.nama_material || '' : '',
        satuan: first ? first.satuan || 'Unit' : 'Unit',
        jumlah_material: '',
    };
}

function normalizeSectionKey(rawSection = 'overview') {
    const key = String(rawSection || 'overview').trim().toLowerCase();
    if (key === 'mos' || key === 'material-in' || key === 'incoming') return 'material-in';
    if (key === 'mos-history' || key === 'history') return 'mos-history';
    if (key === 'mos-recap' || key === 'recap') return 'mos-recap';
    if (key === 'project-access' || key === 'project-info' || key === 'projects') {
        return 'project-access';
    }
    if (key === 'analytics' || key === 'project-analytics') return 'analytics';
    return 'overview';
}

export default function LogistikWorkspacePages({ section = 'overview' }) {
    const { projectId, project, buildings } = useProjectWorkspace();

    const activeSection = normalizeSectionKey(section);

    const [assignedProjects, setAssignedProjects] = useState([]);
    const [mosRows, setMosRows] = useState([]);
    const [suppliers, setSuppliers] = useState([]);
    const [materials, setMaterials] = useState([]);
    const [categories, setCategories] = useState([
        'Material Utama',
        'Struktur',
        'Arsitektur',
        'MEP & Finishing',
    ]);

    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    // 3. Material Incoming form state
    const [tanggalKedatangan, setTanggalKedatangan] = useState(() => formatTodayDate());
    const [supplierId, setSupplierId] = useState('');
    const [noSuratJalan, setNoSuratJalan] = useState('');
    const [keterangan, setKeterangan] = useState('');
    const [dokumentasiFiles, setDokumentasiFiles] = useState([]);
    const [lineItems, setLineItems] = useState(() => [createLineItem([])]);

    // 6. Inline Quick-Add Supplier Modal state
    const [showSupplierModal, setShowSupplierModal] = useState(false);
    const [supplierForm, setSupplierForm] = useState({
        nama_supplier: '',
        kontak: '',
        alamat: '',
    });
    const [savingSupplier, setSavingSupplier] = useState(false);

    // 6. Inline Quick-Add Material & Category Modal state
    const [showMaterialModal, setShowMaterialModal] = useState(false);
    const [materialForm, setMaterialForm] = useState({
        kode_material: '',
        nama_material: '',
        satuan: 'Zak',
        kategori: 'Material Utama',
    });
    const [newCategoryInput, setNewCategoryInput] = useState('');
    const [savingMaterial, setSavingMaterial] = useState(false);

    // 4. MOS History filter & detail modal state
    const [searchMaterialQuery, setSearchMaterialQuery] = useState('');
    const [supplierFilter, setSupplierFilter] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [selectedTransaction, setSelectedTransaction] = useState(null);

    const loadLogistikData = useCallback(async () => {
        if (!projectId) return;
        setLoading(true);
        try {
            const [mosRes, supRes, matRes, projRes] = await Promise.all([
                apiClient
                    .get(`/api/fitur/mos?proyek_id=${encodeURIComponent(projectId)}`)
                    .catch(() => ({ data: [] })),
                apiClient.get('/api/fitur/suppliers').catch(() => ({ data: { data: [] } })),
                apiClient.get('/api/fitur/materials').catch(() => ({ data: { data: [] } })),
                apiClient.get('/api/proyek').catch(() => ({ data: [] })),
            ]);

            const rawMos = Array.isArray(mosRes.data)
                ? mosRes.data
                : Array.isArray(mosRes.data?.data)
                  ? mosRes.data.data
                  : [];
            const rawSup = Array.isArray(supRes.data?.data)
                ? supRes.data.data
                : Array.isArray(supRes.data)
                  ? supRes.data
                  : [];
            const rawMat = Array.isArray(matRes.data?.data)
                ? matRes.data.data
                : Array.isArray(matRes.data)
                  ? matRes.data
                  : [];
            const rawProj = Array.isArray(projRes.data?.data)
                ? projRes.data.data
                : Array.isArray(projRes.data)
                  ? projRes.data
                  : [];

            setMosRows(rawMos);
            setSuppliers(rawSup);
            setMaterials(rawMat);
            setAssignedProjects(rawProj);

            setCategories((prev) => {
                const set = new Set(prev);
                rawMat.forEach((m) => {
                    if (m?.kategori) set.add(String(m.kategori).trim());
                });
                return Array.from(set).filter(Boolean);
            });
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        setFeedback({ type: '', text: '' });
        setSearchMaterialQuery('');
        setSupplierFilter('');
        setDateFrom('');
        setDateTo('');
        setSelectedTransaction(null);
        loadLogistikData();
    }, [projectId, loadLogistikData]);

    const enrichedMos = useMemo(() => {
        return mosRows.map((row) => {
            const rawMasuk = Number(row.jumlah_masuk ?? row.jumlah ?? 0);
            const masuk = Number.isFinite(rawMasuk) ? rawMasuk : 0;

            const hasExplicitUsage =
                row.jumlah_terpakai !== undefined &&
                row.jumlah_terpakai !== null &&
                String(row.jumlah_terpakai).trim() !== '';
            const parsedUsage = hasExplicitUsage ? Number(row.jumlah_terpakai) : null;
            const terpakai =
                parsedUsage !== null && Number.isFinite(parsedUsage) && parsedUsage >= 0
                    ? parsedUsage
                    : null;

            const sisa =
                terpakai !== null
                    ? Number(Math.max(masuk - terpakai, 0).toFixed(2))
                    : Number(masuk.toFixed(2));

            const tanggal = String(
                row.tanggal_kedatangan || row.tanggal_masuk || row.tanggal_update || ''
            ).slice(0, 10);

            const docs = Array.isArray(row.dokumentasi)
                ? row.dokumentasi
                : Array.isArray(row.dokumentasi_names)
                  ? row.dokumentasi_names
                  : row.dokumentasi_url
                    ? [row.dokumentasi_url]
                    : row.foto_url
                      ? [row.foto_url]
                      : [];

            return {
                ...row,
                tanggal_efektif: tanggal,
                masuk_num: masuk,
                terpakai_num: terpakai,
                has_usage_data: terpakai !== null,
                sisa_num: sisa,
                dokumentasi_list: docs,
            };
        });
    }, [mosRows]);

    // 5. MOS Recap per proyek & berdasarkan jenis material
    const mosRecap = useMemo(() => {
        const map = new Map();
        enrichedMos.forEach((r) => {
            const projKey = String(r.proyek_id || projectId || '');
            const matKey = `${String(r.kode_material || '').trim().toLowerCase()}|${String(
                r.nama_material || ''
            )
                .trim()
                .toLowerCase()}|${String(r.satuan || 'Unit')
                .trim()
                .toLowerCase()}`;
            const compositeKey = `${projKey}::${matKey}`;

            const curr = map.get(compositeKey) || {
                key: compositeKey,
                proyek_id: r.proyek_id || projectId,
                proyek_nama: r.nama_proyek || project?.nama_proyek || `Proyek #${projectId}`,
                kode_material: r.kode_material || '-',
                nama_material: r.nama_material || 'Material',
                satuan: r.satuan || 'Unit',
                total_masuk: 0,
                total_terpakai: 0,
                has_usage_data: false,
                sisa: 0,
                transaksi_count: 0,
            };

            curr.total_masuk += r.masuk_num;
            if (r.has_usage_data) {
                curr.total_terpakai += r.terpakai_num;
                curr.has_usage_data = true;
            }
            curr.sisa = curr.has_usage_data
                ? Math.max(curr.total_masuk - curr.total_terpakai, 0)
                : curr.total_masuk;
            curr.transaksi_count += 1;
            map.set(compositeKey, curr);
        });

        return Array.from(map.values());
    }, [enrichedMos, projectId, project?.nama_proyek]);

    // Ringkasan & grafik analitik
    const summary = useMemo(() => {
        const totalMasuk = enrichedMos.reduce((acc, r) => acc + r.masuk_num, 0);
        const rowsWithUsage = enrichedMos.filter((r) => r.has_usage_data);
        const hasAnyUsage = rowsWithUsage.length > 0;
        const totalTerpakai = hasAnyUsage
            ? rowsWithUsage.reduce((acc, r) => acc + r.terpakai_num, 0)
            : null;
        const totalSisa = mosRecap.reduce((acc, m) => acc + m.sisa, 0);

        const periodMap = new Map();
        [...enrichedMos]
            .sort((a, b) => a.tanggal_efektif.localeCompare(b.tanggal_efektif))
            .forEach((r) => {
                if (!r.tanggal_efektif) return;
                const curr = periodMap.get(r.tanggal_efektif) || {
                    tanggal: r.tanggal_efektif,
                    masuk: 0,
                    kedatangan: 0,
                };
                curr.masuk += r.masuk_num;
                curr.kedatangan += 1;
                periodMap.set(r.tanggal_efektif, curr);
            });

        const byMaterialTypeChart = mosRecap.slice(0, 10).map((m) => ({
            material: m.nama_material,
            masuk: Number(m.total_masuk.toFixed(2)),
            sisa: Number(m.sisa.toFixed(2)),
            ...(m.has_usage_data ? { terpakai: Number(m.total_terpakai.toFixed(2)) } : {}),
        }));

        const recentActivities = [...enrichedMos]
            .sort((a, b) => b.tanggal_efektif.localeCompare(a.tanggal_efektif))
            .slice(0, 6);

        return {
            totalKedatangan: enrichedMos.length,
            totalJenisMaterial: mosRecap.length,
            totalMasuk: Number(totalMasuk.toFixed(2)),
            hasAnyUsage,
            totalTerpakai: totalTerpakai !== null ? Number(totalTerpakai.toFixed(2)) : null,
            totalSisa: Number(totalSisa.toFixed(2)),
            periodChart: Array.from(periodMap.values()),
            byMaterialTypeChart,
            recentActivities,
        };
    }, [enrichedMos, mosRecap]);

    // 4. Filter riwayat MOS
    const filteredHistory = useMemo(() => {
        const q = searchMaterialQuery.trim().toLowerCase();
        return enrichedMos.filter((r) => {
            if (dateFrom && r.tanggal_efektif && r.tanggal_efektif < dateFrom) return false;
            if (dateTo && r.tanggal_efektif && r.tanggal_efektif > dateTo) return false;
            if (supplierFilter) {
                const matchId = String(r.supplier_id || '') === supplierFilter;
                const matchName =
                    String(r.nama_supplier || '').trim().toLowerCase() ===
                    supplierFilter.trim().toLowerCase();
                if (!matchId && !matchName) return false;
            }
            if (!q) return true;
            return (
                String(r.nama_material || '').toLowerCase().includes(q) ||
                String(r.kode_material || '').toLowerCase().includes(q) ||
                String(r.no_surat_jalan || '').toLowerCase().includes(q)
            );
        });
    }, [enrichedMos, searchMaterialQuery, supplierFilter, dateFrom, dateTo]);

    const addLineItem = () => {
        setLineItems((prev) => [...prev, createLineItem(materials)]);
    };

    const removeLineItem = (uid) => {
        if (lineItems.length <= 1) return;
        setLineItems((prev) => prev.filter((item) => item.uid !== uid));
    };

    const updateLineItem = (uid, field, value) => {
        setLineItems((prev) =>
            prev.map((item) => {
                if (item.uid !== uid) return item;
                if (field === 'master_material_id') {
                    const selected = materials.find((m) => String(m.id) === String(value));
                    if (!selected) return item;
                    return {
                        ...item,
                        kode_material: selected.kode_material || '',
                        nama_material: selected.nama_material || '',
                        satuan: selected.satuan || 'Unit',
                    };
                }
                return { ...item, [field]: value };
            })
        );
    };

    // 6. Tambah Kategori Baru (tanpa duplikasi)
    const handleAddCategory = () => {
        const clean = newCategoryInput.trim();
        if (!clean) return;
        const existing = categories.find((c) => c.toLowerCase() === clean.toLowerCase());
        if (!existing) {
            setCategories((prev) => [...prev, clean]);
        }
        setMaterialForm((prev) => ({ ...prev, kategori: existing || clean }));
        setNewCategoryInput('');
    };

    // 6. Quick-Add Supplier Baru (cegah duplikat & otomatis pilih)
    const handleQuickAddSupplier = async (e) => {
        e.preventDefault();
        const cleanName = supplierForm.nama_supplier.trim();
        if (!cleanName) return;

        const existing = suppliers.find(
            (s) => String(s.nama_supplier || '').trim().toLowerCase() === cleanName.toLowerCase()
        );
        if (existing) {
            setSupplierId(String(existing.id));
            setSupplierForm({ nama_supplier: '', kontak: '', alamat: '' });
            setShowSupplierModal(false);
            setFeedback({
                type: 'success',
                text: `Supplier "${existing.nama_supplier}" sudah terdaftar dan otomatis dipilih.`,
            });
            return;
        }

        setSavingSupplier(true);
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.post('/api/fitur/suppliers/quick-add', {
                nama_supplier: cleanName,
                kontak: supplierForm.kontak.trim() || null,
                alamat: supplierForm.alamat.trim() || null,
            });
            const created = res.data?.data;
            setSupplierForm({ nama_supplier: '', kontak: '', alamat: '' });
            setShowSupplierModal(false);
            await loadLogistikData();
            if (created?.id) {
                setSupplierId(String(created.id));
            }
            setFeedback({
                type: 'success',
                text: res.data?.message || 'Supplier baru berhasil ditambahkan dan dipilih.',
            });
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal menambahkan supplier baru.',
            });
        } finally {
            setSavingSupplier(false);
        }
    };

    // 6. Quick-Add Material Baru (cegah duplikat & otomatis pilih pada form)
    const handleQuickAddMaterial = async (e) => {
        e.preventDefault();
        const cleanName = materialForm.nama_material.trim();
        const cleanSatuan = materialForm.satuan.trim();
        if (!cleanName || !cleanSatuan) {
            setFeedback({
                type: 'error',
                text: 'Nama material dan satuan wajib diisi.',
            });
            return;
        }

        const existing = materials.find(
            (m) =>
                String(m.nama_material || '').trim().toLowerCase() === cleanName.toLowerCase() &&
                String(m.satuan || '').trim().toLowerCase() === cleanSatuan.toLowerCase()
        );
        if (existing) {
            setMaterialForm({
                kode_material: '',
                nama_material: '',
                satuan: 'Zak',
                kategori: categories[0] || 'Material Utama',
            });
            setShowMaterialModal(false);
            setLineItems((prev) => [
                ...prev,
                {
                    uid: `${Date.now()}-dupmat`,
                    kode_material: existing.kode_material || '',
                    nama_material: existing.nama_material,
                    satuan: existing.satuan || 'Unit',
                    jumlah_material: '',
                },
            ]);
            setFeedback({
                type: 'success',
                text: `Material "${existing.nama_material}" sudah tersedia dan otomatis dipilih pada form.`,
            });
            return;
        }

        setSavingMaterial(true);
        setFeedback({ type: '', text: '' });
        try {
            const res = await apiClient.post('/api/fitur/materials/quick-add', {
                kode_material: materialForm.kode_material.trim() || null,
                nama_material: cleanName,
                satuan: cleanSatuan,
                kategori: materialForm.kategori.trim() || null,
            });
            const created = res.data?.data;
            setMaterialForm({
                kode_material: '',
                nama_material: '',
                satuan: 'Zak',
                kategori: categories[0] || 'Material Utama',
            });
            setShowMaterialModal(false);
            await loadLogistikData();
            const picked = created || {
                kode_material: materialForm.kode_material.trim(),
                nama_material: cleanName,
                satuan: cleanSatuan,
            };
            setLineItems((prev) => [
                ...prev,
                {
                    uid: `${Date.now()}-newmat`,
                    kode_material: picked.kode_material || '',
                    nama_material: picked.nama_material || cleanName,
                    satuan: picked.satuan || cleanSatuan,
                    jumlah_material: '',
                },
            ]);
            setFeedback({
                type: 'success',
                text: res.data?.message || 'Material baru berhasil ditambahkan dan dipilih pada form.',
            });
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err?.response?.data?.message || 'Gagal menambahkan material baru.',
            });
        } finally {
            setSavingMaterial(false);
        }
    };

    // 3. Validasi & simpan penerimaan material (/projects/:projectId/mos)
    const handleSubmitIncoming = async (e) => {
        e.preventDefault();

        const assignedProjectIds = new Set(
            assignedProjects.map((p) => Number(p?.id)).filter((id) => Number.isFinite(id) && id > 0)
        );
        const numericProjectId = Number(projectId);

        if (!numericProjectId || !Number.isFinite(numericProjectId)) {
            setFeedback({ type: 'error', text: 'Proyek penugasan tidak valid.' });
            return;
        }
        if (assignedProjectIds.size > 0 && !assignedProjectIds.has(numericProjectId)) {
            setFeedback({
                type: 'error',
                text: 'Proyek yang dipilih tidak sesuai dengan penugasan Anda.',
            });
            return;
        }

        if (!tanggalKedatangan || Number.isNaN(Date.parse(tanggalKedatangan))) {
            setFeedback({ type: 'error', text: 'Tanggal kedatangan harus valid.' });
            return;
        }

        if (supplierId) {
            const isValidSupplier = suppliers.some((s) => String(s.id) === String(supplierId));
            if (!isValidSupplier) {
                setFeedback({ type: 'error', text: 'Supplier yang dipilih tidak valid.' });
                return;
            }
        }

        for (let i = 0; i < lineItems.length; i += 1) {
            const item = lineItems[i];
            const nama = String(item.nama_material || '').trim();
            const satuan = String(item.satuan || '').trim();
            const qty = Number(item.jumlah_material);

            if (!nama) {
                setFeedback({
                    type: 'error',
                    text: `Nama material pada baris #${i + 1} wajib diisi.`,
                });
                return;
            }
            if (!satuan) {
                setFeedback({
                    type: 'error',
                    text: `Satuan pada baris #${i + 1} wajib diisi.`,
                });
                return;
            }
            if (!Number.isFinite(qty) || qty <= 0) {
                setFeedback({
                    type: 'error',
                    text: `Jumlah material pada baris #${i + 1} harus berupa angka positif (> 0).`,
                });
                return;
            }
        }

        setSubmitting(true);
        setFeedback({ type: '', text: '' });

        const selectedSupplier = suppliers.find((s) => String(s.id) === String(supplierId));

        try {
            const payload = {
                proyek_id: numericProjectId,
                tanggal_kedatangan: tanggalKedatangan,
                tanggal_masuk: tanggalKedatangan,
                supplier_id: supplierId ? Number(supplierId) : null,
                nama_supplier: selectedSupplier ? selectedSupplier.nama_supplier : null,
                no_surat_jalan: noSuratJalan.trim() || null,
                keterangan: keterangan.trim() || null,
                dokumentasi_names: dokumentasiFiles.map((f) => f.name),
                items: lineItems.map((it) => ({
                    kode_material: it.kode_material.trim() || null,
                    nama_material: it.nama_material.trim(),
                    satuan: it.satuan.trim(),
                    jumlah_material: Number(it.jumlah_material),
                    jumlah_masuk: Number(it.jumlah_material),
                })),
            };

            const res = await apiClient.post('/api/fitur/mos/incoming-batch', payload);

            setNoSuratJalan('');
            setKeterangan('');
            setDokumentasiFiles([]);
            setLineItems([createLineItem(materials)]);
            setFeedback({
                type: 'success',
                text:
                    res.data?.message ||
                    'Penerimaan material berhasil disimpan ke database.',
            });
            await loadLogistikData();
        } catch (err) {
            setFeedback({
                type: 'error',
                text:
                    err?.response?.data?.message ||
                    'Gagal menyimpan data penerimaan material.',
            });
        } finally {
            setSubmitting(false);
        }
    };

    const totalIncomingQty = lineItems.reduce(
        (sum, it) => sum + (Number(it.jumlah_material) > 0 ? Number(it.jumlah_material) : 0),
        0
    );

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

            {/* 1. DASHBOARD OVERVIEW */}
            {activeSection === 'overview' && (
                <div className="space-y-6">
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <Building2 className="w-5 h-5 text-cyan-400" />
                            <div>
                                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                                    Proyek yang Ditugaskan
                                </div>
                                <div className="text-sm font-bold text-white">
                                    {project?.nama_proyek || `Proyek #${projectId}`}
                                </div>
                                {project?.lokasi && (
                                    <div className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                                        <MapPin className="w-3 h-3 text-slate-500" />
                                        <span>{project.lokasi}</span>
                                    </div>
                                )}
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={loadLogistikData}
                            disabled={loading}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-xs text-slate-200 cursor-pointer"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                            <span>Refresh</span>
                        </button>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Total Jenis Material</span>
                                <Boxes className="w-4 h-4 text-cyan-400" />
                            </div>
                            <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                                {summary.totalJenisMaterial}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Jenis material tercatat di MOS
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
                                Akumulasi kedatangan material
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Ringkasan MOS (Terpakai)</span>
                                <Package className="w-4 h-4 text-amber-400" />
                            </div>
                            <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">
                                {summary.hasAnyUsage ? summary.totalTerpakai : '-'}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                {summary.hasAnyUsage
                                    ? 'Tercatat pada database'
                                    : 'Belum ada transaksi pemakaian'}
                            </div>
                        </div>

                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Ringkasan MOS (Sisa)</span>
                                <Layers className="w-4 h-4 text-emerald-400" />
                            </div>
                            <div className="text-2xl font-bold text-emerald-400 mt-1 tabular-nums">
                                {summary.totalSisa}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Stok tersisa dari data valid
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                        <div className="xl:col-span-7 bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                            <h2 className="text-sm font-bold text-white mb-1">
                                Grafik Material Masuk
                            </h2>
                            <p className="text-xs text-slate-400 mb-4">
                                Kuantitas kedatangan material berdasarkan tanggal.
                            </p>
                            {summary.periodChart.length === 0 ? (
                                <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                                    Belum ada data material masuk untuk ditampilkan.
                                </div>
                            ) : (
                                <div className="h-64 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={summary.periodChart}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                                            <XAxis dataKey="tanggal" stroke="#94a3b8" fontSize={11} />
                                            <YAxis stroke="#94a3b8" fontSize={11} />
                                            <Tooltip
                                                contentStyle={{
                                                    backgroundColor: '#0b1220',
                                                    borderColor: '#334155',
                                                    borderRadius: '12px',
                                                    fontSize: '12px',
                                                }}
                                            />
                                            <Legend wrapperStyle={{ fontSize: '11px' }} />
                                            <Area
                                                type="monotone"
                                                dataKey="masuk"
                                                name="Material Masuk"
                                                stroke="#38bdf8"
                                                fill="#38bdf8"
                                                fillOpacity={0.25}
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>

                        <div className="xl:col-span-5 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-3">
                            <div className="flex items-center gap-2">
                                <Activity className="w-4 h-4 text-cyan-400" />
                                <h2 className="text-sm font-bold text-white">
                                    Aktivitas Logistik Terbaru
                                </h2>
                            </div>
                            <div className="space-y-2.5 max-h-64 overflow-y-auto">
                                {summary.recentActivities.map((act) => (
                                    <div
                                        key={act.id}
                                        className="bg-[#131c2e] border border-slate-800 rounded-xl p-3 text-xs space-y-1"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="font-semibold text-white">
                                                {act.nama_material}
                                            </span>
                                            <span className="text-sky-300 font-bold tabular-nums">
                                                +{act.masuk_num} {act.satuan || 'Unit'}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                                            <span>{act.nama_supplier || 'Tanpa Supplier'}</span>
                                            <span>{act.tanggal_efektif || '-'}</span>
                                        </div>
                                    </div>
                                ))}
                                {summary.recentActivities.length === 0 && (
                                    <div className="text-xs text-slate-500 py-8 text-center">
                                        Belum ada aktivitas logistik terbaru.
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <History className="w-4 h-4 text-blue-400" />
                                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                                    Riwayat Kedatangan Material
                                </h3>
                            </div>
                            <span className="text-xs text-slate-400">
                                {enrichedMos.length} catatan
                            </span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs text-slate-300">
                                <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                    <tr>
                                        <th className="px-4 py-3">Tanggal</th>
                                        <th className="px-4 py-3">Material</th>
                                        <th className="px-4 py-3">Supplier</th>
                                        <th className="px-4 py-3">Surat Jalan</th>
                                        <th className="px-4 py-3">Jumlah</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {enrichedMos.slice(0, 8).map((row) => (
                                        <tr key={row.id}>
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                {row.tanggal_efektif || '-'}
                                            </td>
                                            <td className="px-4 py-3 font-medium text-white">
                                                {row.nama_material}
                                            </td>
                                            <td className="px-4 py-3">{row.nama_supplier || '-'}</td>
                                            <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                                                {row.no_surat_jalan || '-'}
                                            </td>
                                            <td className="px-4 py-3 text-sky-300 font-semibold tabular-nums">
                                                {row.masuk_num} {row.satuan || 'Unit'}
                                            </td>
                                        </tr>
                                    ))}
                                    {enrichedMos.length === 0 && (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="px-4 py-6 text-center text-slate-500"
                                            >
                                                Belum ada riwayat kedatangan material.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* 2. PROJECT ACCESS */}
            {activeSection === 'project-access' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4">
                        <div className="flex items-center gap-2 text-white font-bold text-sm">
                            <Building2 className="w-4 h-4 text-cyan-400" />
                            <span>Informasi Proyek &amp; Penugasan</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                <div className="text-slate-400">Nama Proyek</div>
                                <div className="text-sm font-bold text-white mt-1">
                                    {project?.nama_proyek || `Proyek #${projectId}`}
                                </div>
                            </div>
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5">
                                <div className="text-slate-400">Status</div>
                                <div className="text-sm font-bold text-emerald-400 mt-1">
                                    {project?.status || 'Berjalan'}
                                </div>
                            </div>
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5 sm:col-span-2">
                                <div className="text-slate-400">Lokasi</div>
                                <div className="text-slate-200 mt-1">{project?.lokasi || '-'}</div>
                            </div>
                        </div>

                        <div className="space-y-2 pt-2">
                            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                Proyek yang Ditugaskan
                            </div>
                            {(assignedProjects.length > 0
                                ? assignedProjects
                                : [project].filter(Boolean)
                            ).map((p) => (
                                <div
                                    key={p.id || projectId}
                                    className="flex items-center justify-between bg-[#131c2e] border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs"
                                >
                                    <span className="font-medium text-white">
                                        {p.nama_proyek || `Proyek #${projectId}`}
                                    </span>
                                    <span className="text-cyan-400 text-[11px]">
                                        {Number(p.id) === Number(projectId)
                                            ? 'Aktif'
                                            : p.status || 'Ditugaskan'}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="lg:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-white">
                                Master Material Proyek ({materials.length})
                            </h3>
                            <span className="text-[11px] text-slate-400">
                                {(buildings || []).length} zona
                            </span>
                        </div>

                        <div className="space-y-2 max-h-80 overflow-y-auto">
                            {materials.map((m) => (
                                <div
                                    key={m.id}
                                    className="flex items-center justify-between bg-[#131c2e] border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs"
                                >
                                    <div>
                                        <div className="font-medium text-white">
                                            {m.nama_material}
                                        </div>
                                        <div className="text-[11px] text-slate-400 font-mono">
                                            {m.kode_material || '-'} • {m.kategori || 'Umum'}
                                        </div>
                                    </div>
                                    <span className="text-emerald-400 font-semibold">
                                        {m.satuan || 'Unit'}
                                    </span>
                                </div>
                            ))}
                            {materials.length === 0 && (
                                <div className="text-xs text-slate-500 py-6 text-center">
                                    Belum ada master material proyek.
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* 3. MATERIAL INCOMING (/projects/:projectId/mos) */}
            {activeSection === 'material-in' && (
                <PermissionGuard permission="mos.manage">
                    <form
                        onSubmit={handleSubmitIncoming}
                        className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 space-y-5"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                            <div className="flex items-center gap-2">
                                <Truck className="w-5 h-5 text-cyan-400" />
                                <div>
                                    <h2 className="text-sm font-bold text-white">
                                        Material Incoming — Penerimaan Material
                                    </h2>
                                    <p className="text-xs text-slate-400">
                                        Catat penerimaan material untuk proyek penugasan.
                                    </p>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowSupplierModal(true)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                                >
                                    <UserPlus className="w-3.5 h-3.5 text-cyan-400" />
                                    <span>Tambah Supplier Baru</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowMaterialModal(true)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                                >
                                    <Boxes className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>Tambah Material Baru</span>
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                    Proyek
                                </label>
                                <input
                                    type="text"
                                    readOnly
                                    value={project?.nama_proyek || `Proyek #${projectId}`}
                                    className="w-full bg-[#0b1220] border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300"
                                />
                            </div>

                            <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                    Tanggal Kedatangan *
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={tanggalKedatangan}
                                    onChange={(e) => setTanggalKedatangan(e.target.value)}
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                />
                            </div>

                            <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                    Supplier
                                </label>
                                <select
                                    value={supplierId}
                                    onChange={(e) => setSupplierId(e.target.value)}
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                >
                                    <option value="">-- Pilih Supplier --</option>
                                    {suppliers.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.nama_supplier}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                    Nomor Surat Jalan
                                </label>
                                <input
                                    type="text"
                                    value={noSuratJalan}
                                    onChange={(e) => setNoSuratJalan(e.target.value)}
                                    placeholder="SJ-2026-001"
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                />
                            </div>

                            <div className="lg:col-span-2">
                                <label className="block text-xs text-slate-400 mb-1">
                                    Keterangan
                                </label>
                                <input
                                    type="text"
                                    value={keterangan}
                                    onChange={(e) => setKeterangan(e.target.value)}
                                    placeholder="Catatan kedatangan material"
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                />
                            </div>

                            <div className="lg:col-span-2">
                                <label className="block text-xs text-slate-400 mb-1">
                                    Dokumentasi Penerimaan
                                </label>
                                <input
                                    type="file"
                                    multiple
                                    accept="image/*,.pdf"
                                    onChange={(e) =>
                                        setDokumentasiFiles(Array.from(e.target.files || []))
                                    }
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-300 file:mr-3 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:bg-cyan-600/20 file:text-cyan-300"
                                />
                                {dokumentasiFiles.length > 0 && (
                                    <div className="text-[11px] text-cyan-300 mt-1">
                                        {dokumentasiFiles.map((f) => f.name).join(', ')}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                    Item Material ({lineItems.length})
                                </span>
                                <button
                                    type="button"
                                    onClick={addLineItem}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-300 text-xs font-semibold cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Tambah Baris Material</span>
                                </button>
                            </div>

                            {lineItems.map((it, idx) => (
                                <div
                                    key={it.uid}
                                    className="bg-[#131c2e] border border-slate-800 rounded-xl p-4 space-y-3"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-bold text-cyan-400">
                                            Item #{idx + 1}
                                        </span>
                                        {lineItems.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => removeLineItem(it.uid)}
                                                className="p-1 rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                                        {materials.length > 0 && (
                                            <div className="md:col-span-12">
                                                <label className="block text-[11px] text-slate-400 mb-1">
                                                    Pilih Master Material (Opsional)
                                                </label>
                                                <select
                                                    defaultValue=""
                                                    onChange={(e) =>
                                                        updateLineItem(
                                                            it.uid,
                                                            'master_material_id',
                                                            e.target.value
                                                        )
                                                    }
                                                    className="w-full bg-[#0e1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                                >
                                                    <option value="">
                                                        -- Pilih dari master material --
                                                    </option>
                                                    {materials.map((m) => (
                                                        <option key={m.id} value={m.id}>
                                                            {m.kode_material ? `[${m.kode_material}] ` : ''}
                                                            {m.nama_material} ({m.satuan || 'Unit'})
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        )}

                                        <div className="md:col-span-3">
                                            <label className="block text-[11px] text-slate-400 mb-1">
                                                Kode Material (Jika Tersedia)
                                            </label>
                                            <input
                                                type="text"
                                                value={it.kode_material}
                                                onChange={(e) =>
                                                    updateLineItem(
                                                        it.uid,
                                                        'kode_material',
                                                        e.target.value
                                                    )
                                                }
                                                placeholder="MAT-001"
                                                className="w-full bg-[#0e1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                            />
                                        </div>

                                        <div className="md:col-span-4">
                                            <label className="block text-[11px] text-slate-400 mb-1">
                                                Nama Material *
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                value={it.nama_material}
                                                onChange={(e) =>
                                                    updateLineItem(
                                                        it.uid,
                                                        'nama_material',
                                                        e.target.value
                                                    )
                                                }
                                                placeholder="Nama material"
                                                className="w-full bg-[#0e1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                            />
                                        </div>

                                        <div className="md:col-span-2">
                                            <label className="block text-[11px] text-slate-400 mb-1">
                                                Satuan *
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                value={it.satuan}
                                                onChange={(e) =>
                                                    updateLineItem(it.uid, 'satuan', e.target.value)
                                                }
                                                placeholder="Zak / Unit"
                                                className="w-full bg-[#0e1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                            />
                                        </div>

                                        <div className="md:col-span-3">
                                            <label className="block text-[11px] text-slate-400 mb-1">
                                                Jumlah Material *
                                            </label>
                                            <input
                                                type="number"
                                                step="any"
                                                min="0.01"
                                                required
                                                value={it.jumlah_material}
                                                onChange={(e) =>
                                                    updateLineItem(
                                                        it.uid,
                                                        'jumlah_material',
                                                        e.target.value
                                                    )
                                                }
                                                placeholder="0"
                                                className="w-full bg-[#0e1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                            />
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="bg-[#0b1220] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                            <div className="text-xs">
                                <span className="text-slate-400">Total Jumlah Material: </span>
                                <strong className="text-cyan-300 tabular-nums">
                                    {Number(totalIncomingQty.toFixed(2))}
                                </strong>
                            </div>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                                <span>
                                    {submitting
                                        ? 'Menyimpan...'
                                        : 'Simpan Penerimaan Material'}
                                </span>
                            </button>
                        </div>
                    </form>
                </PermissionGuard>
            )}

            {/* 4. MOS HISTORY */}
            {activeSection === 'mos-history' && (
                <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                    <div className="p-4 border-b border-slate-800 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <History className="w-4 h-4 text-blue-400" />
                                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                                    MOS History ({filteredHistory.length})
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={loadLogistikData}
                                disabled={loading}
                                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                                <span>Refresh</span>
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="relative">
                                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={searchMaterialQuery}
                                    onChange={(e) => setSearchMaterialQuery(e.target.value)}
                                    placeholder="Filter nama material..."
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white"
                                />
                            </div>

                            <select
                                value={supplierFilter}
                                onChange={(e) => setSupplierFilter(e.target.value)}
                                className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                            >
                                <option value="">Filter Supplier</option>
                                {suppliers.map((s) => (
                                    <option key={s.id} value={String(s.id)}>
                                        {s.nama_supplier}
                                    </option>
                                ))}
                            </select>

                            <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => setDateFrom(e.target.value)}
                                aria-label="Dari Tanggal"
                                className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                            />

                            <input
                                type="date"
                                value={dateTo}
                                onChange={(e) => setDateTo(e.target.value)}
                                aria-label="Sampai Tanggal"
                                className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                            />
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-4 py-3">Tanggal</th>
                                    <th className="px-4 py-3">Material</th>
                                    <th className="px-4 py-3">Supplier</th>
                                    <th className="px-4 py-3">Jumlah</th>
                                    <th className="px-4 py-3">Dokumentasi</th>
                                    <th className="px-4 py-3">Detail</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {filteredHistory.map((row) => (
                                    <tr key={row.id} className="hover:bg-slate-900/40">
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            {row.tanggal_efektif || '-'}
                                        </td>
                                        <td className="px-4 py-3 font-medium text-white">
                                            {row.nama_material} ({row.satuan || 'Unit'})
                                        </td>
                                        <td className="px-4 py-3">{row.nama_supplier || '-'}</td>
                                        <td className="px-4 py-3 text-sky-300 font-semibold tabular-nums">
                                            {row.masuk_num}
                                        </td>
                                        <td className="px-4 py-3">
                                            {row.dokumentasi_list.length > 0 ? (
                                                <span className="inline-flex items-center gap-1 text-emerald-300 text-[11px]">
                                                    <FileCheck2 className="w-3.5 h-3.5" />
                                                    <span>{row.dokumentasi_list.length} file</span>
                                                </span>
                                            ) : (
                                                <span className="text-slate-500 text-[11px]">-</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedTransaction(row)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                                            >
                                                <Eye className="w-3.5 h-3.5" />
                                                <span>Detail</span>
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                                {filteredHistory.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-4 py-6 text-center text-slate-500"
                                        >
                                            Tidak ada riwayat material masuk sesuai filter.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* 5. MOS RECAP */}
            {activeSection === 'mos-recap' && (
                <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <Layers className="w-4 h-4 text-emerald-400" />
                            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                                MOS Recap ({mosRecap.length} Jenis Material)
                            </h3>
                        </div>
                        <span className="text-xs text-slate-400">
                            Proyek: {project?.nama_proyek || `#${projectId}`}
                        </span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px]">
                                <tr>
                                    <th className="px-4 py-3">Proyek</th>
                                    <th className="px-4 py-3">Kode</th>
                                    <th className="px-4 py-3">Jenis / Nama Material</th>
                                    <th className="px-4 py-3">Total Masuk</th>
                                    <th className="px-4 py-3">Total Terpakai</th>
                                    <th className="px-4 py-3">Sisa Material</th>
                                    <th className="px-4 py-3">Satuan</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {mosRecap.map((m) => (
                                    <tr key={m.key}>
                                        <td className="px-4 py-3">{m.proyek_nama}</td>
                                        <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                                            {m.kode_material}
                                        </td>
                                        <td className="px-4 py-3 font-medium text-white">
                                            {m.nama_material}
                                        </td>
                                        <td className="px-4 py-3 text-sky-300 tabular-nums">
                                            {Number(m.total_masuk.toFixed(2))}
                                        </td>
                                        <td className="px-4 py-3 text-amber-300 tabular-nums">
                                            {m.has_usage_data
                                                ? Number(m.total_terpakai.toFixed(2))
                                                : 'Tidak tercatat'}
                                        </td>
                                        <td className="px-4 py-3 font-bold text-emerald-400 tabular-nums">
                                            {Number(m.sisa.toFixed(2))}
                                        </td>
                                        <td className="px-4 py-3">{m.satuan}</td>
                                    </tr>
                                ))}
                                {mosRecap.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-4 py-6 text-center text-slate-500"
                                        >
                                            Belum ada data rekap MOS.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* 7. PROJECT ANALYTICS */}
            {activeSection === 'analytics' && (
                <div className="space-y-6">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="text-xs text-slate-400">Statistik Kedatangan</div>
                            <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                                {summary.totalKedatangan}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Total transaksi kedatangan
                            </div>
                        </div>
                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="text-xs text-slate-400">Total Jenis Material</div>
                            <div className="text-2xl font-bold text-cyan-300 mt-1 tabular-nums">
                                {summary.totalJenisMaterial}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Material unik pada proyek
                            </div>
                        </div>
                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="text-xs text-slate-400">Total Material Masuk</div>
                            <div className="text-2xl font-bold text-sky-300 mt-1 tabular-nums">
                                {summary.totalMasuk}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Akumulasi masuk
                            </div>
                        </div>
                        <div className="bg-[#0e1626] border border-slate-800 rounded-xl p-4">
                            <div className="text-xs text-slate-400">Ringkasan MOS (Sisa)</div>
                            <div className="text-2xl font-bold text-emerald-400 mt-1 tabular-nums">
                                {summary.totalSisa}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                {summary.hasAnyUsage
                                    ? `Terpakai: ${summary.totalTerpakai}`
                                    : 'Belum ada transaksi pemakaian'}
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                        <div className="xl:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                            <div className="flex items-center gap-2 mb-1">
                                <Calendar className="w-4 h-4 text-sky-400" />
                                <h3 className="text-sm font-bold text-white">
                                    Grafik Material Masuk per Periode
                                </h3>
                            </div>
                            <p className="text-xs text-slate-400 mb-4">
                                Tren kuantitas material masuk berdasarkan tanggal.
                            </p>
                            {summary.periodChart.length === 0 ? (
                                <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                                    Belum ada data periode.
                                </div>
                            ) : (
                                <div className="h-64 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={summary.periodChart}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                                            <XAxis dataKey="tanggal" stroke="#94a3b8" fontSize={11} />
                                            <YAxis stroke="#94a3b8" fontSize={11} />
                                            <Tooltip
                                                contentStyle={{
                                                    backgroundColor: '#0b1220',
                                                    borderColor: '#334155',
                                                    borderRadius: '12px',
                                                    fontSize: '12px',
                                                }}
                                            />
                                            <Legend wrapperStyle={{ fontSize: '11px' }} />
                                            <Area
                                                type="monotone"
                                                dataKey="masuk"
                                                name="Material Masuk"
                                                stroke="#38bdf8"
                                                fill="#38bdf8"
                                                fillOpacity={0.25}
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>

                        <div className="xl:col-span-6 bg-[#0e1626] border border-slate-800 rounded-2xl p-5">
                            <div className="flex items-center gap-2 mb-1">
                                <BarChart3 className="w-4 h-4 text-emerald-400" />
                                <h3 className="text-sm font-bold text-white">
                                    Grafik Jumlah Material Berdasarkan Jenis
                                </h3>
                            </div>
                            <p className="text-xs text-slate-400 mb-4">
                                Perbandingan jumlah masuk &amp; sisa per jenis material.
                            </p>
                            {summary.byMaterialTypeChart.length === 0 ? (
                                <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                                    Belum ada data jenis material.
                                </div>
                            ) : (
                                <div className="h-64 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={summary.byMaterialTypeChart}>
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
                                            <Legend wrapperStyle={{ fontSize: '11px' }} />
                                            <Bar
                                                dataKey="masuk"
                                                name="Masuk"
                                                fill="#38bdf8"
                                                radius={[4, 4, 0, 0]}
                                            />
                                            <Bar
                                                dataKey="sisa"
                                                name="Sisa"
                                                fill="#10b981"
                                                radius={[4, 4, 0, 0]}
                                            />
                                            {summary.hasAnyUsage && (
                                                <Bar
                                                    dataKey="terpakai"
                                                    name="Terpakai"
                                                    fill="#f59e0b"
                                                    radius={[4, 4, 0, 0]}
                                                />
                                            )}
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* DETAIL TRANSAKSI MODAL */}
            {selectedTransaction && (
                <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
                    <div className="bg-[#0e1626] border border-slate-700 rounded-2xl p-6 max-w-lg w-full space-y-4 text-xs">
                        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                            <h3 className="text-sm font-bold text-white">
                                Detail Transaksi Material Masuk
                            </h3>
                            <button
                                type="button"
                                onClick={() => setSelectedTransaction(null)}
                                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <span className="text-slate-400 block">Tanggal Kedatangan</span>
                                <strong className="text-white">
                                    {selectedTransaction.tanggal_efektif || '-'}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 block">Nomor Surat Jalan</span>
                                <strong className="text-white font-mono">
                                    {selectedTransaction.no_surat_jalan || '-'}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 block">Material</span>
                                <strong className="text-white">
                                    {selectedTransaction.nama_material}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 block">Jumlah &amp; Satuan</span>
                                <strong className="text-sky-300">
                                    {selectedTransaction.masuk_num}{' '}
                                    {selectedTransaction.satuan || 'Unit'}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 block">Supplier</span>
                                <strong className="text-white">
                                    {selectedTransaction.nama_supplier || '-'}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 block">Dokumentasi</span>
                                <strong className="text-emerald-300">
                                    {selectedTransaction.dokumentasi_list.length > 0
                                        ? selectedTransaction.dokumentasi_list.join(', ')
                                        : 'Tidak ada dokumentasi'}
                                </strong>
                            </div>
                        </div>

                        <div>
                            <span className="text-slate-400 block mb-1">Keterangan</span>
                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3 text-slate-200">
                                {selectedTransaction.keterangan || '-'}
                            </div>
                        </div>

                        <div className="flex justify-end pt-1">
                            <button
                                type="button"
                                onClick={() => setSelectedTransaction(null)}
                                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium cursor-pointer"
                            >
                                Tutup
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 6. QUICK-ADD SUPPLIER MODAL */}
            {showSupplierModal && (
                <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
                    <form
                        onSubmit={handleQuickAddSupplier}
                        className="bg-[#0e1626] border border-slate-700 rounded-2xl p-6 max-w-md w-full space-y-4"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-white">Tambah Supplier Baru</h3>
                            <button
                                type="button"
                                onClick={() => setShowSupplierModal(false)}
                                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div>
                            <label className="block text-xs text-slate-400 mb-1">
                                Nama Supplier *
                            </label>
                            <input
                                type="text"
                                required
                                value={supplierForm.nama_supplier}
                                onChange={(e) =>
                                    setSupplierForm((p) => ({
                                        ...p,
                                        nama_supplier: e.target.value,
                                    }))
                                }
                                placeholder="Contoh: PT Baja Perkasa"
                                className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                            />
                        </div>

                        <div>
                            <label className="block text-xs text-slate-400 mb-1">Kontak</label>
                            <input
                                type="text"
                                value={supplierForm.kontak}
                                onChange={(e) =>
                                    setSupplierForm((p) => ({ ...p, kontak: e.target.value }))
                                }
                                placeholder="0812..."
                                className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                            />
                        </div>

                        <div>
                            <label className="block text-xs text-slate-400 mb-1">Alamat</label>
                            <input
                                type="text"
                                value={supplierForm.alamat}
                                onChange={(e) =>
                                    setSupplierForm((p) => ({ ...p, alamat: e.target.value }))
                                }
                                placeholder="Alamat supplier"
                                className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setShowSupplierModal(false)}
                                className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-300 cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={savingSupplier}
                                className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                            >
                                {savingSupplier ? 'Menyimpan...' : 'Simpan Supplier'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* 6. QUICK-ADD MATERIAL & CATEGORY MODAL */}
            {showMaterialModal && (
                <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
                    <form
                        onSubmit={handleQuickAddMaterial}
                        className="bg-[#0e1626] border border-slate-700 rounded-2xl p-6 max-w-md w-full space-y-4"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-white">Tambah Material Baru</h3>
                            <button
                                type="button"
                                onClick={() => setShowMaterialModal(false)}
                                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div>
                            <label className="block text-xs text-slate-400 mb-1">
                                Kode Material (Opsional)
                            </label>
                            <input
                                type="text"
                                value={materialForm.kode_material}
                                onChange={(e) =>
                                    setMaterialForm((p) => ({
                                        ...p,
                                        kode_material: e.target.value,
                                    }))
                                }
                                placeholder="SMN-50"
                                className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                            />
                        </div>

                        <div>
                            <label className="block text-xs text-slate-400 mb-1">
                                Nama Material *
                            </label>
                            <input
                                type="text"
                                required
                                value={materialForm.nama_material}
                                onChange={(e) =>
                                    setMaterialForm((p) => ({
                                        ...p,
                                        nama_material: e.target.value,
                                    }))
                                }
                                placeholder="Semen Gresik 50kg"
                                className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                    Satuan *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={materialForm.satuan}
                                    onChange={(e) =>
                                        setMaterialForm((p) => ({ ...p, satuan: e.target.value }))
                                    }
                                    placeholder="Zak / Batang / M3"
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                    Kategori
                                </label>
                                <select
                                    value={materialForm.kategori}
                                    onChange={(e) =>
                                        setMaterialForm((p) => ({
                                            ...p,
                                            kategori: e.target.value,
                                        }))
                                    }
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                                >
                                    {categories.map((cat) => (
                                        <option key={cat} value={cat}>
                                            {cat}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3 space-y-2">
                            <label className="block text-[11px] text-slate-400">
                                Tambah Kategori Baru
                            </label>
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    value={newCategoryInput}
                                    onChange={(e) => setNewCategoryInput(e.target.value)}
                                    placeholder="Nama kategori baru..."
                                    className="flex-1 bg-[#0e1626] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                                />
                                <button
                                    type="button"
                                    onClick={handleAddCategory}
                                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300 font-medium cursor-pointer"
                                >
                                    Tambah
                                </button>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setShowMaterialModal(false)}
                                className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-300 cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={savingMaterial}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                            >
                                {savingMaterial ? 'Menyimpan...' : 'Simpan Material'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}