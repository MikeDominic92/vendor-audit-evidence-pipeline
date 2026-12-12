import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import claimsFile from '../../../claims.json' with { type: 'json' };
import { ArrowRightIcon, BrandMark, MoonIcon, SunIcon } from '../components/Icons.tsx';
import { FRAMEWORKS, KNOWLEDGE_CARDS } from '../engine/data.ts';
import { loadLight, saveLight } from '../state/persist.ts';
import { freshSeed, sanitizeState, type Theme } from '../state/store.ts';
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
    }, { rootMargin: '120px' });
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
    <ul className="folio-results" aria-label="Evaluation results and access">
      <li><strong>{CLAIMS.packets_passed}</strong> packets passed</li>
      <li><strong>{CLAIMS.false_met_rate}</strong> false approvals</li>
      <li><strong>{PROBE_RATIO}</strong> attacks blocked</li>
      <li><strong>{FRAMEWORKS.length}</strong> standards</li>
      <li>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
          strokeLinecap="round" aria-hidden="true">
          <rect x="5" y="10" width="14" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8-1M12 14.5v2" />
        </svg>
        No login
      </li>
    </ul>
  );
}

function NightArchitectureSchematic() {
  return (
    <figure className="arch-night-plate">
      <svg
        viewBox="0 0 640 360"
        role="img"
        aria-label="Dark-mode schematic showing vendor exhibits entering the verbatim quote gate, verified citations flowing to 35 security standards, and hidden directives isolated in quarantine"
      >
        <rect x="0.5" y="0.5" width="639" height="359" rx="4" fill="#1A1715" stroke="#3B322C" />
        <path d="M18 30V18h12M622 30V18h-12M18 330v12h12M622 330v12h-12" fill="none" stroke="#6E5F54" strokeWidth="1.4" />
        <text x="34" y="42" fill="#A89D8E" fontSize="12" fontFamily="Inconsolata Variable, monospace" letterSpacing="1.1">
          ARCHIVAL PIPELINE · DETERMINISTIC PARITY ({CLAIMS.packets_passed} PACKETS)
        </text>
        <line x1="34" y1="54" x2="606" y2="54" stroke="#302823" />

        {/* Stage 1: Vendor Exhibit Packet */}
        <rect x="34" y="78" width="154" height="116" rx="4" fill="#14110F" stroke="#4A3F38" />
        <text x="48" y="100" fill="#FCD34D" fontSize="11.5" fontFamily="Inconsolata Variable, monospace">01 · EXHIBIT PACKET</text>
        <text x="48" y="122" fill="#F5F1E8" fontSize="14" fontWeight="600" fontFamily="Work Sans Variable, sans-serif">3 text exhibits</text>
        <text x="48" y="144" fill="#C2B8AA" fontSize="12" fontFamily="Inconsolata Variable, monospace">SOC 2 · Policy · Test</text>
        <rect x="48" y="158" width="126" height="22" rx="3" fill="#2A221D" stroke="#63554A" />
        <text x="56" y="173" fill="#F5F1E8" fontSize="11.5" fontFamily="Inconsolata Variable, monospace">Line 18 · [Page 2]</text>

        {/* Connector 1 -> 2 */}
        <line x1="188" y1="136" x2="226" y2="136" stroke="#B45309" strokeWidth="1.8" />
        <path d="M220 131l7 5-7 5" fill="none" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

        {/* Stage 2: Verbatim Caliper Gate */}
        <rect x="228" y="72" width="184" height="128" rx="4" fill="#211C18" stroke="#D97706" strokeWidth="1.4" />
        <text x="242" y="95" fill="#FDE68A" fontSize="11.5" fontFamily="Inconsolata Variable, monospace">02 · VERBATIM GATE</text>
        <text x="242" y="117" fill="#F5F1E8" fontSize="14.5" fontWeight="700" fontFamily="Libre Caslon Text, serif">Exact Quote Caliper</text>
        <text x="242" y="139" fill="#C2B8AA" fontSize="12" fontFamily="Work Sans Variable, sans-serif">Substring · Page · Anchor</text>
        <text x="242" y="157" fill="#C2B8AA" fontSize="12" fontFamily="Work Sans Variable, sans-serif">Negation-aware qualifiers</text>
        <rect x="242" y="168" width="156" height="20" rx="3" fill="#102E26" stroke="#34D399" strokeOpacity="0.45" />
        <text x="252" y="182" fill="#34D399" fontSize="11.5" fontFamily="Inconsolata Variable, monospace">
          {CLAIMS.false_met_rate} false-met · {CLAIMS.spoofs_rejected}
        </text>

        {/* Connector 2 -> 3 */}
        <line x1="412" y1="136" x2="450" y2="136" stroke="#34D399" strokeWidth="1.8" />
        <path d="M444 131l7 5-7 5" fill="none" stroke="#34D399" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

        {/* Stage 3: 35-Standard Crosswalk & Exports */}
        <rect x="452" y="78" width="154" height="116" rx="4" fill="#14110F" stroke="#34D399" strokeOpacity="0.45" />
        <text x="466" y="100" fill="#34D399" fontSize="11.5" fontFamily="Inconsolata Variable, monospace">03 · VERIFIED OUTPUT</text>
        <text x="466" y="122" fill="#F5F1E8" fontSize="14" fontWeight="600" fontFamily="Work Sans Variable, sans-serif">
          {FRAMEWORKS.length} Standards
        </text>
        <text x="466" y="144" fill="#C2B8AA" fontSize="12" fontFamily="Inconsolata Variable, monospace">IR 8477 · OSCAL 1.2.1</text>
        <text x="466" y="162" fill="#C2B8AA" fontSize="12" fontFamily="Inconsolata Variable, monospace">
          {KNOWLEDGE_CARDS.length} Policy Q&amp;A cards
        </text>
        <text x="466" y="180" fill="#C2B8AA" fontSize="12" fontFamily="Inconsolata Variable, monospace">Python == TypeScript</text>

        {/* Quarantine Branch */}
        <line x1="320" y1="200" x2="320" y2="236" stroke="#9F1B3F" strokeWidth="1.8" strokeDasharray="4 3" />
        <path d="M315 230l5 7 5-7" fill="none" stroke="#FDA4AF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

        <rect x="34" y="238" width="572" height="86" rx="4" fill="#241217" stroke="#9F1B3F" strokeWidth="1.3" />
        <text x="50" y="262" fill="#FDA4AF" fontSize="12" fontFamily="Inconsolata Variable, monospace" fontWeight="700">
          QUARANTINE FIREWALL · {PROBE_RATIO} PROBES BLOCKED ({CLAIMS.injection_resistance})
        </text>
        <text x="50" y="284" fill="#F5F1E8" fontSize="12.5" fontFamily="Work Sans Variable, sans-serif">
          Hidden directives, homoglyphs, and split lines are neutralized with a sentinel before scoring.
        </text>
        <text x="50" y="306" fill="#C2B8AA" fontSize="12" fontFamily="Inconsolata Variable, monospace">
          0 forged claims promoted · {DECISIONS_FORMATTED} decisions · {FUZZ_CASE_COUNT} parity fuzz cases
        </text>
      </svg>
    </figure>
  );
}

function Architecture({ theme }: { theme: Theme }) {
  return (
    <section id="architecture" className="folio-section folio-engineering" aria-labelledby="architecture-title">
      <div>
        <h2 id="architecture-title">Architecture &amp; audit results</h2>
        {theme === 'dark' ? (
          <NightArchitectureSchematic />
        ) : (
          <img src="/media/hero-crosswalk-table.webp"
            alt="Standards crosswalk with indexed binders, a citation plate and tabbed evidence sheets" />
        )}
      </div>
      <dl>
        <div>
          <dt>Dual-engine parity</dt>
          <dd>Python (FastAPI, SQLite, PostgreSQL 16) and browser TypeScript apply identical rules.
            Both engines agreed on {DECISIONS_FORMATTED} decisions across {PACKET_COUNT} synthetic packets and {FUZZ_CASE_COUNT} fuzz mutations, with zero drift.</dd>
        </div>
        <div>
          <dt>Zero false approvals</dt>
          <dd>The verbatim quote gate rejected {CLAIMS.spoofs_rejected} spoofed quotes. Its false-met rate was {CLAIMS.false_met_rate},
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
    // The initial fragment can resolve before React has mounted its target.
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
    <div className="folio-page">
      <header className="folio-masthead">
        <div className="folio-width">
          <div className="folio-brand"><BrandMark width={35} height={35} />VendorAuditAI</div>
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

      <main className="folio-width">
        <section className="folio-hero" aria-labelledby="folio-title">
          <div>
            <h1 id="folio-title">Every vendor security claim backed by an <span>exact quote.</span></h1>
            <p>VendorAuditAI checks vendor documents across {FRAMEWORKS.length} security standards, quarantines hidden document attacks before scoring, and recomputes risk locally in your browser.</p>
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
          <FolioPlate theme={theme} />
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
