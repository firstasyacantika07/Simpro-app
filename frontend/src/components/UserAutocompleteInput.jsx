import { useState, useEffect, useRef } from 'react';
import { Loader2, Mail, Search, UserCheck, Clock, X } from 'lucide-react';
import apiClient from '../api/axiosClient';

/**
 * Input autocomplete real-time untuk mencari akun pengguna terdaftar berdasarkan nama atau email.
 * Mendukung debounce, klik di luar untuk menutup, navigasi keyboard, dan status keanggotaan proyek.
 */
export default function UserAutocompleteInput({
    value = '',
    onChange,
    onSelectUser,
    projectId = null,
    minChars = 1,
    debounceMs = 350,
    placeholder = 'Ketik nama atau email pengguna...',
    disabled = false,
    required = true,
    inputClassName = '',
}) {
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [results, setResults] = useState([]);
    const [searchError, setSearchError] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState(-1);

    const containerRef = useRef(null);
    const requestSeqRef = useRef(0);
    const suppressNextFetchRef = useRef(false);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (suppressNextFetchRef.current) {
            suppressNextFetchRef.current = false;
            return undefined;
        }

        const query = String(value || '').trim();
        if (query.length < minChars) {
            return undefined;
        }

        const seq = ++requestSeqRef.current;
        const timer = setTimeout(async () => {
            setLoading(true);
            setSearchError('');
            setOpen(true);
            try {
                const res = await apiClient.get('/api/users/search', {
                    params: {
                        q: query,
                        limit: 10,
                        ...(projectId ? { project_id: Number(projectId) } : {}),
                    },
                });
                if (seq !== requestSeqRef.current) return;
                const list = Array.isArray(res.data?.data) ? res.data.data : [];
                setResults(list);
                setHighlightedIndex(-1);
            } catch (err) {
                if (seq !== requestSeqRef.current) return;
                setResults([]);
                setSearchError(err?.response?.data?.message || 'Gagal mencari pengguna.');
            } finally {
                if (seq === requestSeqRef.current) {
                    setLoading(false);
                }
            }
        }, debounceMs);

        return () => clearTimeout(timer);
    }, [value, projectId, minChars, debounceMs]);

    const handlePickUser = (user) => {
        if (!user || user.already_member || user.has_pending_invitation) return;
        suppressNextFetchRef.current = true;
        onChange?.(user.email);
        onSelectUser?.(user);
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
            const candidate = results[highlightedIndex];
            if (!candidate.already_member && !candidate.has_pending_invitation) {
                e.preventDefault();
                handlePickUser(candidate);
            }
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setOpen(false);
        }
    };

    return (
        <div ref={containerRef} className="relative z-30">
            <div className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                    type="text"
                    autoComplete="off"
                    required={required}
                    disabled={disabled}
                    value={value}
                    onChange={(e) => {
                        const next = e.target.value;
                        onChange?.(next);
                        if (String(next || '').trim().length < minChars) {
                            setResults([]);
                            setLoading(false);
                            setSearchError('');
                            setOpen(false);
                        } else {
                            setLoading(true);
                            setSearchError('');
                            setOpen(true);
                        }
                    }}
                    onFocus={() => {
                        if (String(value || '').trim().length >= minChars && results.length > 0) {
                            setOpen(true);
                        }
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    className={`w-full bg-[#131c2e] border border-slate-700 rounded-xl pl-10 pr-9 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 ${inputClassName}`}
                />
                {loading ? (
                    <Loader2 className="w-3.5 h-3.5 text-blue-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                ) : (
                    value && (
                        <button
                            type="button"
                            onClick={() => {
                                onChange?.('');
                                onSelectUser?.(null);
                                setResults([]);
                                setOpen(false);
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                            aria-label="Bersihkan pencarian"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )
                )}
            </div>

            {open && String(value || '').trim().length >= minChars && (
                <div
                    role="listbox"
                    className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-[#0b1220] border border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-64 overflow-y-auto"
                >
                    {loading && results.length === 0 ? (
                        <div className="px-4 py-3 text-xs text-slate-400 flex items-center gap-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                            <span>Mencari akun terdaftar...</span>
                        </div>
                    ) : searchError ? (
                        <div className="px-4 py-3 text-xs text-rose-300">{searchError}</div>
                    ) : results.length === 0 ? (
                        <div className="px-4 py-3 text-xs text-slate-400">
                            Tidak ada akun terdaftar yang cocok dengan &ldquo;{String(value || '').trim()}&rdquo;. Anda tetap dapat memasukkan alamat email lengkap untuk mengundang pengguna baru.
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-800/80">
                            {results.map((u, idx) => {
                                const isBlocked = Boolean(u.already_member || u.has_pending_invitation);
                                const isActiveHighlight = idx === highlightedIndex;
                                return (
                                    <button
                                        key={u.id}
                                        type="button"
                                        disabled={isBlocked}
                                        onClick={() => handlePickUser(u)}
                                        className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition ${
                                            isBlocked
                                                ? 'opacity-55 cursor-not-allowed bg-slate-900/40'
                                                : isActiveHighlight
                                                  ? 'bg-blue-600/20 text-white cursor-pointer'
                                                  : 'hover:bg-slate-800/70 text-slate-200 cursor-pointer'
                                        }`}
                                    >
                                        <div className="min-w-0 flex items-center gap-2.5">
                                            <div className="w-8 h-8 rounded-full bg-blue-600/20 border border-blue-500/30 text-blue-300 text-xs font-bold flex items-center justify-center shrink-0">
                                                {String(u.nama || '?').trim().charAt(0).toUpperCase()}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="text-xs font-semibold text-white truncate">
                                                    {u.nama}
                                                </div>
                                                <div className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                                                    <Mail className="w-3 h-3 text-slate-500 shrink-0" />
                                                    <span className="truncate">{u.email}</span>
                                                </div>
                                            </div>
                                        </div>

                                        {u.already_member ? (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-semibold shrink-0">
                                                <UserCheck className="w-3 h-3" />
                                                <span>Sudah Anggota</span>
                                            </span>
                                        ) : u.has_pending_invitation ? (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-semibold shrink-0">
                                                <Clock className="w-3 h-3" />
                                                <span>Undangan Pending</span>
                                            </span>
                                        ) : null}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
