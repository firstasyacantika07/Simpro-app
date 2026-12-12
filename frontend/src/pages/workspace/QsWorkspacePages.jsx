import { useEffect, useState, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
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
    Search,
    Image as ImageIcon,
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
import BuildingProgressTableCard from '../../components/workspace/BuildingProgressTableCard';
import TablePagination from '../../components/TablePagination';
import StableTableWrapper from '../../components/StableTableWrapper';
import useTablePagination from '../../hooks/useTablePagination';
import {
    MultiImageUploadPicker,
    ProtectedReportImage,
    ReportImageLightbox,
    uploadReportImagesSequentially,
    revokeQueuedPreviews,
} from '../../components/ReportImageGallery';
import { useToast } from '../../context/toastContext';

function formatReportDate(raw) {
    const iso = String(raw || '').slice(0, 10);
    if (!iso) return '-';
    const dt = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

function formatRevisionTimestamp(raw) {
    if (!raw) return '-';
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return String(raw);
    return dt.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function StatusBadge({ status }) {
    const normalized = String(status || 'submitted').toLowerCase();
    const isDraft = normalized === 'draft';
    return (
        <span
            className={`inline-flex items-center justify-center min-w-[82px] h-6 px-2.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                isDraft
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
            }`}
        >
            {isDraft ? 'Draft' : 'Submitted'}
        </span>
    );
}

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
        members,
        activitySummary,
        currentUser,
        refreshWorkspace,
    } = useProjectWorkspace();
    const { showSuccess, showWarning, notifyApiError } = useToast();

    const [reports, setReports] = useState([]);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState('');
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
    const [revisionOnlyFilter, setRevisionOnlyFilter] = useState('ALL');
    const [historySearch, setHistorySearch] = useState('');
    const [detailReport, setDetailReport] = useState(null);
    const [revisions, setRevisions] = useState([]);
    const [loadingRevisions, setLoadingRevisions] = useState(false);
    const [selectedRevision, setSelectedRevision] = useState(null);

    // Multi-upload WebP & lightbox state
    const [uploadQueue, setUploadQueue] = useState([]);
    const [revisionUploadQueue, setRevisionUploadQueue] = useState([]);
    const [revisionExistingImages, setRevisionExistingImages] = useState([]);
    const [deletingImageId, setDeletingImageId] = useState(null);
    const [lightboxImage, setLightboxImage] = useState(null);

    // Modal Revisi Laporan (bekerja langsung di section history, overview, maupun input)
    const [revisingReport, setRevisingReport] = useState(null);
    const [revisionForm, setRevisionForm] = useState({
        bangunan_id: '',
        nama_bangunan: '',
        tanggal_laporan: new Date().toISOString().slice(0, 10),
        cuaca: 'Cerah',
        uraian_pekerjaan: '',
        bobot_realisasi: '',
        catatan: '',
        dokumentasi: '',
        revision_note: '',
    });
    const [savingRevision, setSavingRevision] = useState(false);

    useEffect(() => {
        if (!editingReportId && buildings.length > 0 && rows.length === 1 && !rows[0].bangunan_id) {
            setRows([createRepeaterRow(buildings)]);
        }
    }, [buildings, editingReportId, rows]);

    const loadReports = useCallback(
        async (signal) => {
            if (!projectId) return;
            setLoading(true);
            setLoadError('');
            try {
                const res = await apiClient.get(
                    `/api/progress?proyek_id=${projectId}`,
                    signal ? { signal } : undefined
                );
                if (signal?.aborted) return;
                const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
                setReports(list);
                setLoadError('');
            } catch (err) {
                if (signal?.aborted || err?.code === 'ERR_CANCELED') return;
                const errMsg = err?.response?.data?.message || 'Gagal memuat laporan progress.';
                setLoadError(errMsg);
                setFeedback({
                    type: 'error',
                    text: errMsg,
                });
                notifyApiError(err, errMsg, { replaceKey: 'qs-reports-load' });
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
        loadReports(controller.signal);
        return () => controller.abort();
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
                const key = String(r.bangunan_id);
                const curr = buildingMap.get(key) || 0;
                const added = Math.min(Math.max(Number(r.bobot_realisasi) || 0, 0), 100);
                buildingMap.set(
                    key,
                    editingReportId ? added : Math.min(100, Number((curr + added).toFixed(2)))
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
        const keyword = historySearch.trim().toLowerCase();
        return reports.filter((r) => {
            const st = r.status || 'submitted';
            if (statusFilter !== 'ALL' && st !== statusFilter) return false;
            if (revisionOnlyFilter === 'REVISED' && Number(r.revision_count || 0) <= 0) {
                return false;
            }
            if (keyword) {
                const haystack = [
                    r.nama_bangunan,
                    r.uraian_pekerjaan,
                    r.pelaksana,
                    r.catatan,
                    String(r.tanggal_laporan || '').slice(0, 10),
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(keyword)) return false;
            }
            return true;
        });
    }, [reports, statusFilter, revisionOnlyFilter, historySearch]);

    const overviewReportsPagination = useTablePagination(reports, { resetKey: `${projectId}` });
    const historyReportsPagination = useTablePagination(filteredReports, {
        resetKey: `${projectId}-${statusFilter}-${revisionOnlyFilter}-${historySearch}`,
    });
    const paginatedReports = historyReportsPagination.paginatedItems;

    const revisionsPagination = useTablePagination(revisions, {
        resetKey: String(detailReport?.id || ''),
    });

    const revisionDeltaById = useMemo(() => {
        const map = new Map();
        const asc = [...revisions].sort(
            (a, b) => Number(a.revision_no || 0) - Number(b.revision_no || 0)
        );
        asc.forEach((rev, idx) => {
            if (idx === 0) {
                map.set(rev.id, null);
            } else {
                const prevBobot = Number(asc[idx - 1].bobot_realisasi || 0);
                const currBobot = Number(rev.bobot_realisasi || 0);
                map.set(rev.id, Number((currBobot - prevBobot).toFixed(2)));
            }
        });
        return map;
    }, [revisions]);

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

    const updateMainQueueItem = useCallback((uid, patch) => {
        setUploadQueue((prev) =>
            prev.map((item) => (item.uid === uid ? { ...item, ...patch } : item))
        );
    }, []);

    const updateRevisionQueueItem = useCallback((uid, patch) => {
        setRevisionUploadQueue((prev) =>
            prev.map((item) => (item.uid === uid ? { ...item, ...patch } : item))
        );
    }, []);

    const resetForm = () => {
        setEditingReportId(null);
        setRevisionNote('');
        setTanggalLaporan(new Date().toISOString().slice(0, 10));
        setCuaca('Cerah');
        setDokumentasi('');
        revokeQueuedPreviews(uploadQueue);
        setUploadQueue([]);
        setRows([createRepeaterRow(buildings)]);
    };

    const handleDeleteReportImage = async (img) => {
        if (!img?.id || deletingImageId) return;
        setDeletingImageId(img.id);
        try {
            await apiClient.delete(`/api/progress/images/${img.id}`);
            setRevisionExistingImages((prev) => prev.filter((item) => item.id !== img.id));
            setReports((prev) =>
                prev.map((rep) =>
                    Number(rep.id) === Number(img.progress_id)
                        ? {
                              ...rep,
                              images: (rep.images || []).filter((i) => i.id !== img.id),
                          }
                        : rep
                )
            );
            setDetailReport((prev) =>
                prev && Number(prev.id) === Number(img.progress_id)
                    ? {
                          ...prev,
                          images: (prev.images || []).filter((i) => i.id !== img.id),
                      }
                    : prev
            );
            showSuccess('Foto dokumentasi berhasil dihapus.');
        } catch (err) {
            notifyApiError(err, 'Gagal menghapus foto dokumentasi.');
        } finally {
            setDeletingImageId(null);
        }
    };

    const handleSaveProgress = async (targetStatus) => {
        if (submitting) return;
        const invalidRow = rows.find((r) => !String(r.uraian_pekerjaan || '').trim());
        if (invalidRow) {
            const warnMsg = 'Setiap baris bangunan pada form wajib memiliki uraian pekerjaan.';
            setFeedback({
                type: 'error',
                text: warnMsg,
            });
            showWarning(warnMsg);
            return;
        }

        setSubmitting(true);
        setFeedback({ type: '', text: '' });

        try {
            let targetProgressIdForImages = editingReportId || null;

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
            } else {
                const createdIds = [];
                for (const r of rows) {
                    const createRes = await apiClient.post('/api/progress', {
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
                    if (createRes?.data?.id) {
                        createdIds.push(createRes.data.id);
                    }
                }
                targetProgressIdForImages = createdIds[0] || null;
            }

            const pendingPhotos = uploadQueue.filter((item) => item.status !== 'success');
            if (pendingPhotos.length > 0 && targetProgressIdForImages) {
                const uploadResult = await uploadReportImagesSequentially(
                    targetProgressIdForImages,
                    uploadQueue,
                    updateMainQueueItem
                );

                if (uploadResult.failed.length > 0) {
                    const partialMsg = `Laporan tersimpan, namun ${uploadResult.failed.length} dari ${pendingPhotos.length} foto gagal diunggah.`;
                    setFeedback({ type: 'error', text: partialMsg });
                    showWarning(partialMsg);
                    if (!editingReportId) {
                        setEditingReportId(targetProgressIdForImages);
                    }
                    setUploadQueue((prev) => prev.filter((item) => item.status !== 'success'));
                    await loadReports();
                    await refreshWorkspace();
                    return;
                }
            }

            const okMsg = editingReportId
                ? targetStatus === 'draft'
                    ? 'Draft laporan progress berhasil diperbarui.'
                    : 'Laporan progress berhasil disubmit dan dicatat ke histori revisi.'
                : targetStatus === 'draft'
                  ? `${rows.length} baris laporan disimpan sebagai Draft.`
                  : `${rows.length} baris laporan progress harian berhasil disubmit.`;

            setFeedback({ type: 'success', text: okMsg });
            showSuccess(okMsg);

            resetForm();
            await loadReports();
            await refreshWorkspace();
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Gagal menyimpan laporan progress.';
            setFeedback({
                type: 'error',
                text: errMsg,
            });
            notifyApiError(err, errMsg);
        } finally {
            setSubmitting(false);
        }
    };

    const startEditReport = (report) => {
        if (!report) return;
        if (typeof onEditReport === 'function') {
            onEditReport(report);
            return;
        }
        revokeQueuedPreviews(revisionUploadQueue);
        setRevisionUploadQueue([]);
        setRevisionExistingImages(Array.isArray(report.images) ? report.images : []);
        setRevisingReport(report);
        setRevisionForm({
            bangunan_id: report.bangunan_id ? String(report.bangunan_id) : '',
            nama_bangunan: report.nama_bangunan || '',
            tanggal_laporan: report.tanggal_laporan
                ? String(report.tanggal_laporan).slice(0, 10)
                : new Date().toISOString().slice(0, 10),
            cuaca: report.cuaca || 'Cerah',
            uraian_pekerjaan: report.uraian_pekerjaan || '',
            bobot_realisasi: String(report.bobot_realisasi ?? ''),
            catatan: report.catatan || '',
            dokumentasi: report.dokumentasi || '',
            revision_note: '',
        });
    };

    const handleSaveRevisionModal = async (targetStatus) => {
        if (!revisingReport || savingRevision) return;

        const cleanUraian = String(revisionForm.uraian_pekerjaan || '').trim();
        if (!cleanUraian) {
            showWarning('Uraian pekerjaan wajib diisi.');
            return;
        }

        const bobotNum = Number(revisionForm.bobot_realisasi);
        if (
            String(revisionForm.bobot_realisasi).trim() === '' ||
            !Number.isFinite(bobotNum) ||
            bobotNum < 0 ||
            bobotNum > 100
        ) {
            showWarning('Bobot realisasi harus berupa angka antara 0 sampai 100.');
            return;
        }

        setSavingRevision(true);
        try {
            const selectedBuilding = buildings.find(
                (b) => String(b.id) === String(revisionForm.bangunan_id)
            );
            const payload = {
                proyek_id: Number(projectId),
                bangunan_id: revisionForm.bangunan_id ? Number(revisionForm.bangunan_id) : null,
                nama_bangunan: selectedBuilding
                    ? selectedBuilding.nama_bangunan
                    : revisionForm.nama_bangunan || null,
                pelaksana: currentUser?.nama || revisingReport.pelaksana || null,
                uraian_pekerjaan: cleanUraian,
                tanggal_laporan: revisionForm.tanggal_laporan || new Date().toISOString().slice(0, 10),
                bobot_realisasi: Number(Math.min(Math.max(bobotNum, 0), 100).toFixed(2)),
                catatan: revisionForm.catatan?.trim() || null,
                cuaca: revisionForm.cuaca || 'Cerah',
                ...(revisionForm.dokumentasi ? { dokumentasi: revisionForm.dokumentasi } : {}),
                status: targetStatus,
                revision_note:
                    revisionForm.revision_note.trim() ||
                    (targetStatus === 'submitted'
                        ? 'Revisi dan submit ulang laporan progress'
                        : 'Simpan revisi sebagai draft'),
            };

            const res = await apiClient.put(`/api/progress/${revisingReport.id}`, payload);
            const revisedId = revisingReport.id;

            let updatedImages = revisionExistingImages;
            const pendingRevPhotos = revisionUploadQueue.filter((item) => item.status !== 'success');
            if (pendingRevPhotos.length > 0) {
                const uploadResult = await uploadReportImagesSequentially(
                    revisedId,
                    revisionUploadQueue,
                    updateRevisionQueueItem
                );
                if (Array.isArray(uploadResult.latestImages)) {
                    updatedImages = uploadResult.latestImages;
                    setRevisionExistingImages(uploadResult.latestImages);
                }

                if (uploadResult.failed.length > 0) {
                    showWarning(
                        `Revisi tersimpan, namun ${uploadResult.failed.length} foto gagal diunggah. Anda dapat mengulang unggahan yang gagal.`
                    );
                    setRevisionUploadQueue((prev) => prev.filter((item) => item.status !== 'success'));
                    await loadReports();
                    await refreshWorkspace();
                    return;
                }
            }

            const okMsg =
                targetStatus === 'draft'
                    ? 'Revisi laporan disimpan sebagai Draft.'
                    : 'Revisi laporan progress berhasil disimpan dan diperbarui.';

            showSuccess(okMsg);
            revokeQueuedPreviews(revisionUploadQueue);
            setRevisionUploadQueue([]);
            setRevisingReport(null);

            await loadReports();
            await refreshWorkspace();

            if (detailReport && Number(detailReport.id) === Number(revisedId)) {
                setDetailReport((prev) =>
                    prev
                        ? {
                              ...prev,
                              ...payload,
                              images: updatedImages,
                              status: targetStatus,
                              revision_count:
                                  res.data?.revision_count ?? Number(prev.revision_count || 0) + 1,
                          }
                        : null
                );
                try {
                    const revRes = await apiClient.get(`/api/progress/${revisedId}/revisions`);
                    setRevisions(revRes.data?.data || []);
                } catch {
                    // Abaikan jika gagal memuat ulang histori
                }
            }
        } catch (err) {
            const errMsg =
                err?.response?.data?.message || 'Gagal menyimpan revisi laporan progress.';
            notifyApiError(err, errMsg);
        } finally {
            setSavingRevision(false);
        }
    };

    const handleCloseRevisionModal = useCallback(() => {
        if (savingRevision) return;
        revokeQueuedPreviews(revisionUploadQueue);
        setRevisionUploadQueue([]);
        setRevisingReport(null);
    }, [savingRevision, revisionUploadQueue]);

    useEffect(() => {
        if (!revisingReport && !detailReport) return undefined;
        const onKeyDown = (event) => {
            if (event.key !== 'Escape') return;
            if (revisingReport) {
                if (!savingRevision) {
                    setRevisingReport(null);
                }
                return;
            }
            if (detailReport) {
                setDetailReport(null);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            document.body.style.overflow = previousOverflow;
        };
    }, [revisingReport, detailReport, savingRevision]);

    const openReportDetail = async (report) => {
        setDetailReport(report);
        setSelectedRevision(null);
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
            {/* INFORMASI PROYEK */}
            {section === 'project-info' && (
                <div className="space-y-6">
                    <ProjectInfoSummaryGrid
                        project={project}
                        projectId={projectId}
                        buildings={buildings}
                        members={members}
                        activitySummary={activitySummary}
                    />

                    {/* Tabel Progres Setiap Bangunan */}
                    <BuildingProgressTableCard
                        project={project}
                        projectId={projectId}
                        buildings={buildings}
                        memberships={currentUser?.memberships}
                    />

                    {/* Laporan Terbaru untuk Akses Cepat Detail & Revisi */}
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-bold text-white">
                                    Laporan Progress Terbaru
                                </h2>
                                <p className="text-[11px] text-slate-400">
                                    Tinjau detail atau lakukan revisi laporan langsung dari ringkasan QS.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => loadReports()}
                                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                title="Muat ulang laporan"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                            </button>
                        </div>
                        <StableTableWrapper
                            limit={overviewReportsPagination.limit}
                            totalItems={overviewReportsPagination.total}
                            totalPages={overviewReportsPagination.totalPages}
                        >
                            <table className="simpro-table min-w-[940px] text-left text-xs text-slate-300">
                                <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                    <tr>
                                        <th className="px-4 py-3 w-[12%]">Tanggal</th>
                                        <th className="px-4 py-3 w-[18%]">Bangunan</th>
                                        <th className="px-4 py-3 w-[31%]">Uraian Pekerjaan</th>
                                        <th className="px-4 py-3 w-[10%] text-right">Bobot</th>
                                        <th className="px-4 py-3 w-[11%] text-center">Status</th>
                                        <th className="px-4 py-3 w-[18%] text-right">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {overviewReportsPagination.paginatedItems.map((r) => {
                                        const st = r.status || 'submitted';
                                        const rawDate = String(r.tanggal_laporan || '').slice(0, 10);
                                        return (
                                            <tr key={r.id} className="hover:bg-slate-900/40 transition-colors">
                                                <td
                                                    className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-300"
                                                    title={rawDate}
                                                >
                                                    {formatReportDate(r.tanggal_laporan)}
                                                </td>
                                                <td className="px-4 py-3 font-medium text-white">
                                                    <div className="break-words">
                                                        {r.nama_bangunan || '-'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-slate-300">
                                                    <div className="break-words">
                                                        {r.uraian_pekerjaan || '-'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                                    {Number(r.bobot_realisasi || 0)}%
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <StatusBadge status={st} />
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="inline-flex items-center justify-end gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => openReportDetail(r)}
                                                            title="Lihat detail laporan"
                                                            aria-label={`Lihat detail laporan #${r.id}`}
                                                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer transition"
                                                        >
                                                            <Eye className="w-3.5 h-3.5 shrink-0" />
                                                        </button>
                                                        <PermissionGuard permission="progress.create" silent>
                                                            <button
                                                                type="button"
                                                                onClick={() => startEditReport(r)}
                                                                title="Revisi laporan"
                                                                aria-label={`Revisi laporan #${r.id}`}
                                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-blue-300 cursor-pointer transition"
                                                            >
                                                                <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                                            </button>
                                                        </PermissionGuard>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {reports.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                                                Belum ada laporan progress tersimpan.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </StableTableWrapper>
                        <TablePagination {...overviewReportsPagination.paginationProps} />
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

                    {/* Tabel Progres Setiap Bangunan */}
                    <BuildingProgressTableCard
                        project={project}
                        projectId={projectId}
                        buildings={buildings}
                        memberships={currentUser?.memberships}
                    />

                    {/* Laporan Terbaru untuk Akses Cepat Detail & Revisi */}
                    <div className="bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-bold text-white">
                                    Laporan Progress Terbaru
                                </h2>
                                <p className="text-[11px] text-slate-400">
                                    Tinjau detail atau lakukan revisi laporan langsung dari ringkasan QS.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => loadReports()}
                                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                title="Muat ulang laporan"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                            </button>
                        </div>
                        <StableTableWrapper
                            limit={overviewReportsPagination.limit}
                            totalItems={overviewReportsPagination.total}
                            totalPages={overviewReportsPagination.totalPages}
                        >
                            <table className="simpro-table min-w-[940px] text-left text-xs text-slate-300">
                                <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                    <tr>
                                        <th className="px-4 py-3 w-[12%]">Tanggal</th>
                                        <th className="px-4 py-3 w-[18%]">Bangunan</th>
                                        <th className="px-4 py-3 w-[31%]">Uraian Pekerjaan</th>
                                        <th className="px-4 py-3 w-[10%] text-right">Bobot</th>
                                        <th className="px-4 py-3 w-[11%] text-center">Status</th>
                                        <th className="px-4 py-3 w-[18%] text-right">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {overviewReportsPagination.paginatedItems.map((r) => {
                                        const st = r.status || 'submitted';
                                        const rawDate = String(r.tanggal_laporan || '').slice(0, 10);
                                        return (
                                            <tr key={r.id} className="hover:bg-slate-900/40 transition-colors">
                                                <td
                                                    className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-300"
                                                    title={rawDate}
                                                >
                                                    {formatReportDate(r.tanggal_laporan)}
                                                </td>
                                                <td className="px-4 py-3 font-medium text-white">
                                                    <div className="break-words">
                                                        {r.nama_bangunan || '-'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-slate-300">
                                                    <div className="break-words">
                                                        {r.uraian_pekerjaan || '-'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                                    {Number(r.bobot_realisasi || 0)}%
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <StatusBadge status={st} />
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="inline-flex items-center justify-end gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => openReportDetail(r)}
                                                            title="Lihat detail laporan"
                                                            aria-label={`Lihat detail laporan #${r.id}`}
                                                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer transition"
                                                        >
                                                            <Eye className="w-3.5 h-3.5 shrink-0" />
                                                        </button>
                                                        <PermissionGuard permission="progress.create" silent>
                                                            <button
                                                                type="button"
                                                                onClick={() => startEditReport(r)}
                                                                title="Revisi laporan"
                                                                aria-label={`Revisi laporan #${r.id}`}
                                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-blue-300 cursor-pointer transition"
                                                            >
                                                                <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                                            </button>
                                                        </PermissionGuard>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {reports.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                                                Belum ada laporan progress tersimpan.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </StableTableWrapper>
                        <TablePagination {...overviewReportsPagination.paginationProps} />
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
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                            </div>

                            {/* Multi-upload Foto Dokumentasi WebP */}
                            <div className="bg-[#131c2e]/70 border border-slate-800 rounded-xl p-3.5 space-y-2">
                                <label className="block text-xs font-semibold text-slate-300">
                                    Foto / Dokumentasi Lapangan
                                </label>
                                <MultiImageUploadPicker
                                    queueItems={uploadQueue}
                                    onChangeQueue={setUploadQueue}
                                    disabled={submitting}
                                    onWarn={showWarning}
                                />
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
                <div className="space-y-4 w-full min-w-0">
                    <div
                        data-qs-history-card="true"
                        className="w-full bg-[#0e1626] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5"
                    >
                        {/* Bagian Header Stabil */}
                        <div className="flex items-start justify-between gap-3 min-h-[44px]">
                            <div className="flex items-start gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center shrink-0 mt-0.5">
                                    <History className="w-4 h-4 text-blue-400" />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="text-sm font-bold text-white leading-snug">
                                            Riwayat Laporan Progress QS
                                        </h2>
                                        <span
                                            data-qs-history-count="true"
                                            className="inline-flex items-center justify-center min-w-[28px] h-5 px-2 rounded-full bg-blue-500/15 border border-blue-500/30 text-[11px] font-bold text-blue-300 tabular-nums shrink-0"
                                        >
                                            {filteredReports.length}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                                        {project?.nama_proyek || 'Proyek Aktif'} · Klik Detail untuk melihat riwayat revisi &amp; dokumentasi foto
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => loadReports()}
                                disabled={loading}
                                title="Muat ulang riwayat laporan"
                                aria-label="Muat ulang riwayat laporan"
                                className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-300 cursor-pointer transition shrink-0"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                            </button>
                        </div>

                        {/* Bagian Filter Terpisah & Konsisten */}
                        <div className="pt-3.5 border-t border-slate-800/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0 min-w-0">
                                {/* Filter Status */}
                                <div
                                    role="group"
                                    aria-label="Filter status laporan"
                                    className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0b1220] border border-slate-800 shrink-0"
                                >
                                    {[
                                        { value: 'ALL', label: 'Semua Status' },
                                        { value: 'submitted', label: 'Submitted' },
                                        { value: 'draft', label: 'Draft' },
                                    ].map((opt) => {
                                        const active = statusFilter === opt.value;
                                        return (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => setStatusFilter(opt.value)}
                                                className={`h-7 px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                                    active
                                                        ? 'bg-blue-600 text-white shadow-sm'
                                                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        );
                                    })}
                                </div>

                                <span
                                    aria-hidden="true"
                                    className="hidden sm:inline-block w-px h-5 bg-slate-800 shrink-0"
                                />

                                {/* Filter Revisi */}
                                <div
                                    role="group"
                                    aria-label="Filter revisi laporan"
                                    className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0b1220] border border-slate-800 shrink-0"
                                >
                                    {[
                                        { value: 'ALL', label: 'Semua Laporan' },
                                        { value: 'REVISED', label: 'Pernah Direvisi' },
                                    ].map((opt) => {
                                        const active = revisionOnlyFilter === opt.value;
                                        return (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => setRevisionOnlyFilter(opt.value)}
                                                className={`h-7 px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                                    active
                                                        ? 'bg-blue-600 text-white shadow-sm'
                                                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="relative w-full lg:w-64 shrink-0">
                                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={historySearch}
                                    onChange={(e) => setHistorySearch(e.target.value)}
                                    placeholder="Cari bangunan / uraian..."
                                    aria-label="Cari riwayat laporan progress"
                                    className="w-full h-9 bg-[#131c2e] border border-slate-700 rounded-xl pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="w-full bg-[#0e1626] border border-slate-800 rounded-2xl overflow-hidden">
                        <StableTableWrapper
                            limit={historyReportsPagination.limit}
                            totalItems={loading && reports.length === 0 ? 5 : historyReportsPagination.total}
                            totalPages={historyReportsPagination.totalPages}
                        >
                        <table className="simpro-table min-w-[1020px] text-left text-xs text-slate-300">
                            <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 w-[12%]">Tanggal</th>
                                    <th className="px-4 py-3 w-[16%]">Bangunan</th>
                                    <th className="px-4 py-3 w-[28%]">Uraian Pekerjaan</th>
                                    <th className="px-4 py-3 w-[9%] text-right">Bobot</th>
                                    <th className="px-4 py-3 w-[10%] text-center">Status</th>
                                    <th className="px-4 py-3 w-[8%] text-center">Revisi</th>
                                    <th className="px-4 py-3 w-[17%] text-right">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {loading && reports.length === 0 ? (
                                    Array.from({ length: 5 }).map((_, skIdx) => (
                                        <tr key={`qs-skeleton-${skIdx}`} className="animate-pulse">
                                            <td className="px-4 py-3"><div className="h-3.5 w-20 rounded bg-slate-800" /></td>
                                            <td className="px-4 py-3"><div className="h-3.5 w-28 rounded bg-slate-800" /></td>
                                            <td className="px-4 py-3"><div className="h-3.5 w-48 rounded bg-slate-800" /></td>
                                            <td className="px-4 py-3 text-right"><div className="h-3.5 w-10 rounded bg-slate-800 ml-auto" /></td>
                                            <td className="px-4 py-3 text-center"><div className="h-5 w-16 rounded-full bg-slate-800 mx-auto" /></td>
                                            <td className="px-4 py-3 text-center"><div className="h-5 w-10 rounded-full bg-slate-800 mx-auto" /></td>
                                            <td className="px-4 py-3 text-right"><div className="h-7 w-16 rounded-lg bg-slate-800 ml-auto" /></td>
                                        </tr>
                                    ))
                                ) : loadError && reports.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="px-4 py-12 text-center">
                                            <div className="space-y-2.5 max-w-md mx-auto">
                                                <p className="text-xs font-medium text-rose-300">{loadError}</p>
                                                <button
                                                    type="button"
                                                    onClick={() => loadReports()}
                                                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer transition"
                                                >
                                                    <RefreshCw className="w-3.5 h-3.5" />
                                                    <span>Coba Lagi</span>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    <>
                                        {paginatedReports.map((r) => {
                                            const st = r.status || 'submitted';
                                            const imgCount = Array.isArray(r.images) ? r.images.length : 0;
                                            const hasLegacyImg =
                                                r.dokumentasi && String(r.dokumentasi).startsWith('data:image');
                                            const revCount = Number(r.revision_count || 0);
                                            const rawDate = String(r.tanggal_laporan || '').slice(0, 10);
                                            return (
                                                <tr key={r.id} className="hover:bg-slate-900/40 transition-colors">
                                                    <td
                                                        className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-300"
                                                        title={rawDate}
                                                    >
                                                        {formatReportDate(r.tanggal_laporan)}
                                                    </td>
                                                    <td className="px-4 py-3 font-medium text-white">
                                                        <div className="break-words">
                                                            {r.nama_bangunan || '-'}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                                                            <span className="text-slate-200 break-words">
                                                                {r.uraian_pekerjaan || '-'}
                                                            </span>
                                                            {(imgCount > 0 || hasLegacyImg) && (
                                                                <span
                                                                    title={imgCount > 0 ? `${imgCount} dokumentasi foto WebP` : '1 dokumentasi foto'}
                                                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-500/15 border border-blue-500/25 text-blue-300 text-[10px] font-semibold shrink-0 whitespace-nowrap"
                                                                >
                                                                    <ImageIcon className="w-3 h-3" />
                                                                    <span>{imgCount > 0 ? imgCount : 1}</span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                                        {Number(r.bobot_realisasi || 0)}%
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        <StatusBadge status={st} />
                                                    </td>
                                                    <td className="px-4 py-3 text-center tabular-nums">
                                                        <span
                                                            className={`inline-flex items-center justify-center min-w-[40px] h-6 px-2 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                                                                revCount > 0
                                                                    ? 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                                                                    : 'bg-slate-800/80 text-slate-400 border-slate-700/70'
                                                            }`}
                                                        >
                                                            {revCount}x
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <div className="inline-flex items-center justify-end gap-1.5 relative z-10">
                                                            <button
                                                                type="button"
                                                                onClick={() => openReportDetail(r)}
                                                                title="Lihat detail laporan"
                                                                aria-label={`Lihat detail laporan #${r.id}`}
                                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer transition"
                                                            >
                                                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                                            </button>
                                                            <PermissionGuard permission="progress.create" silent>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => startEditReport(r)}
                                                                    title="Revisi laporan"
                                                                    aria-label={`Revisi laporan #${r.id}`}
                                                                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-blue-300 cursor-pointer transition"
                                                                >
                                                                    <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                                                </button>
                                                            </PermissionGuard>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {filteredReports.length === 0 && (
                                            <tr>
                                                <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                                                    {reports.length === 0
                                                        ? 'Belum ada laporan progress tersimpan.'
                                                        : 'Tidak ada laporan progress yang cocok dengan filter pencarian.'}
                                                </td>
                                            </tr>
                                        )}
                                    </>
                                )}
                            </tbody>
                        </table>
                        </StableTableWrapper>
                        <TablePagination {...historyReportsPagination.paginationProps} />
                    </div>

                </div>
            )}

            {/* Modal Detail Laporan + Revision History via React Portal */}
            {detailReport &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="qs-detail-modal-title"
                        onClick={() => setDetailReport(null)}
                        className="fixed inset-0 z-[9990] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    >
                        <div
                            onClick={(e) => e.stopPropagation()}
                            className="simpro-modal-enter bg-[#0e1626] border border-slate-700 rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden"
                        >
                            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h3
                                            id="qs-detail-modal-title"
                                            className="text-base font-bold text-white"
                                        >
                                            Detail Laporan Progress #{detailReport.id}
                                        </h3>
                                        <StatusBadge status={detailReport.status} />
                                    </div>
                                    <p className="text-xs text-slate-400 mt-1 truncate">
                                        {project?.nama_proyek || 'Proyek'} · Tanggal:{' '}
                                        {formatReportDate(detailReport.tanggal_laporan)} · Cuaca:{' '}
                                        {detailReport.cuaca || '-'}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedRevision(null);
                                        setDetailReport(null);
                                    }}
                                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer shrink-0"
                                    aria-label="Tutup modal detail"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                                    <div className="bg-[#131c2e] border border-slate-800/80 rounded-xl p-3">
                                        <span className="text-slate-400">Bangunan / Zona:</span>
                                        <div className="font-semibold text-white mt-0.5 truncate" title={detailReport.nama_bangunan || '-'}>
                                            {detailReport.nama_bangunan || '-'}
                                        </div>
                                    </div>
                                    <div className="bg-[#131c2e] border border-slate-800/80 rounded-xl p-3">
                                        <span className="text-slate-400">Pelaksana / Pembuat:</span>
                                        <div className="font-semibold text-white mt-0.5 truncate" title={detailReport.pelaksana || detailReport.dibuat_oleh || '-'}>
                                            {detailReport.pelaksana || detailReport.dibuat_oleh || '-'}
                                        </div>
                                    </div>
                                    <div className="bg-[#131c2e] border border-slate-800/80 rounded-xl p-3">
                                        <span className="text-slate-400">Bobot Realisasi:</span>
                                        <div className="font-bold text-emerald-400 mt-0.5 tabular-nums">
                                            {Number(detailReport.bobot_realisasi || 0)}%
                                        </div>
                                    </div>
                                    <div className="bg-[#131c2e] border border-slate-800/80 rounded-xl p-3 sm:col-span-3">
                                        <span className="text-slate-400">Uraian Pekerjaan:</span>
                                        <div className="text-white mt-0.5 whitespace-pre-wrap break-words">
                                            {detailReport.uraian_pekerjaan}
                                        </div>
                                    </div>
                                    <div className="bg-[#131c2e] border border-slate-800/80 rounded-xl p-3 sm:col-span-3">
                                        <span className="text-slate-400">Catatan / Kendala:</span>
                                        <div className="text-slate-200 mt-0.5 whitespace-pre-wrap break-words">
                                            {detailReport.catatan || '-'}
                                        </div>
                                    </div>
                                </div>

                                {Array.isArray(detailReport.images) && detailReport.images.length > 0 && (
                                    <div className="space-y-2">
                                        <span className="text-xs text-slate-400">
                                            Dokumentasi Foto ({detailReport.images.length} gambar WebP · klik untuk ukuran penuh):
                                        </span>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                            {detailReport.images.map((img) => (
                                                <div
                                                    key={img.id}
                                                    onClick={() => setLightboxImage(img)}
                                                    className="relative h-32 rounded-xl overflow-hidden border border-slate-800 bg-[#070c16] cursor-pointer group"
                                                >
                                                    <ProtectedReportImage
                                                        srcUrl={img.thumb_url}
                                                        alt={img.original_name || 'Dokumentasi progres'}
                                                        className="w-full h-full object-cover"
                                                    />
                                                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 py-1 text-[10px] text-slate-200 truncate">
                                                        {img.original_name}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {detailReport.dokumentasi &&
                                    String(detailReport.dokumentasi).startsWith('data:image') && (
                                        <div className="space-y-1">
                                            <span className="text-xs text-slate-400">
                                                Dokumentasi Foto (Legacy):
                                            </span>
                                            <div
                                                onClick={() =>
                                                    setLightboxImage({
                                                        legacyDataUrl: detailReport.dokumentasi,
                                                        original_name: 'Dokumentasi Legacy',
                                                    })
                                                }
                                                className="cursor-pointer rounded-xl overflow-hidden border border-slate-800 bg-[#070c16]"
                                            >
                                                <img
                                                    src={detailReport.dokumentasi}
                                                    alt="Dokumentasi progres"
                                                    loading="lazy"
                                                    className="w-full max-h-60 object-contain"
                                                />
                                            </div>
                                        </div>
                                    )}

                                {/* Revision History Table */}
                                <div className="space-y-3 border-t border-slate-800 pt-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <h4 className="text-xs font-bold uppercase tracking-wider text-blue-400">
                                                Riwayat Revisi ({revisions.length})
                                            </h4>
                                            <p className="text-[11px] text-slate-400 mt-0.5">
                                                Setiap snapshot revisi yang tersimpan pada laporan progress ini.
                                            </p>
                                        </div>
                                        <PermissionGuard permission="progress.create" silent>
                                            <button
                                                type="button"
                                                onClick={() => startEditReport(detailReport)}
                                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer transition"
                                            >
                                                <Edit3 className="w-3.5 h-3.5" />
                                                <span>Revisi Laporan</span>
                                            </button>
                                        </PermissionGuard>
                                    </div>

                                    {loadingRevisions ? (
                                        <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-5 text-center text-xs text-slate-400">
                                            Memuat riwayat revisi...
                                        </div>
                                    ) : revisions.length === 0 ? (
                                        <div className="bg-[#131c2e] border border-slate-800 rounded-xl p-5 text-center text-xs text-slate-500">
                                            Belum ada catatan revisi tambahan pada laporan ini.
                                        </div>
                                    ) : (
                                        <div className="bg-[#0b1220] border border-slate-800 rounded-xl overflow-hidden">
                                            <StableTableWrapper
                                                compact
                                                limit={revisionsPagination.limit}
                                                totalItems={revisionsPagination.total}
                                                totalPages={revisionsPagination.totalPages}
                                            >
                                                <table className="simpro-table simpro-table-compact min-w-[740px] text-left text-xs text-slate-300">
                                                    <thead className="bg-[#131c2e] text-slate-400 uppercase text-[11px] tracking-wide">
                                                        <tr>
                                                            <th className="px-3.5 py-2.5 w-[9%]">Rev</th>
                                                            <th className="px-3.5 py-2.5 w-[18%]">Waktu Revisi</th>
                                                            <th className="px-3.5 py-2.5 w-[15%]">Direvisi Oleh</th>
                                                            <th className="px-3.5 py-2.5 w-[12%] text-center">Status</th>
                                                            <th className="px-3.5 py-2.5 w-[13%] text-right">Bobot</th>
                                                            <th className="px-3.5 py-2.5 w-[22%]">Keterangan Revisi</th>
                                                            <th className="px-3.5 py-2.5 w-[11%] text-right">Aksi</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-800/80">
                                                        {revisionsPagination.paginatedItems.map((rev) => {
                                                            const delta = revisionDeltaById.get(rev.id);
                                                            const isSelected = selectedRevision?.id === rev.id;
                                                            const noteText =
                                                                rev.revision_note || rev.uraian_pekerjaan || '-';
                                                            return (
                                                                <tr
                                                                    key={rev.id}
                                                                    className={`transition-colors ${
                                                                        isSelected
                                                                            ? 'bg-blue-500/10'
                                                                            : 'hover:bg-slate-900/40'
                                                                    }`}
                                                                >
                                                                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                                                                        <span className="inline-flex items-center justify-center min-w-[36px] h-6 px-2 rounded-md bg-blue-500/15 border border-blue-500/30 text-blue-300 font-bold text-[11px] tabular-nums">
                                                                            #{rev.revision_no}
                                                                        </span>
                                                                    </td>
                                                                    <td className="px-3.5 py-2.5 whitespace-nowrap tabular-nums text-slate-300">
                                                                        {formatRevisionTimestamp(rev.created_at)}
                                                                    </td>
                                                                    <td className="px-3.5 py-2.5 text-white font-medium">
                                                                        <div className="break-words">
                                                                            {rev.direvisi_oleh || 'Sistem'}
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-3.5 py-2.5 text-center">
                                                                        <StatusBadge status={rev.status_snapshot} />
                                                                    </td>
                                                                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap tabular-nums">
                                                                        <span className="font-bold text-emerald-400">
                                                                            {Number(rev.bobot_realisasi || 0)}%
                                                                        </span>
                                                                        {delta !== null && delta !== 0 && (
                                                                            <span
                                                                                className={`ml-1.5 text-[10px] font-semibold ${
                                                                                    delta > 0
                                                                                        ? 'text-emerald-300'
                                                                                        : 'text-rose-300'
                                                                                }`}
                                                                            >
                                                                                ({delta > 0 ? `+${delta}%` : `${delta}%`})
                                                                            </span>
                                                                        )}
                                                                    </td>
                                                                    <td className="px-3.5 py-2.5 text-slate-300">
                                                                        <div className="break-words">
                                                                            {noteText}
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-3.5 py-2.5 text-right">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setSelectedRevision(
                                                                                    isSelected ? null : rev
                                                                                )
                                                                            }
                                                                            title={isSelected ? 'Tutup perbandingan revisi' : `Lihat detail revisi #${rev.revision_no}`}
                                                                            aria-label={isSelected ? 'Tutup perbandingan revisi' : `Lihat detail revisi #${rev.revision_no}`}
                                                                            className={`inline-flex items-center justify-center w-8 h-8 rounded-lg cursor-pointer transition ${
                                                                                isSelected
                                                                                    ? 'bg-blue-600 text-white'
                                                                                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                                                                            }`}
                                                                        >
                                                                            {isSelected ? (
                                                                                <X className="w-3.5 h-3.5 shrink-0" />
                                                                            ) : (
                                                                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                                                            )}
                                                                        </button>
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </StableTableWrapper>
                                            <TablePagination {...revisionsPagination.paginationProps} />
                                        </div>
                                    )}

                                    {/* Detail & Perbandingan Revisi Terpilih */}
                                    {selectedRevision && (
                                        <div className="bg-[#131c2e] border border-blue-500/30 rounded-xl p-4 space-y-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                                                <div>
                                                    <h5 className="text-xs font-bold text-white">
                                                        Perbandingan Snapshot Revisi #{selectedRevision.revision_no} vs Laporan Saat Ini
                                                    </h5>
                                                    <p className="text-[11px] text-slate-400 mt-0.5">
                                                        Direvisi oleh {selectedRevision.direvisi_oleh || 'Sistem'} ·{' '}
                                                        {formatRevisionTimestamp(selectedRevision.created_at)}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedRevision(null)}
                                                    className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                                    aria-label="Tutup detail revisi"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </div>

                                            <div className="bg-[#0b1220] border border-slate-800 rounded-lg p-3 text-xs">
                                                <span className="text-slate-400 font-medium">Alasan / Keterangan Revisi:</span>
                                                <p className="text-blue-200 mt-1 whitespace-pre-wrap break-words">
                                                    {selectedRevision.revision_note || '-'}
                                                </p>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                                <div className="bg-[#0b1220] border border-slate-800 rounded-lg p-3 space-y-2">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                                                            Snapshot Revisi #{selectedRevision.revision_no}
                                                        </span>
                                                        <StatusBadge status={selectedRevision.status_snapshot} />
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                                                        <div>
                                                            <span className="text-slate-400">Bobot:</span>
                                                            <div className="font-bold text-emerald-400 tabular-nums">
                                                                {Number(selectedRevision.bobot_realisasi || 0)}%
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <span className="text-slate-400">Cuaca:</span>
                                                            <div className="text-slate-200">
                                                                {selectedRevision.cuaca || '-'}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <span className="text-[11px] text-slate-400">Uraian Pekerjaan:</span>
                                                        <p className="text-slate-200 mt-0.5 whitespace-pre-wrap break-words">
                                                            {selectedRevision.uraian_pekerjaan || '-'}
                                                        </p>
                                                    </div>
                                                    <div>
                                                        <span className="text-[11px] text-slate-400">Catatan / Kendala:</span>
                                                        <p className="text-slate-300 mt-0.5 whitespace-pre-wrap break-words">
                                                            {selectedRevision.catatan || '-'}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="bg-[#0b1220] border border-emerald-500/25 rounded-lg p-3 space-y-2">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                                                            Laporan Saat Ini (Terkini)
                                                        </span>
                                                        <StatusBadge status={detailReport.status} />
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                                                        <div>
                                                            <span className="text-slate-400">Bobot:</span>
                                                            <div className="font-bold text-emerald-400 tabular-nums">
                                                                {Number(detailReport.bobot_realisasi || 0)}%
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <span className="text-slate-400">Cuaca:</span>
                                                            <div className="text-slate-200">
                                                                {detailReport.cuaca || '-'}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <span className="text-[11px] text-slate-400">Uraian Pekerjaan:</span>
                                                        <p className="text-white mt-0.5 whitespace-pre-wrap break-words">
                                                            {detailReport.uraian_pekerjaan || '-'}
                                                        </p>
                                                    </div>
                                                    <div>
                                                        <span className="text-[11px] text-slate-400">Catatan / Kendala:</span>
                                                        <p className="text-slate-200 mt-0.5 whitespace-pre-wrap break-words">
                                                            {detailReport.catatan || '-'}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

            {/* Modal Revisi Laporan Progress QS via React Portal */}
            {revisingReport &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="qs-revision-modal-title"
                        onClick={handleCloseRevisionModal}
                        className="fixed inset-0 z-[9995] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    >
                        <div
                            onClick={(e) => e.stopPropagation()}
                            className="simpro-modal-enter bg-[#0e1626] border border-slate-700 rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
                        >
                            <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3 shrink-0">
                                <div>
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                                        Revisi Laporan Progress #{revisingReport.id}
                                    </div>
                                    <h3
                                        id="qs-revision-modal-title"
                                        className="text-base font-bold text-white mt-0.5"
                                    >
                                        Perbarui &amp; Catat Revisi Laporan
                                    </h3>
                                    <p className="text-xs text-slate-400 mt-0.5">
                                        Status saat ini:{' '}
                                        <span className="font-semibold text-slate-200">
                                            {revisingReport.status || 'submitted'}
                                        </span>{' '}
                                        · Total revisi sebelumnya:{' '}
                                        <span className="font-semibold text-slate-200">
                                            {Number(revisingReport.revision_count || 0)}x
                                        </span>
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={savingRevision}
                                    onClick={handleCloseRevisionModal}
                                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer disabled:opacity-50"
                                    aria-label="Tutup modal revisi"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    handleSaveRevisionModal('submitted');
                                }}
                                className="flex flex-col flex-1 min-h-0"
                            >
                                <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div>
                                            <label className="block text-xs text-slate-400 mb-1">
                                                Tanggal Laporan *
                                            </label>
                                            <input
                                                type="date"
                                                value={revisionForm.tanggal_laporan}
                                                disabled={savingRevision}
                                                onChange={(e) =>
                                                    setRevisionForm((p) => ({
                                                        ...p,
                                                        tanggal_laporan: e.target.value,
                                                    }))
                                                }
                                                className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-60"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs text-slate-400 mb-1">
                                                Kondisi Cuaca
                                            </label>
                                            <select
                                                value={revisionForm.cuaca}
                                                disabled={savingRevision}
                                                onChange={(e) =>
                                                    setRevisionForm((p) => ({
                                                        ...p,
                                                        cuaca: e.target.value,
                                                    }))
                                                }
                                                className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-60"
                                            >
                                                <option value="Cerah">Cerah</option>
                                                <option value="Berawan">Berawan</option>
                                                <option value="Gerimis">Gerimis</option>
                                                <option value="Hujan">Hujan</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs text-slate-400 mb-1">
                                                Bangunan / Zona
                                            </label>
                                            <select
                                                value={revisionForm.bangunan_id}
                                                disabled={savingRevision}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    const found = buildings.find(
                                                        (b) => String(b.id) === String(val)
                                                    );
                                                    setRevisionForm((p) => ({
                                                        ...p,
                                                        bangunan_id: val,
                                                        nama_bangunan: found
                                                            ? found.nama_bangunan
                                                            : '',
                                                    }));
                                                }}
                                                className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-60"
                                            >
                                                <option value="">-- Umum / Tanpa Bangunan --</option>
                                                {buildings.map((b) => (
                                                    <option key={b.id} value={b.id}>
                                                        {b.nama_bangunan}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                        <div className="sm:col-span-8">
                                            <label className="block text-xs text-slate-400 mb-1">
                                                Uraian Pekerjaan *
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                disabled={savingRevision}
                                                value={revisionForm.uraian_pekerjaan}
                                                onChange={(e) =>
                                                    setRevisionForm((p) => ({
                                                        ...p,
                                                        uraian_pekerjaan: e.target.value,
                                                    }))
                                                }
                                                placeholder="Masukkan uraian pekerjaan hasil revisi..."
                                                className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-60"
                                            />
                                        </div>
                                        <div className="sm:col-span-4">
                                            <label className="block text-xs text-slate-400 mb-1">
                                                Bobot Realisasi (%) *
                                            </label>
                                            <input
                                                type="number"
                                                min="0"
                                                max="100"
                                                step="0.01"
                                                disabled={savingRevision}
                                                value={revisionForm.bobot_realisasi}
                                                onChange={(e) =>
                                                    setRevisionForm((p) => ({
                                                        ...p,
                                                        bobot_realisasi: e.target.value,
                                                    }))
                                                }
                                                className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-60"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">
                                            Catatan / Kendala Lapangan
                                        </label>
                                        <textarea
                                            rows={2}
                                            disabled={savingRevision}
                                            value={revisionForm.catatan}
                                            onChange={(e) =>
                                                setRevisionForm((p) => ({
                                                    ...p,
                                                    catatan: e.target.value,
                                                }))
                                            }
                                            placeholder="Kendala material, cuaca, atau catatan tambahan..."
                                            className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-60"
                                        />
                                    </div>

                                    <div className="space-y-3">
                                        <div>
                                            <label className="block text-xs text-slate-400 mb-1">
                                                Catatan / Alasan Revisi (Revision History)
                                            </label>
                                            <input
                                                type="text"
                                                disabled={savingRevision}
                                                value={revisionForm.revision_note}
                                                onChange={(e) =>
                                                    setRevisionForm((p) => ({
                                                        ...p,
                                                        revision_note: e.target.value,
                                                    }))
                                                }
                                                placeholder="Contoh: Penyesuaian bobot setelah opname..."
                                                className="w-full bg-[#131c2e] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-60"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs text-slate-400 mb-1.5">
                                                Kelola Foto Dokumentasi (WebP Multi-Upload)
                                            </label>
                                            <MultiImageUploadPicker
                                                queueItems={revisionUploadQueue}
                                                onChangeQueue={setRevisionUploadQueue}
                                                existingImages={revisionExistingImages}
                                                onDeleteExisting={handleDeleteReportImage}
                                                deletingExistingId={deletingImageId}
                                                onPreviewImage={(img) => setLightboxImage(img)}
                                                onWarn={showWarning}
                                                disabled={savingRevision}
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="px-5 py-3.5 border-t border-slate-800 bg-[#0b1220]/70 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
                                    <button
                                        type="button"
                                        disabled={savingRevision}
                                        onClick={handleCloseRevisionModal}
                                        className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer disabled:opacity-50"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="button"
                                        disabled={savingRevision}
                                        onClick={() => handleSaveRevisionModal('draft')}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                        <Save className="w-3.5 h-3.5" />
                                        <span>{savingRevision ? 'Menyimpan...' : 'Simpan Draft'}</span>
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={savingRevision}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                        <Send className="w-3.5 h-3.5" />
                                        <span>
                                            {savingRevision
                                                ? 'Menyimpan...'
                                                : 'Simpan & Submit Revisi'}
                                        </span>
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>,
                    document.body
                )}

            <ReportImageLightbox
                image={lightboxImage}
                onClose={() => setLightboxImage(null)}
            />
        </div>
    );
}
