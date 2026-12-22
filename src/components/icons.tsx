// Minimal stroke icons (no dependency).
type P = { className?: string; size?: number };
const base = (size = 20) => ({ width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });

export const IconNews = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M4 5h12v14H6a2 2 0 0 1-2-2V5Z" /><path d="M16 9h4v8a2 2 0 0 1-2 2h-2" /><path d="M7.5 9h5M7.5 12.5h5M7.5 16h3" /></svg>);
export const IconTrend = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="m3 17 6-6 4 4 8-8" /><path d="M15 7h6v6" /></svg>);
export const IconHook = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M13 2 4.5 13.5H12L11 22l8.5-11.5H12L13 2Z" /></svg>);
export const IconRefresh = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M20 11a8 8 0 0 0-14.6-4.5L4 8" /><path d="M4 4v4h4" /><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16" /><path d="M20 20v-4h-4" /></svg>);
export const IconStar = ({ className, size, filled }: P & { filled?: boolean }) => (<svg {...base(size)} className={className} fill={filled ? "currentColor" : "none"}><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" /></svg>);
export const IconCopy = ({ className, size }: P) => (<svg {...base(size)} className={className}><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>);
export const IconCheck = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>);
export const IconSearch = ({ className, size }: P) => (<svg {...base(size)} className={className}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>);
export const IconBookmark = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M6 4h12v17l-6-4-6 4V4Z" /></svg>);
export const IconBack = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="m15 5-7 7 7 7" /></svg>);
export const IconExternal = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M14 4h6v6" /><path d="M20 4 10 14" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>);
export const IconSpark = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></svg>);
export const IconFilm = ({ className, size }: P) => (<svg {...base(size)} className={className}><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m10 9 5 3-5 3V9Z" /></svg>);
export const IconAlert = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>);
export const IconCreate = ({ className, size }: P) => (<svg {...base(size)} className={className}><rect x="3" y="4" width="14" height="16" rx="3" /><path d="m17 10 4-2.5v9L17 14" /><path d="M10 9v6M7 12h6" /></svg>);
export const IconPlus = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M12 5v14M5 12h14" /></svg>);
export const IconX = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M6 6l12 12M18 6 6 18" /></svg>);
export const IconChevron = ({ className, size, dir = "right" }: P & { dir?: "left" | "right" }) => (<svg {...base(size)} className={className}><path d={dir === "left" ? "m15 5-7 7 7 7" : "m9 5 7 7-7 7"} /></svg>);
export const IconMusic = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M9 18V5l11-2v13" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></svg>);
export const IconDownload = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M12 4v11M7 10.5l5 5 5-5" /><path d="M5 20h14" /></svg>);
export const IconShare = ({ className, size }: P) => (<svg {...base(size)} className={className}><path d="M12 15V3M7.5 7.5 12 3l4.5 4.5" /><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" /></svg>);
