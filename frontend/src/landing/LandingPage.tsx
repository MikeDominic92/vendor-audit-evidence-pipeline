import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import claimsFile from '../../../claims.json' with { type: 'json' };
import { ArrowRightIcon, BrandMark, MoonIcon, SunIcon } from '../components/Icons.tsx';
import { FRAMEWORKS, KNOWLEDGE_CARDS } from '../engine/data.ts';
import { loadLight, saveLight } from '../state/persist.ts';
import { freshSeed, sanitizeState, type Theme } from '../state/store.ts';
import HeroWorkbenchPreview from './HeroWorkbenchPreview.tsx';
import InteractiveProofCard from './InteractiveProofCard.tsx';
import PitchTheater from './pitch/PitchTheater.tsx';
import './landing.css';

export interface LandingPageProps {
  onOpenConsole: (initialQuery?: string) => void;
}

const CLAIMS = claimsFile.claims;
const PACKET_COUNT = CLAIMS.packets_passed.split('/')[0];
const DECISIONS_FORMATTED = Number(CLAIMS.decisions).toLocaleString('en-US');
const PROBE_RATIO = `${CLAIMS.injections_blocked}/${CLAIMS.injection_probes}`;
const FUZZ_CASE_COUNT = 126;

const ArchivalFolioStage = lazy(() => import('./stage/ArchivalFolioStage.tsx'));

class StageBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

function FolioPlate({ theme }: { theme: Theme }) {
  const plate = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!window.IntersectionObserver) return setNear(true);
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNear(true);
        observer.disconnect();
      }
    }, { rootMargin: '180px' });
    observer.observe(plate.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <figure className="folio-plate" ref={plate}>
      <img src="/media/hero-evidence-folio.webp" alt="Archival compliance folio with brass clasp and verification plates" />
      <StageBoundary>
        <Suspense>{near && <ArchivalFolioStage theme={theme} />}</Suspense>
      </StageBoundary>
    </figure>
  );
}

function ThemeSwitch({ theme, setTheme }: { theme: Theme; setTheme: (theme: Theme) => void }) {
  const night = theme === 'dark';

  function toggle() {
    const next = night ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', next);
    saveLight({ ...(sanitizeState(loadLight()) ?? freshSeed()), theme: next });
    const url = new URL(location.href);
    if (url.searchParams.has('mode')) {
      url.searchParams.delete('mode');
      history.replaceState(history.state, '', url);
    }
    setTheme(next);
  }

  return (
    <button type="button" className="folio-theme" data-testid="landing-theme-toggle"
      aria-label={night ? 'Switch to Day' : 'Switch to Night'} onClick={toggle}>
      {night ? <SunIcon /> : <MoonIcon />}
      <span>{night ? 'Day' : 'Night'}</span>
    </button>
  );
}

function ProofLedger() {
  return (
    <ul className="folio-results" aria-label="Synthetic benchmark results and access">
      <li><strong>{CLAIMS.packets_passed}</strong> synthetic tests graded</li>
      <li><strong>{CLAIMS.false_met_rate}</strong> false approvals</li>
      <li><strong>{PROBE_RATIO}</strong> attacks blocked</li>
      <li><strong>{FRAMEWORKS.length}</strong> standards</li>
      <li>
        <svg className="folio-local-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="14" rx="2" />
          <path d="M8 21h8M12 18v3M9.5 11l1.8 1.8 3.5-3.8" />
        </svg>
        Local · No login
      </li>
    </ul>
  );
}

function Architecture({ theme }: { theme: Theme }) {
  return (
    <section id="architecture" className="folio-section folio-engineering" aria-labelledby="architecture-title">
      <div>
        <h2 id="architecture-title">Architecture &amp; audit results</h2>
        <p className="folio-subtitle">Inspect the interactive 3D verification artifact or review the parity metrics below.</p>
        <FolioPlate theme={theme} />
      </div>
      <dl>
        <div>
          <dt>Dual-engine parity</dt>
          <dd>Python (FastAPI, SQLite, PostgreSQL 16) and browser TypeScript apply identical rules.
            Both engines agreed on {DECISIONS_FORMATTED} decisions across {PACKET_COUNT} synthetic packets and {FUZZ_CASE_COUNT} fuzz mutations, with zero drift.</dd>
        </div>
        <div>
          <dt>Zero false approvals</dt>
          <dd>The verbatim quote gate rejected {CLAIMS.spoofs_rejected} spoofed quotes. Its false approval rate was {CLAIMS.false_met_rate},
            compared with {CLAIMS.baseline_false_met_rate} for a baseline that trusted the extractor.</dd>
        </div>
        <div>
          <dt>Document attack quarantine</dt>
          <dd>The gate blocked {CLAIMS.injections_blocked} of {CLAIMS.injection_probes} prompt-injection probes across {CLAIMS.adversarial_packets} adversarial packets before scoring,
            for {CLAIMS.injection_resistance} resistance in the test suite.</dd>
        </div>
        <div>
          <dt>{FRAMEWORKS.length} standards, Policy Q&amp;A, and MCP App</dt>
          <dd>A clean-room NIST IR 8477 crosswalk maps {FRAMEWORKS.length} frameworks, with OSCAL 1.2.1 JSON and Tines exports.
            The workbench includes {KNOWLEDGE_CARDS.length} Policy Q&amp;A cards with a conflict linter and an Antigravity SEP-1865 MCP App
            in <code>mcp-app/</code>.</dd>
        </div>
      </dl>
    </section>
  );
}

export default function LandingPage({ onOpenConsole }: LandingPageProps): JSX.Element {
  const [theme, setTheme] = useState<Theme>(() => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  useLayoutEffect(() => {
    const id = location.hash.slice(1);
    if (['pitch', 'proof', 'architecture'].includes(id)) {
      document.getElementById(id)?.scrollIntoView({ behavior: 'instant' });
    }
  }, []);

  const openDemo = (testId?: string) => (
    <button type="button" className="folio-button folio-primary" data-testid={testId} onClick={() => onOpenConsole()}>
      Open live demo <ArrowRightIcon />
    </button>
  );

  return (
    <div className="folio-page proto-a-landing">
      <header className="folio-masthead">
        <div className="folio-width">
          <div className="folio-brand"><BrandMark width={34} height={34} />VendorAuditAI</div>
          <nav aria-label="On this page">
            <a href="#pitch">30s film</a>
            <a href="#proof">Live proof</a>
            <a href="#architecture">Architecture</a>
          </nav>
          <div className="folio-actions">
            <ThemeSwitch theme={theme} setTheme={setTheme} />
            {openDemo()}
          </div>
        </div>
      </header>

      <div className="cmd-ribbon">
        <div className="folio-width cmd-ribbon-inner">
          <span>Synthetic benchmark: {CLAIMS.packets_passed} test packets graded accurately · {CLAIMS.false_met_rate} false approvals · {PROBE_RATIO} attacks blocked · {FRAMEWORKS.length} standards</span>
          <a href="#proof">Try live quote gate <ArrowRightIcon /></a>
        </div>
      </div>

      <main className="folio-width">
        <section className="folio-hero cmd-hero" aria-labelledby="folio-title">
          <div className="cmd-hero-copy">
            <h1 id="folio-title">Every vendor security claim backed by <span>an exact quote.</span></h1>
            <p>VendorAuditAI checks vendor documents across {FRAMEWORKS.length} security standards, quarantines hidden document attacks before scoring, and recomputes assurance scores locally in your browser.</p>
            <p className="cmd-hero-creds" aria-label="Supported frameworks and author">
              <span className="cmd-creds-standards">NIST SP 800-53 · CSF 2.0 · SOC 2 · OSCAL 1.2.1 · Tines</span>
              <span className="cmd-creds-byline">Built by <strong>Michael Hoang</strong> · synthetic benchmark</span>
            </p>
            <div className="folio-actions">
              {openDemo('hero-open-console')}
              <a className="folio-button folio-watch" data-testid="hero-watch-pitch" href="#pitch">
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M4 2.8q0-1 1-.5l10 6.1q.9.6 0 1.2l-10 6.1q-1 .5-1-.5Z" fill="currentColor" />
                </svg>
                Watch 30s film
              </a>
            </div>
            <ProofLedger />
          </div>
          <HeroWorkbenchPreview onOpenConsole={() => onOpenConsole()} />
        </section>
        <PitchTheater />
        <InteractiveProofCard onOpenConsole={onOpenConsole} />
        <Architecture theme={theme} />
      </main>

      <footer className="folio-footer">
        <div className="folio-width">
          <div className="folio-colophon">
            <p className="folio-builder">
              <span>Built by <strong>Michael Hoang</strong></span>
              <span className="folio-dot" aria-hidden="true">·</span>
              <a href="https://github.com/MikeDominic92/vendor-audit-evidence-pipeline" target="_blank" rel="noopener noreferrer">GitHub</a>
              <span className="folio-dot" aria-hidden="true">·</span>
              <a href="https://mikedominic-portfolio-26.netlify.app" target="_blank" rel="noopener noreferrer">Portfolio</a>
            </p>
            <p className="folio-sample-note">
              Runs locally in your browser on synthetic sample vendor packets · zero external requests · no login required
            </p>
          </div>
          {openDemo()}
        </div>
      </footer>
    </div>
  );
}
