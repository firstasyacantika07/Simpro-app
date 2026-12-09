import { useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

/**
 * Menghasilkan daftar item nomor halaman dengan ellipsis (...)
 * Contoh: [1, 2, 3, '...', 8, 9, 10]
 */
function buildPageTokens(currentPage, totalPages) {
    if (totalPages <= 7) {
        return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    const pages = new Set([1, 2, totalPages - 1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
    if (currentPage <= 3) {
        pages.add(3);
    }
    if (currentPage >= totalPages - 2) {
        pages.add(totalPages - 2);
    }

    const sorted = Array.from(pages)
        .filter((p) => p >= 1 && p <= totalPages)
        .sort((a, b) => a - b);

    const tokens = [];
    for (let i = 0; i < sorted.length; i += 1) {
        if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
            tokens.push(`ellipsis-${i}`);
        }
        tokens.push(sorted[i]);
    }
    return tokens;
}

/**
 * Komponen Pagination Standar SIMPRO (Acuan Desain #5):
 * Kiri   : Showing page [input] of [totalPages]
 * Tengah : <<  <  1  2  3  ...  8  9  10  >  >>
 * Kanan  : Rows per page [10 | 25 | 50 | 100]
 */
export default function TablePagination({
    currentPage = 1,
    totalPages = 1,
    totalItems = 0,
    limit = 10,
    onPageChange,
    onLimitChange,
    pageSizeOptions = PAGE_SIZE_OPTIONS,
    className = '',
}) {
    const safeTotalPages = Math.max(Number(totalPages) || 1, 1);
    const safeCurrentPage = Math.min(Math.max(Number(currentPage) || 1, 1), safeTotalPages);
    const [draftPage, setDraftPage] = useState(null);

    if (totalItems === 0) {
        return null;
    }

    const tokens = buildPageTokens(safeCurrentPage, safeTotalPages);
    const isFirst = safeCurrentPage <= 1;
    const isLast = safeCurrentPage >= safeTotalPages;

    const commitPageInput = (rawValue) => {
        setDraftPage(null);
        const parsed = Number(rawValue);
        if (!Number.isFinite(parsed)) return;
        const clamped = Math.min(Math.max(Math.trunc(parsed), 1), safeTotalPages);
        if (clamped !== safeCurrentPage && typeof onPageChange === 'function') {
            onPageChange(clamped);
        }
    };

    const navBtnBase =
        'inline-flex items-center justify-center min-w-[30px] h-[30px] px-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

    return (
        <div
            className={`px-4 py-3 border-t border-slate-800 bg-[#0b1220]/90 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between text-xs text-slate-300 ${className}`}
        >
            {/* Kiri: Showing page [input] of [totalPages] */}
            <div className="flex items-center justify-between lg:justify-start gap-2">
                <div className="flex items-center gap-2">
                    <span className="text-slate-400">Showing page</span>
                    <input
                        type="number"
                        min={1}
                        max={safeTotalPages}
                        aria-label="Halaman aktif"
                        value={draftPage !== null ? draftPage : safeCurrentPage}
                        onFocus={() => setDraftPage(String(safeCurrentPage))}
                        onChange={(e) => setDraftPage(e.target.value)}
                        onBlur={(e) => commitPageInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                commitPageInput(e.currentTarget.value);
                                e.currentTarget.blur();
                            } else if (e.key === 'Escape') {
                                setDraftPage(null);
                                e.currentTarget.blur();
                            }
                        }}
                        className="w-12 h-[30px] text-center bg-[#131c2e] border border-slate-700 rounded-lg text-xs font-semibold text-white outline-none focus:border-blue-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="text-slate-400">
                        of <span className="font-semibold text-slate-200">{safeTotalPages}</span>
                    </span>
                </div>
                <span className="text-[11px] text-slate-500">({totalItems} data)</span>
            </div>

            {/* Tengah: << < 1 2 3 ... 8 9 10 > >> */}
            <nav
                aria-label="Navigasi halaman tabel"
                className="flex items-center justify-center gap-1 flex-wrap"
            >
                <button
                    type="button"
                    disabled={isFirst}
                    onClick={() => onPageChange?.(1)}
                    aria-label="Halaman pertama"
                    title="Halaman pertama"
                    className={`${navBtnBase} bg-[#131c2e] border-slate-700 text-slate-300 hover:text-white hover:border-slate-500`}
                >
                    <ChevronsLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                    type="button"
                    disabled={isFirst}
                    onClick={() => onPageChange?.(safeCurrentPage - 1)}
                    aria-label="Halaman sebelumnya"
                    title="Halaman sebelumnya"
                    className={`${navBtnBase} bg-[#131c2e] border-slate-700 text-slate-300 hover:text-white hover:border-slate-500`}
                >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                {/* Nomor halaman (pada layar sangat kecil tampilkan halaman aktif saja agar tidak overflow) */}
                <div className="hidden sm:flex items-center gap-1">
                    {tokens.map((token) => {
                        if (typeof token === 'string') {
                            return (
                                <span
                                    key={token}
                                    className="inline-flex items-center justify-center w-6 h-[30px] text-slate-500 select-none"
                                >
                                    …
                                </span>
                            );
                        }
                        const isActive = token === safeCurrentPage;
                        return (
                            <button
                                key={token}
                                type="button"
                                onClick={() => onPageChange?.(token)}
                                aria-current={isActive ? 'page' : undefined}
                                aria-label={`Halaman ${token}`}
                                className={`${navBtnBase} ${
                                    isActive
                                        ? 'bg-blue-600 border-blue-500 text-white font-semibold'
                                        : 'bg-[#131c2e] border-slate-700 text-slate-300 hover:text-white hover:border-slate-500'
                                }`}
                            >
                                {token}
                            </button>
                        );
                    })}
                </div>

                <span className="sm:hidden inline-flex items-center justify-center px-2.5 h-[30px] rounded-lg bg-blue-600/20 border border-blue-500/40 text-blue-300 font-semibold">
                    {safeCurrentPage} / {safeTotalPages}
                </span>

                <button
                    type="button"
                    disabled={isLast}
                    onClick={() => onPageChange?.(safeCurrentPage + 1)}
                    aria-label="Halaman berikutnya"
                    title="Halaman berikutnya"
                    className={`${navBtnBase} bg-[#131c2e] border-slate-700 text-slate-300 hover:text-white hover:border-slate-500`}
                >
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                    type="button"
                    disabled={isLast}
                    onClick={() => onPageChange?.(safeTotalPages)}
                    aria-label="Halaman terakhir"
                    title="Halaman terakhir"
                    className={`${navBtnBase} bg-[#131c2e] border-slate-700 text-slate-300 hover:text-white hover:border-slate-500`}
                >
                    <ChevronsRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
            </nav>

            {/* Kanan: Rows per page [10 | 25 | 50 | 100] */}
            <div className="flex items-center justify-between lg:justify-end gap-2">
                <label className="flex items-center gap-2 text-slate-400">
                    <span>Rows per page</span>
                    <select
                        aria-label="Rows per page"
                        value={limit}
                        onChange={(e) => onLimitChange?.(Number(e.target.value))}
                        className="h-[30px] px-2 bg-[#131c2e] border border-slate-700 rounded-lg text-xs font-semibold text-white outline-none focus:border-blue-500 cursor-pointer"
                    >
                        {pageSizeOptions.map((opt) => (
                            <option key={opt} value={opt} className="bg-[#0e1626] text-white">
                                {opt}
                            </option>
                        ))}
                    </select>
                </label>
            </div>
        </div>
    );
}
