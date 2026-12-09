import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import heroConstructionImg from '../../assets/Background.jpg';
import { HERO_METRICS_ILLUSTRATION, HERO_SUPPORTING_POINTS } from '../../data/landingContent';

export default function HeroSection({ onExploreFeatures }) {
    return (
        <section
            id="beranda"
            className="bg-[#071321] pt-10 pb-14 sm:pt-14 sm:pb-18 lg:pt-16 lg:pb-20 scroll-mt-24"
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                    {/* Kolom Kiri: Editorial Copy */}
                    <div className="lg:col-span-6 space-y-6">
                        <p className="hero-eyebrow text-xs font-bold tracking-[0.14em] text-[#2D8CFA] uppercase">
                            CONSTRUCTION PROJECT MANAGEMENT PLATFORM
                        </p>

                        <h1
                            className="simpro-heading font-extrabold tracking-[-0.025em] leading-[1.1] text-[#F5F7FA]"
                            style={{ fontSize: 'clamp(2rem, 3.6vw, 3.35rem)' }}
                        >
                            <span className="hero-line block">Monitoring Proyek Konstruksi</span>
                            <span className="hero-line block">
                                dalam Satu Sistem{' '}
                                <span className="text-[#2D8CFA]">Terintegrasi.</span>
                            </span>
                        </h1>

                        <p className="hero-desc text-sm sm:text-base text-[#AAB8C8] leading-relaxed max-w-[56ch]">
                            SIMPRO membantu tim konstruksi memantau perkembangan pekerjaan,
                            mengelola material, dan menyusun laporan proyek melalui satu platform
                            yang terhubung.
                        </p>

                        {/* CTA Group */}
                        <div className="hero-cta flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                            <Link
                                to="/login"
                                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#1677E8] hover:bg-[#2D8CFA] text-[#F5F7FA] text-sm font-semibold transition-colors duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D8CFA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#071321]"
                            >
                                <span>Mulai Sekarang</span>
                                <ArrowRight className="w-4 h-4" aria-hidden="true" />
                            </Link>
                            <button
                                type="button"
                                onClick={onExploreFeatures}
                                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#102338] hover:bg-[#16304c] border border-white/10 hover:border-white/20 text-[#F5F7FA] text-sm font-semibold transition-colors duration-150 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677E8]"
                            >
                                <span>Lihat Fitur</span>
                            </button>
                        </div>

                        {/* Supporting Points */}
                        <ul className="hero-points pt-4 border-t border-white/10 flex flex-wrap gap-x-6 gap-y-2.5 text-xs sm:text-sm text-[#AAB8C8]">
                            {HERO_SUPPORTING_POINTS.map((point) => (
                                <li key={point} className="inline-flex items-center gap-2">
                                    <Check
                                        className="w-4 h-4 text-[#1677E8] shrink-0"
                                        aria-hidden="true"
                                    />
                                    <span>{point}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Kolom Kanan: Fotografi Konstruksi + Indikator Data Subtil */}
                    <div className="lg:col-span-6">
                        <div className="hero-visual relative rounded-[10px] overflow-hidden border border-white/10 bg-[#0B1A2A] shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
                            <div className="relative aspect-[4/3] sm:aspect-[16/11] lg:aspect-[6/5] overflow-hidden">
                                <img
                                    src={heroConstructionImg}
                                    alt="Proyek konstruksi gedung bertingkat dengan tower crane"
                                    width={1200}
                                    height={1000}
                                    fetchPriority="high"
                                    className="hero-parallax-img w-full h-[112%] -mt-[6%] object-cover object-center will-change-transform"
                                />

                                {/* Editorial Dark Scrim untuk menyatukan foto dengan background navy */}
                                <div
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-gradient-to-t from-[#071321]/92 via-[#071321]/25 to-[#071321]/20"
                                />
                                <div
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-gradient-to-r from-[#071321]/35 via-transparent to-transparent"
                                />

                                {/* Label Konteks Ringkas di Kiri Atas */}
                                <div className="hero-indicator absolute top-3 left-3 sm:top-4 sm:left-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#071321]/85 border border-white/12 text-[11px] font-semibold text-[#F5F7FA]">
                                    <span
                                        className="w-2 h-2 rounded-full bg-[#1677E8]"
                                        aria-hidden="true"
                                    />
                                    <span>Site Monitoring Overview</span>
                                    <span className="text-[#718196] font-normal">· Ilustrasi</span>
                                </div>
                            </div>

                            {/* Strip Indikator Data Industrial (Menempel rapi di bawah pada mobile, overlay halus di desktop/tablet) */}
                            <div className="sm:absolute sm:inset-x-4 sm:bottom-4 sm:rounded-lg bg-[#071321]/95 border-t sm:border border-white/12 divide-x divide-white/10 grid grid-cols-3">
                                {HERO_METRICS_ILLUSTRATION.map((metric) => (
                                    <div
                                        key={metric.id}
                                        className="hero-indicator px-3 py-2.5 sm:px-3.5 sm:py-3 min-w-0"
                                    >
                                        <div className="flex items-center justify-between gap-1.5">
                                            <span className="text-[10px] sm:text-[11px] font-medium text-[#AAB8C8] truncate">
                                                {metric.label}
                                            </span>
                                            {metric.accent === 'amber' ? (
                                                <span
                                                    className="w-1.5 h-1.5 rounded-full bg-[#F0AD3D] shrink-0"
                                                    aria-hidden="true"
                                                />
                                            ) : (
                                                <span
                                                    className="w-1.5 h-1.5 rounded-full bg-[#1677E8] shrink-0"
                                                    aria-hidden="true"
                                                />
                                            )}
                                        </div>

                                        <div className="simpro-tabular mt-1 flex items-baseline gap-1">
                                            <span className="text-sm sm:text-lg font-bold text-[#F5F7FA] leading-none">
                                                {metric.value}
                                            </span>
                                            {metric.unit && (
                                                <span className="text-[10px] sm:text-[11px] font-medium text-[#718196]">
                                                    {metric.unit}
                                                </span>
                                            )}
                                        </div>

                                        {metric.barPercent ? (
                                            <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full bg-[#1677E8]"
                                                    style={{ width: `${metric.barPercent}%` }}
                                                />
                                            </div>
                                        ) : (
                                            <div className="mt-1 text-[10px] text-[#718196] truncate">
                                                {metric.detail}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
