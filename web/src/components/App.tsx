import { useCallback, useEffect, useState } from 'react';
import { downloadText, newId, todayLocal } from '../lib/browser';
import { elapsedSec, isRunning, newSession, presetLabel, reducer, runningSpeaker, type Action, type Session } from '../lib/session';
import { STORAGE_KEY, loadSession, saveSession } from '../lib/storage';
import { describeTemplate } from './ConfigPanel';
import { loadTemplate, startNewMeeting, templateYaml } from '../lib/template';
import { formatDuration } from '../lib/time';
import { phaseAt } from '../lib/limits';
import { BigTimer } from './BigTimer';
import { AdHocPanel } from './AdHocPanel';
import { newAdHoc, adHocStart, adHocStop, type AdHoc } from '../lib/adhoc';
import { BUILTIN_PRESETS, TABLE_TOPICS_ID } from '../lib/presets';
import { ConfigPanel } from './ConfigPanel';
import { ConfirmDialog } from './ConfirmDialog';
import { SpeakerEditor } from './SpeakerEditor';
import { SpeakerList } from './SpeakerList';
import { Summary } from './Summary';

export const UNOFFICIAL =
  'Unofficial tool, not affiliated with or endorsed by Toastmasters International. Open source by andros613.';
const ZOOM_ZIP = 'downloads/toastmasters-timer_zoom-backgrounds.zip';
const WITH_LOGO_HELP = 'https://github.com/andros613/toastmasters-roles/tree/main/zoom-backgrounds/with-logo#readme';

type Tab = 'timer' | 'adhoc' | 'summary' | 'config';
const TAB_LABEL: Record<Exclude<Tab, 'config'>, string> = { timer: 'Timer', adhoc: 'Ad-hoc', summary: 'Summary' };
// 'config' is not a tab: it opens from the "Advanced setup" link at the bottom of the page.
type Boot =
  | { kind: 'ready'; session: Session; storageError: string | null }
  | { kind: 'bad-storage'; error: string; raw: string };

function boot(): Boot {
  let storage: Storage;
  try {
    storage = window.localStorage;
    const r = loadSession(storage);
    if (!r.ok) return { kind: 'bad-storage', error: r.error, raw: r.raw };
    if (r.session) return { kind: 'ready', session: r.session, storageError: null };
    try {
      const session = startNewMeeting(todayLocal(), templateYaml(loadTemplate(storage)), newId);
      return { kind: 'ready', session, storageError: null };
    } catch (e) {
      return {
        kind: 'ready',
        session: newSession(todayLocal()),
        storageError: `Your default setup is invalid, so this meeting started empty. Fix it in Advanced setup (link at the bottom of the page).\n${(e as Error).message}`,
      };
    }
  } catch (e) {
    return {
      kind: 'ready',
      session: newSession(todayLocal()),
      storageError: `Browser storage is unavailable (${(e as Error).message}). Your data will NOT be saved.`,
    };
  }
}

export default function App() {
  const [bootState, setBootState] = useState<Boot>(boot);
  if (bootState.kind === 'bad-storage') {
    return (
      <main className="bad-storage">
        <h1>Saved data could not be loaded</h1>
        <p>The data saved in this browser is damaged or from an incompatible version. It has not been deleted.</p>
        <pre className="field-error">{bootState.error}</pre>
        <div className="row">
          <button type="button" onClick={() => downloadText(bootState.raw, 'toastmasters-timer_raw-data.json', 'application/json')}>
            Download raw data
          </button>
          <button
            type="button"
            className="danger"
            onClick={() => {
              window.localStorage.removeItem(STORAGE_KEY);
              setBootState(boot());
            }}
          >
            Clear saved data
          </button>
        </div>
      </main>
    );
  }
  return <TimerApp initial={bootState.session} initialStorageError={bootState.storageError} />;
}

function safeTemplate() {
  try {
    return loadTemplate(window.localStorage);
  } catch {
    return loadTemplate({ getItem: () => null, setItem: () => {}, removeItem: () => {} });
  }
}

function TimerApp({ initial, initialStorageError }: { initial: Session; initialStorageError: string | null }) {
  const [session, setSession] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const [tab, setTab] = useState<Tab>('timer');
  // The ad-hoc timer lives in memory only: never saved, never in the summary or exports.
  const [adhoc, setAdhoc] = useState<AdHoc>(() =>
    newAdHoc(BUILTIN_PRESETS.find((p) => p.id === TABLE_TOPICS_ID) ?? BUILTIN_PRESETS[0]),
  );
  const [error, setError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState(initialStorageError);
  const [confirm, setConfirm] = useState<
    null | { kind: 'clear' } | { kind: 'delete'; id: string } | { kind: 'reset'; id: string }
  >(null);

  const dispatch = useCallback((action: Action) => {
    setSession((s) => {
      try {
        const next = reducer(s, action);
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
    if (initialStorageError) return;
    const r = saveSession(window.localStorage, session);
    setStorageError(r.ok ? null : `${r.error}. Recent changes are NOT saved; export your report now.`);
  }, [session, initialStorageError]);

  // Tick the display. Elapsed time is computed from timestamps, so the interval only drives re-rendering.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  const active = session.speakers.find((s) => s.id === session.activeSpeakerId) ?? null;

  const toggle = useCallback(() => {
    if (!active) return;
    const t = Date.now();
    setNow(t);
    if (!isRunning(active) && isRunning(adhoc)) {
      setError('Stop the ad-hoc timer first: only one timer runs at a time.');
      return;
    }
    dispatch(isRunning(active) ? { type: 'stop', now: t } : { type: 'start', id: active.id, now: t });
  }, [active, adhoc, dispatch]);

  const toggleAdhoc = useCallback(() => {
    const t = Date.now();
    setNow(t);
    try {
      setAdhoc(isRunning(adhoc) ? adHocStop(adhoc, t) : adHocStart(adhoc, t, Boolean(runningSpeaker(session))));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [adhoc, session]);

  // Warn before leaving or reloading while the ad-hoc timer has time on it: that time is not saved.
  useEffect(() => {
    if (adhoc.segments.length === 0) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [adhoc.segments.length]);

  // Space toggles Start/Stop when not typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (tab !== 'timer' && tab !== 'adhoc')) return;
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select, button, [contenteditable="true"]')) return;
      e.preventDefault();
      if (tab === 'adhoc') toggleAdhoc();
      else toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, toggleAdhoc, tab]);

  const running = runningSpeaker(session);

  return (
    <div className="app">
      <header className="top">
        <div>
          <a className="all-roles" href={import.meta.env.BASE_URL}>
            ← All roles
          </a>
          <h1>Toastmasters Timer</h1>
        </div>
        <div className="row wrap meeting">
          <label>
            <span>Meeting title</span>
            <input
              value={session.meeting.title}
              placeholder="e.g. Weekly meeting"
              onChange={(e) => dispatch({ type: 'setMeeting', title: e.target.value })}
            />
          </label>
          <label>
            <span>Meeting date</span>
            <input
              type="date"
              value={session.meeting.date}
              onChange={(e) => e.target.value && dispatch({ type: 'setMeeting', date: e.target.value })}
            />
          </label>
          <button type="button" className="danger" onClick={() => setConfirm({ kind: 'clear' })}>
            Clear &amp; start new meeting
          </button>
        </div>
      </header>

      {storageError && (
        <p className="banner warn" role="alert">
          {storageError}
        </p>
      )}
      {error && (
        <p className="banner error" role="alert" data-testid="app-error">
          {error} <button type="button" onClick={() => setError(null)}>Dismiss</button>
        </p>
      )}

      <nav className="tabs" role="tablist">
        {(['timer', 'adhoc', 'summary'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {TAB_LABEL[t]}
            {(() => {
              // On the other tab, show the running timer's time, colored by phase.
              const sp = t === 'timer' ? running : t === 'adhoc' && isRunning(adhoc) ? adhoc : undefined;
              if (tab === t || !sp) return null;
              const sec = elapsedSec(sp, now);
              return (
                <span className={`tab-time phase-${phaseAt(sp.limits, sec)}`} data-testid="tab-time" data-phase={phaseAt(sp.limits, sec)}>
                  {formatDuration(sec)}
                </span>
              );
            })()}
          </button>
        ))}
      </nav>

      {tab === 'timer' && (
        <div className="timer-layout">
          <SpeakerList
            session={session}
            now={now}
            onSelect={(id) => dispatch({ type: 'select', id })}
            onAdd={() => dispatch({ type: 'addSpeaker', id: newId(), after: session.activeSpeakerId ?? undefined })}
            onMove={(id, delta) => dispatch({ type: 'moveSpeaker', id, delta })}
            onDelete={(id) => setConfirm({ kind: 'delete', id })}
          />
          <main className="stage">
            {active ? (
              <>
                <BigTimer
                  speaker={active}
                  presetLabel={presetLabel(session, active)}
                  now={now}
                  onStart={toggle}
                  onStop={toggle}
                  onReset={() => setConfirm({ kind: 'reset', id: active.id })}
                />
                <SpeakerEditor
                  speaker={active}
                  presets={session.presets}
                  onRename={(name) => dispatch({ type: 'renameSpeaker', id: active.id, name })}
                  onPreset={(presetId) => dispatch({ type: 'setPreset', id: active.id, presetId })}
                  onLimits={(limits) => dispatch({ type: 'setLimits', id: active.id, limits })}
                />
                <div className="field notes">
                  <label htmlFor="speaker-notes">Notes</label>
                  <textarea
                    id="speaker-notes"
                    rows={6}
                    value={active.notes}
                    placeholder="Notes about this speaker…"
                    onChange={(e) => dispatch({ type: 'setNotes', id: active.id, notes: e.target.value })}
                  />
                </div>
              </>
            ) : (
              <div className="empty">
                <p>Add a speaker with the + button to begin.</p>
              </div>
            )}
            <p className="zoom-downloads muted">
              <a href={`${import.meta.env.BASE_URL}${ZOOM_ZIP}`} download="toastmasters-timer_zoom-backgrounds.zip">
                Download Zoom backgrounds
              </a>{' '}
              (green, yellow, red and over time; .zip). Want them{' '}
              <a href={WITH_LOGO_HELP} target="_blank" rel="noopener noreferrer">
                with the Toastmasters logo
              </a>
              ? A short script adds it on your own computer.
            </p>
          </main>
        </div>
      )}
      {tab === 'adhoc' && (
        <AdHocPanel
          adhoc={adhoc}
          presets={session.presets}
          now={now}
          onToggle={toggleAdhoc}
          onChange={setAdhoc}
          onError={setError}
        />
      )}
      {tab === 'summary' && <Summary session={session} now={now} />}
      {tab === 'config' && (
        <section className="advanced" aria-labelledby="advanced-title">
          <div className="row between wrap advanced-head">
            <div>
              <h2 id="advanced-title">⚙ Advanced setup</h2>
              <p className="muted">
                Edit the meeting setup as YAML, and choose the default setup for new meetings. You don't need this to
                run a meeting.
              </p>
            </div>
            <button type="button" onClick={() => setTab('timer')}>
              ← Back to the timer
            </button>
          </div>
          <ConfigPanel session={session} onApply={setSession} />
        </section>
      )}

      <ConfirmDialog
        open={confirm?.kind === 'clear'}
        title="Clear and start a new meeting?"
        message={`This deletes all speakers, times and notes. This cannot be undone. ${
          confirm?.kind === 'clear' ? `The new meeting starts from your default setup: ${describeTemplate(safeTemplate())}.` : ''
        }`}
        confirmLabel="Delete everything"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          try {
            setSession(startNewMeeting(todayLocal(), templateYaml(safeTemplate()), newId));
            setError(null);
          } catch (e) {
            setError(`Could not start from your default setup, so nothing was cleared: ${(e as Error).message}`);
          }
        }}
      />
      <ConfirmDialog
        open={confirm?.kind === 'delete'}
        title="Delete this speaker?"
        message={`This deletes ${session.speakers.find((s) => confirm?.kind === 'delete' && s.id === confirm.id)?.name ?? 'the speaker'}, their time and notes.`}
        confirmLabel="Delete speaker"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm?.kind === 'delete') dispatch({ type: 'removeSpeaker', id: confirm.id });
          setConfirm(null);
        }}
      />

      <ConfirmDialog
        open={confirm?.kind === 'reset'}
        title="Reset this speaker's time?"
        message={(() => {
          const sp = session.speakers.find((s) => confirm?.kind === 'reset' && s.id === confirm.id);
          return sp
            ? `This erases ${sp.name || 'this speaker'}'s recorded time (${formatDuration(elapsedSec(sp, now))}). Notes are kept. This cannot be undone.`
            : '';
        })()}
        confirmLabel="Reset time"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm?.kind === 'reset') dispatch({ type: 'reset', id: confirm.id });
          setConfirm(null);
        }}
      />

      <footer className="muted">
        {tab === 'adhoc'
          ? 'The ad-hoc timer is not saved. Meeting data (Timer tab) is saved in this browser only.'
          : 'Everything is saved in this browser only. Export your report before clearing site data.'}
        {tab !== 'config' && (
          <>
            {' · '}
            <button type="button" className="linklike" onClick={() => setTab('config')}>
              ⚙ Advanced setup
            </button>
          </>
        )}
        <p className="unofficial">{UNOFFICIAL}</p>
      </footer>
    </div>
  );
}
