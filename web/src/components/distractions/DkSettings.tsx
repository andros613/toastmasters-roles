import { useState } from 'react';
import {
  CRUTCH_THRESHOLD_MAX,
  validateWordText,
  type DkAction,
  type DkState,
  type FillerWord,
} from '../../lib/distractions';
import { RowMenu } from '../RowMenu';

interface Props {
  state: DkState;
  dispatch: (a: DkAction) => void;
  newId: () => string;
  /** Asks before removing a word that has counts; removes it directly otherwise. */
  onRemoveWord: (id: string) => void;
}

/** Filler words, crutch threshold and Word of the Day. Every change saves immediately. */
export function DkSettings({ state, dispatch, newId, onRemoveWord }: Props) {
  const [newWord, setNewWord] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const add = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    try {
      validateWordText(state, newWord);
    } catch (err) {
      setAddError((err as Error).message);
      return;
    }
    dispatch({ type: 'addWord', id: newId(), text: newWord });
    setNewWord('');
    setAddError(null);
  };

  return (
    <section className="dk-settings" aria-label="Settings">
      <div className="panel">
        <h2>Word of the Day</h2>
        <p className="muted">Shown at the top of the page. Each speaker's uses are counted on the Count tab.</p>
        <div className="dk-form">
          <div className="field">
            <label htmlFor="dk-wod-word">Word of the Day</label>
            <input
              id="dk-wod-word"
              value={state.wordOfTheDay.word}
              placeholder="e.g. ebullient"
              onChange={(e) => dispatch({ type: 'setWordOfTheDay', word: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="dk-wod-meaning">Meaning</label>
            <input
              id="dk-wod-meaning"
              value={state.wordOfTheDay.meaning}
              placeholder="optional"
              onChange={(e) => dispatch({ type: 'setWordOfTheDay', meaning: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="dk-wod-example">Example sentence</label>
            <input
              id="dk-wod-example"
              value={state.wordOfTheDay.example}
              placeholder="optional"
              onChange={(e) => dispatch({ type: 'setWordOfTheDay', example: e.target.value })}
            />
          </div>
        </div>
      </div>

      <div className="panel">
        <h2>Filler words</h2>
        <p className="muted">
          Renaming a word keeps its counts. Removing a word that has counts asks first. These and the threshold are kept
          when you start a new meeting.
        </p>
        <ol className="word-list">
          {state.words.map((w, i) => (
            <WordRow
              key={w.id}
              state={state}
              word={w}
              index={i}
              dispatch={dispatch}
              onRemove={() => onRemoveWord(w.id)}
            />
          ))}
        </ol>
        <form className="row wrap add-word" onSubmit={add}>
          <div className="field grow">
            <label htmlFor="dk-new-word">New filler word</label>
            <input
              id="dk-new-word"
              value={newWord}
              placeholder="e.g. right"
              aria-invalid={addError ? true : undefined}
              onChange={(e) => {
                setNewWord(e.target.value);
                setAddError(null);
              }}
            />
          </div>
          <button type="submit" className="primary">
            Add word
          </button>
        </form>
        {addError && (
          <p className="field-error" role="alert" data-testid="add-word-error">
            {addError}
          </p>
        )}
      </div>

      <div className="panel">
        <h2>Crutch words</h2>
        <ThresholdField value={state.crutchThreshold} onChange={(value) => dispatch({ type: 'setCrutchThreshold', value })} />
      </div>
    </section>
  );
}

function WordRow({
  state,
  word,
  index,
  dispatch,
  onRemove,
}: {
  state: DkState;
  word: FillerWord;
  index: number;
  dispatch: (a: DkAction) => void;
  onRemove: () => void;
}) {
  const [draft, setDraft] = useState(word.text);
  const [error, setError] = useState<string | null>(null);
  const id = `dk-word-${index}`;
  return (
    <li className="word-row" data-testid="word-row" data-word-id={word.id}>
      <label htmlFor={id} className="sr-only">
        Filler word {index + 1}
      </label>
      <input
        id={id}
        value={draft}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          try {
            validateWordText(state, v, word.id);
          } catch (err) {
            setError((err as Error).message);
            return;
          }
          setError(null);
          dispatch({ type: 'renameWord', id: word.id, text: v });
        }}
        onBlur={() => {
          // An invalid edit is never saved; show the saved word again.
          setDraft(word.text);
          setError(null);
        }}
      />
      <RowMenu
        label={`Actions for ${word.text}`}
        items={[
          { label: 'Move up', disabled: index === 0, onSelect: () => dispatch({ type: 'moveWord', id: word.id, delta: -1 }) },
          {
            label: 'Move down',
            disabled: index === state.words.length - 1,
            onSelect: () => dispatch({ type: 'moveWord', id: word.id, delta: 1 }),
          },
          { label: 'Remove…', danger: true, onSelect: onRemove },
        ]}
      />
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {error} (not saved)
        </p>
      )}
    </li>
  );
}

function ThresholdField({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  const n = Number(draft);
  const valid = draft.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= CRUTCH_THRESHOLD_MAX;
  return (
    <div className="field threshold">
      <label htmlFor="dk-threshold">Crutch word threshold</label>
      <div className="row wrap">
        <input
          id="dk-threshold"
          type="number"
          inputMode="numeric"
          min={1}
          max={CRUTCH_THRESHOLD_MAX}
          step={1}
          value={draft}
          aria-invalid={valid ? undefined : true}
          onChange={(e) => {
            setDraft(e.target.value);
            const v = Number(e.target.value);
            if (e.target.value.trim() !== '' && Number.isInteger(v) && v >= 1 && v <= CRUTCH_THRESHOLD_MAX) onChange(v);
          }}
          onBlur={() => setDraft(String(value))}
        />
        <span className="muted">A filler word one speaker uses this many times or more is highlighted as a crutch word.</span>
      </div>
      {!valid && <p className="field-error">Enter a whole number from 1 to {CRUTCH_THRESHOLD_MAX} (not saved).</p>}
    </div>
  );
}
