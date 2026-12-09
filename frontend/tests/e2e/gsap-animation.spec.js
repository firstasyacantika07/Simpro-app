import { test, expect } from '@playwright/test';

test.describe('GSAP Hero & ScrollTrigger Animations', () => {
    // Dijalankan pada desktop (parallax aktif + timeline horizontal) & mobile (parallax nonaktif + timeline vertikal).
    test('hero entrance dan seluruh scroll reveal selesai dengan opacity 1 tanpa error', async ({
        page,
    }) => {
        const consoleErrors = [];
        const pageErrors = [];
        page.on('console', (msg) => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('pageerror', (err) => pageErrors.push(err.message));

        await page.goto('/', { waitUntil: 'networkidle' });

        // Condition-based waiting hingga seluruh elemen hero mencapai opacity 1
        await expect
            .poll(
                () =>
                    page.evaluate(() => {
                        const selectors = [
                            '.hero-eyebrow',
                            '.hero-line',
                            '.hero-desc',
                            '.hero-cta',
                            '.hero-points',
                            '.hero-visual',
                            '.hero-indicator',
                        ];
                        return selectors.every((sel) => {
                            const els = Array.from(document.querySelectorAll(sel));
                            return (
                                els.length > 0 &&
                                els.every((el) => Number(getComputedStyle(el).opacity) >= 0.99)
                            );
                        });
                    }),
                { timeout: 5000, message: 'Hero GSAP entrance tidak selesai mencapai opacity 1' }
            )
            .toBe(true);

        // Scroll bertahap melewati seluruh section untuk memicu ScrollTrigger
        for (const id of ['tentang', 'fitur', 'solusi', 'alur-kerja', 'kontak']) {
            const section = page.locator(`#${id}`);
            await section.scrollIntoViewIfNeeded();

            await expect
                .poll(
                    () =>
                        section.evaluate((el) => {
                            const targets = Array.from(
                                el.querySelectorAll('.reveal-item, .workflow-header, .workflow-step')
                            );
                            return targets.every(
                                (item) => Number(getComputedStyle(item).opacity) >= 0.99
                            );
                        }),
                    {
                        timeout: 4000,
                        message: `Elemen GSAP pada section #${id} masih tertinggal opacity < 1`,
                    }
                )
                .toBe(true);
        }

        // Pastikan animasi tidak memicu horizontal overflow
        const hasOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth > document.documentElement.clientWidth
        );
        expect(hasOverflow).toBe(false);

        // Uji cleanup lifecycle ScrollTrigger saat pindah ke /login dan kembali ke /
        await page.goto('/login', { waitUntil: 'networkidle' });
        await expect(page.getByRole('heading', { name: /Masuk ke SIMPRO/i })).toBeVisible();

        await page.goto('/', { waitUntil: 'networkidle' });
        await expect(
            page.getByRole('heading', {
                level: 1,
                name: /Monitoring Proyek Konstruksi dalam Satu Sistem Terintegrasi/i,
            })
        ).toHaveCSS('opacity', '1');

        expect(consoleErrors).toEqual([]);
        expect(pageErrors).toEqual([]);
    });
});

test.describe('Reduced Motion Accessibility', () => {
    test.use({ reducedMotion: 'reduce' });

    test('seluruh konten langsung tampil tanpa elemen tersembunyi saat prefers-reduced-motion: reduce @desktop-only', async ({
        page,
    }) => {
        await page.goto('/', { waitUntil: 'networkidle' });

        const hiddenCount = await page.evaluate(() => {
            const els = Array.from(
                document.querySelectorAll(
                    '.hero-eyebrow, .hero-line, .hero-desc, .hero-cta, .hero-visual, .reveal-item, .workflow-step'
                )
            );
            return els.filter((el) => Number(getComputedStyle(el).opacity) < 0.99).length;
        });
        expect(hiddenCount).toBe(0);

        await page.getByRole('link', { name: /Mulai Sekarang/i }).click();
        await expect(page).toHaveURL(/\/login$/);
    });
});
