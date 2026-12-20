import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X, Loader2 } from 'lucide-react';

export default function ConfirmActionModal({
    open,
    title = 'Konfirmasi Tindakan',
    message = 'Apakah Anda yakin ingin melanjutkan tindakan ini?',
    confirmLabel = 'Ya, Lanjutkan',
    cancelLabel = 'Batal',
    tone = 'danger',
    loading = false,
    onConfirm,
    onCancel,
}) {
    useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape' && !loading) {
                onCancel?.();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open, loading, onCancel]);

    if (!open) return null;

    const confirmBtnClass =
        tone === 'warning'
            ? 'bg-amber-600 hover:bg-amber-500 text-white'
            : 'bg-rose-600 hover:bg-rose-500 text-white';

    return createPortal(
        <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => !loading && onCancel?.()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-action-modal-title"
        >
            <div
                className="bg-[#111724] border border-slate-700/80 rounded-2xl w-full max-w-md p-6 shadow-2xl text-left space-y-4"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                            <AlertTriangle className="w-5 h-5 text-rose-400" />
                        </div>
                        <h3
                            id="confirm-action-modal-title"
                            className="text-base font-bold text-white"
                        >
                            {title}
                        </h3>
                    </div>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onCancel}
                        aria-label="Tutup dialog konfirmasi"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer disabled:opacity-40"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{message}</p>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onCancel}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer disabled:opacity-50"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onConfirm}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 transition ${confirmBtnClass}`}
                    >
                        {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{confirmLabel}</span>
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}
