import { useEffect } from 'react';
import { Loader2, LogOut, X } from 'lucide-react';

/**
 * Modal konfirmasi logout terpusat SIMPRO.
 * Tidak menghapus sesi/token sebelum pengguna menekan "Ya, Logout".
 */
export default function LogoutConfirmModal({ open, loading = false, onCancel, onConfirm }) {
    useEffect(() => {
        if (!open) return undefined;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && !loading) {
                onCancel?.();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [open, loading, onCancel]);

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 transition-opacity duration-150"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget && !loading) {
                    onCancel?.();
                }
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            aria-describedby="logout-confirm-desc"
        >
            <div className="simpro-modal-enter bg-[#0e1523] border border-slate-700 rounded-xl w-full max-w-md shadow-2xl overflow-hidden text-left">
                {/* Header */}
                <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                            <LogOut className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <h2
                                id="logout-confirm-title"
                                className="text-base font-bold text-white leading-snug"
                            >
                                Konfirmasi Logout
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5">
                                Akhiri sesi akun SIMPRO Anda
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        disabled={loading}
                        onClick={onCancel}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-300 transition cursor-pointer shrink-0"
                        aria-label="Tutup konfirmasi logout"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body */}
                <div id="logout-confirm-desc" className="px-5 py-4 space-y-2">
                    <p className="text-sm font-medium text-slate-100">
                        Apakah Anda yakin ingin keluar dari akun SIMPRO?
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                        Pastikan Anda telah menyelesaikan pekerjaan sebelum keluar dari aplikasi.
                    </p>
                </div>

                {/* Footer */}
                <div className="px-5 py-3.5 border-t border-slate-800 bg-[#0b1220]/70 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onCancel}
                        className="w-full sm:w-auto px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-medium text-slate-200 transition cursor-pointer"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onConfirm}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 disabled:cursor-not-allowed text-xs font-semibold text-white transition cursor-pointer"
                    >
                        {loading ? (
                            <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Keluar...</span>
                            </>
                        ) : (
                            <>
                                <LogOut className="w-3.5 h-3.5" />
                                <span>Ya, Logout</span>
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
