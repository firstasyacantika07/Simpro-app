import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

const VARIANT_META = {
    success: {
        icon: CheckCircle2,
        borderClass: 'border-emerald-500/40',
        iconBoxClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
        titleText: 'Berhasil',
        titleClass: 'text-emerald-300',
    },
    error: {
        icon: XCircle,
        borderClass: 'border-rose-500/40',
        iconBoxClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
        titleText: 'Gagal',
        titleClass: 'text-rose-300',
    },
    warning: {
        icon: AlertTriangle,
        borderClass: 'border-amber-500/40',
        iconBoxClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        titleText: 'Peringatan',
        titleClass: 'text-amber-300',
    },
    info: {
        icon: Info,
        borderClass: 'border-blue-500/40',
        iconBoxClass: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
        titleText: 'Informasi',
        titleClass: 'text-blue-300',
    },
};

export default function ToastContainer({ toasts = [], onDismiss }) {
    if (!toasts.length) return null;

    return (
        <div
            aria-live="polite"
            aria-atomic="false"
            className="fixed z-[10050] bottom-4 left-3 right-3 sm:top-4 sm:bottom-auto sm:left-auto sm:right-4 sm:w-[370px] sm:max-w-[calc(100vw-2rem)] flex flex-col gap-2.5 pointer-events-none"
        >
            {toasts.map((toast) => {
                const meta = VARIANT_META[toast.type] || VARIANT_META.info;
                const Icon = meta.icon;

                return (
                    <div
                        key={toast.id}
                        role={toast.type === 'error' || toast.type === 'warning' ? 'alert' : 'status'}
                        className={`pointer-events-auto simpro-toast-enter bg-[#0e1523]/95 backdrop-blur-md border ${meta.borderClass} rounded-xl shadow-2xl shadow-black/40 px-3.5 py-3 flex items-start gap-3 transition-all duration-200 ${
                            toast.closing ? 'opacity-0 translate-y-1 sm:-translate-y-1 scale-95' : 'opacity-100'
                        }`}
                    >
                        <div
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${meta.iconBoxClass}`}
                        >
                            <Icon className="w-4 h-4" />
                        </div>

                        <div className="flex-1 min-w-0 text-left">
                            <div className={`text-[11px] font-bold uppercase tracking-wider ${meta.titleClass}`}>
                                {toast.title || meta.titleText}
                            </div>
                            <p className="text-xs text-slate-200 mt-0.5 leading-relaxed break-words">
                                {toast.message}
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => onDismiss?.(toast.id)}
                            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer shrink-0"
                            aria-label="Tutup notifikasi"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>
                );
            })}
        </div>
    );
}
