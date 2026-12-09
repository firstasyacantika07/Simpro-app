import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import Navbar from '../components/landing/Navbar';
import HeroSection from '../components/landing/HeroSection';
import FeatureStrip from '../components/landing/FeatureStrip';
import AboutSection from '../components/landing/AboutSection';
import FeaturesSection from '../components/landing/FeaturesSection';
import RolesSection from '../components/landing/RolesSection';
import WorkflowSection from '../components/landing/WorkflowSection';
import CTASection from '../components/landing/CTASection';
import Footer from '../components/landing/Footer';
import { API_BASE } from '../api/axiosClient';
import { NAV_ITEMS, parseSupportContent } from '../data/landingContent';

gsap.registerPlugin(ScrollTrigger, useGSAP);

export default function LandingPage() {
    const pageRef = useRef(null);
    const [activeSection, setActiveSection] = useState('beranda');
    const [siteContents, setSiteContents] = useState({});

    // Set judul dokumen sesuai SEO SIMPRO
    useEffect(() => {
        document.title = 'SIMPRO | Sistem Informasi Monitoring Proyek';
    }, []);

    // Sinkronisasi konten publik non-sensitif dari Kelola Konten Web (Super Admin)
    useEffect(() => {
        let active = true;

        async function loadPublicContents() {
            try {
                const res = await axios.get(`${API_BASE}/api/public/site-contents`, {
                    timeout: 6000,
                });
                if (!active) return;
                const byKey = res?.data?.byKey;
                if (byKey && typeof byKey === 'object') {
                    setSiteContents(byKey);
                }
            } catch {
                // Gunakan konfigurasi konten default jika endpoint belum merespons
            }
        }

        loadPublicContents();
        return () => {
            active = false;
        };
    }, []);

    // Pantau section aktif untuk indikator navigasi
    useEffect(() => {
        if (typeof IntersectionObserver === 'undefined') return undefined;

        const targets = NAV_ITEMS.map((item) => document.getElementById(item.id)).filter(Boolean);
        if (targets.length === 0) return undefined;

        const observer = new IntersectionObserver(
            (entries) => {
                const visible = entries
                    .filter((entry) => entry.isIntersecting)
                    .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
                if (visible.length > 0) {
                    setActiveSection(visible[0].target.id);
                }
            },
            {
                rootMargin: '-25% 0px -55% 0px',
                threshold: [0.1, 0.25, 0.5],
            }
        );

        targets.forEach((el) => observer.observe(el));
        return () => observer.disconnect();
    }, []);

    // Animasi GSAP + ScrollTrigger terkelola oleh useGSAP (aman untuk StrictMode & reduced-motion)
    useGSAP(
        () => {
            const mm = gsap.matchMedia();

            mm.add('(prefers-reduced-motion: no-preference)', () => {
                // A. Hero Entrance Timeline (deterministic fromTo agar aman di React StrictMode)
                const heroTl = gsap.timeline({
                    defaults: { ease: 'power3.out' },
                });

                heroTl
                    .fromTo(
                        '.hero-eyebrow',
                        { opacity: 0, y: 12 },
                        { opacity: 1, y: 0, duration: 0.45, clearProps: 'transform,opacity' }
                    )
                    .fromTo(
                        '.hero-line',
                        { opacity: 0, y: 18 },
                        {
                            opacity: 1,
                            y: 0,
                            duration: 0.6,
                            stagger: 0.1,
                            clearProps: 'transform,opacity',
                        },
                        '-=0.25'
                    )
                    .fromTo(
                        '.hero-desc',
                        { opacity: 0, y: 12 },
                        { opacity: 1, y: 0, duration: 0.45, clearProps: 'transform,opacity' },
                        '-=0.3'
                    )
                    .fromTo(
                        '.hero-cta',
                        { opacity: 0, y: 12 },
                        { opacity: 1, y: 0, duration: 0.45, clearProps: 'transform,opacity' },
                        '-=0.28'
                    )
                    .fromTo(
                        '.hero-points',
                        { opacity: 0, y: 10 },
                        { opacity: 1, y: 0, duration: 0.4, clearProps: 'transform,opacity' },
                        '-=0.25'
                    )
                    .fromTo(
                        '.hero-visual',
                        { opacity: 0, scale: 0.985 },
                        {
                            opacity: 1,
                            scale: 1,
                            duration: 0.7,
                            clearProps: 'transform,opacity',
                        },
                        0.15
                    )
                    .fromTo(
                        '.hero-indicator',
                        { opacity: 0, y: 10 },
                        {
                            opacity: 1,
                            y: 0,
                            duration: 0.4,
                            stagger: 0.08,
                            clearProps: 'transform,opacity',
                        },
                        0.45
                    );

                // B. Scroll Reveal per Section (konsisten & ringan)
                const revealSections = gsap.utils.toArray('.reveal-section');
                revealSections.forEach((section) => {
                    const items = section.querySelectorAll('.reveal-item');
                    if (items.length === 0) return;

                    gsap.fromTo(
                        items,
                        { opacity: 0, y: 18 },
                        {
                            opacity: 1,
                            y: 0,
                            duration: 0.55,
                            stagger: 0.07,
                            ease: 'power2.out',
                            clearProps: 'transform,opacity',
                            scrollTrigger: {
                                trigger: section,
                                start: 'top 86%',
                                once: true,
                            },
                        }
                    );
                });

                // E. Workflow Timeline Animation
                const workflowSection = pageRef.current?.querySelector('.workflow-section');
                if (workflowSection) {
                    const workflowTl = gsap.timeline({
                        scrollTrigger: {
                            trigger: workflowSection,
                            start: 'top 84%',
                            once: true,
                        },
                    });

                    workflowTl
                        .fromTo(
                            '.workflow-header',
                            { opacity: 0, y: 16 },
                            {
                                opacity: 1,
                                y: 0,
                                duration: 0.5,
                                ease: 'power2.out',
                                clearProps: 'transform,opacity',
                            }
                        )
                        .fromTo(
                            '.workflow-line',
                            { scaleX: 0 },
                            {
                                scaleX: 1,
                                duration: 0.75,
                                ease: 'power2.inOut',
                                clearProps: 'transform',
                            },
                            '-=0.25'
                        )
                        .fromTo(
                            '.workflow-step',
                            { opacity: 0, y: 16 },
                            {
                                opacity: 1,
                                y: 0,
                                duration: 0.45,
                                stagger: 0.09,
                                ease: 'power2.out',
                                clearProps: 'transform,opacity',
                            },
                            '-=0.6'
                        );
                }
            });

            // C. Hero Image Parallax Ringan (Desktop Only)
            mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
                gsap.to('.hero-parallax-img', {
                    yPercent: 6,
                    ease: 'none',
                    scrollTrigger: {
                        trigger: '#beranda',
                        start: 'top top',
                        end: 'bottom top',
                        scrub: 0.6,
                    },
                });
            });

            return () => {
                mm.revert();
            };
        },
        { scope: pageRef }
    );

    const contactInfo = useMemo(
        () => parseSupportContent(siteContents.support),
        [siteContents.support]
    );

    const handleNavigate = useCallback((sectionId) => {
        const target = document.getElementById(sectionId);
        if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            setActiveSection(sectionId);
        }
    }, []);

    const handleExploreFeatures = useCallback(() => {
        handleNavigate('fitur');
    }, [handleNavigate]);

    return (
        <div
            ref={pageRef}
            className="simpro-landing min-h-screen bg-[#071321] text-[#F5F7FA] selection:bg-[#1677E8]/30 selection:text-white overflow-x-clip"
        >
            {/* Skip Link untuk Aksesibilitas Keyboard */}
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#1677E8] focus:text-white focus:text-sm focus:font-semibold"
            >
                Langsung ke konten utama
            </a>

            {/* Main Navigation Bar */}
            <Navbar activeSection={activeSection} onNavigate={handleNavigate} />

            <main id="main-content">
                {/* C. Hero Section */}
                <HeroSection onExploreFeatures={handleExploreFeatures} />

                {/* D. Trust / Feature Strip */}
                <FeatureStrip />

                {/* E. About SIMPRO */}
                <AboutSection
                    announcement={siteContents.announcement}
                    onExplore={handleExploreFeatures}
                />

                {/* F. Core Features (Editorial Asymmetric Layout) */}
                <FeaturesSection />

                {/* G. Role Section */}
                <RolesSection />

                {/* H. Workflow SIMPRO */}
                <WorkflowSection />

                {/* I. Call to Action */}
                <CTASection />
            </main>

            {/* J. Corporate Footer */}
            <Footer contactInfo={contactInfo} onNavigate={handleNavigate} />
        </div>
    );
}
