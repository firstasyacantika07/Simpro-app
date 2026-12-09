import {
    Boxes,
    Building2,
    Camera,
    FileSpreadsheet,
    TrendingUp,
    UserPlus,
} from 'lucide-react';
import { CORE_FEATURES } from '../../data/landingContent';

const FEATURE_ICONS = {
    Boxes,
    Building2,
    Camera,
    FileSpreadsheet,
    TrendingUp,
    UserPlus,
};

export default function FeaturesSection() {
    const { featured, secondary, grid } = CORE_FEATURES;
    const FeaturedIcon = FEATURE_ICONS[featured.icon] || TrendingUp;

    return (
        <section
            id="fitur"
            className="reveal-section bg-[#0B1A2A] border-y border-white/10 py-16 sm:py-20 lg:py-24 scroll-mt-20"
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Editorial Section Header */}
                <div className="max-w-2xl mb-12 reveal-item">
                    <p className="text-xs font-bold tracking-[0.14em] text-[#2D8CFA] uppercase">
                        CORE FEATURES
                    </p>
                    <h2
                        className="simpro-heading font-extrabold tracking-[-0.02em] leading-[1.15] text-[#F5F7FA] mt-2"
                        style={{ fontSize: 'clamp(1.65rem, 2.8vw, 2.45rem)' }}
                    >
                        Semua Informasi Proyek, Terhubung dalam Satu Platform.
                    </h2>
                </div>

                {/* Baris 1: Editorial Asymmetric Grid (1 Featured Spotlight + 2 Stacked Blocks) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5">
                    {/* Featured Spotlight */}
                    <article className="reveal-item lg:col-span-7 rounded-[10px] bg-[#102338] border border-white/10 hover:border-[#1677E8]/50 p-6 sm:p-8 flex flex-col justify-between transition-[border-color] duration-200">
                        <div>
                            <div className="flex items-center justify-between gap-4 mb-5">
                                <span className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#2D8CFA]">
                                    {featured.eyebrow}
                                </span>
                                <div className="w-10 h-10 rounded-lg bg-[#071321] border border-white/10 flex items-center justify-center text-[#1677E8]">
                                    <FeaturedIcon className="w-5 h-5" aria-hidden="true" />
                                </div>
                            </div>

                            <h3 className="text-xl sm:text-2xl font-bold text-[#F5F7FA] tracking-tight">
                                {featured.title}
                            </h3>
                            <p className="text-sm sm:text-base text-[#AAB8C8] mt-3 leading-relaxed max-w-[54ch]">
                                {featured.desc}
                            </p>
                        </div>

                        {/* Architectural Data Strip inside Featured Module */}
                        <div className="mt-7 pt-5 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {featured.highlights.map((hl) => (
                                <div
                                    key={hl.label}
                                    className="rounded-lg bg-[#071321] border border-white/10 px-3.5 py-2.5"
                                >
                                    <div className="text-[11px] text-[#718196]">{hl.label}</div>
                                    <div className="text-sm font-bold text-[#F5F7FA] mt-0.5">
                                        {hl.value}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </article>

                    {/* 2 Stacked Secondary Features */}
                    <div className="lg:col-span-5 flex flex-col gap-5">
                        {secondary.map((item) => {
                            const Icon = FEATURE_ICONS[item.icon] || Building2;
                            const isAmber = item.accent === 'amber';
                            return (
                                <article
                                    key={item.id}
                                    className="reveal-item group flex-1 rounded-[10px] bg-[#102338] border border-white/10 hover:border-[#1677E8]/50 p-6 transition-[border-color] duration-200"
                                >
                                    <div className="flex items-start gap-4">
                                        <div
                                            className={`w-10 h-10 rounded-lg bg-[#071321] border border-white/10 flex items-center justify-center shrink-0 transition-colors duration-150 ${
                                                isAmber
                                                    ? 'text-[#F0AD3D]'
                                                    : 'text-[#1677E8] group-hover:text-[#2D8CFA]'
                                            }`}
                                        >
                                            <Icon className="w-5 h-5" aria-hidden="true" />
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-base sm:text-lg font-bold text-[#F5F7FA]">
                                                {item.title}
                                            </h3>
                                            <p className="text-sm text-[#AAB8C8] mt-1.5 leading-relaxed">
                                                {item.desc}
                                            </p>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </div>

                {/* Baris 2: 3 Compact Architectural Cells */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {grid.map((item) => {
                        const Icon = FEATURE_ICONS[item.icon] || FileSpreadsheet;
                        return (
                            <article
                                key={item.id}
                                className="reveal-item group rounded-[10px] bg-[#102338] border border-white/10 hover:border-[#1677E8]/50 p-6 transition-[border-color] duration-200"
                            >
                                <div className="w-10 h-10 rounded-lg bg-[#071321] border border-white/10 flex items-center justify-center text-[#1677E8] group-hover:text-[#2D8CFA] mb-4 transition-colors duration-150">
                                    <Icon className="w-5 h-5" aria-hidden="true" />
                                </div>
                                <h3 className="text-base font-bold text-[#F5F7FA]">{item.title}</h3>
                                <p className="text-sm text-[#AAB8C8] mt-1.5 leading-relaxed">
                                    {item.desc}
                                </p>
                            </article>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
