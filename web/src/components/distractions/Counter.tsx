import {
  WOD_TARGET,
  countOf,
  crutchWords,
  isCrutch,
  lastTap,
  targetLabel,
  totalFillers,
  type DkAction,
  type DkSpeaker,
  type DkState,
} from '../../lib/distractions';

interface Props {
  state: DkState;
  speaker: DkSpeaker;
  dispatch: (a: DkAction) => void;
}

/** The per-speaker view: one big tap target per filler word, the Word of the Day, undo and notes. */
export function Counter({ state, speaker: sp, dispatch }: Props) {
  const i = state.speakers.findIndex((x) => x.id === sp.id);
  const prev = state.speakers[i - 1];
  const next = state.speakers[i + 1];
  const total = totalFillers(state, sp);
  const crutch = crutchWords(state, sp);
  const last = lastTap(state, sp.id);
  const wodWord = state.wordOfTheDay.word.trim();
  const tap = (target: string) => dispatch({ type: 'tap', id: sp.id, target });
  const untap = (target: string) => dispatch({ type: 'untap', id: sp.id, target });

  return (
    <section className="counter" data-testid="counter" aria-label={`Counts for ${sp.name || 'this speaker'}`}>
      <div className="counter-head">
        <button
          type="button"
          className="nav"
          aria-label="Previous speaker"
          title={prev ? `Previous: ${prev.name}` : undefined}
          disabled={!prev}
          onClick={() => prev && dispatch({ type: 'select', id: prev.id })}
        >
          ‹
        </button>
        <div className="field grow">
          <label htmlFor="dk-speaker-name">Speaker name</label>
          <input
            id="dk-speaker-name"
            value={sp.name}
            onChange={(e) => dispatch({ type: 'renameSpeaker', id: sp.id, name: e.target.value })}
          />
        </div>
        <button
          type="button"
          className="nav"
          aria-label="Next speaker"
          title={next ? `Next: ${next.name}` : undefined}
          disabled={!next}
          onClick={() => next && dispatch({ type: 'select', id: next.id })}
        >
          ›
        </button>
      </div>

      {state.words.length === 0 && <p className="muted">No filler words. Add some in Settings.</p>}
      <div className="word-grid">
        {state.words.map((w) => {
          const n = countOf(sp, w.id);
          const hot = isCrutch(state, n);
          return (
            <div
              key={w.id}
              className={`word-tile${hot ? ' crutch' : ''}`}
              data-testid="word-tile"
              data-word={w.text}
              data-count={n}
              data-crutch={hot ? 'true' : 'false'}
            >
              <button type="button" className="tap" data-testid="tap" aria-label={`${w.text}: ${n}${hot ? ', crutch word' : ''}. Add one.`} onClick={() => tap(w.id)}>
                <span className="word">{w.text}</span>
                <span className="count" data-testid="count">
                  {n}
                </span>
                {hot && <span className="crutch-label">crutch word</span>}
              </button>
              <button
                type="button"
                className="untap"
                data-testid="untap"
                aria-label={`Remove one "${w.text}"`}
                title={`Remove one "${w.text}"`}
                disabled={n === 0}
                onClick={() => untap(w.id)}
              >
                −
              </button>
            </div>
          );
        })}
      </div>

      <div className={`word-tile wod-tile${sp.wod > 0 ? ' used' : ''}`} data-testid="wod-tile" data-used={sp.wod > 0 ? 'true' : 'false'}>
        <button
          type="button"
          className="tap"
          data-testid="tap"
          aria-label={`Word of the Day${wodWord ? ` "${wodWord}"` : ''}: ${sp.wod}. Add one.`}
          onClick={() => tap(WOD_TARGET)}
        >
          <span className="wod-kicker">Word of the Day{sp.wod > 0 ? ' ✓ used' : ''}</span>
          <span className="count" data-testid="count">
            {sp.wod}
          </span>
          <span className="word">{wodWord || <span className="muted">not set (see Settings)</span>}</span>
        </button>
        <button
          type="button"
          className="untap"
          data-testid="untap"
          aria-label="Remove one Word of the Day use"
          title="Remove one Word of the Day use"
          disabled={sp.wod === 0}
          onClick={() => untap(WOD_TARGET)}
        >
          −
        </button>
      </div>

      <div className="row between wrap counter-foot">
        <span data-testid="filler-total">
          Fillers: <strong>{total}</strong>
          {crutch.length > 0 && (
            <>
              {' · '}
              <span className="crutch-chip">crutch word{crutch.length === 1 ? '' : 's'}: {crutch.map((w) => w.text).join(', ')}</span>
            </>
          )}
        </span>
        <button type="button" disabled={!last} onClick={() => dispatch({ type: 'undo', id: sp.id })}>
          ↶ Undo last tap{last ? ` (${targetLabel(state, last.target)})` : ''}
        </button>
      </div>

      <div className="field">
        <label htmlFor="dk-notes">Notes &amp; interesting language</label>
        <textarea
          id="dk-notes"
          rows={4}
          value={sp.notes}
          placeholder="Interesting words and phrases, good language, grammar slips…"
          onChange={(e) => dispatch({ type: 'setNotes', id: sp.id, notes: e.target.value })}
        />
      </div>
    </section>
  );
}
