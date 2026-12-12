import { useEffect, useRef, useState } from 'react';
import { PauseIcon } from '../../components/Icons.tsx';

const cues = [
  { start: 0.25, end: 5.45, text: 'Vendor questionnaires get rubber-stamped on trust, while documents can hide attacks that trick AI.' },
  { start: 5.53, end: 11.70, text: 'VendorAuditAI stops both. Run an audit, and hidden instructions are quarantined before scoring begins.' },
  { start: 11.78, end: 18.08, text: 'Every passing check demands an exact quote from the document. Delete one line, and the risk score drops live.' },
  { start: 18.16, end: 26.18, text: 'Built in Python and TypeScript: 30 audits, zero false approvals, 13 attacks blocked, 35 standards, Policy Q&A.' },
  { start: 26.26, end: 30, text: 'Try the live demo in your browser. No login.' },
];
const chapters = [
  { start: 0, time: '00:00', title: 'Hidden document attack' },
  { start: 5.49, time: '00:05', title: 'Live quarantine' },
  { start: 11.75, time: '00:12', title: 'Quote gate and score drop' },
  { start: 18.11, time: '00:18', title: '30/30 proof and 35 standards' },
];

function clock(seconds: number) {
  return '0:' + String(Math.floor(seconds)).padStart(2, '0');
}

export default function PitchTheater() {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const film = video.current!;
    const track = film.textTracks[0];
    // Keep cue events, but draw words below the picture. Hold the closing cue through the end slate.
    track.mode = 'hidden';
    const sync = () => setTime(film.currentTime);
    const onFullscreen = () => setFullscreen(document.fullscreenElement === frame.current);
    track.addEventListener('cuechange', sync);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      track.removeEventListener('cuechange', sync);
      document.removeEventListener('fullscreenchange', onFullscreen);
    };
  }, []);

  async function togglePlayback() {
    const film = video.current!;
    setError('');
    if (!film.paused) return film.pause();
    try {
      await film.play();
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError('Playback unavailable. Read the full transcript below.');
      }
    }
  }

  async function toggleFullscreen() {
    const film = video.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (frame.current?.requestFullscreen) await frame.current.requestFullscreen();
      else if (film.webkitEnterFullscreen) {
        const track = film.textTracks[0];
        track.mode = captions ? 'showing' : 'disabled';
        film.addEventListener('webkitendfullscreen', () => { track.mode = 'hidden'; }, { once: true });
        film.webkitEnterFullscreen();
      } else setError('Fullscreen is unavailable in this browser.');
    } catch {
      film.textTracks[0].mode = 'hidden';
      setError('Fullscreen is unavailable in this browser.');
    }
  }

  function seek(seconds: number) {
    video.current!.currentTime = seconds;
    setTime(seconds);
  }

  const cue = cues.find(({ start, end }) => time >= start && time < end);
  const chapter = chapters.findLastIndex(({ start }) => time >= start);

  return (
    <section id="pitch" className="folio-section" aria-labelledby="pitch-title">
      <h2 id="pitch-title">Watch VendorAuditAI in 30 seconds</h2>
      <p className="folio-subtitle">Real live-software walkthrough: hidden document attack, live quarantine, deleting one line to drop the risk score, 30/30 eval, 35 standards, and Policy Q&amp;A.</p>
      <div className="pitch-layout">
        <div className="pitch-frame" ref={frame}>
          <video ref={video} aria-label="VendorAuditAI walkthrough" preload="metadata"
            poster="/media/vendor-audit-pitch.webp" playsInline data-testid="pitch-video"
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
            onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
            onSeeked={(event) => setTime(event.currentTarget.currentTime)}
            onVolumeChange={(event) => setMuted(event.currentTarget.muted)}>
            <source src="/media/vendor-audit-pitch.mp4" type="video/mp4" />
            <source src="/media/vendor-audit-pitch.webm" type="video/webm" />
            <track default kind="captions" src="/media/vendor-audit-pitch.en.vtt" srcLang="en" label="English" />
          </video>
          <div className="pitch-controls">
            <button type="button" className="pitch-play" onClick={togglePlayback}>
              {playing ? <PauseIcon /> : (
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M4 2v14l12-7z" fill="currentColor" />
                </svg>
              )}
              {playing ? 'Pause' : 'Play'}
            </button>
            <input type="range" min="0" max="30" step="0.05" value={time} aria-label="Seek through film"
              aria-valuetext={`${clock(time)} of 0:30`} onChange={(event) => seek(event.currentTarget.valueAsNumber)} />
            <span className="pitch-clock">{clock(time)} / 0:30</span>
            <button type="button" onClick={() => { video.current!.muted = !muted; }} aria-label={muted ? 'Unmute' : 'Mute'}>
              <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 9h4l5-4v14l-5-4H3Z" />
                <path d={muted ? 'm16 9 6 6m0-6-6 6' : 'M15 8q4 4 0 8m3-11q7 7 0 14'} />
              </svg>
              <span>{muted ? 'Unmute' : 'Mute'}</span>
            </button>
            <button type="button" aria-label="Captions" aria-pressed={captions} onClick={() => setCaptions(!captions)}>
              <svg width="23" height="22" viewBox="0 0 24 22" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <rect x="1.5" y="3.5" width="21" height="15" rx="2" />
                <path d="M10.5 9a3.3 3.3 0 1 0 0 4m8-4a3.3 3.3 0 1 0 0 4" />
              </svg>
              <span>Captions</span>
            </button>
            <button type="button" onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
              <svg width="21" height="21" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <path d={fullscreen ? 'M7 2v5H2m11-5v5h5M2 13h5v5m6 0v-5h5' : 'M2 7V2h5m6 0h5v5M2 13v5h5m6 0h5v-5'} />
              </svg>
            </button>
          </div>
          {captions && <div className="pitch-captions" data-poster={!playing && time === 0}>{cue?.text}</div>}
          {error && <p className="pitch-error" role="status">{error}</p>}
        </div>
        <div className="pitch-index">
          <h3>Film chapters</h3>
          {chapters.map(({ start, time, title }, index) => (
            <button key={time} type="button" data-testid={`pitch-chapter-${index + 1}`}
              aria-current={index === chapter ? 'time' : undefined} onClick={() => seek(start)}>
              <span>{time}</span>{title}
            </button>
          ))}
          <details data-testid="pitch-transcript">
            <summary>Full transcript</summary>
            {cues.map(({ start, text }) => <p key={start}>{text}</p>)}
          </details>
        </div>
      </div>
    </section>
  );
}
