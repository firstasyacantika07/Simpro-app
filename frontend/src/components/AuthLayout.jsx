import { useState } from 'react';
import { Building2, CheckCircle2 } from 'lucide-react';
import backgroundImage from '../assets/Background.jpg';

const CURRENT_YEAR = new Date().getFullYear();

export const AUTH_INPUT_CLASS =
    'w-full bg-[#131c2e] border border-slate-700/80 text-slate-100 placeholder-slate-500 rounded-lg px-3.5 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20';

export const AUTH_BUTTON_PRIMARY_CLASS =
    'w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold py-2.5 px-4 rounded-lg transition flex items-center justify-center gap-2 cursor-pointer';

const HIGHLIGHTS = [
    {
        title: 'Monitoring Progres Harian',
        desc: 'Pencatatan realisasi fisik lapangan per bangunan dengan riwayat revisi terstruktur.',
    },
    {
        title: 'Kontrol Material On Site (MOS)',
        desc: 'Pelacakan stok masuk, pemakaian material, dan sisa inventori proyek secara akurat.',
    },
    {
        title: 'Hak Akses Berbasis Posisi',
        desc: 'Koordinasi aman antara Project Manager, Admin Proyek, Logistik, QS, dan Staff.',
    },
];

/**
 * Layout autentikasi terpadu untuk halaman Login dan Register SIMPRO.
 */
export default function AuthLayout({
    title,
    subtitle,
    asideTitle = 'Sistem Informasi Monitoring Proyek Konstruksi',
    asideDescription = 'Platform terpusat untuk pengendalian progres lapangan, material on site, dan koordinasi tim proyek secara real-time.',
    children,
    footer,
}) {
    const [imgError, setImgError] = useState(false);

    return (
        <div className="min-h-screen bg-[#080d17] text-slate-100 grid lg:grid-cols-12 overflow-x-hidden">
            {/* Panel Kiri: Identitas & Ringkasan Platform (Desktop & Laptop) */}
            <aside className="hidden lg:flex lg:col-span-5 xl:col-span-6 relative flex-col justify-between p-10 xl:p-14 border-r border-slate-800/80 bg-[#0b111d] overflow-hidden">
                {!imgError && (
                    <img
                        src={backgroundImage}
                        alt="Lokasi proyek konstruksi SIMPRO"
                        onError={() => setImgError(true)}
                        className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
                    />
                )}
                <div className="absolute inset-0 bg-gradient-to-br from-[#080d17]/75 via-[#080d17]/50 to-[#080d17]/80 pointer-events-none" />

                {/* Brand Header */}
                <div className="relative z-10 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-blue-600/25 border border-blue-400/40 backdrop-blur-sm flex items-center justify-center text-blue-300 shrink-0">
                        <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                        <div className="text-base font-bold tracking-wide text-white leading-none drop-shadow-sm">
                            SIMPRO
                        </div>
                        <div className="text-[11px] text-slate-200/90 mt-1 leading-none">
                            Monitoring Proyek Konstruksi
                        </div>
                    </div>
                </div>

                {/* Editorial Copy & Capabilities */}
                <div className="relative z-10 my-auto max-w-lg py-8">
                    <h1 className="text-3xl xl:text-4xl font-bold tracking-tight leading-tight text-white drop-shadow-sm">
                        {asideTitle}
                    </h1>
                    <p className="text-sm xl:text-base text-slate-200 mt-3 leading-relaxed drop-shadow-sm">
                        {asideDescription}
                    </p>

                    <div className="mt-8 pt-6 border-t border-white/15 space-y-4">
                        {HIGHLIGHTS.map((item) => (
                            <div key={item.title} className="flex items-start gap-3">
                                <div className="w-6 h-6 rounded-md bg-blue-600/25 border border-blue-400/40 backdrop-blur-sm flex items-center justify-center text-blue-300 shrink-0 mt-0.5">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-semibold text-white drop-shadow-sm">
                                        {item.title}
                                    </h2>
                                    <p className="text-xs text-slate-200/90 mt-0.5 leading-relaxed">
                                        {item.desc}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Footer Copyright */}
                <div className="relative z-10 text-xs text-slate-200/90 flex items-center justify-between border-t border-white/15 pt-5">
                    <span>© {CURRENT_YEAR} SIMPRO</span>
                    <span className="text-slate-300/90">Sistem Monitoring Proyek Terpadu</span>
                </div>
            </aside>

            {/* Panel Kanan: Area Form Autentikasi */}
            <main className="lg:col-span-7 xl:col-span-6 flex flex-col justify-center items-center px-4 py-8 sm:px-8 lg:px-12 overflow-y-auto">
                <div className="w-full max-w-[440px]">
                    {/* Brand Header Mobile & Tablet */}
                    <div className="lg:hidden flex items-center gap-2.5 mb-6">
                        <div className="w-9 h-9 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 shrink-0">
                            <Building2 className="w-5 h-5" />
                        </div>
                        <div>
                            <div className="text-base font-bold tracking-wide text-white leading-none">
                                SIMPRO
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 leading-none">
                                Monitoring Proyek Konstruksi
                            </div>
                        </div>
                    </div>

                    {/* Card Utama Form (rounded-xl = 12px, border halus, shadow tipis) */}
                    <div className="bg-[#0e1523] border border-slate-800 rounded-xl p-6 sm:p-8 shadow-lg shadow-black/30">
                        <div className="mb-6 text-left">
                            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                                {title}
                            </h2>
                            {subtitle && (
                                <p className="text-xs sm:text-sm text-slate-400 mt-1.5 leading-relaxed">
                                    {subtitle}
                                </p>
                            )}
                        </div>

                        {children}

                        {footer && (
                            <div className="mt-6 pt-5 border-t border-slate-800 text-center text-xs sm:text-sm text-slate-400">
                                {footer}
                            </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
