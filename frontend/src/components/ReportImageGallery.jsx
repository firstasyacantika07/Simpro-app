import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    AlertCircle,
    CheckCircle2,
    Image as ImageIcon,
    Loader2,
    Trash2,
    Upload,
    X,
    ZoomIn,
} from 'lucide-react';
import apiClient from '../api/axiosClient';

export const MAX_REPORT_IMAGES = 10;
export const MAX_REPORT_IMAGE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_REPORT_IMAGE_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
]);

export function formatFileSize(bytes) {
    const num = Number(bytes || 0);
    if (!Number.isFinite(num) || num <= 0) return '0 B';
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function calcCompressionPercent(originalSize, compressedSize) {
    const orig = Number(originalSize || 0);
    const comp = Number(compressedSize || 0);
    if (!orig || !comp || comp >= orig) return 0;
    return Math.round(((orig - comp) / orig) * 100);
}

export function revokeQueuedPreviews(items) {
    (Array.isArray(items) ? items : []).forEach((item) => {
        if (item?.previewUrl) {
            URL.revokeObjectURL(item.previewUrl);
        }
    });
}

/**
 * Mengunggah antrean file secara berurutan ke POST /api/progress/:id/images
 * agar server tidak kewalahan dan setiap file memiliki progress + status independen.
 */
export async function uploadReportImagesSequentially(progressId, queueItems, onItemUpdate) {
    const pendingItems = (Array.isArray(queueItems) ? queueItems : []).filter(
        (item) => item?.file && item.status !== 'success'
    );

    const summary = {
        uploaded: [],
        failed: [],
        latestImages: null,
    };

    for (const item of pendingItems) {
        onItemUpdate(item.uid, { status: 'uploading', progress: 5, error: '' });

        const formData = new FormData();
        formData.append('images', item.file);

        try {
            const res = await apiClient.post(`/api/progress/${progressId}/images`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
                onUploadProgress: (evt) => {
                    const total = evt?.total || item.file.size || 1;
                    const pct = Math.min(95, Math.max(5, Math.round((evt.loaded * 95) / total)));
                    onItemUpdate(item.uid, { status: 'uploading', progress: pct });
                },
            });

            const uploadedItem = res?.data?.uploaded?.[0] || null;
            if (Array.isArray(res?.data?.images)) {
                summary.latestImages = res.data.images;
            }
            if (uploadedItem) {
                summary.uploaded.push(uploadedItem);
            }
            onItemUpdate(item.uid, {
                status: 'success',
                progress: 100,
                error: '',
                uploadedMeta: uploadedItem,
            });
        } catch (err) {
            const msg = err?.response?.data?.message || err?.message || 'Gagal mengunggah gambar.';
            summary.failed.push({ uid: item.uid, name: item.file.name, error: msg });
            onItemUpdate(item.uid, {
                status: 'error',
                progress: 0,
                error: msg,
            });
        }
    }

    return summary;
}

/**
 * Komponen gambar terproteksi JWT (fetch via apiClient blob) dengan lazy loading IntersectionObserver,
 * loading placeholder, serta fallback error & dukungan gambar legacy base64 data:image.
 */
export function ProtectedReportImage({
    srcUrl = '',
    legacyDataUrl = '',
    alt = 'Dokumentasi laporan',
    className = 'w-full h-full object-cover',
    containerClassName = 'relative w-full h-full overflow-hidden bg-[#070c16]',
    lazy = true,
    onClick,
    children,
}) {
    const containerRef = useRef(null);
    const [shouldLoad, setShouldLoad] = useState(!lazy || Boolean(legacyDataUrl));
    const [objectUrl, setObjectUrl] = useState('');
    const [loading, setLoading] = useState(Boolean(srcUrl && !legacyDataUrl));
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (!lazy || shouldLoad || legacyDataUrl || !srcUrl) return;
        const node = containerRef.current;
        if (!node || typeof IntersectionObserver === 'undefined') {
            setShouldLoad(true);
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    setShouldLoad(true);
                    observer.disconnect();
                }
            },
            { rootMargin: '180px' }
        );
        observer.observe(node);
        return () => observer.disconnect();
    }, [lazy, shouldLoad, legacyDataUrl, srcUrl]);

    useEffect(() => {
        if (legacyDataUrl || !srcUrl || !shouldLoad) return undefined;

        let active = true;
        let createdUrl = '';
        setLoading(true);
        setFailed(false);

        apiClient
            .get(srcUrl, { responseType: 'blob' })
            .then((res) => {
                if (!active) return;
                createdUrl = URL.createObjectURL(res.data);
                setObjectUrl(createdUrl);
                setLoading(false);
            })
            .catch(() => {
                if (!active) return;
                setFailed(true);
                setLoading(false);
            });

        return () => {
            active = false;
            if (createdUrl) {
                URL.revokeObjectURL(createdUrl);
            }
        };
    }, [srcUrl, legacyDataUrl, shouldLoad]);

    const resolvedSrc = legacyDataUrl || objectUrl;

    return (
        <div
            ref={containerRef}
            onClick={onClick}
            className={containerClassName}
        >
            {loading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-900/90 animate-pulse text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin text-blue-400" />
                    <span className="text-[10px]">Memuat foto...</span>
                </div>
            )}

            {!loading && (failed || (!resolvedSrc && shouldLoad)) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-900/90 text-slate-500 p-3 text-center">
                    <ImageIcon className="w-5 h-5 text-slate-500" />
                    <span className="text-[10px]">Foto gagal dimuat</span>
                </div>
            )}

            {resolvedSrc && !failed && (
                <img
                    src={resolvedSrc}
                    alt={alt}
                    loading={lazy ? 'lazy' : 'eager'}
                    onError={() => setFailed(true)}
                    className={className}
                />
            )}
            {children}
        </div>
    );
}

/**
 * Lightbox modal via React Portal untuk membuka gambar ukuran penuh (1920px WebP atau legacy base64).
 */
export function ReportImageLightbox({ image, onClose }) {
    useEffect(() => {
        if (!image) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [image, onClose]);

    if (!image || typeof document === 'undefined') return null;

    const savings = calcCompressionPercent(image.original_size, image.file_size);

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Preview dokumentasi foto"
            onClick={onClose}
            className="fixed inset-0 z-[9998] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="bg-[#0b1220] border border-slate-700 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden"
            >
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                            {image.original_name || image.title || 'Dokumentasi Lapangan'}
                        </div>
                        <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                            {image.width && image.height && (
                                <span>
                                    {image.width}x{image.height} px
                                </span>
                            )}
                            {image.file_size > 0 && (
                                <span className="text-emerald-400 font-medium">
                                    WebP {formatFileSize(image.file_size)}
                                </span>
                            )}
                            {image.original_size > 0 && savings > 0 && (
                                <span className="text-slate-400">
                                    (asal {formatFileSize(image.original_size)}, hemat {savings}%)
                                </span>
                            )}
                            {image.subtitle && <span>· {image.subtitle}</span>}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup lightbox"
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer shrink-0"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex-1 bg-[#050911] flex items-center justify-center p-3 overflow-auto">
                    <ProtectedReportImage
                        srcUrl={image.full_url || ''}
                        legacyDataUrl={image.legacyDataUrl || ''}
                        alt={image.original_name || 'Foto penuh'}
                        lazy={false}
                        containerClassName="relative w-full h-[65vh] max-h-[680px] flex items-center justify-center"
                        className="max-w-full max-h-full object-contain rounded-lg"
                    />
                </div>
            </div>
        </div>,
        document.body
    );
}

/**
 * Komponen input multi-upload gambar dengan preview, deduplikasi, validasi 10MB/10 file,
 * progress bar per file, serta manajemen lampiran WebP yang sudah tersimpan.
 */
export function MultiImageUploadPicker({
    queueItems = [],
    onChangeQueue,
    existingImages = [],
    onDeleteExisting,
    deletingExistingId = null,
    onPreviewImage,
    onWarn,
    disabled = false,
    maxFiles = MAX_REPORT_IMAGES,
}) {
    const fileInputRef = useRef(null);

    const remainingSlots = Math.max(0, maxFiles - existingImages.length - queueItems.length);

    const handleSelectFiles = (e) => {
        const picked = Array.from(e.target.files || []);
        e.target.value = '';
        if (picked.length === 0) return;

        const nextItems = [];
        const existingSignatures = new Set(
            queueItems.map((q) => `${q.file.name}__${q.file.size}__${q.file.lastModified}`)
        );

        let available = remainingSlots;

        for (const file of picked) {
            const mime = String(file.type || '').toLowerCase();
            if (!ALLOWED_REPORT_IMAGE_TYPES.has(mime)) {
                onWarn?.(`File "${file.name}" ditolak. Gunakan JPG, JPEG, PNG, atau WebP.`);
                continue;
            }
            if (file.size > MAX_REPORT_IMAGE_BYTES) {
                onWarn?.(
                    `File "${file.name}" (${formatFileSize(file.size)}) melebihi batas maksimal 10 MB.`
                );
                continue;
            }
            const sig = `${file.name}__${file.size}__${file.lastModified}`;
            if (existingSignatures.has(sig)) {
                onWarn?.(`File "${file.name}" sudah ada di daftar unggah.`);
                continue;
            }
            if (available <= 0) {
                onWarn?.(`Maksimal ${maxFiles} foto per laporan.`);
                break;
            }

            existingSignatures.add(sig);
            available -= 1;
            nextItems.push({
                uid: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                file,
                previewUrl: URL.createObjectURL(file),
                status: 'pending',
                progress: 0,
                error: '',
            });
        }

        if (nextItems.length > 0) {
            onChangeQueue([...queueItems, ...nextItems]);
        }
    };

    const handleRemoveQueued = (uid) => {
        const target = queueItems.find((item) => item.uid === uid);
        if (target?.previewUrl) {
            URL.revokeObjectURL(target.previewUrl);
        }
        onChangeQueue(queueItems.filter((item) => item.uid !== uid));
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-slate-400">
                    Format JPG, PNG, WebP · Maks {maxFiles} foto · Maks 10 MB/foto (otomatis dikonversi ke WebP)
                </div>
                <span className="text-[11px] font-medium text-slate-300 tabular-nums">
                    {existingImages.length + queueItems.length} / {maxFiles} foto
                </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    disabled={disabled || remainingSlots <= 0}
                    onChange={handleSelectFiles}
                    className="hidden"
                />
                <button
                    type="button"
                    disabled={disabled || remainingSlots <= 0}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 text-xs font-semibold cursor-pointer disabled:opacity-50 transition"
                >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                        {remainingSlots <= 0
                            ? 'Batas Maksimal Foto Tercapai'
                            : 'Pilih Foto Dokumentasi (Multi-Upload)'}
                    </span>
                </button>
            </div>

            {/* Gambar yang sudah tersimpan di server */}
            {existingImages.length > 0 && (
                <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-300">
                        Foto Tersimpan di Server ({existingImages.length})
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                        {existingImages.map((img) => {
                            const savings = calcCompressionPercent(img.original_size, img.file_size);
                            return (
                                <div
                                    key={img.id}
                                    className="bg-[#0b1220] border border-slate-800 rounded-xl overflow-hidden flex flex-col"
                                >
                                    <div
                                        onClick={() => onPreviewImage?.(img)}
                                        className="relative h-24 cursor-pointer group"
                                    >
                                        <ProtectedReportImage
                                            srcUrl={img.thumb_url}
                                            alt={img.original_name}
                                            className="w-full h-full object-cover"
                                        />
                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                                            <ZoomIn className="w-4 h-4 text-white" />
                                        </div>
                                    </div>
                                    <div className="p-2 space-y-1">
                                        <div className="text-[11px] text-white truncate" title={img.original_name}>
                                            {img.original_name}
                                        </div>
                                        <div className="text-[10px] text-emerald-400 flex items-center justify-between gap-1">
                                            <span>{formatFileSize(img.thumb_size || img.file_size)}</span>
                                            {savings > 0 && <span>-{savings}%</span>}
                                        </div>
                                        {onDeleteExisting && (
                                            <button
                                                type="button"
                                                disabled={disabled || deletingExistingId === img.id}
                                                onClick={() => onDeleteExisting(img)}
                                                className="w-full inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                                            >
                                                <Trash2 className="w-3 h-3" />
                                                <span>
                                                    {deletingExistingId === img.id ? 'Menghapus...' : 'Hapus'}
                                                </span>
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Antrean file baru sebelum/sedang upload */}
            {queueItems.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {queueItems.map((item) => (
                        <div
                            key={item.uid}
                            className="bg-[#0b1220] border border-slate-700/80 rounded-xl p-2.5 flex items-center gap-2.5"
                        >
                            <img
                                src={item.previewUrl}
                                alt={item.file.name}
                                className="w-12 h-12 rounded-lg object-cover bg-slate-900 shrink-0 border border-slate-800"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center justify-between gap-1.5">
                                    <span className="text-[11px] font-medium text-white truncate" title={item.file.name}>
                                        {item.file.name}
                                    </span>
                                    <button
                                        type="button"
                                        disabled={disabled || item.status === 'uploading'}
                                        onClick={() => handleRemoveQueued(item.uid)}
                                        aria-label={`Hapus ${item.file.name}`}
                                        className="text-slate-400 hover:text-rose-400 cursor-pointer disabled:opacity-40 shrink-0"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                <div className="text-[10px] text-slate-400 flex items-center justify-between gap-2">
                                    <span>{formatFileSize(item.file.size)}</span>
                                    {item.status === 'pending' && (
                                        <span className="text-blue-300">Siap unggah</span>
                                    )}
                                    {item.status === 'uploading' && (
                                        <span className="text-amber-300 inline-flex items-center gap-1">
                                            <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                            {item.progress}%
                                        </span>
                                    )}
                                    {item.status === 'success' && (
                                        <span className="text-emerald-400 inline-flex items-center gap-1">
                                            <CheckCircle2 className="w-2.5 h-2.5" />
                                            WebP OK
                                        </span>
                                    )}
                                    {item.status === 'error' && (
                                        <span className="text-rose-400 inline-flex items-center gap-1">
                                            <AlertCircle className="w-2.5 h-2.5" />
                                            Gagal
                                        </span>
                                    )}
                                </div>
                                {item.status === 'uploading' && (
                                    <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                        <div
                                            className="h-full bg-blue-500 transition-all duration-150"
                                            style={{ width: `${item.progress}%` }}
                                        />
                                    </div>
                                )}
                                {item.status === 'error' && item.error && (
                                    <div className="text-[10px] text-rose-400 line-clamp-2">
                                        {item.error}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
