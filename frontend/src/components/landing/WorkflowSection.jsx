import { WORKFLOW_STEPS } from '../../data/landingContent';

export default function WorkflowSection() {
    return (
        <section
            id="alur-kerja"
            className="workflow-section bg-[#0B1A2A] border-y border-white/10 py-16 sm:py-20 lg:py-24 scroll-mt-20"
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="max-w-2xl mb-12 workflow-header">
                    <p className="text-xs font-bold tracking-[0.14em] text-[#2D8CFA] uppercase">
                        SYSTEM WORKFLOW
                    </p>
                    <h2
                        className="simpro-heading font-extrabold tracking-[-0.02em] leading-[1.15] text-[#F5F7FA] mt-2"
                        style={{ fontSize: 'clamp(1.65rem, 2.8vw, 2.45rem)' }}
                    >
                        Alur Kerja Terstruktur dari Perencanaan hingga Pelaporan.
                    </h2>
                </div>

                {/* Desktop Horizontal Timeline & Mobile Vertical Timeline */}
                <div className="relative">
                    {/* Horizontal Connecting Line (Desktop) */}
                    <div
                        aria-hidden="true"
                        className="hidden lg:block absolute top-5 left-4 right-4 h-[1px] bg-white/10"
                    >
                        <div className="workflow-line h-full w-full bg-[#1677E8] origin-left" />
                    </div>

                    {/* Vertical Connecting Rail (Mobile/Tablet) */}
                    <div
                        aria-hidden="true"
                        className="lg:hidden absolute top-2 bottom-2 left-[19px] w-[1px] bg-white/12"
                    />

                    <ol className="grid grid-cols-1 lg:grid-cols-5 gap-6 lg:gap-5">
                        {WORKFLOW_STEPS.map((item) => (
                            <li
                                key={item.step}
                                className="workflow-step relative pl-12 lg:pl-0 flex flex-col"
                            >
                                {/* Step Node */}
                                <div className="simpro-tabular absolute left-0 top-0 lg:static w-10 h-10 rounded-lg bg-[#102338] border border-[#1677E8]/45 flex items-center justify-center text-xs font-extrabold text-[#2D8CFA] z-10">
                                    {item.step}
                                </div>

                                <div className="lg:mt-5">
                                    <div className="text-[11px] font-semibold text-[#718196] uppercase tracking-wider">
                                        {item.role}
                                    </div>
                                    <h3 className="text-sm sm:text-base font-bold text-[#F5F7FA] mt-1 leading-snug">
                                        {item.title}
                                    </h3>
                                    <p className="text-xs sm:text-sm text-[#AAB8C8] mt-1.5 leading-relaxed">
                                        {item.desc}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </section>
    );
}
