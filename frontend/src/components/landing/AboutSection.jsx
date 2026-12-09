import { ArrowRight, CheckCircle2 } from 'lucide-react';
import DashboardPreview from './DashboardPreview';
import { ABOUT_POINTS } from '../../data/landingContent';

export default function AboutSection({ announcement, onExplore }) {
    return (
        <section
            id="tentang"
            className="reveal-section bg-[#071321] py-16 sm:py-20 lg:py-24 scroll-mt-20"
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                    {/* Kolom Visual Asimetris (7 kolom) */}
                    <div className="lg:col-span-7 reveal-item">
                        <DashboardPreview />
                    </div>

                    {/* Kolom Teks Editorial (5 kolom) */}
                    <div className="lg:col-span-5 space-y-5 reveal-item">
                        <p className="text-xs font-bold tracking-[0.14em] text-[#2D8CFA] uppercase">
                            ABOUT SIMPRO
                        </p>

                        <h2
                            className="simpro-heading font-extrabold tracking-[-0.02em] leading-[1.15] text-[#F5F7FA]"
                            style={{ fontSize: 'clamp(1.65rem, 2.7vw, 2.35rem)' }}
                        >
                            Kontrol Lebih Baik atas Setiap Tahap Proyek.
                        </h2>

                        <p className="text-sm sm:text-base text-[#AAB8C8] leading-relaxed">
                            SIMPRO merupakan sistem informasi monitoring proyek yang membantu
                            perusahaan konstruksi mengintegrasikan pengelolaan proyek, material,
                            progres pekerjaan, dan dokumentasi dalam satu platform.
                        </p>

                        <ul className="space-y-2.5 pt-2 border-t border-white/10">
                            {ABOUT_POINTS.map((point) => (
                                <li
                                    key={point}
                                    className="flex items-start gap-2.5 text-sm text-[#F5F7FA]"
                                >
                                    <CheckCircle2
                                        className="w-4 h-4 text-[#1677E8] shrink-0 mt-1"
                                        aria-hidden="true"
                                    />
                                    <span>{point}</span>
                                </li>
                            ))}
                        </ul>

                        {announcement?.title && (
                            <div className="rounded-lg bg-[#0B1A2A] border border-white/10 p-3.5">
                                <div className="text-[10px] font-bold tracking-[0.12em] uppercase text-[#2D8CFA]">
                                    Pembaruan Sistem
                                </div>
                                <div className="text-xs sm:text-sm font-semibold text-[#F5F7FA] mt-1">
                                    {announcement.title}
                                </div>
                                {announcement.subtitle && (
                                    <p className="text-xs text-[#AAB8C8] mt-1 leading-relaxed">
                                        {announcement.subtitle}
                                    </p>
                                )}
                            </div>
                        )}

                        <div className="pt-1">
                            <button
                                type="button"
                                onClick={onExplore}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1677E8] hover:bg-[#2D8CFA] text-[#F5F7FA] text-sm font-semibold transition-colors duration-150 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D8CFA]"
                            >
                                <span>Kenali SIMPRO</span>
                                <ArrowRight className="w-4 h-4" aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
