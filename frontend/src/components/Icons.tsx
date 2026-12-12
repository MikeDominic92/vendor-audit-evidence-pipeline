// Bespoke inline icons on a 20px grid: 1.7px strokes, round caps and joins, drawn for this product.
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const base = (p: P) => ({
  width: 20, height: 20, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7,
  strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, focusable: false, ...p,
});

export const BrandMark = (p: P) => (
  <svg width={32} height={32} viewBox="0 0 32 32" aria-hidden focusable={false} {...p}>
    <rect x="1" y="1" width="30" height="30" rx="5" className="brand-mark-bg" />
    <path d="M11.5 8.5H8.5v15h3M20.5 8.5h3v15h-3" fill="none" stroke="#FFFDF8" strokeWidth="2.1" strokeLinecap="square" strokeLinejoin="miter" />
    <path d="M11.5 16h9" fill="none" stroke="#FDE68A" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M16 12.2v7.6" fill="none" stroke="#FDE68A" strokeWidth="1.9" strokeLinecap="round" />
    <circle cx="16" cy="16" r="2.1" fill="#FFFDF8" />
  </svg>
);
export const PortfolioIcon = (p: P) => (
  <svg {...base(p)}><rect x="3" y="6" width="14" height="10.5" rx="2" /><path d="M7.5 6V4.6c0-.6.4-1 1-1h3c.6 0 1 .4 1 1V6" /><path d="M3 10.5h14" /></svg>
);
export const WorkbenchIcon = (p: P) => (
  <svg {...base(p)}><rect x="3" y="3.5" width="14" height="13" rx="2" /><path d="M9 3.5v13" /><path d="M11.6 7.5h3M11.6 10h3M11.6 12.5h2" /></svg>
);
export const MapIcon = (p: P) => (
  <svg {...base(p)}><rect x="3" y="3" width="5.5" height="5.5" rx="1.2" /><rect x="11.5" y="3" width="5.5" height="5.5" rx="1.2" /><rect x="3" y="11.5" width="5.5" height="5.5" rx="1.2" /><path d="M14.25 11.5v5.5M11.5 14.25h5.5" /></svg>
);
export const LabIcon = (p: P) => (
  <svg {...base(p)}><path d="M8 3h4M8.6 3v4.6L4.4 15a1.4 1.4 0 0 0 1.2 2h8.8a1.4 1.4 0 0 0 1.2-2l-4.2-7.4V3" /><path d="M6.4 12h7.2" /></svg>
);
export const FlowIcon = (p: P) => (
  <svg {...base(p)}><rect x="2.5" y="7.5" width="5" height="5" rx="1.2" /><rect x="12.5" y="3" width="5" height="5" rx="1.2" /><rect x="12.5" y="12" width="5" height="5" rx="1.2" /><path d="M7.5 10c2.5 0 2.5-4.5 5-4.5M7.5 10c2.5 0 2.5 4.5 5 4.5" /></svg>
);
export const BookIcon = (p: P) => (
  <svg {...base(p)}><path d="M10 5c-2-1.5-5-2-8-1v11c3-1 6-.5 8 1 2-1.5 5-2 8-1V4c-3-1-6-.5-8 1ZM10 5v11" /></svg>
);
export const SearchIcon = (p: P) => (
  <svg {...base(p)}><circle cx="8.8" cy="8.8" r="5.2" /><path d="M12.6 12.6l4 4" /></svg>
);
export const ShieldIcon = (p: P) => (
  <svg {...base(p)}><path d="M10 2.8l6 2.3v4.6c0 3.7-2.6 6.3-6 7.8-3.4-1.5-6-4.1-6-7.8V5.1z" /><path d="M7.4 10l1.9 1.9 3.4-3.8" /></svg>
);
export const ShieldAlertIcon = (p: P) => (
  <svg {...base(p)}><path d="M10 2.8l6 2.3v4.6c0 3.7-2.6 6.3-6 7.8-3.4-1.5-6-4.1-6-7.8V5.1z" /><path d="M10 6.8v3.8" /><path d="M10 13.2v.1" /></svg>
);
export const CheckIcon = (p: P) => (
  <svg {...base(p)}><path d="M4.5 10.4l3.6 3.6 7.4-8" /></svg>
);
export const CheckCircleIcon = (p: P) => (
  <svg {...base(p)}><circle cx="10" cy="10" r="7" /><path d="M7 10.2l2.1 2.1 4-4.4" /></svg>
);
export const ArrowRightIcon = (p: P) => (
  <svg {...base(p)}><path d="M4 10h11.5" /><path d="M11 5.5l4.5 4.5-4.5 4.5" /></svg>
);
export const JumpIcon = (p: P) => (
  <svg {...base(p)}><path d="M11 3.5h5.5V9" /><path d="M16.5 3.5L9.5 10.5" /><path d="M14 12.5v2.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V7.5A1.5 1.5 0 0 1 5 6h2.5" /></svg>
);
export const PauseIcon = (p: P) => (
  <svg {...base(p)}><path d="M7.5 5v10M12.5 5v10" /></svg>
);
export const RouteIcon = (p: P) => (
  <svg {...base(p)}><circle cx="8" cy="6.5" r="2.8" /><path d="M3 16.5c.6-2.8 2.6-4.3 5-4.3 1.2 0 2.2.3 3 .9" /><path d="M13 13.5h4.5M15.2 11.2l2.3 2.3-2.3 2.3" /></svg>
);
export const UploadIcon = (p: P) => (
  <svg {...base(p)}><path d="M10 13V3.5" /><path d="M6.2 7.2L10 3.5l3.8 3.7" /><path d="M3.5 13v2.2c0 .8.7 1.3 1.5 1.3h10c.8 0 1.5-.5 1.5-1.3V13" /></svg>
);
export const DownloadIcon = (p: P) => (
  <svg {...base(p)}><path d="M10 3.5V13" /><path d="M6.2 9.3L10 13l3.8-3.7" /><path d="M3.5 13v2.2c0 .8.7 1.3 1.5 1.3h10c.8 0 1.5-.5 1.5-1.3V13" /></svg>
);
export const CopyIcon = (p: P) => (
  <svg {...base(p)}><rect x="7" y="7" width="9.5" height="9.5" rx="2" /><path d="M13 7V5a1.5 1.5 0 0 0-1.5-1.5h-6A1.5 1.5 0 0 0 4 5v6A1.5 1.5 0 0 0 5.5 12.5H7" /></svg>
);
export const RestoreIcon = (p: P) => (
  <svg {...base(p)}><path d="M4 10a6 6 0 1 0 1.8-4.3" /><path d="M4 3.5v3.3h3.3" /></svg>
);
export const SunIcon = (p: P) => (
  <svg {...base(p)}><circle cx="10" cy="10" r="3.3" /><path d="M10 2.5v1.8M10 15.7v1.8M2.5 10h1.8M15.7 10h1.8M4.7 4.7l1.3 1.3M14 14l1.3 1.3M4.7 15.3L6 14M14 6l1.3-1.3" /></svg>
);
export const MoonIcon = (p: P) => (
  <svg {...base(p)}><path d="M15.8 12.4A6.4 6.4 0 0 1 7.6 4.2a6.4 6.4 0 1 0 8.2 8.2z" /></svg>
);
export const SlidersIcon = (p: P) => (
  <svg {...base(p)}><path d="M4 5.5h7M14.5 5.5H16M4 14.5h2M9.5 14.5H16" /><circle cx="12.7" cy="5.5" r="1.8" /><circle cx="7.7" cy="14.5" r="1.8" /></svg>
);
export const ListIcon = (p: P) => (
  <svg {...base(p)}><path d="M7.5 5.5H16M7.5 10H16M7.5 14.5H16" /><path d="M4 5.5h.1M4 10h.1M4 14.5h.1" /></svg>
);
export const CloseIcon = (p: P) => (
  <svg {...base(p)}><path d="M5 5l10 10M15 5L5 15" /></svg>
);
export const BoltIcon = (p: P) => (
  <svg {...base(p)}><path d="M11 2.8L4.6 11.2h5l-1 6 6.8-8.6h-5z" /></svg>
);
export const FileIcon = (p: P) => (
  <svg {...base(p)}><path d="M5.5 2.8h6l3.5 3.5v9.4a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 4 15.7V4.3a1.5 1.5 0 0 1 1.5-1.5z" /><path d="M11.5 2.8v3.5H15" /><path d="M7 10.5h6M7 13.3h4" /></svg>
);
export const TimerIcon = (p: P) => (
  <svg {...base(p)}><circle cx="10" cy="11" r="6" /><path d="M10 8v3.2l2 1.3" /><path d="M8 2.8h4" /></svg>
);
