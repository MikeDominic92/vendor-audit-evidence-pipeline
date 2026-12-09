import type { ProfileKey, Theme } from '../state/store.ts';
import { PROFILES } from '../state/store.ts';
import { MoonIcon, SunIcon } from './Icons.tsx';
import { UtilityMenu } from './UtilityMenu.tsx';

interface Props {
  profile: ProfileKey;
  theme: Theme;
  onProfile: (p: ProfileKey) => void;
  onTheme: () => void;
  onGoldenPath: () => void;
  onReset: () => Promise<void>;
  onExport: () => void;
  onImport: (text: string) => string | null;
}

export function Masthead(p: Props) {
  return (
    <header className="masthead">
      <div className="masthead-row">
        <div className="title-block">
          <h1>VendorAuditAI</h1>
          <p className="serial mono">Folio VA-2026 · Seed 20261207</p>
        </div>
        <div className="controls">
          <label className="ctl-select">
            <span className="ctl-label">Focus profile</span>
            <select value={p.profile} onChange={(e) => p.onProfile(e.target.value as ProfileKey)} data-testid="profile-select">
              {Object.entries(PROFILES).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </label>
          <button type="button" className="ctl" aria-pressed={p.theme === 'dark'} onClick={p.onTheme} data-testid="theme-toggle">
            {p.theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            <span>{p.theme === 'dark' ? 'Light sheet' : 'Dark folio'}</span>
          </button>
          <UtilityMenu onReset={p.onReset} onExport={p.onExport} onImport={p.onImport} />
        </div>
      </div>
      <div className="lead-row">
        <p className="lead">Verify vendor security claims against verbatim SOC 2 and policy quotes before scoring risk.</p>
        <button type="button" className="btn-primary" onClick={p.onGoldenPath} data-testid="golden-path">
          Audit Sample Vendor + Run Prompt-Injection Test
        </button>
      </div>
      <p className="profile-focus">{PROFILES[p.profile].label}: {PROFILES[p.profile].focus}</p>
    </header>
  );
}
