import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Package, Search, X } from 'lucide-react';
import apiClient from '../api/axiosClient';

function normalizeMaterialLabel(value) {
    return String(value || '')
        .trim()
        .replace(/\s+/g, ' ');
}

/**
 * Autocomplete / dropdown saran Nama Material berdasarkan tabel MOS proyek aktif.
 * - Pencarian terikat proyek_id aktif (tidak mencari lintas proyek secara sembarangan)
 * - Debounce 350ms saat mengetik & pembatalan request lama via AbortController + requestSeqRef
 * - Mengisi otomatis kode_material & satuan saat saran dipilih
 * - Mengizinkan input nama material baru secara langsung jika belum tersedia di MOS
 */
export default function MaterialAutocompleteInput({
    value = '',
    projectId = null,
    onChange,
    onSelectMaterial,
    refreshKey = 0,
    minChars = 1,
    debounceMs = 350,
    placeholder = 'Ketik nama atau kode material...',
    disabled = false,
    required = true,
}) {
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [results, setResults] = useState([]);
    const [searchError, setSearchError] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState(-1);
    const [dropdownRect, setDropdownRect] = useState(null);

    const containerRef = useRef(null);
    const dropdownRef = useRef(null);
    const requestSeqRef = useRef(0);
    const suppressNextFetchRef = useRef(false);

    const updateDropdownRect = useCallback(() => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        setDropdownRect({
            top: rect.bottom + 6,
            left: rect.left,
            width: rect.width,
        });
    }, []);

    useEffect(() => {
        const handleClickOutside = (event) => {
            const insideInput = containerRef.current?.contains(event.target);
            const insideDropdown = dropdownRef.current?.contains(event.target);
            if (!insideInput && !insideDropdown) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (!open) return undefined;
        updateDropdownRect();
        const handleReposition = () => updateDropdownRect();
        window.addEventListener('resize', handleReposition);
        window.addEventListener('scroll', handleReposition, true);
        return () => {
            window.removeEventListener('resize', handleReposition);
            window.removeEventListener('scroll', handleReposition, true);
        };
    }, [open, updateDropdownRect]);

    useEffect(() => {
        if (suppressNextFetchRef.current) {
            suppressNextFetchRef.current = false;
            return undefined;
        }

        if (!projectId) {
            setResults([]);
            setLoading(false);
            setSearchError('');
            return undefined;
        }

        const query = normalizeMaterialLabel(value);
        if (query.length < minChars) {
            return undefined;
        }

        const seq = ++requestSeqRef.current;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            setLoading(true);
            setSearchError('');
            try {
                const res = await apiClient.get('/api/fitur/mos/material-suggestions', {
                    params: { proyek_id: projectId, q: query, limit: 10 },
                    signal: controller.signal,
                });
                if (seq !== requestSeqRef.current) return;
                const rawList = Array.isArray(res.data?.data) ? res.data.data : [];
                const seen = new Set();
                const list = rawList.filter((item) => {
                    const key = `${normalizeMaterialLabel(item?.nama_material).toLowerCase()}::${normalizeMaterialLabel(item?.kode_material).toLowerCase()}::${normalizeMaterialLabel(item?.satuan || 'Unit').toLowerCase()}`;
                    if (!key || seen.has(key)) return false;
                    seen.add(key);
                    return true;
                });
                setResults(list.slice(0, 10));
                setHighlightedIndex(-1);
            } catch (err) {
                if (controller.signal.aborted || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
                    return;
                }
                if (seq !== requestSeqRef.current) return;
                setResults([]);
                setSearchError(err?.response?.data?.message || 'Gagal mencari daftar material MOS.');
            } finally {
                if (seq === requestSeqRef.current && !controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }, debounceMs);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [value, projectId, minChars, debounceMs, refreshKey]);

    const handlePickMaterial = (mat) => {
        if (!mat) return;
        suppressNextFetchRef.current = true;
        onChange?.(mat.nama_material || '');
        onSelectMaterial?.(mat);
        setOpen(false);
        setHighlightedIndex(-1);
    };

    const handleKeyDown = (e) => {
        if (!open || results.length === 0) {
            if (e.key === 'Escape') setOpen(false);
            return;
        }

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlightedIndex((prev) => (prev + 1) % results.length);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlightedIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
        } else if (e.key === 'Enter' && highlightedIndex >= 0 && results[highlightedIndex]) {
            e.preventDefault();
            handlePickMaterial(results[highlightedIndex]);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setOpen(false);
        }
    };

    const trimmedQuery = String(value || '').trim();

    return (
        <div ref={containerRef} className="relative z-30">
            <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                    type="text"
                    autoComplete="off"
                    required={required}
                    disabled={disabled}
                    value={value}
                    onChange={(e) => {
                        const next = e.target.value;
                        onChange?.(next);
                        if (normalizeMaterialLabel(next).length < minChars) {
                            setResults([]);
                            setLoading(false);
                            setSearchError('');
                            setOpen(false);
                        } else {
                            setResults([]);
                            setLoading(true);
                            setSearchError('');
                            setOpen(true);
                        }
                    }}
                    onFocus={() => {
                        if (projectId && normalizeMaterialLabel(value).length >= minChars) {
                            updateDropdownRect();
                            setOpen(true);
                        }
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    className="w-full bg-[#0e1626] border border-slate-700 rounded-lg pl-8 pr-8 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                />
                {loading ? (
                    <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
                ) : (
                    value && (
                        <button
                            type="button"
                            onClick={() => {
                                onChange?.('');
                                setResults([]);
                                setOpen(false);
                            }}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                            aria-label="Bersihkan pencarian material"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )
                )}
            </div>

            {open &&
                Boolean(projectId) &&
                normalizeMaterialLabel(value).length >= minChars &&
                dropdownRect &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        ref={dropdownRef}
                        role="listbox"
                        style={{
                            position: 'fixed',
                            top: `${dropdownRect.top}px`,
                            left: `${dropdownRect.left}px`,
                            width: `${Math.max(dropdownRect.width, 280)}px`,
                        }}
                        className="z-[9960] bg-[#0b1220] border border-slate-700 rounded-xl shadow-2xl shadow-black/60 max-h-64 overflow-y-auto"
                    >
                        {loading && results.length === 0 ? (
                            <div className="px-3.5 py-3 text-xs text-slate-400 flex items-center gap-2">
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                                <span>Mencari material...</span>
                            </div>
                        ) : searchError ? (
                            <div className="px-3.5 py-3 text-xs text-rose-300">{searchError}</div>
                        ) : results.length === 0 ? (
                            <div className="p-3 space-y-1.5">
                                <div className="text-xs text-slate-200 font-semibold">
                                    Material tidak ditemukan
                                </div>
                                <p className="text-[11px] text-slate-400 leading-relaxed">
                                    Material belum ditemukan. Nama material baru dapat dimasukkan.
                                </p>
                                <button
                                    type="button"
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        setOpen(false);
                                    }}
                                    className="w-full mt-1 inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-[11px] font-medium cursor-pointer transition"
                                >
                                    Gunakan &ldquo;{trimmedQuery}&rdquo; sebagai input baru
                                </button>
                            </div>
                        ) : (
                            <div className="divide-y divide-slate-800/80">
                                {results.map((mat, idx) => {
                                    const isActiveHighlight = idx === highlightedIndex;
                                    const rowKey = `${mat.id || mat.nama_material}-${mat.kode_material || 'nocode'}-${mat.satuan || 'unit'}-${idx}`;
                                    return (
                                        <button
                                            key={rowKey}
                                            type="button"
                                            onMouseDown={(e) => {
                                                e.preventDefault();
                                                handlePickMaterial(mat);
                                            }}
                                            onMouseEnter={() => setHighlightedIndex(idx)}
                                            className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition cursor-pointer ${
                                                isActiveHighlight
                                                    ? 'bg-cyan-600/20 text-white'
                                                    : 'hover:bg-slate-800/70 text-slate-200'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className="w-7 h-7 rounded-lg bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center text-cyan-400 shrink-0">
                                                    <Package className="w-3.5 h-3.5" />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-xs font-semibold text-white truncate">
                                                        {mat.nama_material}
                                                    </div>
                                                    <div className="text-[11px] text-slate-400 font-mono truncate">
                                                        {mat.kode_material || 'Tanpa kode'} · Riwayat MOS
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-semibold text-emerald-300 shrink-0">
                                                {mat.satuan || 'Unit'}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>,
                    document.body
                )}
        </div>
    );
}
