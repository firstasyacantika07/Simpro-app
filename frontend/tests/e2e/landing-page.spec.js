import { test, expect } from '@playwright/test';

test.describe('Landing Page SIMPRO — Core & Navigation', () => {
    // Dijalankan pada desktop & mobile untuk memastikan tidak ada error console/gambar rusak di kedua perangkat.
    test('memuat landing page tanpa login, seluruh section & gambar tampil, tanpa error console', async ({
        page,
    }) => {
        const consoleErrors = [];
        const pageErrors = [];

        page.on('console', (msg) => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('pageerror', (err) => pageErrors.push(err.message));

        await page.goto('/', { waitUntil: 'networkidle' });

        await expect(page).toHaveTitle('SIMPRO | Sistem Informasi Monitoring Proyek');

        const nav = page.getByRole('navigation', { name: 'Navigasi Utama SIMPRO' });
        await expect(nav).toBeVisible();
        await expect(nav.getByText('SIMPRO', { exact: true })).toBeVisible();

        await expect(
            page.getByRole('heading', {
                level: 1,
                name: /Monitoring Proyek Konstruksi dalam Satu Sistem Terintegrasi/i,
            })
        ).toBeVisible();

        for (const id of ['beranda', 'tentang', 'fitur', 'solusi', 'alur-kerja', 'kontak']) {
            await expect(page.locator(`#${id}`)).toBeVisible();
        }

        const imageStats = await page.evaluate(() =>
            Array.from(document.querySelectorAll('img')).map((img) => ({
                src: img.getAttribute('src') || '',
                alt: img.getAttribute('alt') || '',
                complete: img.complete,
                naturalWidth: img.naturalWidth,
            }))
        );
        expect(imageStats.length).toBeGreaterThan(0);
        for (const img of imageStats) {
            expect(img.complete, `Gambar gagal complete: ${img.src}`).toBe(true);
            expect(img.naturalWidth, `Gambar naturalWidth=0: ${img.src}`).toBeGreaterThan(0);
            expect(img.alt.trim().length, `Gambar tanpa alt text: ${img.src}`).toBeGreaterThan(0);
        }

        expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
        expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
    });

    test('navigasi navbar desktop mengarah ke section yang sesuai @desktop-only', async ({
        page,
    }) => {
        await page.goto('/', { waitUntil: 'networkidle' });
        const nav = page.getByRole('navigation', { name: 'Navigasi Utama SIMPRO' });

        for (const [label, sectionId] of [
            ['Fitur', 'fitur'],
            ['Solusi', 'solusi'],
            ['Tentang', 'tentang'],
            ['Kontak', 'kontak'],
            ['Beranda', 'beranda'],
        ]) {
            await nav.getByRole('link', { name: label, exact: true }).click();
            await expect(page.locator(`#${sectionId}`)).toBeInViewport({ ratio: 0.1 });
        }
    });

    test('tombol Login Aplikasi & Mulai Sekarang mengarah ke /login tanpa regresi @desktop-only', async ({
        page,
    }) => {
        await page.goto('/', { waitUntil: 'networkidle' });

        await page.getByRole('link', { name: /Mulai Sekarang/i }).click();
        await expect(page).toHaveURL(/\/login$/);
        await expect(page.getByRole('heading', { name: /Masuk ke SIMPRO/i })).toBeVisible();

        await page.goto('/', { waitUntil: 'networkidle' });
        const nav = page.getByRole('navigation', { name: 'Navigasi Utama SIMPRO' });
        await nav.getByRole('link', { name: /Login Aplikasi/i }).click();
        await expect(page).toHaveURL(/\/login$/);

        await page.goto('/register', { waitUntil: 'networkidle' });
        await expect(page).toHaveURL(/\/register$/);
    });
});
