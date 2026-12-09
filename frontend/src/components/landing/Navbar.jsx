import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { LogIn, Menu, X } from 'lucide-react';
import SimproLogo from './SimproLogo';
import { NAV_ITEMS } from '../../data/landingContent';

export default function Navbar({ activeSection, onNavigate }) {
    const [scrolled, setScrolled] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 18);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    useEffect(() => {
        if (!mobileOpen) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setMobileOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [mobileOpen]);

    const handleSelect = (sectionId) => {
        setMobileOpen(false);
        onNavigate(sectionId);
    };

    return (
        <nav
            aria-label="Navigasi Utama SIMPRO"
            className={`landing-nav sticky top-0 z-50 border-b transition-[background-color,border-color,box-shadow] duration-200 ${
                scrolled
                    ? 'bg-[#071321]/95 backdrop-blur-md border-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.35)]'
                    : 'bg-[#071321] border-white/10'
            }`}
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
                <a
                    href="#beranda"
                    onClick={(e) => {
                        e.preventDefault();
                        handleSelect('beranda');
                    }}
                    className="min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677E8]"
                >
                    <SimproLogo />
                </a>

                {/* Desktop Navigation */}
                <div className="hidden lg:flex items-center gap-1">
                    {NAV_ITEMS.map((item) => {
                        const isActive = activeSection === item.id;
                        return (
                            <a
                                key={item.id}
                                href={`#${item.id}`}
                                onClick={(e) => {
                                    e.preventDefault();
                                    handleSelect(item.id);
                                }}
                                aria-current={isActive ? 'page' : undefined}
                                className={`relative px-3.5 py-2 text-sm font-medium rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677E8] ${
                                    isActive
                                        ? 'text-[#F5F7FA]'
                                        : 'text-[#AAB8C8] hover:text-[#F5F7FA]'
                                }`}
                            >
                                {item.label}
                                <span
                                    aria-hidden="true"
                                    className={`absolute left-3.5 right-3.5 bottom-0.5 h-[2px] rounded-full bg-[#1677E8] transition-transform duration-200 origin-left ${
                                        isActive ? 'scale-x-100' : 'scale-x-0'
                                    }`}
                                />
                            </a>
                        );
                    })}

                    <Link
                        to="/login"
                        className="ml-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1677E8] hover:bg-[#2D8CFA] text-[#F5F7FA] text-sm font-semibold transition-colors duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D8CFA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#071321]"
                    >
                        <LogIn className="w-4 h-4" aria-hidden="true" />
                        <span>Login Aplikasi</span>
                    </Link>
                </div>

                {/* Mobile Actions */}
                <div className="flex lg:hidden items-center gap-2">
                    <Link
                        to="/login"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1677E8] hover:bg-[#2D8CFA] text-[#F5F7FA] text-xs font-semibold transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D8CFA]"
                    >
                        <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Login</span>
                    </Link>
                    <button
                        type="button"
                        onClick={() => setMobileOpen((prev) => !prev)}
                        aria-expanded={mobileOpen}
                        aria-controls="mobile-nav-menu"
                        aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
                        className="p-2 rounded-lg bg-[#102338] border border-white/10 text-[#F5F7FA] hover:border-white/25 transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677E8]"
                    >
                        {mobileOpen ? (
                            <X className="w-5 h-5" aria-hidden="true" />
                        ) : (
                            <Menu className="w-5 h-5" aria-hidden="true" />
                        )}
                    </button>
                </div>
            </div>

            {/* Mobile Drawer */}
            <div
                id="mobile-nav-menu"
                className={`lg:hidden overflow-hidden transition-[max-height,opacity] duration-200 border-t border-white/10 bg-[#0B1A2A] ${
                    mobileOpen ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0 border-t-0 pointer-events-none'
                }`}
            >
                <div className="px-4 py-3 space-y-1">
                    {NAV_ITEMS.map((item) => {
                        const isActive = activeSection === item.id;
                        return (
                            <a
                                key={item.id}
                                href={`#${item.id}`}
                                tabIndex={mobileOpen ? 0 : -1}
                                onClick={(e) => {
                                    e.preventDefault();
                                    handleSelect(item.id);
                                }}
                                className={`block px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                                    isActive
                                        ? 'bg-[#102338] text-[#F5F7FA] border-l-2 border-[#1677E8]'
                                        : 'text-[#AAB8C8] hover:text-[#F5F7FA] hover:bg-white/5'
                                }`}
                            >
                                {item.label}
                            </a>
                        );
                    })}
                    <div className="pt-2 border-t border-white/10">
                        <Link
                            to="/login"
                            tabIndex={mobileOpen ? 0 : -1}
                            onClick={() => setMobileOpen(false)}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1677E8] hover:bg-[#2D8CFA] text-[#F5F7FA] text-sm font-semibold transition-colors"
                        >
                            <LogIn className="w-4 h-4" aria-hidden="true" />
                            <span>Login Aplikasi</span>
                        </Link>
                    </div>
                </div>
            </div>
        </nav>
    );
}
