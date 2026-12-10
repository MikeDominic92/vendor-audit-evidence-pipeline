import { Popover } from '@base-ui/react/popover';
import { useRef, useState } from 'react';
import { DownloadIcon, RestoreIcon, SlidersIcon, UploadIcon } from './Icons.tsx';

interface Props {
  onReset: () => Promise<void>;
  onExport: () => void;
  onImport: (text: string) => string | null;
}

export function UtilityMenu({ onReset, onExport, onImport }: Props) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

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
    <Popover.Root open={open} onOpenChange={(o) => { setOpen(o); if (o) setNote(null); }}>
      <Popover.Trigger className="ctl-btn ctl-utility" aria-label="Utilities: reset, export or import state">
        <SlidersIcon />
        <span className="ctl-text">Utilities</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner className="pop-positioner" side="top" align="start" sideOffset={10} collisionPadding={12}>
          <Popover.Popup className="glass-popover" data-testid="utility-popover">
            <Popover.Title className="pop-title">Local workspace state</Popover.Title>
            <Popover.Description className="pop-desc">Everything stays in this browser profile. Nothing leaves the page.</Popover.Description>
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
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
