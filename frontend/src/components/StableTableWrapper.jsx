/**
 * Container tabel stabil SIMPRO:
 * - Menjaga tinggi area tabel tetap konsisten antar halaman pagination (termasuk halaman terakhir dengan sedikit data)
 *   menggunakan min-height sehingga konten tidak pernah terpotong dan posisi pagination tidak bergeser.
 * - Mengisolasi horizontal scroll hanya pada area tabel pada perangkat tablet/mobile.
 * - Tidak menambah ruang kosong berlebihan saat data kosong (empty state tetap natural).
 */
export default function StableTableWrapper({
    limit = 10,
    totalItems = 0,
    totalPages = 1,
    compact = false,
    className = '',
    children,
}) {
    const headerHeight = 42;
    const rowHeight = compact ? 44 : 50;

    const reservedRows =
        totalItems === 0
            ? 0
            : totalPages > 1
              ? Math.min(limit, 10)
              : Math.min(totalItems, Math.min(limit, 10));

    const minHeightPx = reservedRows > 0 ? headerHeight + reservedRows * rowHeight : undefined;

    return (
        <div
            data-simpro-table-wrap="true"
            className={`simpro-table-scroll ${className}`}
            style={minHeightPx ? { minHeight: `${minHeightPx}px` } : undefined}
        >
            {children}
        </div>
    );
}
