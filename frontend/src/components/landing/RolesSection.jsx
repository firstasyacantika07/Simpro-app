import {
    Briefcase,
    ClipboardList,
    Crown,
    HardHat,
    Truck,
    Users,
} from 'lucide-react';
import { ROLE_ITEMS } from '../../data/landingContent';

const ROLE_ICONS = {
    Crown,
    Briefcase,
    ClipboardList,
    HardHat,
    Truck,
    Users,
};

export default function RolesSection() {
    return (
        <section
            id="solusi"
            className="reveal-section bg-[#071321] py-16 sm:py-20 lg:py-24 scroll-mt-20"
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="max-w-2xl mb-12 reveal-item">
                    <p className="text-xs font-bold tracking-[0.14em] text-[#2D8CFA] uppercase">
                        ROLE-BASED WORKSPACE
                    </p>
                    <h2
                        className="simpro-heading font-extrabold tracking-[-0.02em] leading-[1.15] text-[#F5F7FA] mt-2"
                        style={{ fontSize: 'clamp(1.65rem, 2.8vw, 2.45rem)' }}
                    >
                        Dirancang untuk Setiap Peran dalam Proyek Konstruksi.
                    </h2>
                    <p className="text-sm sm:text-base text-[#AAB8C8] mt-3 leading-relaxed">
                        Setiap anggota tim mendapatkan tampilan dan wewenang yang tepat sesuai
                        struktur peran serta matriks permission di SIMPRO.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                    {ROLE_ITEMS.map((role) => {
                        const Icon = ROLE_ICONS[role.icon] || Users;
                        const isAmber = role.tone === 'amber';
                        return (
                            <article
                                key={role.key}
                                className="reveal-item group rounded-[10px] bg-[#102338] border border-white/10 hover:border-[#1677E8]/50 p-5 sm:p-6 transition-[border-color,background-color] duration-200"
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
                                        <h3 className="text-base font-bold text-[#F5F7FA]">
                                            {role.name}
                                        </h3>
                                        <p className="text-sm text-[#AAB8C8] mt-1 leading-relaxed">
                                            {role.desc}
                                        </p>
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
