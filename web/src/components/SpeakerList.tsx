import { phaseAt } from '../lib/limits';
import { elapsedSec, isRunning, presetLabel, type Session } from '../lib/session';
import { formatDuration } from '../lib/time';
import { RowMenu } from './RowMenu';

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
                    {!sp.name.trim().toLowerCase().startsWith(type.trim().toLowerCase()) && <span className="type">{type}</span>}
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
              <RowMenu
                label={`Actions for ${sp.name || '(no name)'}`}
                items={[
                  { label: 'Move up', disabled: i === 0, onSelect: () => onMove(sp.id, -1) },
                  { label: 'Move down', disabled: i === session.speakers.length - 1, onSelect: () => onMove(sp.id, 1) },
                  { label: 'Delete…', danger: true, onSelect: () => onDelete(sp.id) },
                ]}
              />
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
