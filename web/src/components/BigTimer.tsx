import { useEffect, useRef, useState } from 'react';
import { phaseAt, type Phase } from '../lib/limits';
import { elapsedSec, isRunning, type Speaker } from '../lib/session';
import { formatDuration } from '../lib/time';

export const PHASE_LABEL: Record<Phase, string> = {
  none: '—',
  green: 'GREEN',
  yellow: 'YELLOW',
  red: 'RED',
  end: 'OVER TIME',
};

interface Props {
  speaker: Speaker;
  presetLabel: string;
  now: number;
  onStart: () => void;
  onStop: () => void;
  onReset: () => void;
  /** Ad-hoc mode: marked NOT SAVED (also in Present mode) and drawn with a dashed border. */
  unsaved?: boolean;
}

export function BigTimer({ speaker, presetLabel, now, onStart, onStop, onReset, unsaved = false }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [presenting, setPresenting] = useState(false);
  const sec = elapsedSec(speaker, now);
  const phase = phaseAt(speaker.limits, sec);
  const running = isRunning(speaker);

  // Leave presentation mode on Escape or when the browser exits fullscreen.
  useEffect(() => {
    if (!presenting) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPresenting(false);
    const onFs = () => !document.fullscreenElement && setPresenting(false);
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, [presenting]);

  const present = async () => {
    setPresenting(true);
    try {
      await ref.current?.requestFullscreen?.();
    } catch {
      // Fullscreen refused (e.g. Safari/iframe): the CSS presenting layout still fills the window.
    }
  };
  const exitPresent = async () => {
    setPresenting(false);
    if (document.fullscreenElement) await document.exitFullscreen();
  };

  return (
    <div
      ref={ref}
      data-testid="big-timer"
      data-phase={phase}
      className={`big-timer phase-${phase}${presenting ? ' presenting' : ''}${unsaved ? ' unsaved' : ''}`}
    >
      <div className="bt-head">
        <span className="bt-name">{speaker.name}</span>
        <span className="bt-type">{presetLabel}</span>
        {unsaved && <span className="unsaved-tag">NOT SAVED</span>}
      </div>
      <div className="bt-display" data-testid="timer-display" aria-live="off">
        {formatDuration(sec)}
      </div>
      <div className={`bt-phase${phase === 'end' ? ' overtime-badge' : ''}`} data-testid="phase-label">
        {PHASE_LABEL[phase]}
      </div>
      <div className="bt-controls">
        {running ? (
          <button type="button" className="primary big" onClick={onStop}>
            Stop
          </button>
        ) : (
          <button type="button" className="primary big" onClick={onStart}>
            Start
          </button>
        )}
        <button type="button" onClick={onReset} disabled={running || speaker.segments.length === 0}>
          Reset
        </button>
        {presenting ? (
          <button type="button" onClick={exitPresent}>
            Exit present
          </button>
        ) : (
          <button type="button" onClick={present}>
            Present
          </button>
        )}
      </div>
    </div>
  );
}
