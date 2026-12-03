import { useCallback, useEffect, useState } from 'react';
import { downloadText, newId, todayLocal } from '../../lib/browser';
import {
  dkReducer,
  newDistractions,
  startDistractionsMeeting,
  wordUses,
  type DkAction,
  type DkState,
} from '../../lib/distractions';
import { DK_STORAGE_KEY, loadDistractions, saveDistractions } from '../../lib/distractions-storage';
import { loadTemplate, templateYaml, type Template } from '../../lib/template';
import { ConfirmDialog } from '../ConfirmDialog';
import { UNOFFICIAL } from '../../lib/site';
import { Counter } from './Counter';
import { DkSettings } from './DkSettings';
import { DkSpeakerList } from './DkSpeakerList';
import { DkSummary } from './DkSummary';

type Tab = 'count' | 'summary' | 'settings';
const TAB_LABEL: Record<Tab, string> = { count: 'Count', summary: 'Summary', settings: 'Settings' };

type Boot =
  | { kind: 'ready'; state: DkState; warning: string | null; canSave: boolean }
  | { kind: 'bad-storage'; error: string; raw: string };

const BAD_TEMPLATE =
  "The Timer's default setup is invalid, so this meeting started with no speakers. Fix it in the Timer's Advanced setup.";

/** The Timer's default setup for new meetings (read only). Falls back to the built-in if storage is unavailable. */
function safeTemplate(): Template {
  try {
    return loadTemplate(window.localStorage);
  } catch {
    return loadTemplate({ getItem: () => null, setItem: () => {}, removeItem: () => {} });
  }
}

function describeSpeakersSource(t: Template): string {
  if (t.kind === 'builtin') return "the Timer's built-in club meeting agenda";
  if (t.kind === 'empty') return 'no speakers (the Timer is set to start empty)';
  return "the Timer's saved default setup";
}

function boot(): Boot {
  let storage: Storage;
  try {
    storage = window.localStorage;
    const r = loadDistractions(storage);
    if (!r.ok) return { kind: 'bad-storage', error: r.error, raw: r.raw };
    if (r.state) return { kind: 'ready', state: r.state, warning: null, canSave: true };
    try {
      const state = startDistractionsMeeting(todayLocal(), templateYaml(loadTemplate(storage)), newId);
      return { kind: 'ready', state, warning: null, canSave: true };
    } catch (e) {
      return {
        kind: 'ready',
        state: newDistractions(todayLocal(), []),
        warning: `${BAD_TEMPLATE}\n${(e as Error).message}`,
        canSave: true,
      };
    }
  } catch (e) {
    return {
      kind: 'ready',
      state: newDistractions(todayLocal(), []),
      warning: `Browser storage is unavailable (${(e as Error).message}). Your data will NOT be saved.`,
      canSave: false,
    };
  }
}

export default function DistractionsApp() {
  const [bootState, setBootState] = useState<Boot>(boot);
  if (bootState.kind === 'bad-storage') {
    return (
      <main className="bad-storage">
        <h1>Saved data could not be loaded</h1>
        <p>
          The Distractions Keeper data saved in this browser is damaged or from an incompatible version. It has not been
          deleted.
        </p>
        <pre className="field-error">{bootState.error}</pre>
        <div className="row">
          <button type="button" onClick={() => downloadText(bootState.raw, 'distractions-keeper_raw-data.json', 'application/json')}>
            Download raw data
          </button>
          <button
            type="button"
            className="danger"
            onClick={() => {
              window.localStorage.removeItem(DK_STORAGE_KEY);
              setBootState(boot());
            }}
          >
            Clear saved data
          </button>
        </div>
      </main>
    );
  }
  return <KeeperApp initial={bootState.state} initialWarning={bootState.warning} canSave={bootState.canSave} />;
}

type Confirm = null | { kind: 'clear' } | { kind: 'deleteSpeaker'; id: string } | { kind: 'removeWord'; id: string };

function KeeperApp({ initial, initialWarning, canSave }: { initial: DkState; initialWarning: string | null; canSave: boolean }) {
  const [state, setState] = useState(initial);
  const [tab, setTab] = useState<Tab>('count');
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState(initialWarning);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);

  const dispatch = useCallback((action: DkAction) => {
    setState((s) => {
      try {
        const next = dkReducer(s, action);
        setError(null);
        return next;
      } catch (e) {
        setError((e as Error).message);
        return s;
      }
    });
  }, []);

  // Persist every change.
  useEffect(() => {
    if (!canSave) return;
    const r = saveDistractions(window.localStorage, state);
    setSaveError(r.ok ? null : `${r.error}. Recent changes are NOT saved; export your report now.`);
  }, [state, canSave]);

  const active = state.speakers.find((s) => s.id === state.activeSpeakerId) ?? null;
  const wod = state.wordOfTheDay;
  const base = import.meta.env.BASE_URL;

  const dialog = (() => {
    if (confirm?.kind === 'clear') {
      return {
        title: 'Clear and start a new meeting?',
        message:
          'This deletes every speaker, count and note, and the Word of the Day. This cannot be undone. ' +
          `Your filler words and crutch threshold are kept. Speakers come from ${describeSpeakersSource(safeTemplate())}.`,
        confirmLabel: 'Delete everything',
        onConfirm: () => {
          try {
            setState(startDistractionsMeeting(todayLocal(), templateYaml(safeTemplate()), newId, state));
            setWarning(null);
            setError(null);
          } catch (e) {
            setError(`Could not start from the Timer's default setup, so nothing was cleared: ${(e as Error).message}`);
          }
        },
      };
    }
    if (confirm?.kind === 'deleteSpeaker') {
      const sp = state.speakers.find((s) => s.id === confirm.id);
      return {
        title: 'Delete this speaker?',
        message: `This deletes ${sp?.name || 'the speaker'}, their counts and notes.`,
        confirmLabel: 'Delete speaker',
        onConfirm: () => dispatch({ type: 'removeSpeaker', id: confirm.id }),
      };
    }
    if (confirm?.kind === 'removeWord') {
      const w = state.words.find((x) => x.id === confirm.id);
      const uses = wordUses(state, confirm.id);
      const who = state.speakers.filter((sp) => (sp.counts[confirm.id] ?? 0) > 0).length;
      return {
        title: `Remove "${w?.text ?? ''}"?`,
        message: `"${w?.text ?? ''}" has ${uses} count${uses === 1 ? '' : 's'} across ${who} speaker${
          who === 1 ? '' : 's'
        }. Removing the word deletes those counts. This cannot be undone.`,
        confirmLabel: 'Remove word',
        onConfirm: () => dispatch({ type: 'removeWord', id: confirm.id, discardCounts: true }),
      };
    }
    return null;
  })();

  return (
    <div className="app dk">
      <header className="top">
        <div className="dk-title">
          <a className="dk-back" href={base}>
            ← All roles
          </a>
          <h1>Distractions Keeper</h1>
          <span className="muted dk-subtitle">Grammarian: filler words, crutch words and the Word of the Day</span>
        </div>
        <div className="row wrap meeting">
          <label>
            <span>Meeting title</span>
            <input
              value={state.meeting.title}
              placeholder="e.g. Weekly meeting"
              onChange={(e) => dispatch({ type: 'setMeeting', title: e.target.value })}
            />
          </label>
          <label>
            <span>Meeting date</span>
            <input
              type="date"
              value={state.meeting.date}
              onChange={(e) => e.target.value && dispatch({ type: 'setMeeting', date: e.target.value })}
            />
          </label>
          <button type="button" className="danger" onClick={() => setConfirm({ kind: 'clear' })}>
            Clear &amp; start new meeting
          </button>
        </div>
      </header>

      {(warning || saveError) && (
        <p className="banner warn pre" role="alert">
          {[warning, saveError].filter(Boolean).join('\n')}
        </p>
      )}
      {error && (
        <p className="banner error" role="alert" data-testid="app-error">
          {error}{' '}
          <button type="button" onClick={() => setError(null)}>
            Dismiss
          </button>
        </p>
      )}

      {wod.word.trim() && (
        <div className="wod-banner" data-testid="wod-banner">
          <span className="wod-kicker">Word of the Day</span>
          <span className="wod-word">{wod.word.trim()}</span>
          {wod.meaning.trim() && <span className="wod-meaning">{wod.meaning.trim()}</span>}
          {wod.example.trim() && <span className="wod-example">“{wod.example.trim()}”</span>}
        </div>
      )}

      <nav className="tabs" role="tablist">
        {(['count', 'summary', 'settings'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {TAB_LABEL[t]}
          </button>
        ))}
      </nav>

      {tab === 'count' && (
        <div className="dk-layout">
          <DkSpeakerList
            state={state}
            onSelect={(id) => dispatch({ type: 'select', id })}
            onAdd={() => dispatch({ type: 'addSpeaker', id: newId(), after: state.activeSpeakerId ?? undefined })}
            onMove={(id, delta) => dispatch({ type: 'moveSpeaker', id, delta })}
            onDelete={(id) => setConfirm({ kind: 'deleteSpeaker', id })}
          />
          <main className="stage">
            {active ? (
              <Counter state={state} speaker={active} dispatch={dispatch} />
            ) : (
              <div className="empty">
                <p>Add a speaker with the + button to begin.</p>
              </div>
            )}
          </main>
        </div>
      )}
      {tab === 'summary' && <DkSummary state={state} />}
      {tab === 'settings' && (
        <DkSettings
          state={state}
          dispatch={dispatch}
          newId={newId}
          onRemoveWord={(id) =>
            wordUses(state, id) > 0 ? setConfirm({ kind: 'removeWord', id }) : dispatch({ type: 'removeWord', id })
          }
        />
      )}

      <ConfirmDialog
        open={dialog !== null}
        title={dialog?.title ?? ''}
        message={dialog?.message ?? ''}
        confirmLabel={dialog?.confirmLabel ?? 'OK'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          dialog?.onConfirm();
          setConfirm(null);
        }}
      />

      <footer className="muted">
        Everything is saved in this browser only, separately from the Timer. Export your report before clearing site data.
        <p className="unofficial">{UNOFFICIAL}</p>
      </footer>
    </div>
  );
}
