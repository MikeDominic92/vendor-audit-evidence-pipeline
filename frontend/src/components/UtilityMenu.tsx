import { Popover } from '@base-ui/react/popover';
import { useLayoutEffect, useRef, useState } from 'react';
import { DownloadIcon, JumpIcon, RestoreIcon, SlidersIcon, UploadIcon } from './Icons.tsx';

const OPEN_MS = 250;
const CLOSE_MS = 200;
const OPEN_EASE = 'cubic-bezier(0.22, 1.12, 0.36, 1)';
const CLOSE_EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';
const PORTFOLIO_HUB_URL = 'https://6b1a2570c74087c2aa3ba576--mikedominic-portfolio-26.netlify.app/';

function prefersReducedMotion(): boolean {
  return (
    document.documentElement.matches('.stop-motion') ||
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

function flipFrame(a: DOMRect, b: DOMRect): { translate: string; scale: string } {
  const bw = Math.max(1, b.width);
  const bh = Math.max(1, b.height);
  const dx = Math.round(a.left + (a.width - bw) / 2 - b.left);
  const dy = Math.round(a.top + (a.height - bh) / 2 - b.top);
  const sx = Math.max(0.16, a.width / bw);
  const sy = Math.max(0.16, a.height / bh);
  return { translate: `${dx}px ${dy}px 0`, scale: `${sx} ${sy}` };
}

interface Props {
  onReset: () => Promise<void>;
  onExport: () => void;
  onImport: (text: string) => string | null;
}

export function UtilityMenu({ onReset, onExport, onImport }: Props) {
  const [open, setOpen] = useState(false);
  const [lgState, setLgState] = useState<'closed' | 'open' | 'closing'>('closed');
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<Popover.Root.Actions>(null);
  const animRef = useRef<Animation | null>(null);
  const seqRef = useRef(0);

  useLayoutEffect(() => {
    if (!open) return;
    const popup = popupRef.current;
    const trigger = triggerRef.current;
    if (!popup || !trigger) return;
    if (prefersReducedMotion() || typeof popup.animate !== 'function') {
      popup.style.opacity = '';
      return;
    }

    const id = ++seqRef.current;
    animRef.current?.cancel();
    animRef.current = null;
    popup.style.opacity = '0';
    let raf2 = 0;

    const runMorph = () => {
      if (seqRef.current !== id) {
        popup.style.opacity = '';
        return;
      }
      popup.style.opacity = '';
      const tr = trigger.getBoundingClientRect();
      const pr = popup.getBoundingClientRect();
      const anim = popup.animate(
        [
          { ...flipFrame(tr, pr), opacity: 0.55 },
          { translate: '0px 0px 0', scale: '1 1', opacity: 1 },
        ],
        { duration: OPEN_MS, easing: OPEN_EASE, fill: 'none' },
      );
      animRef.current = anim;
      void anim.finished.then(() => {
        if (seqRef.current === id) {
          anim.cancel();
          animRef.current = null;
        }
      }).catch(() => {});
    };

    const raf1 = requestAnimationFrame(() => {
      if (seqRef.current !== id) {
        popup.style.opacity = '';
        return;
      }
      const prCheck = popup.getBoundingClientRect();
      if (prCheck.left === 0 && prCheck.top === 0) raf2 = requestAnimationFrame(runMorph);
      else runMorph();
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      popup.style.opacity = '';
    };
  }, [open]);

  function handleOpenChange(nextOpen: boolean, details: Popover.Root.ChangeEventDetails) {
    const id = ++seqRef.current;
    animRef.current?.cancel();
    animRef.current = null;

    if (nextOpen) {
      setOpen(true);
      setLgState('open');
      setNote(null);
      return;
    }

    setOpen(false);
    const popup = popupRef.current;
    const trigger = triggerRef.current;
    if (!popup || !trigger || prefersReducedMotion() || typeof popup.animate !== 'function') {
      setLgState('closed');
      return;
    }

    details.preventUnmountOnClose();
    setLgState('closing');
    const tr = trigger.getBoundingClientRect();
    const pr = popup.getBoundingClientRect();
    const anim = popup.animate(
      [
        { translate: '0px 0px 0', scale: '1 1', opacity: 1 },
        { ...flipFrame(tr, pr), opacity: 0 },
      ],
      { duration: CLOSE_MS, easing: CLOSE_EASE, fill: 'forwards' },
    );
    animRef.current = anim;
    void anim.finished.then(() => {
      if (seqRef.current !== id) return;
      anim.cancel();
      animRef.current = null;
      setLgState('closed');
      actionsRef.current?.unmount();
    }).catch(() => {});
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5_000_000) {
      setNote({ kind: 'error', text: 'Import refused: file is larger than 5 MB.' });
      return;
    }
    const error = onImport(await file.text());
    setNote(error ? { kind: 'error', text: error } : { kind: 'ok', text: `Imported ${file.name}.` });
  }

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange} actionsRef={actionsRef}>
      <Popover.Trigger
        ref={triggerRef}
        className="ctl-btn ctl-utility"
        aria-label="Utilities: reset, export or import state"
        data-glass-morphing={open ? 'true' : undefined}
      >
        <span className="lg-trigger-face">
          <SlidersIcon />
          <span className="ctl-text">Utilities</span>
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          className="pop-positioner"
          side="top"
          align="start"
          sideOffset={({ anchor }) => -anchor.height}
          collisionPadding={12}
        >
          <Popover.Popup
            ref={popupRef}
            className="glass-popover"
            data-lg-state={lgState}
            data-testid="utility-popover"
          >
            <div className="lg-popover-content">
              <div className="pop-head">
                <Popover.Title className="pop-title">Local workspace state</Popover.Title>
                <Popover.Description className="pop-desc">Everything stays in this browser profile. Nothing leaves the page.</Popover.Description>
              </div>
              <div className="pop-actions">
                <button type="button" className="pop-item" onClick={async () => { await onReset(); setNote({ kind: 'ok', text: 'Seed 20261207 restored.' }); }}>
                  <RestoreIcon /> Reset Demo
                </button>
                <button type="button" className="pop-item" onClick={() => { onExport(); setNote({ kind: 'ok', text: 'State exported.' }); }}>
                  <DownloadIcon /> Export State (.json)
                </button>
                <button type="button" className="pop-item" onClick={() => fileRef.current?.click()}>
                  <UploadIcon /> Import State (.json)
                </button>
                <input ref={fileRef} type="file" accept="application/json,.json" className="visually-hidden" tabIndex={-1} aria-label="Choose a state file to import" data-testid="import-input" onChange={handleFile} />
              </div>
              {note && (
                <p className={`pop-note ${note.kind}`} role={note.kind === 'error' ? 'alert' : 'status'}>{note.text}</p>
              )}
              <hr className="pop-divider" />
              <a
                href={PORTFOLIO_HUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="pop-item pop-hub-link"
                data-hub-link="true"
              >
                <span>← Portfolio Hub (6 Systems)</span>
                <JumpIcon className="pop-ext-icon" />
              </a>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
