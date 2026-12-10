// Small, dependency-free visualization primitives. Colors come from CSS tokens (see tokens.json data.*);
// every chart sits next to the same numbers in text, so identity is never carried by color alone.
import type { ReactNode } from 'react';
import type { Band } from '../engine/types.ts';

export type Tone = 'critical' | 'high' | 'moderate' | 'low';
export const BAND_TONE: Record<Band, Tone> = { 'Critical Risk': 'critical', 'High Risk': 'high', 'Moderate Risk': 'moderate', 'Low Risk': 'low' };
export const BAND_ORDER: Band[] = ['Critical Risk', 'High Risk', 'Moderate Risk', 'Low Risk'];
export const BAND_SHORT: Record<Band, string> = { 'Critical Risk': 'Critical', 'High Risk': 'High', 'Moderate Risk': 'Moderate', 'Low Risk': 'Low' };

export function BandChip({ band, testId }: { band: Band; testId?: string }) {
  return (
    <span className={`band-chip tone-${BAND_TONE[band]}`}>
      <span className="band-dot" aria-hidden="true" />
      <span data-testid={testId}>{band}</span>
    </span>
  );
}

/** Semi-circle arc gauge. The arc is decorative; the value is rendered as text by the caller. */
export function RiskGauge({ value, tone }: { value: number; tone: Tone }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <svg className={`gauge tone-${tone}`} viewBox="0 0 200 112" aria-hidden="true" focusable={false}>
      <path className="gauge-track" d="M 18 100 A 82 82 0 0 1 182 100" pathLength={100} />
      <path className="gauge-value" d="M 18 100 A 82 82 0 0 1 182 100" pathLength={100} strokeDasharray="100 100" strokeDashoffset={100 - v} />
      {[25, 50, 75].map((t) => {
        const a = Math.PI * (1 - t / 100);
        const x1 = 100 + Math.cos(a) * 66, y1 = 100 - Math.sin(a) * 66;
        const x2 = 100 + Math.cos(a) * 72, y2 = 100 - Math.sin(a) * 72;
        return <line key={t} className="gauge-tick" x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}
    </svg>
  );
}

export interface Segment { key: string; label: string; value: number; tone: string }

/** Proportional stacked bar with 2px surface gaps and a numeric legend. */
export function StackedBar({ segments, label, legend = true, compact }: { segments: Segment[]; label: string; legend?: boolean; compact?: boolean }) {
  const total = segments.reduce((n, s) => n + s.value, 0) || 1;
  return (
    <div className={`stacked${compact ? ' stacked-compact' : ''}`}>
      <div className="stacked-bar" role="img" aria-label={label}>
        {segments.filter((s) => s.value > 0).map((s) => (
          <span key={s.key} className={`stacked-seg fill-${s.tone}`} style={{ flexGrow: s.value, flexBasis: 0 }} title={`${s.label}: ${s.value} (${Math.round((s.value / total) * 100)}%)`} />
        ))}
      </div>
      {legend && (
        <ul className="legend" aria-hidden="true">
          {segments.map((s) => (
            <li key={s.key}><span className={`legend-key fill-${s.tone}`} />{s.label}<span className="legend-num mono">{s.value}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Single horizontal meter (0..1). */
export function Meter({ ratio, tone = 'accent', label }: { ratio: number; tone?: string; label?: string }) {
  const r = Math.max(0, Math.min(1, ratio));
  return (
    <span className="meter" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <span className={`meter-fill fill-${tone}`} style={{ width: `${(r * 100).toFixed(1)}%` }} />
    </span>
  );
}

export function Kpi({ label, icon, children, foot, className = '', testId }: { label: string; icon?: ReactNode; children: ReactNode; foot?: ReactNode; className?: string; testId?: string }) {
  return (
    <section className={`card kpi ${className}`} aria-label={label} data-testid={testId}>
      <header className="kpi-head">
        <h3 className="kpi-label">{label}</h3>
        {icon && <span className="kpi-icon" aria-hidden="true">{icon}</span>}
      </header>
      <div className="kpi-body">{children}</div>
      {foot && <div className="kpi-foot">{foot}</div>}
    </section>
  );
}
