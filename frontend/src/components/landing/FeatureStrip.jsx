import { Activity, BarChart3, FileText, Package, Users } from 'lucide-react';
import { FEATURE_STRIP_ITEMS } from '../../data/landingContent';

const STRIP_ICONS = {
    BarChart3,
    Activity,
    Users,
    Package,
    FileText,
};

export default function FeatureStrip() {
    return (
        <section
            aria-label="Ringkasan Kapabilitas SIMPRO"
            className="bg-[#0B1A2A] border-y border-white/10"
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex lg:grid lg:grid-cols-5 overflow-x-auto lg:overflow-visible divide-x divide-white/10 -mx-4 px-4 sm:mx-0 sm:px-0">
                    {FEATURE_STRIP_ITEMS.map((item) => {
                        const Icon = STRIP_ICONS[item.icon] || Activity;
                        const isAmber = item.accent === 'amber';
                        return (
                            <div
                                key={item.id}
                                className="group shrink-0 w-[220px] sm:w-[240px] lg:w-auto py-5 px-4 first:pl-0 last:pr-0 lg:px-5 lg:first:pl-0 lg:last:pr-0 flex items-start gap-3 transition-colors duration-150"
                            >
                                <Icon
                                    aria-hidden="true"
                                    className={`w-5 h-5 shrink-0 mt-0.5 transition-colors duration-150 ${
                                        isAmber
                                            ? 'text-[#F0AD3D]'
                                            : 'text-[#1677E8] group-hover:text-[#2D8CFA]'
                                    }`}
                                />
                                <div className="min-w-0">
                                    <h2 className="text-sm font-semibold text-[#F5F7FA] group-hover:text-white transition-colors">
                                        {item.title}
                                    </h2>
                                    <p className="text-xs text-[#718196] group-hover:text-[#AAB8C8] mt-0.5 leading-snug transition-colors">
                                        {item.desc}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
