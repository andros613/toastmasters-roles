import { phaseAt } from '../lib/limits';
import { elapsedSec, isRunning, presetLabel, type Session } from '../lib/session';
import { formatDuration } from '../lib/time';

interface Props {
  session: Session;
  now: number;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onMove: (id: string, delta: -1 | 1) => void;
  onDelete: (id: string) => void;
}

export function SpeakerList({ session, now, onSelect, onAdd, onMove, onDelete }: Props) {
  return (
    <aside className="speakers" aria-label="Speakers">
      <div className="row between">
        <h2>Speakers</h2>
        <button type="button" className="add" aria-label="Add speaker" title="Add a speaker below the selected one" onClick={onAdd}>
          +
        </button>
      </div>
      {session.speakers.length === 0 && <p className="muted">No speakers yet. Click + to add one.</p>}
      <ol>
        {session.speakers.map((sp, i) => {
          const sec = elapsedSec(sp, now);
          const running = isRunning(sp);
          const active = sp.id === session.activeSpeakerId;
          const type = presetLabel(session, sp);
          return (
            <li
              key={sp.id}
              data-testid="speaker-row"
              data-running={running ? 'true' : 'false'}
              className={`speaker-row${active ? ' active' : ''}`}
            >
              <button type="button" className="select" onClick={() => onSelect(sp.id)} aria-current={active || undefined}>
                <span className={`dot phase-${sp.segments.length ? phaseAt(sp.limits, sec) : 'none'}`} aria-hidden />
                <span className="who">
                  <span className="name">{sp.name || '(no name)'}</span>
                  <span className="meta">
                    {type.trim().toLowerCase() !== sp.name.trim().toLowerCase() && <span className="type">{type}</span>}
                    <span className="chips" aria-label={`Green ${formatDuration(sp.limits.green)}, yellow ${formatDuration(sp.limits.yellow)}, red ${formatDuration(sp.limits.red)}`}>
                      {(['green', 'yellow', 'red'] as const).map((k) => (
                        <span key={k} className={`chip chip-${k}`} data-testid="limit-chip">
                          {formatDuration(sp.limits[k])}
                        </span>
                      ))}
                    </span>
                  </span>
                </span>
                <span className="time">
                  {formatDuration(sec)}
                  {running && <span className="live"> ●</span>}
                </span>
              </button>
              <span className="row-actions">
                <button type="button" aria-label={`Move ${sp.name} up`} disabled={i === 0} onClick={() => onMove(sp.id, -1)}>
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Move ${sp.name} down`}
                  disabled={i === session.speakers.length - 1}
                  onClick={() => onMove(sp.id, 1)}
                >
                  ↓
                </button>
                <button type="button" aria-label={`Delete ${sp.name}`} onClick={() => onDelete(sp.id)}>
                  ✕
                </button>
              </span>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
