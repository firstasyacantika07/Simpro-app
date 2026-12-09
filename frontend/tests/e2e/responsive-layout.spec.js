import { test, expect } from '@playwright/test';

const DESKTOP_VIEWPORTS = [
    { label: 'Desktop 1920x1080', width: 1920, height: 1080 },
    { label: 'Laptop 1366x768', width: 1366, height: 768 },
    { label: 'Tablet 768x1024', width: 768, height: 1024 },
];

const MOBILE_VIEWPORTS = [
    { label: 'Mobile 430x932', width: 430, height: 932 },
    { label: 'Mobile 390x844', width: 390, height: 844 },
    { label: 'Mobile 375x812', width: 375, height: 812 },
];

async function assertResponsiveViewport(page, vp) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/', { waitUntil: 'networkidle' });

    // Tunggu heading hero terlihat penuh sebelum membaca bounding box
    const h1 = page.getByRole('heading', { level: 1 });
    await expect(h1).toHaveCSS('opacity', '1');

    // Scroll ke footer dan kembali ke atas agar seluruh section terukur
    await page.locator('#kontak').scrollIntoViewIfNeeded();
    await expect(page.locator('#kontak')).toBeInViewport();
    await page.evaluate(() => window.scrollTo(0, 0));

    const overflowInfo = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));

    expect(
        overflowInfo.hasOverflow,
        `Horizontal overflow pada ${vp.label}: scrollWidth=${overflowInfo.scrollWidth}, clientWidth=${overflowInfo.clientWidth}`
    ).toBe(false);

    const navBox = await page
        .getByRole('navigation', { name: 'Navigasi Utama SIMPRO' })
        .boundingBox();
    const h1Box = await h1.boundingBox();
    expect(navBox).not.toBeNull();
    expect(h1Box).not.toBeNull();
    expect(h1Box.y).toBeGreaterThanOrEqual(navBox.y + navBox.height - 2);

    const ctaBox = await page.getByRole('link', { name: /Mulai Sekarang/i }).boundingBox();
    expect(ctaBox).not.toBeNull();
    expect(ctaBox.x).toBeGreaterThanOrEqual(0);
    expect(ctaBox.x + ctaBox.width).toBeLessThanOrEqual(vp.width + 1);
}

test.describe('Responsive Layout, Horizontal Overflow & Accessibility', () => {
    for (const vp of DESKTOP_VIEWPORTS) {
        test(`tidak ada horizontal overflow & layout rapi pada ${vp.label} @desktop-only`, async ({
            page,
        }) => {
            await assertResponsiveViewport(page, vp);
        });
    }

    for (const vp of MOBILE_VIEWPORTS) {
        test(`tidak ada horizontal overflow & layout rapi pada ${vp.label} @mobile-only`, async ({
            page,
        }) => {
            await assertResponsiveViewport(page, vp);
        });
    }

    // Dijalankan pada desktop & mobile untuk memastikan accessibility konsisten di kedua mode.
    test('pemeriksaan accessibility dasar: skip link, accessible button names, dan keyboard Tab', async ({
        page,
    }) => {
        await page.goto('/', { waitUntil: 'networkidle' });

        const skipLink = page.getByRole('link', { name: 'Langsung ke konten utama' });
        await expect(skipLink).toHaveAttribute('href', '#main-content');

        const unnamedButtons = await page.evaluate(() =>
            Array.from(document.querySelectorAll('button'))
                .filter((btn) => {
                    const rect = btn.getBoundingClientRect();
                    return rect.width > 0 && rect.height > 0;
                })
                .filter((btn) => {
                    const label =
                        btn.getAttribute('aria-label') ||
                        btn.getAttribute('title') ||
                        btn.textContent?.trim();
                    return !label;
                }).length
        );
        expect(unnamedButtons).toBe(0);

        await page.keyboard.press('Tab');
        const activeTag = await page.evaluate(() => document.activeElement?.tagName);
        expect(['A', 'BUTTON']).toContain(activeTag);
    });
});
