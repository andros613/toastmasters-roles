import { crutchWords, totalFillers, type DkState } from '../../lib/distractions';
import { RowMenu } from '../RowMenu';

interface Props {
  state: DkState;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onMove: (id: string, delta: -1 | 1) => void;
  onDelete: (id: string) => void;
}

/** The agenda, Timer-style: + adds below the selected speaker, "⋯" moves or deletes. Rows show totals and crutch words. */
export function DkSpeakerList({ state, onSelect, onAdd, onMove, onDelete }: Props) {
  return (
    <aside className="speakers" aria-label="Speakers">
      <div className="row between">
        <h2>Speakers</h2>
        <button type="button" className="add" aria-label="Add speaker" title="Add a speaker below the selected one" onClick={onAdd}>
          +
        </button>
      </div>
      {state.speakers.length === 0 && <p className="muted">No speakers yet. Click + to add one.</p>}
      <ol>
        {state.speakers.map((sp, i) => {
          const active = sp.id === state.activeSpeakerId;
          const total = totalFillers(state, sp);
          const crutch = crutchWords(state, sp);
          return (
            <li
              key={sp.id}
              data-testid="dk-speaker-row"
              data-name={sp.name}
              data-crutch={crutch.length > 0 ? 'true' : 'false'}
              className={`speaker-row${active ? ' active' : ''}`}
            >
              <button type="button" className="select" onClick={() => onSelect(sp.id)} aria-current={active || undefined}>
                <span className="who">
                  <span className="name">{sp.name || '(no name)'}</span>
                  <span className="meta">
                    <span className="dk-total">
                      {total} filler{total === 1 ? '' : 's'}
                    </span>
                    {sp.wod > 0 && <span className="wod-chip">Word of the Day ×{sp.wod}</span>}
                    {crutch.length > 0 && (
                      <span className="crutch-chip">
                        crutch word{crutch.length === 1 ? '' : 's'}: {crutch.map((w) => w.text).join(', ')}
                      </span>
                    )}
                  </span>
                </span>
              </button>
              <RowMenu
                label={`Actions for ${sp.name || '(no name)'}`}
                items={[
                  { label: 'Move up', disabled: i === 0, onSelect: () => onMove(sp.id, -1) },
                  { label: 'Move down', disabled: i === state.speakers.length - 1, onSelect: () => onMove(sp.id, 1) },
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
