import { test, expect } from '@playwright/test';

async function verifyDashboardTabs(page) {
    const consoleErrors = [];
    page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/', { waitUntil: 'networkidle' });

    const aboutSection = page.locator('#tentang');
    await aboutSection.scrollIntoViewIfNeeded();

    const tablist = aboutSection.getByRole('tablist', {
        name: 'Preview Modul Workspace SIMPRO',
    });
    await expect(tablist).toBeVisible();

    const overviewTab = tablist.getByRole('tab', { name: 'Overview' });
    const progressTab = tablist.getByRole('tab', { name: 'Progress' });
    const mosTab = tablist.getByRole('tab', { name: 'Material On Site' });

    // Default tab aktif: Overview
    await expect(overviewTab).toHaveAttribute('aria-selected', 'true');
    await expect(progressTab).toHaveAttribute('aria-selected', 'false');
    await expect(mosTab).toHaveAttribute('aria-selected', 'false');
    await expect(aboutSection.getByText('Visualisasi Progres & Material')).toBeVisible();

    // Pindah ke tab Progress
    await progressTab.click();
    await expect(progressTab).toHaveAttribute('aria-selected', 'true');
    await expect(overviewTab).toHaveAttribute('aria-selected', 'false');
    await expect(aboutSection.getByText('Capaian Progres per Bidang Pekerjaan')).toBeVisible();

    // Pindah ke tab Material On Site
    await mosTab.click();
    await expect(mosTab).toHaveAttribute('aria-selected', 'true');
    await expect(progressTab).toHaveAttribute('aria-selected', 'false');
    await expect(aboutSection.getByText('Ringkasan Stok Material On Site')).toBeVisible();
    await expect(aboutSection.getByText('Besi Beton D13')).toBeVisible();
    await expect(aboutSection.getByText('Semen Portland 50kg')).toBeVisible();
    await expect(aboutSection.getByText('Bata Ringan AAC')).toBeVisible();

    // Kembali ke tab Overview
    await overviewTab.click();
    await expect(overviewTab).toHaveAttribute('aria-selected', 'true');
    await expect(mosTab).toHaveAttribute('aria-selected', 'false');
    await expect(aboutSection.getByText('Visualisasi Progres & Material')).toBeVisible();

    expect(consoleErrors).toEqual([]);
}

test.describe('DashboardPreview Interactive Tabs', () => {
    test('interaksi perpindahan seluruh tab pada desktop @desktop-only', async ({ page }) => {
        await verifyDashboardTabs(page);
    });

    test('interaksi tab & responsivitas tanpa overflow pada mobile 390px @mobile-only', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await verifyDashboardTabs(page);

        const hasOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth > document.documentElement.clientWidth
        );
        expect(hasOverflow).toBe(false);
    });
});
