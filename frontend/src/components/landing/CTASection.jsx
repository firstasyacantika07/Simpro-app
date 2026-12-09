import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function CTASection() {
    return (
        <section className="reveal-section bg-[#071321] py-16 sm:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="reveal-item rounded-[12px] bg-[#102338] border border-white/10 px-6 py-10 sm:px-12 sm:py-14 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                    <div className="max-w-2xl">
                        <h2
                            className="simpro-heading font-extrabold tracking-[-0.02em] leading-[1.15] text-[#F5F7FA]"
                            style={{ fontSize: 'clamp(1.55rem, 2.6vw, 2.25rem)' }}
                        >
                            Mulai Kelola Proyek dengan Lebih Terstruktur.
                        </h2>
                        <p className="text-sm sm:text-base text-[#AAB8C8] mt-2.5 leading-relaxed">
                            Satukan monitoring progres, pengelolaan material, dan pelaporan proyek
                            dalam satu sistem.
                        </p>
                    </div>

                    <div className="shrink-0">
                        <Link
                            to="/login"
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#1677E8] hover:bg-[#2D8CFA] text-[#F5F7FA] text-sm font-semibold transition-colors duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D8CFA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#102338]"
                        >
                            <span>Masuk ke SIMPRO</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    );
}
