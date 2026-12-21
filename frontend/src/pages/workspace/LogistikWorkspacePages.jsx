import { useEffect, useState, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
    Truck,
    Package,
    Plus,
    Pencil,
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
    AlertTriangle,
    Download,
    FileSpreadsheet,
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
import MaterialAutocompleteInput from '../../components/MaterialAutocompleteInput';
import { useToast } from '../../context/toastContext';
import TablePagination from '../../components/TablePagination';
import StableTableWrapper from '../../components/StableTableWrapper';
import useTablePagination from '../../hooks/useTablePagination';

function formatTodayDate() {
    return new Date().toISOString().slice(0, 10);
}

function normalizeMaterialLabel(value) {
    return String(value || '')
        .trim()
        .replace(/\s+/g, ' ');
}

function createLineItem() {
    return {
        uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kode_material: '',
        nama_material: '',
        satuan: 'Unit',
        jumlah_material: '',
    };
}

function formatMosDate(raw) {
    const iso = String(raw || '').slice(0, 10);
    if (!iso || iso === '-') return '-';
    const dt = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

function formatMosQty(value) {
    const num = Number(value || 0);
    if (!Number.isFinite(num)) return '0';
    return num.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

function normalizeSectionKey(rawSection = 'overview') {
    const key = String(rawSection || 'overview').trim().toLowerCase();
    if (key === 'mos') return 'mos';
    if (key === 'material-in' || key === 'incoming') return 'material-in';
    if (key === 'mos-history' || key === 'history') return 'mos-history';
    if (key === 'reports' || key === 'material-report' || key === 'mos-recap' || key === 'recap') {
        return 'reports';
    }
    if (key === 'materials' || key === 'material-crud' || key === 'kelola-material') {
        return 'materials';
    }
    if (key === 'project-access' || key === 'project-info' || key === 'projects') {
        return 'project-access';
    }
    if (key === 'analytics' || key === 'project-analytics') return 'analytics';
    return 'overview';
}

const COMMON_MATERIAL_UNITS = [
    'Unit',
    'Sak',
    'Batang',
    'Kg',
    'Ton',
    'M3',
    'M2',
    'M',
    'Liter',
    'Pcs',
    'Box',
    'Set',
    'Roll',
    'Lembar',
];

export default function LogistikWorkspacePages({ section = 'overview' }) {
    const { projectId, project, buildings, members, activitySummary } = useProjectWorkspace();

    const activeSection = normalizeSectionKey(section);
    const [mosSubTab, setMosSubTab] = useState(() =>
        activeSection === 'materials' ? 'materials' : 'material-in'
    );

    const isMosManagementView =
        activeSection === 'mos' || activeSection === 'material-in' || activeSection === 'materials';
    const effectiveMosTab =
        activeSection === 'materials'
            ? 'materials'
            : activeSection === 'material-in'
              ? 'material-in'
              : mosSubTab;

    const [assignedProjects, setAssignedProjects] = useState([]);
    const [mosRows, setMosRows] = useState([]);
    const [suppliers, setSuppliers] = useState([]);

    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [exportingFormat, setExportingFormat] = useState('');
    const [reportSearch, setReportSearch] = useState('');
    const [reportSortBy, setReportSortBy] = useState('newest');
    const [feedback, setFeedback] = useState({ type: '', text: '' });
    const { showSuccess, showWarning, showInfo, notifyApiError } = useToast();

    // 3. Material Incoming form state
    const [tanggalKedatangan, setTanggalKedatangan] = useState(() => formatTodayDate());
    const [supplierId, setSupplierId] = useState('');
    const [noSuratJalan, setNoSuratJalan] = useState('');
    const [keterangan, setKeterangan] = useState('');
    const [dokumentasiFiles, setDokumentasiFiles] = useState([]);
    const [lineItems, setLineItems] = useState(() => [createLineItem()]);

    // 6. Inline Quick-Add Supplier Modal state
    const [showSupplierModal, setShowSupplierModal] = useState(false);
    const [supplierForm, setSupplierForm] = useState({
        nama_supplier: '',
        kontak: '',
        alamat: '',
    });
    const [savingSupplier, setSavingSupplier] = useState(false);

    const [materialsRefreshKey, setMaterialsRefreshKey] = useState(0);

    // 4. MOS History filter & detail modal state
    const [searchMaterialQuery, setSearchMaterialQuery] = useState('');
    const [supplierFilter, setSupplierFilter] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [selectedTransaction, setSelectedTransaction] = useState(null);
    const [mosRecapBackend, setMosRecapBackend] = useState([]);
    const [loadingRecap, setLoadingRecap] = useState(false);

    // Kelola Material (berbasis tabel mos) state
    const [kmViewMode, setKmViewMode] = useState('transactions');
    const [kmSearchInput, setKmSearchInput] = useState('');
    const [kmSearch, setKmSearch] = useState('');
    const [kmProjectFilter, setKmProjectFilter] = useState(() =>
        projectId ? String(projectId) : 'all'
    );
    const [kmPage, setKmPage] = useState(1);
    const [kmLimit, setKmLimit] = useState(10);
    const [kmRecapRows, setKmRecapRows] = useState([]);
    const [kmRecapPagination, setKmRecapPagination] = useState({
        page: 1,
        limit: 10,
        total: 0,
        total_pages: 1,
    });
    const [kmTxRows, setKmTxRows] = useState([]);
    const [kmTxPagination, setKmTxPagination] = useState({
        page: 1,
        limit: 10,
        total: 0,
        total_pages: 1,
    });
    const [kmLoading, setKmLoading] = useState(false);

    // Kelola Material modals state
    const [kmGroupModal, setKmGroupModal] = useState({
        open: false,
        group: null,
        rows: [],
        loading: false,
    });

    const [kmEditTx, setKmEditTx] = useState(null);
    const [kmEditForm, setKmEditForm] = useState({
        proyek_id: '',
        nama_material: '',
        kode_material: '',
        satuan: 'Unit',
        jumlah_masuk: '',
        jumlah_terpakai: '0',
        tanggal_masuk: formatTodayDate(),
        supplier_id: '',
        no_surat_jalan: '',
        keterangan: '',
    });
    const [kmSubmittingEdit, setKmSubmittingEdit] = useState(false);

    const [kmDeleteTx, setKmDeleteTx] = useState(null);
    const [kmSubmittingDelete, setKmSubmittingDelete] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => {
            setKmSearch(kmSearchInput.trim());
            setKmPage(1);
        }, 250);
        return () => clearTimeout(timer);
    }, [kmSearchInput]);

    const isKelolaMaterialsActive = isMosManagementView && effectiveMosTab === 'materials';

    const loadKelolaMaterialData = useCallback(async (signal) => {
        if (!isKelolaMaterialsActive) return;
        setKmLoading(true);
        try {
            const baseParams = new URLSearchParams();
            if (kmProjectFilter && kmProjectFilter !== 'all') {
                baseParams.set('proyek_id', String(kmProjectFilter));
            }
            if (kmSearch) {
                baseParams.set('q', kmSearch);
            }
            baseParams.set('page', String(kmPage));
            baseParams.set('limit', String(kmLimit));

            if (kmViewMode === 'recap') {
                const res = await apiClient.get(
                    `/api/fitur/mos/recap?${baseParams.toString()}`,
                    signal ? { signal } : undefined
                );
                if (signal?.aborted) return;
                const rows = Array.isArray(res.data?.data) ? res.data.data : [];
                const pag = res.data?.pagination || {
                    page: 1,
                    limit: 10,
                    total: rows.length,
                    total_pages: 1,
                };
                setKmRecapRows(rows);
                setKmRecapPagination(pag);
            } else {
                const res = await apiClient.get(
                    `/api/fitur/mos/transactions?${baseParams.toString()}`,
                    signal ? { signal } : undefined
                );
                if (signal?.aborted) return;
                const rows = Array.isArray(res.data?.data) ? res.data.data : [];
                const pag = res.data?.pagination || {
                    page: 1,
                    limit: 10,
                    total: rows.length,
                    total_pages: 1,
                };
                setKmTxRows(rows);
                setKmTxPagination(pag);
            }
        } catch (err) {
            if (signal?.aborted || err?.code === 'ERR_CANCELED') return;
            notifyApiError(err, 'Gagal memuat data material MOS dari server.', {
                replaceKey: 'logistik-mos-load',
            });
        } finally {
            if (!signal?.aborted) {
                setKmLoading(false);
            }
        }
    }, [isKelolaMaterialsActive, kmViewMode, kmProjectFilter, kmSearch, kmPage, kmLimit, notifyApiError]);

    useEffect(() => {
        const controller = new AbortController();
        loadKelolaMaterialData(controller.signal);
        return () => controller.abort();
    }, [loadKelolaMaterialData]);

    const openGroupTransactionsModal = useCallback(
        async (recapRow) => {
            if (!recapRow) return;
            setKmGroupModal({
                open: true,
                group: recapRow,
                rows: [],
                loading: true,
            });
            try {
                const params = new URLSearchParams();
                params.set('proyek_id', String(recapRow.proyek_id));
                params.set('nama_material', recapRow.nama_material || '');
                params.set('kode_material', recapRow.kode_material || '-');
                params.set('satuan', recapRow.satuan || 'Unit');
                params.set('limit', '100');

                const res = await apiClient.get(
                    `/api/fitur/mos/transactions?${params.toString()}`
                );
                const txList = Array.isArray(res.data?.data) ? res.data.data : [];
                setKmGroupModal({
                    open: true,
                    group: recapRow,
                    rows: txList,
                    loading: false,
                });
            } catch (err) {
                notifyApiError(err, 'Gagal memuat rincian transaksi material.');
                setKmGroupModal((prev) => ({ ...prev, loading: false }));
            }
        },
        [notifyApiError]
    );

    const handleOpenKmEdit = (txRow) => {
        if (!txRow) return;
        const dateVal = String(
            txRow.tanggal_masuk || txRow.tanggal_update || formatTodayDate()
        ).slice(0, 10);
        setKmEditTx(txRow);
        setKmEditForm({
            proyek_id: String(txRow.proyek_id || projectId || ''),
            nama_material: txRow.nama_material || '',
            kode_material: txRow.kode_material || '',
            satuan: txRow.satuan || 'Unit',
            jumlah_masuk: String(txRow.jumlah_masuk ?? txRow.jumlah ?? ''),
            jumlah_terpakai: String(txRow.jumlah_terpakai ?? 0),
            tanggal_masuk: dateVal,
            supplier_id: txRow.supplier_id ? String(txRow.supplier_id) : '',
            no_surat_jalan: txRow.no_surat_jalan || '',
            keterangan: txRow.keterangan || '',
        });
    };

    const loadMosRecap = useCallback(async () => {
        if (!projectId) return;
        setLoadingRecap(true);
        try {
            const params = new URLSearchParams();
            params.set('proyek_id', String(projectId));
            if (dateFrom) params.set('date_from', dateFrom);
            if (dateTo) params.set('date_to', dateTo);
            if (supplierFilter) params.set('supplier_id', supplierFilter);
            if (searchMaterialQuery.trim()) params.set('q', searchMaterialQuery.trim());

            const res = await apiClient.get(`/api/fitur/mos/recap?${params.toString()}`);
            const list = Array.isArray(res.data?.data) ? res.data.data : [];
            setMosRecapBackend(list);
        } catch {
            setMosRecapBackend([]);
        } finally {
            setLoadingRecap(false);
        }
    }, [projectId, dateFrom, dateTo, supplierFilter, searchMaterialQuery]);

    useEffect(() => {
        const timer = setTimeout(() => {
            loadMosRecap();
        }, 250);
        return () => clearTimeout(timer);
    }, [loadMosRecap]);

    const loadLogistikData = useCallback(async () => {
        if (!projectId) return;
        setLoading(true);
        try {
            const [mosRes, supRes, projRes] = await Promise.all([
                apiClient
                    .get(`/api/fitur/mos?proyek_id=${encodeURIComponent(projectId)}`)
                    .catch(() => ({ data: [] })),
                apiClient.get('/api/fitur/suppliers').catch(() => ({ data: { data: [] } })),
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
            const rawProj = Array.isArray(projRes.data?.data)
                ? projRes.data.data
                : Array.isArray(projRes.data)
                  ? projRes.data
                  : [];

            setMosRows(rawMos);
            setSuppliers(rawSup);
            setAssignedProjects(rawProj);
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
        setKmProjectFilter((prev) =>
            prev === 'all' ? 'all' : String(projectId || prev || 'all')
        );
        loadLogistikData();
    }, [projectId, loadLogistikData]);

    const refreshAllMaterialViews = useCallback(
        async (reopenGroup = null) => {
            setMaterialsRefreshKey((k) => k + 1);
            await Promise.all([
                loadLogistikData(),
                loadMosRecap(),
                loadKelolaMaterialData(),
            ]);
            if (reopenGroup) {
                const params = new URLSearchParams();
                params.set('proyek_id', String(reopenGroup.proyek_id));
                params.set('nama_material', reopenGroup.nama_material || '');
                params.set('kode_material', reopenGroup.kode_material || '-');
                params.set('satuan', reopenGroup.satuan || 'Unit');
                params.set('limit', '100');
                try {
                    const res = await apiClient.get(
                        `/api/fitur/mos/transactions?${params.toString()}`
                    );
                    const txList = Array.isArray(res.data?.data) ? res.data.data : [];
                    if (txList.length === 0) {
                        setKmGroupModal({ open: false, group: null, rows: [], loading: false });
                    } else {
                        setKmGroupModal({
                            open: true,
                            group: reopenGroup,
                            rows: txList,
                            loading: false,
                        });
                    }
                } catch {
                    setKmGroupModal((prev) => ({ ...prev, loading: false }));
                }
            }
        },
        [loadLogistikData, loadMosRecap, loadKelolaMaterialData]
    );

    const handleSubmitKmEdit = async (e) => {
        e.preventDefault();
        if (!kmEditTx || kmSubmittingEdit) return;
        const targetProyekId = Number(kmEditForm.proyek_id);
        const nama = normalizeMaterialLabel(kmEditForm.nama_material);
        const satuan = normalizeMaterialLabel(kmEditForm.satuan);
        const masuk = Number(kmEditForm.jumlah_masuk);
        const terpakai = Number(kmEditForm.jumlah_terpakai || 0);

        if (!Number.isInteger(targetProyekId) || targetProyekId <= 0) {
            showWarning('Proyek tidak valid.');
            return;
        }
        if (!nama) {
            showWarning('Nama material wajib diisi.');
            return;
        }
        if (!satuan) {
            showWarning('Satuan wajib diisi.');
            return;
        }
        if (!Number.isFinite(masuk) || masuk <= 0) {
            showWarning('Jumlah masuk harus lebih dari 0.');
            return;
        }
        if (!Number.isFinite(terpakai) || terpakai < 0) {
            showWarning('Jumlah terpakai tidak valid.');
            return;
        }
        if (terpakai > masuk) {
            showWarning(
                `Jumlah terpakai (${terpakai}) tidak boleh melebihi jumlah masuk (${masuk}).`
            );
            return;
        }

        const selectedSup = suppliers.find(
            (s) => String(s.id) === String(kmEditForm.supplier_id)
        );

        setKmSubmittingEdit(true);
        try {
            const res = await apiClient.put(`/api/fitur/mos/${kmEditTx.id}`, {
                proyek_id: targetProyekId,
                nama_material: nama,
                kode_material: kmEditForm.kode_material.trim() || null,
                satuan,
                jumlah_masuk: masuk,
                jumlah_terpakai: terpakai,
                tanggal_masuk: kmEditForm.tanggal_masuk,
                tanggal_update: kmEditForm.tanggal_masuk,
                supplier_id: kmEditForm.supplier_id ? Number(kmEditForm.supplier_id) : null,
                nama_supplier: selectedSup ? selectedSup.nama_supplier : null,
                no_surat_jalan: kmEditForm.no_surat_jalan.trim() || null,
                keterangan: kmEditForm.keterangan.trim() || null,
            });
            showSuccess(
                res.data?.message || `Transaksi "${nama}" (#${kmEditTx.id}) berhasil diperbarui.`,
                { replaceKey: 'logistik-mos-crud' }
            );
            const activeGroup = kmGroupModal.open ? kmGroupModal.group : null;
            setKmEditTx(null);
            await refreshAllMaterialViews(activeGroup);
        } catch (err) {
            notifyApiError(err, 'Gagal memperbarui transaksi material MOS.', {
                replaceKey: 'logistik-mos-crud',
            });
        } finally {
            setKmSubmittingEdit(false);
        }
    };

    const handleConfirmKmDelete = async () => {
        if (!kmDeleteTx || kmSubmittingDelete) return;
        setKmSubmittingDelete(true);
        try {
            const res = await apiClient.delete(`/api/fitur/mos/${kmDeleteTx.id}`);
            showSuccess(
                res.data?.message ||
                    `Transaksi "${kmDeleteTx.nama_material}" (#${kmDeleteTx.id}) berhasil dihapus.`,
                { replaceKey: 'logistik-mos-crud' }
            );
            const activeGroup = kmGroupModal.open ? kmGroupModal.group : null;
            setKmDeleteTx(null);
            await refreshAllMaterialViews(activeGroup);
        } catch (err) {
            notifyApiError(err, 'Gagal menghapus transaksi material MOS.', {
                replaceKey: 'logistik-mos-crud',
            });
        } finally {
            setKmSubmittingDelete(false);
        }
    };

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

    // 5. MOS Recap per proyek & berdasarkan jenis material + satuan
    const mosRecap = useMemo(() => {
        if (mosRecapBackend.length > 0 && !dateFrom && !dateTo && !supplierFilter && !searchMaterialQuery.trim()) {
            return mosRecapBackend.map((r) => ({
                key: r.key,
                proyek_id: r.proyek_id || projectId,
                proyek_nama: r.nama_proyek || project?.nama_proyek || `Proyek #${projectId}`,
                kode_material: r.kode_material || '-',
                nama_material: r.nama_material || 'Material',
                satuan: r.satuan || 'Unit',
                total_masuk: Number(r.total_jumlah_masuk || 0),
                total_terpakai: Number(r.total_jumlah_terpakai || 0),
                has_usage_data: Number(r.total_jumlah_terpakai || 0) > 0,
                sisa: Number(r.total_sisa || 0),
                transaksi_count: Number(r.transaksi_count || 0),
            }));
        }

        const map = new Map();
        enrichedMos.forEach((r) => {
            const projKey = String(r.proyek_id || projectId || '');
            const kodeKey = String(r.kode_material || '').trim().toUpperCase();
            const matKey = `${kodeKey}|${String(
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
    }, [mosRecapBackend, enrichedMos, projectId, project?.nama_proyek, dateFrom, dateTo, supplierFilter, searchMaterialQuery]);

    // Rekap MOS terfilter (dari endpoint SQL GROUP BY backend atau fallback lokal jika filter client)
    const filteredRecapRows = useMemo(() => {
        if (mosRecapBackend.length > 0) {
            return mosRecapBackend.map((r) => ({
                key: r.key,
                proyek_id: r.proyek_id || projectId,
                proyek_nama: r.nama_proyek || project?.nama_proyek || `Proyek #${projectId}`,
                kode_material: r.kode_material || '-',
                nama_material: r.nama_material || 'Material',
                satuan: r.satuan || 'Unit',
                total_masuk: Number(r.total_jumlah_masuk || 0),
                total_terpakai: Number(r.total_jumlah_terpakai || 0),
                has_usage_data: Number(r.total_jumlah_terpakai || 0) > 0,
                sisa: Number(r.total_sisa || 0),
                transaksi_count: Number(r.transaksi_count || 0),
            }));
        }
        return [];
    }, [mosRecapBackend, projectId, project?.nama_proyek]);

    const recapTotalsByUnit = useMemo(() => {
        const unitMap = new Map();
        filteredRecapRows.forEach((m) => {
            const unit = String(m.satuan || 'Unit').trim() || 'Unit';
            const curr = unitMap.get(unit.toLowerCase()) || {
                satuan: unit,
                total_masuk: 0,
                total_terpakai: 0,
                total_sisa: 0,
                jenis_count: 0,
            };
            curr.total_masuk += Number(m.total_masuk || 0);
            curr.total_terpakai += Number(m.total_terpakai || 0);
            curr.total_sisa += Number(m.sisa || 0);
            curr.jenis_count += 1;
            unitMap.set(unit.toLowerCase(), curr);
        });
        return Array.from(unitMap.values());
    }, [filteredRecapRows]);

    const overviewMosPagination = useTablePagination(enrichedMos, {
        resetKey: `${projectId}`,
    });
    const historyFilterKey = `${projectId}-${searchMaterialQuery}-${supplierFilter}-${dateFrom}-${dateTo}`;
    const historyRecapPagination = useTablePagination(filteredRecapRows, {
        resetKey: historyFilterKey,
    });
    const mosRecapPagination = useTablePagination(mosRecap, {
        resetKey: `${projectId}`,
    });
    const groupModalPagination = useTablePagination(kmGroupModal.rows || [], {
        resetKey: `${kmGroupModal.group?.key || ''}`,
    });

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
            material: `${m.nama_material} (${m.satuan || 'Unit'})`,
            masuk: Number(m.total_masuk.toFixed(2)),
            terpakai: Number((m.has_usage_data ? m.total_terpakai : 0).toFixed(2)),
            sisa: Number(m.sisa.toFixed(2)),
        }));

        const recentActivities = [...enrichedMos]
            .sort((a, b) => b.tanggal_efektif.localeCompare(a.tanggal_efektif))
            .slice(0, 6);

        return {
            totalItems: enrichedMos.length,
            totalKedatangan: enrichedMos.length,
            totalJenisMaterial: mosRecap.length,
            totalMasuk: Number(totalMasuk.toFixed(2)),
            hasAnyUsage,
            totalTerpakai: totalTerpakai !== null ? Number(totalTerpakai.toFixed(2)) : 0,
            totalSisa: Number(totalSisa.toFixed(2)),
            periodChart: Array.from(periodMap.values()),
            byMaterialTypeChart,
            recentActivities,
        };
    }, [enrichedMos, mosRecap]);

    const filteredReportRows = useMemo(() => {
        const q = reportSearch.trim().toLowerCase();
        const base = q
            ? enrichedMos.filter(
                  (r) =>
                      String(r.nama_material || '').toLowerCase().includes(q) ||
                      String(r.kode_material || '').toLowerCase().includes(q) ||
                      String(r.satuan || '').toLowerCase().includes(q) ||
                      String(r.nama_supplier || '').toLowerCase().includes(q)
              )
            : enrichedMos;

        return [...base].sort((a, b) => {
            if (reportSortBy === 'name_asc') {
                return String(a.nama_material || '').localeCompare(String(b.nama_material || ''), 'id');
            }
            if (reportSortBy === 'sisa_desc') {
                return Number(b.sisa_num || 0) - Number(a.sisa_num || 0);
            }
            if (reportSortBy === 'masuk_desc') {
                return Number(b.masuk_num || 0) - Number(a.masuk_num || 0);
            }
            return Number(b.id || 0) - Number(a.id || 0);
        });
    }, [enrichedMos, reportSearch, reportSortBy]);

    const reportMosPagination = useTablePagination(filteredReportRows, {
        resetKey: `${projectId}-${reportSearch}-${reportSortBy}`,
    });

    const handleExportReport = async (format) => {
        if (!projectId) return;
        setExportingFormat(format);
        try {
            const endpoint =
                format === 'pdf' ? '/api/fitur/mos/export/pdf' : '/api/fitur/mos/export/excel';
            const res = await apiClient.get(`${endpoint}?proyek_id=${encodeURIComponent(projectId)}`, {
                responseType: 'blob',
            });
            const ext = format === 'pdf' ? 'pdf' : 'xlsx';
            const mime =
                format === 'pdf'
                    ? 'application/pdf'
                    : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
            const url = window.URL.createObjectURL(new Blob([res.data], { type: mime }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `MOS_${(project?.nama_proyek || `Proyek_${projectId}`).replace(/\s+/g, '_')}.${ext}`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
            showSuccess(`Laporan MOS (${ext.toUpperCase()}) berhasil diunduh.`);
        } catch (err) {
            notifyApiError(err, `Gagal mengunduh laporan MOS (${format.toUpperCase()}).`);
        } finally {
            setExportingFormat('');
        }
    };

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

    const historyTxPagination = useTablePagination(filteredHistory, {
        resetKey: historyFilterKey,
    });

    const addLineItem = () => {
        setLineItems((prev) => [...prev, createLineItem()]);
    };

    const removeLineItem = (uid) => {
        if (lineItems.length <= 1) return;
        setLineItems((prev) => prev.filter((item) => item.uid !== uid));
    };

    const updateLineItem = (uid, field, value) => {
        setLineItems((prev) =>
            prev.map((item) => {
                if (item.uid !== uid) return item;
                if (field === 'master_material_object' && value && typeof value === 'object') {
                    return {
                        ...item,
                        kode_material: value.kode_material || '',
                        nama_material: value.nama_material || '',
                        satuan: value.satuan || 'Unit',
                    };
                }
                return { ...item, [field]: value };
            })
        );
    };

    // 6. Quick-Add Supplier Baru (cegah duplikat & otomatis pilih)
    const handleQuickAddSupplier = async (e) => {
        e.preventDefault();
        if (savingSupplier) return;
        const cleanName = supplierForm.nama_supplier.trim();
        if (!cleanName) return;

        const existing = suppliers.find(
            (s) => String(s.nama_supplier || '').trim().toLowerCase() === cleanName.toLowerCase()
        );
        if (existing) {
            setSupplierId(String(existing.id));
            setSupplierForm({ nama_supplier: '', kontak: '', alamat: '' });
            setShowSupplierModal(false);
            const infoMsg = `Supplier "${existing.nama_supplier}" sudah terdaftar dan otomatis dipilih.`;
            setFeedback({
                type: 'success',
                text: infoMsg,
            });
            showInfo(infoMsg);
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
            const okMsg = res.data?.message || 'Supplier baru berhasil ditambahkan dan dipilih.';
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg);
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Gagal menambahkan supplier baru.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        } finally {
            setSavingSupplier(false);
        }
    };

    // 3. Validasi & simpan penerimaan material (/projects/:projectId/mos)
    const handleSubmitIncoming = async (e) => {
        e.preventDefault();
        if (submitting) return;

        const assignedProjectIds = new Set(
            assignedProjects.map((p) => Number(p?.id)).filter((id) => Number.isFinite(id) && id > 0)
        );
        const numericProjectId = Number(projectId);

        if (!numericProjectId || !Number.isFinite(numericProjectId)) {
            const msg = 'Proyek penugasan tidak valid.';
            setFeedback({ type: 'error', text: msg });
            showWarning(msg);
            return;
        }
        if (assignedProjectIds.size > 0 && !assignedProjectIds.has(numericProjectId)) {
            const msg = 'Proyek yang dipilih tidak sesuai dengan penugasan Anda.';
            setFeedback({
                type: 'error',
                text: msg,
            });
            showWarning(msg);
            return;
        }

        if (!tanggalKedatangan || Number.isNaN(Date.parse(tanggalKedatangan))) {
            const msg = 'Tanggal kedatangan harus valid.';
            setFeedback({ type: 'error', text: msg });
            showWarning(msg);
            return;
        }

        if (supplierId) {
            const isValidSupplier = suppliers.some((s) => String(s.id) === String(supplierId));
            if (!isValidSupplier) {
                const msg = 'Supplier yang dipilih tidak valid.';
                setFeedback({ type: 'error', text: msg });
                showWarning(msg);
                return;
            }
        }

        for (let i = 0; i < lineItems.length; i += 1) {
            const item = lineItems[i];
            const nama = String(item.nama_material || '').trim();
            const satuan = String(item.satuan || '').trim();
            const qty = Number(item.jumlah_material);

            if (!nama) {
                const msg = `Nama material pada baris #${i + 1} wajib diisi.`;
                setFeedback({
                    type: 'error',
                    text: msg,
                });
                showWarning(msg);
                return;
            }
            if (!satuan) {
                const msg = `Satuan pada baris #${i + 1} wajib diisi.`;
                setFeedback({
                    type: 'error',
                    text: msg,
                });
                showWarning(msg);
                return;
            }
            if (!Number.isFinite(qty) || qty <= 0) {
                const msg = `Jumlah material pada baris #${i + 1} harus berupa angka positif (> 0).`;
                setFeedback({
                    type: 'error',
                    text: msg,
                });
                showWarning(msg);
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
                items: lineItems.map((it) => {
                    const normalizedInputName = normalizeMaterialLabel(it.nama_material);
                    const normalizedInputSatuan = normalizeMaterialLabel(it.satuan);
                    const matchedMos =
                        mosRows.find(
                            (m) =>
                                normalizeMaterialLabel(m.nama_material).toLowerCase() ===
                                    normalizedInputName.toLowerCase() &&
                                (!normalizedInputSatuan ||
                                    normalizeMaterialLabel(m.satuan).toLowerCase() ===
                                        normalizedInputSatuan.toLowerCase())
                        ) ||
                        mosRows.find(
                            (m) =>
                                normalizeMaterialLabel(m.nama_material).toLowerCase() ===
                                normalizedInputName.toLowerCase()
                        );
                    const resolvedName = matchedMos
                        ? normalizeMaterialLabel(matchedMos.nama_material)
                        : normalizedInputName;
                    const resolvedCode =
                        it.kode_material.trim() || matchedMos?.kode_material || null;
                    const resolvedSatuan =
                        normalizedInputSatuan || matchedMos?.satuan || 'Unit';
                    return {
                        kode_material: resolvedCode,
                        nama_material: resolvedName,
                        satuan: resolvedSatuan,
                        jumlah_material: Number(it.jumlah_material),
                        jumlah_masuk: Number(it.jumlah_material),
                    };
                }),
            };

            const res = await apiClient.post('/api/fitur/mos/incoming-batch', payload);

            setNoSuratJalan('');
            setKeterangan('');
            setDokumentasiFiles([]);
            setLineItems([createLineItem()]);
            setMaterialsRefreshKey((k) => k + 1);
            const okMsg =
                res.data?.message ||
                'Penerimaan material berhasil disimpan ke database.';
            setFeedback({
                type: 'success',
                text: okMsg,
            });
            showSuccess(okMsg, { replaceKey: 'logistik-mos-crud' });
            await Promise.all([loadLogistikData(), loadMosRecap()]);
        } catch (err) {
            const errMsg =
                err?.response?.data?.message ||
                'Gagal menyimpan data penerimaan material.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg, { replaceKey: 'logistik-mos-crud' });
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
            {/* 1. DASHBOARD OVERVIEW — Diselaraskan dengan Dashboard Overview Admin */}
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
                                onClick={() => loadLogistikData()}
                                disabled={loading}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-xs text-slate-200 cursor-pointer"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                                <span>Refresh</span>
                            </button>
                        </div>

                        {summary.byMaterialTypeChart.length === 0 ? (
                            <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                                {loading
                                    ? 'Memuat data grafik MOS...'
                                    : 'Belum ada data MOS untuk ditampilkan pada grafik.'}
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

            {/* 2. PROJECT ACCESS / INFORMASI PROYEK */}
            {activeSection === 'project-access' && (
                <ProjectInfoSummaryGrid
                    project={project}
                    projectId={projectId}
                    buildings={buildings}
                    members={members}
                    activitySummary={activitySummary}
                    assignedProjects={assignedProjects}
                />
            )}

            {/* 2B & 3. MOS MANAGEMENT — Referensi Logistik (Material Masuk + Kelola Material) */}
            {isMosManagementView && (
                <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center shrink-0">
                            <Package className="w-4 h-4 text-blue-400" />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-white">MOS Management</h2>
                            <p className="text-[11px] text-slate-400">
                                Pencatatan material masuk (multi-item) dan pengelolaan data transaksi MOS.
                            </p>
                        </div>
                    </div>
                    <div
                        role="tablist"
                        aria-label="Submenu MOS Management"
                        className="inline-flex p-1 rounded-xl bg-[#131c2e] border border-slate-800"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={effectiveMosTab === 'material-in'}
                            onClick={() => setMosSubTab('material-in')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                effectiveMosTab === 'material-in'
                                    ? 'bg-blue-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Material Masuk</span>
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={effectiveMosTab === 'materials'}
                            onClick={() => setMosSubTab('materials')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                effectiveMosTab === 'materials'
                                    ? 'bg-blue-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            <Boxes className="w-3.5 h-3.5" />
                            <span>Kelola Material</span>
                        </button>
                    </div>
                </div>
            )}

            {/* 2B. KELOLA MATERIAL (BERBASIS TABEL MOS) */}
            {isMosManagementView && effectiveMosTab === 'materials' && (
                <div className="space-y-5">
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                                <Boxes className="w-5 h-5" />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-white">
                                    Kelola Material Proyek (MOS)
                                </h2>
                                <p className="text-xs text-slate-400 mt-0.5">
                                    Kelola perubahan atau penghapusan per transaksi material pada tabel MOS. Penambahan material baru dilakukan melalui menu Material Masuk.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <button
                                type="button"
                                onClick={() => loadKelolaMaterialData()}
                                disabled={kmLoading}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-xs font-medium text-slate-200 cursor-pointer"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${kmLoading ? 'animate-spin' : ''}`} />
                                <span>Refresh</span>
                            </button>
                        </div>
                    </div>

                    {/* Filter, Pencarian, dan Mode Tampilan */}
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex flex-col sm:flex-row flex-1 gap-3">
                            <div className="relative flex-1 min-w-[220px]">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={kmSearchInput}
                                    onChange={(e) => setKmSearchInput(e.target.value)}
                                    placeholder="Cari nama material, kode material, atau surat jalan..."
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
                                />
                            </div>

                            <select
                                value={kmProjectFilter}
                                onChange={(e) => {
                                    setKmProjectFilter(e.target.value);
                                    setKmPage(1);
                                }}
                                className="bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none sm:w-64"
                            >
                                <option value="all">Semua Proyek Penugasan</option>
                                {(assignedProjects.length > 0
                                    ? assignedProjects
                                    : [project].filter(Boolean)
                                ).map((p) => (
                                    <option key={p.id} value={String(p.id)}>
                                        {p.nama_proyek || `Proyek #${p.id}`}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="inline-flex p-1 rounded-xl bg-[#131c2e] border border-slate-800 self-start">
                            <button
                                type="button"
                                onClick={() => {
                                    setKmViewMode('transactions');
                                    setKmPage(1);
                                }}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                    kmViewMode === 'transactions'
                                        ? 'bg-cyan-600 text-white'
                                        : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                Daftar Transaksi MOS
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setKmViewMode('recap');
                                    setKmPage(1);
                                }}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                    kmViewMode === 'recap'
                                        ? 'bg-cyan-600 text-white'
                                        : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                Rekap Material
                            </button>
                        </div>
                    </div>

                    {/* TABEL REKAP MATERIAL */}
                    {kmViewMode === 'recap' && (
                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                                <div className="text-xs font-bold uppercase tracking-wider text-white">
                                    Rekapitulasi Material ({kmRecapPagination.total})
                                </div>
                                <div className="text-[11px] text-slate-400">
                                    Klik <span className="text-cyan-400 font-semibold">Kelola Transaksi</span> untuk edit/hapus per transaksi
                                </div>
                            </div>

                            <StableTableWrapper
                                limit={kmLimit}
                                totalItems={kmRecapPagination.total || 0}
                                totalPages={kmRecapPagination.total_pages || 1}
                            >
                                <table className="simpro-table min-w-[1120px] text-left text-xs text-slate-300">
                                    <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                        <tr>
                                            <th className="px-4 py-3 w-[5%]">No.</th>
                                            <th className="px-4 py-3 w-[20%]">Nama Material</th>
                                            <th className="px-4 py-3 w-[11%]">Kode</th>
                                            <th className="px-4 py-3 w-[15%]">Proyek</th>
                                            <th className="px-4 py-3 w-[8%] text-center">Satuan</th>
                                            <th className="px-4 py-3 w-[9%] text-right">Masuk</th>
                                            <th className="px-4 py-3 w-[9%] text-right">Terpakai</th>
                                            <th className="px-4 py-3 w-[9%] text-right">Sisa</th>
                                            <th className="px-4 py-3 w-[14%] text-right">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800">
                                        {kmRecapRows.map((row, idx) => {
                                            const rowNo =
                                                (kmRecapPagination.page - 1) *
                                                    kmRecapPagination.limit +
                                                idx +
                                                1;
                                            return (
                                                <tr key={row.key || idx} className="hover:bg-[#131c2e]/60 transition-colors">
                                                    <td className="px-4 py-3 text-slate-400 tabular-nums whitespace-nowrap">
                                                        {rowNo}
                                                    </td>
                                                    <td className="px-4 py-3 font-semibold text-white">
                                                        <div className="break-words">
                                                            {row.nama_material || '-'}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 font-mono text-[11px] text-cyan-300/90">
                                                        <div className="break-words">
                                                            {row.kode_material || '-'}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-slate-200">
                                                        <div className="break-words">
                                                            {row.nama_proyek || '-'}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700/80 text-[11px] font-medium text-slate-200 whitespace-nowrap">
                                                            {row.satuan || 'Unit'}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-right font-semibold text-sky-300 tabular-nums whitespace-nowrap">
                                                        {formatMosQty(row.total_jumlah_masuk)}
                                                    </td>
                                                    <td className="px-4 py-3 text-right text-amber-300 tabular-nums whitespace-nowrap">
                                                        {formatMosQty(row.total_jumlah_terpakai)}
                                                    </td>
                                                    <td className="px-4 py-3 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                                        {formatMosQty(row.total_sisa)}
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() => openGroupTransactionsModal(row)}
                                                            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition"
                                                        >
                                                            <Eye className="w-3.5 h-3.5 shrink-0" />
                                                            <span>Transaksi ({row.transaksi_count || 0})</span>
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {kmRecapRows.length === 0 && (
                                            <tr>
                                                <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                                                    {kmLoading
                                                        ? 'Memuat data material MOS...'
                                                        : 'Belum ada data material MOS sesuai filter.'}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </StableTableWrapper>

                            <TablePagination
                                currentPage={kmRecapPagination.page || kmPage}
                                totalPages={kmRecapPagination.total_pages || 1}
                                totalItems={kmRecapPagination.total || 0}
                                limit={kmLimit}
                                onPageChange={(nextPage) => setKmPage(nextPage)}
                                onLimitChange={(nextLimit) => {
                                    setKmLimit(nextLimit);
                                    setKmPage(1);
                                }}
                            />
                        </div>
                    )}

                    {/* TABEL DAFTAR TRANSAKSI MOS INDIVIDUAL */}
                    {kmViewMode === 'transactions' && (
                        <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                                <div className="text-xs font-bold uppercase tracking-wider text-white">
                                    Daftar Transaksi MOS ({kmTxPagination.total})
                                </div>
                                <div className="text-[11px] text-slate-400">
                                    Setiap baris mewakili satu transaksi masuk pada tabel MOS
                                </div>
                            </div>

                            <StableTableWrapper
                                limit={kmLimit}
                                totalItems={kmTxPagination.total || 0}
                                totalPages={kmTxPagination.total_pages || 1}
                            >
                                <table className="simpro-table min-w-[1220px] text-left text-xs text-slate-300">
                                    <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                        <tr>
                                            <th className="px-3.5 py-3 w-[5%]">ID</th>
                                            <th className="px-3.5 py-3 w-[10%]">Tanggal</th>
                                            <th className="px-3.5 py-3 w-[13%]">Proyek</th>
                                            <th className="px-3.5 py-3 w-[16%]">Nama Material</th>
                                            <th className="px-3.5 py-3 w-[9%]">Kode</th>
                                            <th className="px-3.5 py-3 w-[8%] text-right">Masuk</th>
                                            <th className="px-3.5 py-3 w-[7%] text-right">Terpakai</th>
                                            <th className="px-3.5 py-3 w-[7%] text-right">Sisa</th>
                                            <th className="px-3.5 py-3 w-[11%]">Supplier / SJ</th>
                                            <th className="px-3.5 py-3 w-[14%] text-right">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800">
                                        {kmTxRows.map((tx) => {
                                            const rawDate = String(
                                                tx.tanggal_masuk || tx.tanggal_update || ''
                                            ).slice(0, 10);
                                            const supplierTitle = [
                                                tx.nama_supplier || '-',
                                                tx.no_surat_jalan ? `SJ: ${tx.no_surat_jalan}` : '',
                                            ]
                                                .filter(Boolean)
                                                .join(' · ');
                                            return (
                                                <tr key={tx.id} className="hover:bg-[#131c2e]/60 transition-colors">
                                                    <td className="px-3.5 py-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                                                        #{tx.id}
                                                    </td>
                                                    <td
                                                        className="px-3.5 py-3 tabular-nums whitespace-nowrap text-slate-300"
                                                        title={rawDate}
                                                    >
                                                        {formatMosDate(rawDate)}
                                                    </td>
                                                    <td className="px-3.5 py-3 text-slate-200">
                                                        <div className="break-words">
                                                            {tx.nama_proyek || '-'}
                                                        </div>
                                                    </td>
                                                    <td className="px-3.5 py-3 font-semibold text-white">
                                                        <div className="break-words">
                                                            {tx.nama_material || '-'}
                                                        </div>
                                                    </td>
                                                    <td className="px-3.5 py-3 font-mono text-[11px] text-cyan-300/90">
                                                        <div className="break-words">
                                                            {tx.kode_material || '-'}
                                                        </div>
                                                    </td>
                                                    <td className="px-3.5 py-3 text-right whitespace-nowrap tabular-nums">
                                                        <span className="text-sky-300 font-semibold">
                                                            {formatMosQty(tx.jumlah_masuk)}
                                                        </span>{' '}
                                                        <span className="text-[10px] text-slate-400 font-normal">
                                                            {tx.satuan || 'Unit'}
                                                        </span>
                                                    </td>
                                                    <td className="px-3.5 py-3 text-right text-amber-300 tabular-nums whitespace-nowrap">
                                                        {formatMosQty(tx.jumlah_terpakai)}
                                                    </td>
                                                    <td className="px-3.5 py-3 text-right text-emerald-400 font-bold tabular-nums whitespace-nowrap">
                                                        {formatMosQty(tx.sisa ?? tx.jumlah ?? 0)}
                                                    </td>
                                                    <td className="px-3.5 py-3 text-[11px] text-slate-300">
                                                        <div className="break-words">
                                                            {tx.nama_supplier || '-'}
                                                        </div>
                                                        {tx.no_surat_jalan && (
                                                            <div className="font-mono text-[10px] text-slate-400 break-words">
                                                                SJ: {tx.no_surat_jalan}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3.5 py-3 text-right">
                                                        <PermissionGuard permission="mos.manage">
                                                            <div className="inline-flex items-center justify-end gap-1.5">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleOpenKmEdit(tx)}
                                                                    title="Edit transaksi material"
                                                                    aria-label={`Edit transaksi #${tx.id}`}
                                                                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 cursor-pointer transition"
                                                                >
                                                                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setKmDeleteTx(tx)}
                                                                    title="Hapus transaksi material"
                                                                    aria-label={`Hapus transaksi #${tx.id}`}
                                                                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-400 cursor-pointer transition"
                                                                >
                                                                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                                                </button>
                                                            </div>
                                                        </PermissionGuard>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {kmTxRows.length === 0 && (
                                            <tr>
                                                <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                                                    {kmLoading
                                                        ? 'Memuat daftar transaksi MOS...'
                                                        : 'Belum ada transaksi material MOS sesuai filter.'}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </StableTableWrapper>

                            <TablePagination
                                currentPage={kmTxPagination.page || kmPage}
                                totalPages={kmTxPagination.total_pages || 1}
                                totalItems={kmTxPagination.total || 0}
                                limit={kmLimit}
                                onPageChange={(nextPage) => setKmPage(nextPage)}
                                onLimitChange={(nextLimit) => {
                                    setKmLimit(nextLimit);
                                    setKmPage(1);
                                }}
                            />
                        </div>
                    )}
                </div>
            )}

            {/* 3. MATERIAL INCOMING (/projects/:projectId/mos) */}
            {isMosManagementView && effectiveMosTab === 'material-in' && (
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
                                        <div className="md:col-span-4">
                                            <label className="block text-[11px] text-slate-400 mb-1">
                                                Nama Material *
                                            </label>
                                            <MaterialAutocompleteInput
                                                value={it.nama_material}
                                                projectId={projectId}
                                                refreshKey={materialsRefreshKey}
                                                placeholder="Ketik & pilih nama material..."
                                                onChange={(nextVal) =>
                                                    updateLineItem(it.uid, 'nama_material', nextVal)
                                                }
                                                onSelectMaterial={(mat) =>
                                                    updateLineItem(
                                                        it.uid,
                                                        'master_material_object',
                                                        mat
                                                    )
                                                }
                                            />
                                        </div>

                                        <div className="md:col-span-3">
                                            <label className="block text-[11px] text-slate-400 mb-1">
                                                Kode Material (Otomatis / Opsional)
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
                                                className="w-full bg-[#0e1626] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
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
                                                placeholder="Zak / Batang"
                                                className="w-full bg-[#0e1626] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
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
                                                className="w-full bg-[#0e1626] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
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

            {/* 4. RIWAYAT & REKAP MOS */}
            {activeSection === 'mos-history' && (
                <div className="space-y-6">
                    {/* Panel Filter Bersama untuk Rekap & Riwayat */}
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <Layers className="w-4 h-4 text-emerald-400" />
                                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                                    Rekapitulasi &amp; Riwayat MOS ({filteredRecapRows.length} Material · {filteredHistory.length} Transaksi)
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    loadLogistikData();
                                    loadMosRecap();
                                }}
                                disabled={loading || loadingRecap}
                                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${loading || loadingRecap ? 'animate-spin' : ''}`} />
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
                                    placeholder="Cari kode / nama material..."
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white"
                                />
                            </div>

                            <select
                                value={supplierFilter}
                                onChange={(e) => setSupplierFilter(e.target.value)}
                                className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                            >
                                <option value="">Semua Supplier</option>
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

                    {/* Tabel Rekap Total Material (Agregasi SUM per Kode, Nama, dan Satuan) */}
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Boxes className="w-4 h-4 text-emerald-400" />
                                <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                                    Rekap Total Keseluruhan Material ({filteredRecapRows.length} Item Unik)
                                </h4>
                            </div>
                            <span className="text-[11px] text-slate-400">
                                Dikelompokkan per Proyek, Kode, Nama Material &amp; Satuan
                            </span>
                        </div>

                        <StableTableWrapper
                            limit={historyRecapPagination.limit}
                            totalItems={historyRecapPagination.total}
                            totalPages={historyRecapPagination.totalPages}
                        >
                            <table className="simpro-table min-w-[860px] text-left text-xs text-slate-300">
                                <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                    <tr>
                                        <th className="px-4 py-3 w-[12%]">Kode</th>
                                        <th className="px-4 py-3 w-[28%]">Nama Material</th>
                                        <th className="px-4 py-3 w-[11%] text-center">Transaksi</th>
                                        <th className="px-4 py-3 w-[13%] text-right">Total Masuk</th>
                                        <th className="px-4 py-3 w-[13%] text-right">Total Terpakai</th>
                                        <th className="px-4 py-3 w-[13%] text-right">Total Sisa</th>
                                        <th className="px-4 py-3 w-[10%] text-center">Satuan</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {historyRecapPagination.paginatedItems.map((m) => (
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
                                            <td className="px-4 py-3 text-center text-slate-400 tabular-nums whitespace-nowrap">
                                                {m.transaksi_count}x
                                            </td>
                                            <td className="px-4 py-3 text-right text-sky-300 font-bold tabular-nums whitespace-nowrap">
                                                {formatMosQty(m.total_masuk)}
                                            </td>
                                            <td className="px-4 py-3 text-right text-amber-300 tabular-nums whitespace-nowrap">
                                                {m.has_usage_data ? formatMosQty(m.total_terpakai) : '0'}
                                            </td>
                                            <td className="px-4 py-3 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                                {formatMosQty(m.sisa)}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700/80 text-[11px] font-medium text-slate-200 whitespace-nowrap">
                                                    {m.satuan || 'Unit'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                    {filteredRecapRows.length === 0 && (
                                        <tr>
                                            <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                                                {loadingRecap
                                                    ? 'Menghitung rekapitulasi MOS...'
                                                    : 'Belum ada data rekap MOS sesuai filter.'}
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </StableTableWrapper>
                        <TablePagination {...historyRecapPagination.paginationProps} />

                        {recapTotalsByUnit.length > 0 && (
                            <div className="px-4 py-3 bg-[#0b1220] border-t border-slate-800 flex flex-wrap items-center gap-3 text-xs">
                                <span className="text-slate-400 font-semibold">Ringkasan Total per Satuan:</span>
                                {recapTotalsByUnit.map((u) => (
                                    <span
                                        key={u.satuan}
                                        className="px-2.5 py-1 rounded-lg bg-[#131c2e] border border-slate-800 text-slate-200 tabular-nums"
                                    >
                                        <strong className="text-sky-300">{Number(u.total_masuk.toFixed(2))}</strong>{' '}
                                        {u.satuan}{' '}
                                        <span className="text-slate-400">
                                            (Sisa: <strong className="text-emerald-400">{Number(u.total_sisa.toFixed(2))}</strong> {u.satuan})
                                        </span>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Tabel Riwayat Transaksi Individual (Data Asli Tetap Utuh) */}
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <History className="w-4 h-4 text-blue-400" />
                                <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                                    Riwayat Transaksi Material Masuk ({filteredHistory.length})
                                </h4>
                            </div>
                            <span className="text-[11px] text-slate-400">
                                Catatan transaksi asli per kedatangan
                            </span>
                        </div>

                        <StableTableWrapper
                            limit={historyTxPagination.limit}
                            totalItems={historyTxPagination.total}
                            totalPages={historyTxPagination.totalPages}
                        >
                            <table className="simpro-table min-w-[880px] text-left text-xs text-slate-300">
                                <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                    <tr>
                                        <th className="px-4 py-3 w-[13%]">Tanggal</th>
                                        <th className="px-4 py-3 w-[27%]">Material</th>
                                        <th className="px-4 py-3 w-[20%]">Supplier</th>
                                        <th className="px-4 py-3 w-[14%] text-right">Jumlah</th>
                                        <th className="px-4 py-3 w-[14%] text-center">Dokumentasi</th>
                                        <th className="px-4 py-3 w-[12%] text-right">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {historyTxPagination.paginatedItems.map((row) => (
                                        <tr key={row.id} className="hover:bg-slate-900/40 transition-colors">
                                            <td
                                                className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-300"
                                                title={row.tanggal_efektif || ''}
                                            >
                                                {formatMosDate(row.tanggal_efektif)}
                                            </td>
                                            <td className="px-4 py-3 font-medium text-white">
                                                <div className="break-words">
                                                    {row.nama_material}{' '}
                                                    <span className="text-slate-400 font-normal">
                                                        ({row.satuan || 'Unit'})
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-slate-300">
                                                <div className="break-words">
                                                    {row.nama_supplier || '-'}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-right text-sky-300 font-semibold tabular-nums whitespace-nowrap">
                                                {formatMosQty(row.masuk_num)}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                {row.dokumentasi_list.length > 0 ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 text-[11px] font-medium whitespace-nowrap">
                                                        <FileCheck2 className="w-3 h-3" />
                                                        <span>{row.dokumentasi_list.length} file</span>
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-500 text-[11px]">-</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedTransaction(row)}
                                                    title="Lihat detail transaksi"
                                                    aria-label={`Lihat detail transaksi ${row.nama_material || ''}`}
                                                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer transition"
                                                >
                                                    <Eye className="w-3.5 h-3.5 shrink-0" />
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
                        </StableTableWrapper>
                        <TablePagination {...historyTxPagination.paginationProps} />
                    </div>
                </div>
            )}

            {/* 5. MATERIAL REPORT — Diselaraskan dengan Material Report Admin */}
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
                                onClick={() => handleExportReport('excel')}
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
                                onClick={() => handleExportReport('pdf')}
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
                        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                            <div className="relative flex-1 min-w-[220px] max-w-sm">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={reportSearch}
                                    onChange={(e) => setReportSearch(e.target.value)}
                                    placeholder="Cari kode, nama material, satuan..."
                                    className="w-full bg-[#131c2e] border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                                />
                            </div>
                            <div className="flex items-center gap-2">
                                <select
                                    value={reportSortBy}
                                    onChange={(e) => setReportSortBy(e.target.value)}
                                    aria-label="Urutkan laporan material"
                                    className="bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                                >
                                    <option value="newest">Terbaru</option>
                                    <option value="name_asc">Nama Material (A-Z)</option>
                                    <option value="masuk_desc">Masuk Terbanyak</option>
                                    <option value="sisa_desc">Sisa Terbanyak</option>
                                </select>
                                <button
                                    type="button"
                                    onClick={() => loadLogistikData()}
                                    disabled={loading}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-xs text-slate-200 cursor-pointer"
                                >
                                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                                    <span>Refresh</span>
                                </button>
                            </div>
                        </div>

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
                                                {formatMosQty(row.masuk_num)}
                                            </td>
                                            <td className="px-4 py-3 text-right text-amber-300 tabular-nums whitespace-nowrap">
                                                {formatMosQty(row.terpakai_num ?? 0)}
                                            </td>
                                            <td className="px-4 py-3 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                                {formatMosQty(row.sisa_num)}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700/80 text-[11px] font-medium text-slate-200 whitespace-nowrap">
                                                    {row.satuan || 'Unit'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                    {filteredReportRows.length === 0 && (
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
            {showSupplierModal &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div className="fixed inset-0 z-[9998] bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4">
                        <form
                            onSubmit={handleQuickAddSupplier}
                            className="bg-[#0e1626] border border-slate-700 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl"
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
                    </div>,
                    document.body
                )}

            {/* 7. MODAL KELOLA TRANSAKSI PER REKAP MATERIAL (PORTAL) */}
            {kmGroupModal.open &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div className="fixed inset-0 z-[9995] bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4">
                        <div className="bg-[#0e1626] border border-slate-700 rounded-2xl p-6 max-w-4xl w-full space-y-4 shadow-2xl max-h-[90vh] flex flex-col">
                            <div className="flex items-start justify-between border-b border-slate-800 pb-3">
                                <div>
                                    <h3 className="text-sm font-bold text-white">
                                        Daftar Transaksi MOS — {kmGroupModal.group?.nama_material}
                                    </h3>
                                    <p className="text-xs text-slate-400 mt-0.5">
                                        {kmGroupModal.group?.nama_proyek} • Kode:{' '}
                                        <span className="font-mono text-cyan-300">
                                            {kmGroupModal.group?.kode_material || '-'}
                                        </span>{' '}
                                        • Satuan: {kmGroupModal.group?.satuan || 'Unit'}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setKmGroupModal({
                                            open: false,
                                            group: null,
                                            rows: [],
                                            loading: false,
                                        })
                                    }
                                    className="p-1 text-slate-400 hover:text-white cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="text-[11px] px-3 py-2 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-200">
                                Setiap aksi <strong>Edit</strong> atau <strong>Hapus</strong> di bawah ini hanya berlaku untuk <strong>satu baris transaksi MOS tertentu</strong> dan tidak akan mengubah riwayat transaksi lainnya.
                            </div>

                            <div className="flex-1 min-h-0 flex flex-col border border-slate-800 rounded-xl overflow-hidden">
                                <StableTableWrapper
                                    compact
                                    limit={groupModalPagination.limit}
                                    totalItems={groupModalPagination.total}
                                    totalPages={groupModalPagination.totalPages}
                                    className="flex-1 overflow-y-auto"
                                >
                                    <table className="simpro-table simpro-table-compact min-w-[960px] text-left text-xs text-slate-300">
                                        <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                            <tr>
                                                <th className="px-3.5 py-2.5 w-[7%]">ID</th>
                                                <th className="px-3.5 py-2.5 w-[12%]">Tanggal</th>
                                                <th className="px-3.5 py-2.5 w-[10%] text-right">Masuk</th>
                                                <th className="px-3.5 py-2.5 w-[9%] text-right">Terpakai</th>
                                                <th className="px-3.5 py-2.5 w-[9%] text-right">Sisa</th>
                                                <th className="px-3.5 py-2.5 w-[17%]">Supplier / SJ</th>
                                                <th className="px-3.5 py-2.5 w-[19%]">Keterangan</th>
                                                <th className="px-3.5 py-2.5 w-[17%] text-right">Aksi</th>
                                            </tr>
                                        </thead>
                                    <tbody className="divide-y divide-slate-800">
                                        {groupModalPagination.paginatedItems.map((tx) => {
                                            const rawDate = String(
                                                tx.tanggal_masuk || tx.tanggal_update || ''
                                            ).slice(0, 10);
                                            const supplierTitle = [
                                                tx.nama_supplier || '-',
                                                tx.no_surat_jalan ? `SJ: ${tx.no_surat_jalan}` : '',
                                            ]
                                                .filter(Boolean)
                                                .join(' · ');
                                            return (
                                                <tr key={tx.id} className="hover:bg-[#131c2e]/60 transition-colors">
                                                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                                                        #{tx.id}
                                                    </td>
                                                    <td
                                                        className="px-3.5 py-2.5 tabular-nums whitespace-nowrap text-slate-300"
                                                        title={rawDate}
                                                    >
                                                        {formatMosDate(rawDate)}
                                                    </td>
                                                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap tabular-nums">
                                                        <span className="font-semibold text-sky-300">
                                                            {formatMosQty(tx.jumlah_masuk)}
                                                        </span>{' '}
                                                        <span className="text-[10px] text-slate-400">
                                                            {tx.satuan || 'Unit'}
                                                        </span>
                                                    </td>
                                                    <td className="px-3.5 py-2.5 text-right text-amber-300 tabular-nums whitespace-nowrap">
                                                        {formatMosQty(tx.jumlah_terpakai)}
                                                    </td>
                                                    <td className="px-3.5 py-2.5 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                                        {formatMosQty(tx.sisa ?? tx.jumlah ?? 0)}
                                                    </td>
                                                    <td className="px-3.5 py-2.5 text-[11px]">
                                                        <div className="text-slate-200 break-words">
                                                            {tx.nama_supplier || '-'}
                                                        </div>
                                                        {tx.no_surat_jalan && (
                                                            <div className="font-mono text-[10px] text-slate-400 break-words">
                                                                SJ: {tx.no_surat_jalan}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3.5 py-2.5 text-[11px] text-slate-400">
                                                        <div className="break-words">
                                                            {tx.keterangan || '-'}
                                                        </div>
                                                    </td>
                                                    <td className="px-3.5 py-2.5 text-right">
                                                        <PermissionGuard permission="mos.manage">
                                                            <div className="inline-flex items-center justify-end gap-1.5">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleOpenKmEdit(tx)}
                                                                    title="Edit transaksi material"
                                                                    aria-label={`Edit transaksi #${tx.id}`}
                                                                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 cursor-pointer transition"
                                                                >
                                                                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setKmDeleteTx(tx)}
                                                                    title="Hapus transaksi material"
                                                                    aria-label={`Hapus transaksi #${tx.id}`}
                                                                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-400 cursor-pointer transition"
                                                                >
                                                                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                                                </button>
                                                            </div>
                                                        </PermissionGuard>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {kmGroupModal.rows.length === 0 && (
                                            <tr>
                                                <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                                                    {kmGroupModal.loading
                                                        ? 'Memuat daftar transaksi...'
                                                        : 'Tidak ada transaksi MOS ditemukan.'}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                                </StableTableWrapper>
                                <TablePagination {...groupModalPagination.paginationProps} />
                            </div>

                            <div className="flex justify-end pt-1">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setKmGroupModal({
                                            open: false,
                                            group: null,
                                            rows: [],
                                            loading: false,
                                        })
                                    }
                                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white cursor-pointer"
                                >
                                    Tutup
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

            {/* 9. MODAL EDIT TRANSAKSI MOS INDIVIDUAL (PORTAL) */}
            {kmEditTx &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div className="fixed inset-0 z-[9996] bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-4">
                        <form
                            onSubmit={handleSubmitKmEdit}
                            className="bg-[#0e1626] border border-slate-700 rounded-2xl p-6 max-w-xl w-full space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
                        >
                            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                                <div>
                                    <h3 className="text-sm font-bold text-white">
                                        Edit Transaksi Material #{kmEditTx.id}
                                    </h3>
                                    <p className="text-[11px] text-slate-400 mt-0.5">
                                        Perubahan hanya memperbarui transaksi #{kmEditTx.id} tanpa memengaruhi transaksi MOS lainnya.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setKmEditTx(null)}
                                    className="p-1 text-slate-400 hover:text-white cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                                <div className="sm:col-span-2">
                                    <label className="block text-slate-400 mb-1">Proyek *</label>
                                    <select
                                        value={kmEditForm.proyek_id}
                                        onChange={(e) =>
                                            setKmEditForm((p) => ({
                                                ...p,
                                                proyek_id: e.target.value,
                                            }))
                                        }
                                        required
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-white"
                                    >
                                        {(assignedProjects.length > 0
                                            ? assignedProjects
                                            : [project].filter(Boolean)
                                        ).map((p) => (
                                            <option key={p.id} value={String(p.id)}>
                                                {p.nama_proyek || `Proyek #${p.id}`}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="sm:col-span-2">
                                    <label className="block text-slate-400 mb-1">
                                        Nama Material *
                                    </label>
                                    <MaterialAutocompleteInput
                                        projectId={Number(kmEditForm.proyek_id || projectId)}
                                        value={kmEditForm.nama_material}
                                        refreshKey={materialsRefreshKey}
                                        onChange={(val) =>
                                            setKmEditForm((p) => ({
                                                ...p,
                                                nama_material: val,
                                            }))
                                        }
                                        onSelect={(item) =>
                                            setKmEditForm((p) => ({
                                                ...p,
                                                nama_material: item.nama_material || p.nama_material,
                                                kode_material: item.kode_material || p.kode_material,
                                                satuan: item.satuan || p.satuan,
                                            }))
                                        }
                                    />
                                </div>

                                <div>
                                    <label className="block text-slate-400 mb-1">Kode Material</label>
                                    <input
                                        type="text"
                                        value={kmEditForm.kode_material}
                                        onChange={(e) =>
                                            setKmEditForm((p) => ({
                                                ...p,
                                                kode_material: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                                    />
                                </div>

                                <div>
                                    <label className="block text-slate-400 mb-1">Satuan *</label>
                                    <input
                                        type="text"
                                        list="simpro-common-units"
                                        required
                                        value={kmEditForm.satuan}
                                        onChange={(e) =>
                                            setKmEditForm((p) => ({ ...p, satuan: e.target.value }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-white"
                                    />
                                </div>

                                <div>
                                    <label className="block text-slate-400 mb-1">Jumlah Masuk *</label>
                                    <input
                                        type="number"
                                        step="any"
                                        min="0.01"
                                        required
                                        value={kmEditForm.jumlah_masuk}
                                        onChange={(e) =>
                                            setKmEditForm((p) => ({
                                                ...p,
                                                jumlah_masuk: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-white"
                                    />
                                </div>

                                <div>
                                    <label className="block text-slate-400 mb-1">
                                        Jumlah Terpakai
                                    </label>
                                    <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={kmEditForm.jumlah_terpakai}
                                        onChange={(e) =>
                                            setKmEditForm((p) => ({
                                                ...p,
                                                jumlah_terpakai: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-white"
                                    />
                                </div>

                                <div className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#131c2e] border border-slate-800 flex items-center justify-between">
                                    <span className="text-slate-400">Estimasi Sisa Material:</span>
                                    <span className="font-bold text-emerald-400 tabular-nums">
                                        {Math.max(
                                            (Number(kmEditForm.jumlah_masuk) || 0) -
                                                (Number(kmEditForm.jumlah_terpakai) || 0),
                                            0
                                        ).toLocaleString('id-ID')}{' '}
                                        {kmEditForm.satuan || 'Unit'}
                                    </span>
                                </div>

                                <div>
                                    <label className="block text-slate-400 mb-1">Tanggal Masuk *</label>
                                    <input
                                        type="date"
                                        required
                                        value={kmEditForm.tanggal_masuk}
                                        onChange={(e) =>
                                            setKmEditForm((p) => ({
                                                ...p,
                                                tanggal_masuk: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-white"
                                    />
                                </div>

                                <div>
                                    <label className="block text-slate-400 mb-1">Supplier</label>
                                    <select
                                        value={kmEditForm.supplier_id}
                                        onChange={(e) =>
                                            setKmEditForm((p) => ({
                                                ...p,
                                                supplier_id: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-white"
                                    >
                                        <option value="">-- Tidak dipilih --</option>
                                        {suppliers.map((s) => (
                                            <option key={s.id} value={String(s.id)}>
                                                {s.nama_supplier}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="sm:col-span-2">
                                    <label className="block text-slate-400 mb-1">
                                        Nomor Surat Jalan
                                    </label>
                                    <input
                                        type="text"
                                        value={kmEditForm.no_surat_jalan}
                                        onChange={(e) =>
                                            setKmEditForm((p) => ({
                                                ...p,
                                                no_surat_jalan: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-white"
                                    />
                                </div>

                                <div className="sm:col-span-2">
                                    <label className="block text-slate-400 mb-1">Keterangan</label>
                                    <textarea
                                        rows={2}
                                        value={kmEditForm.keterangan}
                                        onChange={(e) =>
                                            setKmEditForm((p) => ({
                                                ...p,
                                                keterangan: e.target.value,
                                            }))
                                        }
                                        className="w-full bg-[#131c2e] border border-slate-700 rounded-xl px-3 py-2 text-white"
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                                <button
                                    type="button"
                                    onClick={() => setKmEditTx(null)}
                                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={kmSubmittingEdit}
                                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                                >
                                    {kmSubmittingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                                </button>
                            </div>
                        </form>
                    </div>,
                    document.body
                )}

            {/* 10. MODAL KONFIRMASI HAPUS TRANSAKSI MOS (PORTAL) */}
            {kmDeleteTx &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div className="fixed inset-0 z-[9997] bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-4">
                        <div className="bg-[#0e1626] border border-red-500/30 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl text-xs">
                            <div className="flex items-start gap-3">
                                <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 shrink-0">
                                    <AlertTriangle className="w-5 h-5" />
                                </div>
                                <div className="flex-1">
                                    <h3 className="text-sm font-bold text-white">
                                        Konfirmasi Hapus Material
                                    </h3>
                                    <p className="text-slate-200 font-medium mt-1">
                                        Apakah Anda yakin ingin menghapus data material ini?
                                    </p>
                                    <p className="text-slate-400 mt-1">
                                        Penghapusan hanya berlaku pada transaksi{' '}
                                        <span className="font-mono text-white">#{kmDeleteTx.id}</span>{' '}
                                        dan tidak akan mengubah transaksi material lain dengan nama yang sama.
                                    </p>
                                </div>
                            </div>

                            {Number(kmDeleteTx.jumlah_terpakai || 0) > 0 && (
                                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300">
                                    Perhatian: Data ini sudah memiliki pemakaian tercatat sebesar{' '}
                                    <strong>
                                        {Number(kmDeleteTx.jumlah_terpakai).toLocaleString('id-ID')}{' '}
                                        {kmDeleteTx.satuan || 'Unit'}
                                    </strong>{' '}
                                    pada laporan sehingga sistem akan menolak penghapusan permanen untuk menjaga integritas laporan.
                                </div>
                            )}

                            <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-3.5 space-y-1.5">
                                <div className="flex justify-between">
                                    <span className="text-slate-400">Material</span>
                                    <span className="font-semibold text-white">
                                        {kmDeleteTx.nama_material} ({kmDeleteTx.kode_material || '-'})
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-400">Proyek</span>
                                    <span className="text-slate-200">{kmDeleteTx.nama_proyek}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-400">Tanggal Masuk</span>
                                    <span className="text-slate-200">
                                        {String(
                                            kmDeleteTx.tanggal_masuk || kmDeleteTx.tanggal_update || '-'
                                        ).slice(0, 10)}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-400">Jumlah Masuk / Sisa</span>
                                    <span className="text-emerald-400 font-semibold">
                                        {Number(kmDeleteTx.jumlah_masuk || 0).toLocaleString('id-ID')} /{' '}
                                        {Number(kmDeleteTx.sisa ?? kmDeleteTx.jumlah ?? 0).toLocaleString('id-ID')}{' '}
                                        {kmDeleteTx.satuan}
                                    </span>
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setKmDeleteTx(null)}
                                    disabled={kmSubmittingDelete}
                                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    onClick={handleConfirmKmDelete}
                                    disabled={kmSubmittingDelete}
                                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 font-semibold text-white cursor-pointer"
                                >
                                    {kmSubmittingDelete ? 'Menghapus...' : 'Hapus'}
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

            <datalist id="simpro-common-units">
                {COMMON_MATERIAL_UNITS.map((unit) => (
                    <option key={unit} value={unit} />
                ))}
            </datalist>

        </div>
    );
}