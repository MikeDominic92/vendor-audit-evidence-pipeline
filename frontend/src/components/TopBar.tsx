import { useRef } from 'react';
import { THRESHOLDS } from '../engine/scorer.ts';
import type { Packet } from '../engine/types.ts';
import type { ProfileKey } from '../state/store.ts';
import { PROFILES } from '../state/store.ts';
import { BoltIcon } from './Icons.tsx';

const PROFILE_KEYS = Object.keys(PROFILES) as ProfileKey[];
const CLASS_LABEL: Record<string, string> = { restricted: 'Restricted', confidential: 'Confidential', internal: 'Internal', public: 'Public' };

export const classPill = (dc: Packet['data_class']) => `${CLASS_LABEL[dc]} · Low ≥ ${(THRESHOLDS[dc][0] / 10).toFixed(1)}`;

interface Props {
  packet: Packet;
  profile: ProfileKey;
  onProfile: (p: ProfileKey) => void;
  onGoldenPath: () => void;
}

export function TopBar({ packet, profile, onProfile, onGoldenPath }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const initials = packet.vendor.split(' ').map((w) => w[0]).join('').slice(0, 2);

  function onKey(e: React.KeyboardEvent, i: number) {
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % PROFILE_KEYS.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + PROFILE_KEYS.length) % PROFILE_KEYS.length;
    if (next >= 0) {
      e.preventDefault();
      onProfile(PROFILE_KEYS[next]);
      refs.current[next]?.focus();
    }
  }

  return (
    <header className="topbar">
      <div className="tb-vendor">
        <span className="tb-avatar" aria-hidden="true">{initials}</span>
        <div className="tb-vendor-text">
          <p className="tb-name">
            <span className="tb-vendor-name">{packet.vendor}</span>
            <span className="class-pill" title={`Data class ${packet.data_class}: band thresholds tighten with sensitivity`}>{classPill(packet.data_class)}</span>
          </p>
          <p className="tb-meta">
            <span className="mono tb-domain">{packet.domain}</span>
            <span className="tb-sep" aria-hidden="true">·</span>
            <span className="tb-service">{packet.service}</span>
          </p>
        </div>
      </div>
      <div className="tb-actions">
        <div className="segmented" role="radiogroup" aria-label="Role focus" data-testid="profile-select">
          {PROFILE_KEYS.map((k, i) => (
            <button
              key={k}
              ref={(el) => { refs.current[i] = el; }}
              type="button"
              role="radio"
              aria-checked={profile === k}
              tabIndex={profile === k ? 0 : -1}
              className="seg-opt"
              onClick={() => onProfile(k)}
              onKeyDown={(e) => onKey(e, i)}
              title={PROFILES[k].focus}
            >
              {PROFILES[k].label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-primary btn-cta" onClick={onGoldenPath} data-testid="golden-path">
          <BoltIcon />
          <span>Audit Vendor + Injection Test</span>
        </button>
      </div>
    </header>
  );
}
