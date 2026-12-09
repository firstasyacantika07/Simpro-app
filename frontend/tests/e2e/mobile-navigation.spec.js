import { test, expect } from '@playwright/test';

const MOBILE_VIEWPORTS = [
    { name: '375x812', width: 375, height: 812 },
    { name: '390x844', width: 390, height: 844 },
    { name: '430x932', width: 430, height: 932 },
];

// File ini hanya dijalankan pada project chromium-mobile (di-ignore pada chromium-desktop).
test.describe('Mobile Hamburger Menu & Navigation', () => {
    for (const vp of MOBILE_VIEWPORTS) {
        test(`buka, navigasi, dan tutup hamburger menu pada viewport ${vp.name}`, async ({
            page,
        }) => {
            await page.setViewportSize({ width: vp.width, height: vp.height });
            await page.goto('/', { waitUntil: 'networkidle' });

            const openBtn = page.getByRole('button', { name: 'Buka menu navigasi' });
            await expect(openBtn).toBeVisible();
            await expect(openBtn).toHaveAttribute('aria-expanded', 'false');

            // 1. Buka menu hamburger
            await openBtn.click();

            const closeBtn = page.getByRole('button', { name: 'Tutup menu navigasi' });
            await expect(closeBtn).toBeVisible();
            await expect(closeBtn).toHaveAttribute('aria-expanded', 'true');

            const drawer = page.locator('#mobile-nav-menu');
            await expect(drawer).toBeVisible();
            for (const label of ['Beranda', 'Fitur', 'Solusi', 'Tentang', 'Kontak']) {
                await expect(drawer.getByRole('link', { name: label, exact: true })).toBeVisible();
            }

            // 2. Pilih menu -> scroll ke section & menu otomatis menutup
            await drawer.getByRole('link', { name: 'Fitur', exact: true }).click();
            await expect(page.getByRole('button', { name: 'Buka menu navigasi' })).toHaveAttribute(
                'aria-expanded',
                'false'
            );
            await expect(page.locator('#fitur')).toBeInViewport({ ratio: 0.1 });

            // Pastikan scroll halaman tidak terkunci setelah menu ditutup
            const scrollAfterNav = await page.evaluate(() => window.scrollY);
            expect(scrollAfterNav).toBeGreaterThan(0);

            // 3. Buka kembali lalu tutup via tombol hamburger
            await page.getByRole('button', { name: 'Buka menu navigasi' }).click();
            await expect(closeBtn).toHaveAttribute('aria-expanded', 'true');
            await closeBtn.click();
            await expect(page.getByRole('button', { name: 'Buka menu navigasi' })).toHaveAttribute(
                'aria-expanded',
                'false'
            );

            // 4. Buka kembali lalu tutup via tombol Escape
            await page.getByRole('button', { name: 'Buka menu navigasi' }).click();
            await expect(closeBtn).toHaveAttribute('aria-expanded', 'true');
            await page.keyboard.press('Escape');
            await expect(page.getByRole('button', { name: 'Buka menu navigasi' })).toHaveAttribute(
                'aria-expanded',
                'false'
            );

            // 5. Buka kembali dan klik Login Aplikasi -> pindah ke /login tanpa menu tertinggal
            await page.getByRole('button', { name: 'Buka menu navigasi' }).click();
            await drawer.getByRole('link', { name: /Login Aplikasi/i }).click();
            await expect(page).toHaveURL(/\/login$/);
            await expect(page.locator('#mobile-nav-menu')).toHaveCount(0);
        });
    }
});
