import { Link } from 'react-router-dom';
import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import SimproLogo from './SimproLogo';
import { FEATURE_STRIP_ITEMS, NAV_ITEMS } from '../../data/landingContent';

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer({ contactInfo, onNavigate }) {
    return (
        <footer
            id="kontak"
            className="bg-[#050D17] border-t border-white/10 pt-12 pb-8 scroll-mt-20"
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 pb-10 border-b border-white/10">
                    {/* Brand */}
                    <div className="lg:col-span-4 space-y-3.5">
                        <SimproLogo />
                        <p className="text-xs sm:text-sm text-[#AAB8C8] leading-relaxed max-w-sm">
                            Sistem Informasi Monitoring Proyek untuk pengendalian progres harian,
                            Material On Site (MOS), dokumentasi lapangan, dan laporan terintegrasi.
                        </p>
                    </div>

                    {/* Navigasi */}
                    <div className="lg:col-span-2 space-y-3">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#F5F7FA]">
                            Navigasi
                        </h3>
                        <ul className="space-y-2 text-xs sm:text-sm text-[#AAB8C8]">
                            {NAV_ITEMS.map((item) => (
                                <li key={item.id}>
                                    <a
                                        href={`#${item.id}`}
                                        onClick={(e) => {
                                            e.preventDefault();
                                            onNavigate(item.id);
                                        }}
                                        className="hover:text-[#F5F7FA] transition-colors"
                                    >
                                        {item.label}
                                    </a>
                                </li>
                            ))}
                            <li>
                                <Link
                                    to="/login"
                                    className="text-[#2D8CFA] hover:text-[#F5F7FA] transition-colors"
                                >
                                    Login Aplikasi
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* Fitur */}
                    <div className="lg:col-span-3 space-y-3">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#F5F7FA]">
                            Fitur
                        </h3>
                        <ul className="space-y-2 text-xs sm:text-sm text-[#AAB8C8]">
                            {FEATURE_STRIP_ITEMS.map((item) => (
                                <li key={item.id}>
                                    <a
                                        href="#fitur"
                                        onClick={(e) => {
                                            e.preventDefault();
                                            onNavigate('fitur');
                                        }}
                                        className="hover:text-[#F5F7FA] transition-colors"
                                    >
                                        {item.title}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Kontak */}
                    <div className="lg:col-span-3 space-y-3">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#F5F7FA]">
                            {contactInfo.title}
                        </h3>
                        <ul className="space-y-2.5 text-xs sm:text-sm text-[#AAB8C8]">
                            <li className="flex items-start gap-2">
                                <Mail
                                    className="w-4 h-4 text-[#1677E8] shrink-0 mt-0.5"
                                    aria-hidden="true"
                                />
                                <a
                                    href={`mailto:${contactInfo.email}`}
                                    className="hover:text-[#F5F7FA] transition-colors break-all"
                                >
                                    {contactInfo.email}
                                </a>
                            </li>
                            <li className="flex items-start gap-2">
                                <Phone
                                    className="w-4 h-4 text-[#1677E8] shrink-0 mt-0.5"
                                    aria-hidden="true"
                                />
                                <span>{contactInfo.phone}</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <Clock
                                    className="w-4 h-4 text-[#1677E8] shrink-0 mt-0.5"
                                    aria-hidden="true"
                                />
                                <span>{contactInfo.hours}</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <MapPin
                                    className="w-4 h-4 text-[#1677E8] shrink-0 mt-0.5"
                                    aria-hidden="true"
                                />
                                <span className="text-xs text-[#718196]">
                                    {contactInfo.address}
                                </span>
                            </li>
                        </ul>
                    </div>
                </div>

                <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#718196]">
                    <span>
                        © {CURRENT_YEAR} <span translate="no">SIMPRO</span> — Sistem Informasi
                        Monitoring Proyek.
                    </span>
                    <div className="flex items-center gap-4">
                        {contactInfo.socials.map((soc) => (
                            <a
                                key={soc.name}
                                href={soc.href}
                                onClick={(e) => {
                                    e.preventDefault();
                                    onNavigate('kontak');
                                }}
                                className="hover:text-[#F5F7FA] transition-colors"
                            >
                                {soc.name}
                            </a>
                        ))}
                    </div>
                </div>
            </div>
        </footer>
    );
}
