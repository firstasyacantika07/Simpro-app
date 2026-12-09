/**
 * Logo geometris arsitektural SIMPRO.
 */
export default function SimproLogo({ compact = false }) {
    return (
        <div className="inline-flex items-center gap-2.5 select-none">
            <div className="w-9 h-9 rounded-lg bg-[#102338] border border-white/15 flex items-center justify-center shrink-0">
                <svg
                    viewBox="0 0 32 32"
                    width="22"
                    height="22"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                >
                    <rect x="4" y="13" width="8" height="14" rx="1.5" fill="#2D8CFA" />
                    <rect x="14" y="5" width="13" height="22" rx="1.5" fill="#1677E8" />
                    <path
                        d="M17.5 10H23.5M17.5 14.5H23.5M17.5 19H23.5M7 17.5H9M7 21.5H9"
                        stroke="#071321"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                    />
                    <rect x="6.5" y="6.5" width="4" height="4" rx="1" fill="#F0AD3D" />
                </svg>
            </div>
            <div className="text-left min-w-0">
                <div
                    translate="no"
                    className="text-base font-extrabold tracking-tight text-[#F5F7FA] leading-none"
                >
                    SIMPRO
                </div>
                {!compact && (
                    <div className="hidden sm:block text-[11px] font-medium text-[#718196] mt-1 leading-none truncate">
                        Monitoring Proyek Konstruksi
                    </div>
                )}
            </div>
        </div>
    );
}
