import { useEffect, useRef, useState } from 'react';
import { ShieldAlertIcon } from '../../components/Icons.tsx';
import type { Theme } from '../../state/store.ts';
import { buildFolioScene } from './buildFolioScene.ts';

const modes = [
  { name: 'Quote lock', description: 'The lens aligns with the exact quote on Line 18.' },
  { name: 'Attack quarantine', description: 'The red directive is isolated in the side tray before scoring.' },
  { name: '35-standard strata', description: 'Five indexed layers organize the 35 security standards.' },
];

function ModeSymbol({ index }: { index: number }) {
  if (index === 1) return <ShieldAlertIcon />;
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {index === 0
        ? <path d="M7 3H3v4m10-4h4v4M3 13v4h4m10-4v4h-4M6 9h3v2H6Zm6 0h2v2h-2Z" />
        : <path d="m10 2 8 4-8 4-8-4Zm-8 8 8 4 8-4M2 14l8 4 8-4" />}
    </svg>
  );
}

export default function ArchivalFolioStage({ theme }: { theme: Theme }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const view = useRef({ theme, mode });
  const invalidate = useRef<() => void>(() => {});

  useEffect(() => {
    view.current = { theme, mode };
    invalidate.current();
  }, [theme, mode]);

  useEffect(() => {
    const element = canvas.current;
    if (!element || unavailable) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const fine = matchMedia('(pointer: fine)');
    let scene: ReturnType<typeof buildFolioScene> | undefined;
    let inView = false;
    let stopped = false;
    let frame = 0;
    let lastTime = 0;
    let targetYaw = 0;
    let targetPitch = 0;
    let yaw = 0, pitch = 0, quarantine = 0, strata = 0;

    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
    }

    function fail() {
      stopped = true;
      stop();
      setUnavailable(true);
    }

    function draw(now: number) {
      frame = 0;
      if (!element || !inView || document.hidden || stopped) return;
      try {
        scene ??= buildFolioScene(element);
        const { theme, mode } = view.current;
        const delta = lastTime ? now - lastTime : 16;
        const ease = reduced.matches ? 1 : 1 - Math.exp(-delta / 110);
        lastTime = now;
        let moving = false;
        function approach(current: number, target: number) {
          const next = current + (target - current) * ease;
          if (Math.abs(target - next) < 0.001) return target;
          moving = true;
          return next;
        }
        yaw = approach(yaw, targetYaw);
        pitch = approach(pitch, targetPitch);
        quarantine = approach(quarantine, mode === 1 ? 1 : 0);
        strata = approach(strata, mode === 2 ? 1 : 0);
        scene.draw({ theme, yaw, pitch, quarantine, strata });
        element.dataset.ready = 'true';
        if (moving) schedule();
        else lastTime = 0;
      } catch {
        fail();
      }
    }

    function schedule() {
      if (stopped || !inView || document.hidden) return stop();
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function move(event: PointerEvent) {
      if (reduced.matches || !fine.matches || event.pointerType === 'touch') return;
      const rect = element!.getBoundingClientRect();
      const offset = (value: number) => Math.max(-1, Math.min(1, value * 2 - 1));
      targetYaw = offset((event.clientX - rect.left) / rect.width) * 6;
      targetPitch = offset((event.clientY - rect.top) / rect.height) * 4;
      schedule();
    }

    function reset() {
      targetYaw = targetPitch = 0;
      schedule();
    }

    invalidate.current = schedule;
    const visibility = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      schedule();
    });
    if (visibility) visibility.observe(element);
    else inView = true;
    const resize = new ResizeObserver(schedule);
    resize.observe(element);
    element.addEventListener('webglcontextlost', fail);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerleave', reset);
    reduced.addEventListener('change', reset);
    fine.addEventListener('change', reset);
    document.addEventListener('visibilitychange', schedule);
    schedule();

    return () => {
      stopped = true;
      stop();
      invalidate.current = () => {};
      visibility?.disconnect();
      resize.disconnect();
      element.removeEventListener('webglcontextlost', fail);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerleave', reset);
      reduced.removeEventListener('change', reset);
      fine.removeEventListener('change', reset);
      document.removeEventListener('visibilitychange', schedule);
      scene?.dispose();
    };
  }, [unavailable]);

  return (
    <>
      {!unavailable && <canvas ref={canvas} aria-hidden="true" />}
      <div role="group" className="folio-modes" aria-label="Evidence folio view">
        {modes.map(({ name }, index) => (
          <button type="button" key={name} onClick={() => setMode(index)} aria-pressed={mode === index}>
            <ModeSymbol index={index} />{name}
          </button>
        ))}
      </div>
      <figcaption className={unavailable ? 'folio-description' : 'visually-hidden'} aria-live="polite">
        {modes[mode].description}
      </figcaption>
    </>
  );
}
