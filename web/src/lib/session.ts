/**
 * Session state and a pure reducer. Wall-clock time is always passed in (`now`, epoch ms),
 * never read here, so everything is deterministic and testable.
 * The reducer throws on invalid actions and never mutates its input.
 */
import { validateLimits, type Limits } from './limits';
import { BUILTIN_PRESETS, DEFAULT_END_GRACE, DEFAULT_PRESET_ID, TABLE_TOPICS_ID, clonePresets, type Preset } from './presets';

export interface Segment {
  start: number;
  stop: number | null;
}

export interface Speaker {
  id: string;
  name: string;
  /** null means custom limits. */
  presetId: string | null;
  limits: Limits;
  notes: string;
  segments: Segment[];
}

export interface Session {
  version: 1;
  meeting: { title: string; date: string };
  endGrace: number;
  presets: Preset[];
  speakers: Speaker[];
  activeSpeakerId: string | null;
}

export type Action =
  /** `after`: insert directly below that speaker and derive the timing from it; otherwise append. */
  | { type: 'addSpeaker'; id: string; name?: string; presetId?: string; after?: string }
  | { type: 'removeSpeaker'; id: string }
  | { type: 'moveSpeaker'; id: string; delta: -1 | 1 }
  | { type: 'renameSpeaker'; id: string; name: string }
  | { type: 'setPreset'; id: string; presetId: string }
  | { type: 'setLimits'; id: string; limits: Limits }
  | { type: 'setNotes'; id: string; notes: string }
  | { type: 'select'; id: string }
  | { type: 'start'; id: string; now: number }
  | { type: 'stop'; now: number }
  | { type: 'reset'; id: string }
  | { type: 'setMeeting'; title?: string; date?: string }
  | { type: 'clear'; today: string };

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function newSession(today: string): Session {
  if (!DATE_RE.test(today)) throw new Error(`Date must be YYYY-MM-DD, got "${today}"`);
  return {
    version: 1,
    meeting: { title: '', date: today },
    endGrace: DEFAULT_END_GRACE,
    presets: clonePresets(BUILTIN_PRESETS),
    speakers: [],
    activeSpeakerId: null,
  };
}

export function isRunning(sp: Speaker): boolean {
  return sp.segments.some((seg) => seg.stop === null);
}

export function runningSpeaker(s: Session): Speaker | undefined {
  return s.speakers.find(isRunning);
}

export function elapsedMs(sp: Speaker, now: number): number {
  return sp.segments.reduce((sum, seg) => sum + ((seg.stop ?? now) - seg.start), 0);
}

export function elapsedSec(sp: Speaker, now: number): number {
  return Math.max(0, Math.floor(elapsedMs(sp, now) / 1000));
}

export function findPreset(s: Session, presetId: string): Preset {
  const p = s.presets.find((x) => x.id === presetId);
  if (!p) throw new Error(`Unknown preset "${presetId}"; known: ${s.presets.map((x) => x.id).join(', ')}`);
  return p;
}

export function presetLabel(s: Session, sp: Speaker): string {
  if (sp.presetId === null) return 'Custom';
  return s.presets.find((p) => p.id === sp.presetId)?.label ?? 'Custom';
}

function indexOf(s: Session, id: string): number {
  const i = s.speakers.findIndex((x) => x.id === id);
  if (i < 0) throw new Error(`Unknown speaker "${id}"`);
  return i;
}

function updateSpeaker(s: Session, id: string, fn: (sp: Speaker) => Speaker): Session {
  const i = indexOf(s, id);
  const speakers = s.speakers.slice();
  speakers[i] = fn(speakers[i]);
  return { ...s, speakers };
}

function stopRunning(s: Session, now: number): Session {
  const r = runningSpeaker(s);
  if (!r) return s;
  return updateSpeaker(s, r.id, (sp) => ({
    ...sp,
    segments: sp.segments.map((seg) => {
      if (seg.stop !== null) return seg;
      if (now < seg.start) throw new Error(`Cannot stop "${sp.name}" before it started`);
      return { ...seg, stop: now };
    }),
  }));
}

export function reducer(s: Session, a: Action): Session {
  switch (a.type) {
    case 'addSpeaker': {
      if (s.speakers.some((x) => x.id === a.id)) throw new Error(`Speaker id "${a.id}" already exists`);
      let insertAt = s.speakers.length;
      let presetId: string | null | undefined = a.presetId;
      let customLimits: Limits | undefined;
      if (a.after !== undefined) {
        const i = indexOf(s, a.after);
        insertAt = i + 1;
        const above = s.speakers[i];
        const abovePreset = above.presetId === null ? undefined : s.presets.find((p) => p.id === above.presetId);
        if (presetId === undefined) {
          if (abovePreset) presetId = abovePreset.next ?? abovePreset.id;
          else {
            presetId = null;
            customLimits = { ...above.limits };
          }
        }
      }
      if (presetId === undefined) {
        presetId =
          [...s.speakers].reverse().find((x) => x.presetId !== null)?.presetId ??
          (s.presets.some((p) => p.id === DEFAULT_PRESET_ID) ? DEFAULT_PRESET_ID : s.presets[0]?.id);
        if (!presetId) throw new Error('No presets available to add a speaker with');
      }
      const preset = presetId === null ? undefined : findPreset(s, presetId);
      const n = preset ? s.speakers.filter((x) => x.presetId === preset.id).length + 1 : s.speakers.length + 1;
      // Table Topics participants are numbered speakers of one session: "Table Topics: Speaker 4".
      const defaultName = !preset
        ? `Speaker ${n}`
        : preset.id === TABLE_TOPICS_ID
          ? `${preset.label}: Speaker ${n}`
          : `${preset.label} ${n}`;
      const speaker: Speaker = {
        id: a.id,
        name: a.name ?? defaultName,
        presetId: preset?.id ?? null,
        limits: preset ? { ...preset.limits } : customLimits!,
        notes: '',
        segments: [],
      };
      const speakers = s.speakers.slice();
      speakers.splice(insertAt, 0, speaker);
      return { ...s, speakers, activeSpeakerId: a.id };
    }
    case 'removeSpeaker': {
      const i = indexOf(s, a.id);
      const speakers = s.speakers.filter((x) => x.id !== a.id);
      let activeSpeakerId = s.activeSpeakerId;
      if (activeSpeakerId === a.id) activeSpeakerId = (speakers[i] ?? speakers[i - 1])?.id ?? null;
      return { ...s, speakers, activeSpeakerId };
    }
    case 'moveSpeaker': {
      const i = indexOf(s, a.id);
      const j = i + a.delta;
      if (j < 0 || j >= s.speakers.length) return s;
      const speakers = s.speakers.slice();
      [speakers[i], speakers[j]] = [speakers[j], speakers[i]];
      return { ...s, speakers };
    }
    case 'renameSpeaker':
      return updateSpeaker(s, a.id, (sp) => ({ ...sp, name: a.name }));
    case 'setPreset': {
      const p = findPreset(s, a.presetId);
      return updateSpeaker(s, a.id, (sp) => ({ ...sp, presetId: p.id, limits: { ...p.limits } }));
    }
    case 'setLimits': {
      const limits = validateLimits({ ...a.limits });
      return updateSpeaker(s, a.id, (sp) => ({ ...sp, presetId: null, limits }));
    }
    case 'setNotes':
      return updateSpeaker(s, a.id, (sp) => ({ ...sp, notes: a.notes }));
    case 'select':
      indexOf(s, a.id);
      return { ...s, activeSpeakerId: a.id };
    case 'start': {
      const sp = s.speakers[indexOf(s, a.id)];
      if (isRunning(sp)) throw new Error(`"${sp.name}" is already running`);
      const stopped = stopRunning(s, a.now);
      const started = updateSpeaker(stopped, a.id, (x) => ({
        ...x,
        segments: [...x.segments, { start: a.now, stop: null }],
      }));
      return { ...started, activeSpeakerId: a.id };
    }
    case 'stop':
      if (!runningSpeaker(s)) throw new Error('No speaker is running');
      return stopRunning(s, a.now);
    case 'reset':
      return updateSpeaker(s, a.id, (sp) => ({ ...sp, segments: [] }));
    case 'setMeeting': {
      if (a.date !== undefined && !DATE_RE.test(a.date)) {
        throw new Error(`Meeting date must be YYYY-MM-DD, got "${a.date}"`);
      }
      return {
        ...s,
        meeting: { title: a.title ?? s.meeting.title, date: a.date ?? s.meeting.date },
      };
    }
    case 'clear':
      return newSession(a.today);
    default: {
      const never: never = a;
      throw new Error(`Unknown action ${JSON.stringify(never)}`);
    }
  }
}
