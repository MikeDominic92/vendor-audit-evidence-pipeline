// Bespoke inline icons drawn on a 20px grid with square caps to match the binder's hard paper edges.
import type { SVGProps } from 'react';

const base = (p: SVGProps<SVGSVGElement>) => ({
  width: 20, height: 20, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6,
  strokeLinecap: 'square' as const, strokeLinejoin: 'miter' as const, 'aria-hidden': true, focusable: false, ...p,
});

export const BinderIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M5 2.8h10.2v14.4H5z" /><path d="M7.6 2.8v14.4" /><path d="M3.4 6h2.6M3.4 10h2.6M3.4 14h2.6" /><path d="M10 7h3.2" /></svg>
);
export const StampIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M7.4 3.2h5.2v4.6l2.2 2.4H5.2l2.2-2.4z" /><path d="M3.6 13.2h12.8v2.6H3.6z" /></svg>
);
export const MagnifierIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="8.6" cy="8.6" r="5" /><path d="M12.4 12.4l4.4 4.4" /></svg>
);
export const ShieldIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M10 2.6l6 2.2v4.6c0 3.8-2.6 6.4-6 8-3.4-1.6-6-4.2-6-8V4.8z" /><path d="M7.2 10.2l2 2 3.8-4.2" /></svg>
);
export const DownloadIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M10 3v9.2" /><path d="M6.2 8.8l3.8 3.8 3.8-3.8" /><path d="M3.6 15.8h12.8" /></svg>
);
export const SunIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="10" cy="10" r="3.4" /><path d="M10 2v2.2M10 15.8V18M2 10h2.2M15.8 10H18M4.3 4.3l1.6 1.6M14.1 14.1l1.6 1.6M4.3 15.7l1.6-1.6M14.1 5.9l1.6-1.6" /></svg>
);
export const MoonIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M15.6 12.6A6.6 6.6 0 0 1 7.4 4.4a6.6 6.6 0 1 0 8.2 8.2z" /></svg>
);
export const LedgerIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M3.4 4h13.2M3.4 8h13.2M3.4 12h13.2M3.4 16h13.2" /><path d="M8 2.4v15.2" /></svg>
);
