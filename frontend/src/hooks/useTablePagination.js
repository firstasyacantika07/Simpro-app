import { useCallback, useMemo, useState } from 'react';

const ALLOWED_LIMITS = [10, 25, 50, 100];
const EMPTY_ITEMS = [];

/**
 * Hook pagination reusable untuk tabel SIMPRO.
 * - Setiap tabel memiliki state page & limit independen.
 * - Otomatis menyesuaikan (clamp) halaman aktif saat jumlah data berkurang akibat search/filter/hapus.
 * - Menggunakan filterKey opsional agar perubahan filter/search langsung kembali ke halaman 1 tanpa efek cascading.
 */
export default function useTablePagination(
    items = [],
    { initialLimit = 10, resetKey = '' } = {}
) {
    const safeInitialLimit = ALLOWED_LIMITS.includes(initialLimit) ? initialLimit : 10;
    const [state, setState] = useState(() => ({
        page: 1,
        limit: safeInitialLimit,
        lastResetKey: resetKey,
    }));

    // Reset ke halaman 1 secara sinkron saat resetKey (filter/search/proyek) berubah
    const effectivePage = state.lastResetKey === resetKey ? state.page : 1;
    const limit = state.limit;

    const safeItems = Array.isArray(items) ? items : EMPTY_ITEMS;
    const total = safeItems.length;
    const totalPages = Math.max(Math.ceil(total / limit), 1);
    const currentPage = Math.min(Math.max(effectivePage, 1), totalPages);

    const paginatedItems = useMemo(() => {
        const start = (currentPage - 1) * limit;
        return safeItems.slice(start, start + limit);
    }, [safeItems, currentPage, limit]);

    const setPage = useCallback(
        (nextPage) => {
            const parsed = Number(nextPage);
            if (!Number.isFinite(parsed)) return;
            const clamped = Math.min(Math.max(Math.trunc(parsed), 1), totalPages);
            setState((prev) => ({
                ...prev,
                page: clamped,
                lastResetKey: resetKey,
            }));
        },
        [totalPages, resetKey]
    );

    const setLimit = useCallback(
        (nextLimit) => {
            const parsed = Number(nextLimit);
            if (!ALLOWED_LIMITS.includes(parsed)) return;
            setState({
                page: 1,
                limit: parsed,
                lastResetKey: resetKey,
            });
        },
        [resetKey]
    );

    return {
        paginatedItems,
        currentPage,
        totalPages,
        total,
        limit,
        startIndex: (currentPage - 1) * limit,
        setPage,
        setLimit,
        paginationProps: {
            currentPage,
            totalPages,
            totalItems: total,
            limit,
            onPageChange: setPage,
            onLimitChange: setLimit,
        },
    };
}
