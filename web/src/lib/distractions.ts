/**
 * Distractions Keeper / Grammarian: filler-word and Word of the Day counts per speaker.
 * Pure state and reducer, like session.ts: ids and dates are passed in, the reducer throws on invalid actions
 * and never mutates its input.
 */
import { DATE_RE } from './session';
import { startNewMeeting } from './template';

/** A filler word used this many times or more by one speaker is a "crutch word". */
export const CRUTCH_THRESHOLD_DEFAULT = 5;
export const CRUTCH_THRESHOLD_MAX = 99;
export const WORD_MAX_LENGTH = 40;
/** Tap target for the Word of the Day (word ids may never use it). */
export const WOD_TARGET = '@wod';

export interface FillerWord {
  id: string;
  text: string;
}

export interface WordOfTheDay {
  word: string;
  meaning: string;
  example: string;
}

export interface DkSpeaker {
  id: string;
  name: string;
  /** Filler counts by word id; a missing key means 0, and a key is never 0. */
  counts: Record<string, number>;
  /** Word of the Day uses. */
  wod: number;
  notes: string;
}

export interface Tap {
  speakerId: string;
  /** A word id, or WOD_TARGET. */
  target: string;
}

export interface DkState {
  version: 1;
  meeting: { title: string; date: string };
  words: FillerWord[];
  wordOfTheDay: WordOfTheDay;
  crutchThreshold: number;
  speakers: DkSpeaker[];
  activeSpeakerId: string | null;
  /** Every tap in order, so "Undo last tap" can reverse it. */
  taps: Tap[];
}

export const DEFAULT_FILLER_WORDS: readonly FillerWord[] = Object.freeze(
  [
    ['uh', 'uh'],
    ['um', 'um'],
    ['so', 'so'],
    ['and', 'and'],
    ['you-know', 'you know'],
    ['like', 'like'],
    ['basically', 'basically'],
    ['right', 'right'],
    ['tongue-click', 'tongue click'],
  ].map(([id, text]) => Object.freeze({ id, text })),
);

export type DkAction =
  /** `after`: insert directly below that speaker; otherwise append. */
  | { type: 'addSpeaker'; id: string; name?: string; after?: string }
  | { type: 'removeSpeaker'; id: string }
  | { type: 'moveSpeaker'; id: string; delta: -1 | 1 }
  | { type: 'renameSpeaker'; id: string; name: string }
  | { type: 'setNotes'; id: string; notes: string }
  | { type: 'select'; id: string }
  | { type: 'tap'; id: string; target: string }
  | { type: 'untap'; id: string; target: string }
  | { type: 'undo'; id: string }
  | { type: 'addWord'; id: string; text: string }
  | { type: 'renameWord'; id: string; text: string }
  /** Throws if any speaker has counts for the word, unless `discardCounts` is true. */
  | { type: 'removeWord'; id: string; discardCounts?: boolean }
  | { type: 'moveWord'; id: string; delta: -1 | 1 }
  | { type: 'setWordOfTheDay'; word?: string; meaning?: string; example?: string }
  | { type: 'setCrutchThreshold'; value: number }
  | { type: 'setMeeting'; title?: string; date?: string };

/** Settings carried into a new meeting. */
export type DkKeep = Pick<DkState, 'words' | 'crutchThreshold'>;

function checkDate(date: string): void {
  if (!DATE_RE.test(date)) throw new Error(`Date must be YYYY-MM-DD, got "${date}"`);
}

export function newDistractions(
  today: string,
  speakers: { id: string; name: string }[],
  keep?: DkKeep,
  title = '',
): DkState {
  checkDate(today);
  return {
    version: 1,
    meeting: { title, date: today },
    words: (keep?.words ?? DEFAULT_FILLER_WORDS).map((w) => ({ ...w })),
    wordOfTheDay: { word: '', meaning: '', example: '' },
    crutchThreshold: keep?.crutchThreshold ?? CRUTCH_THRESHOLD_DEFAULT,
    speakers: speakers.map((sp) => ({ id: sp.id, name: sp.name, counts: {}, wod: 0, notes: '' })),
    activeSpeakerId: speakers[0]?.id ?? null,
    taps: [],
  };
}

/**
 * A new meeting whose speakers come from the Timer's default setup (`yaml`; null = empty).
 * `keep` carries the filler words and crutch threshold over; the Word of the Day and all counts start empty.
 * Throws if the template is invalid.
 */
export function startDistractionsMeeting(
  today: string,
  yaml: string | null,
  newId: () => string,
  keep?: DkKeep,
): DkState {
  const timer = startNewMeeting(today, yaml, newId);
  return newDistractions(
    today,
    timer.speakers.map((sp) => ({ id: sp.id, name: sp.name })),
    keep,
    timer.meeting.title,
  );
}

export function countOf(sp: DkSpeaker, target: string): number {
  return target === WOD_TARGET ? sp.wod : (sp.counts[target] ?? 0);
}

/** Total filler words (Word of the Day uses are not fillers). Only words still in the list count. */
export function totalFillers(s: DkState, sp: DkSpeaker): number {
  return s.words.reduce((sum, w) => sum + countOf(sp, w.id), 0);
}

export function isCrutch(s: DkState, count: number): boolean {
  return count >= s.crutchThreshold;
}

/** Filler words this speaker used at least `crutchThreshold` times, in list order. */
export function crutchWords(s: DkState, sp: DkSpeaker): FillerWord[] {
  return s.words.filter((w) => isCrutch(s, countOf(sp, w.id)));
}

export function lastTap(s: DkState, speakerId: string): Tap | undefined {
  for (let i = s.taps.length - 1; i >= 0; i--) if (s.taps[i].speakerId === speakerId) return s.taps[i];
  return undefined;
}

/** Display label of a tap target. */
export function targetLabel(s: DkState, target: string): string {
  if (target === WOD_TARGET) return s.wordOfTheDay.word.trim() || 'Word of the Day';
  return s.words.find((w) => w.id === target)?.text ?? target;
}

function speakerIndex(s: DkState, id: string): number {
  const i = s.speakers.findIndex((x) => x.id === id);
  if (i < 0) throw new Error(`Unknown speaker "${id}"`);
  return i;
}

function wordIndex(s: DkState, id: string): number {
  const i = s.words.findIndex((w) => w.id === id);
  if (i < 0) throw new Error(`Unknown filler word "${id}"`);
  return i;
}

function checkTarget(s: DkState, target: string): void {
  if (target !== WOD_TARGET) wordIndex(s, target);
}

function updateSpeaker(s: DkState, id: string, fn: (sp: DkSpeaker) => DkSpeaker): DkState {
  const i = speakerIndex(s, id);
  const speakers = s.speakers.slice();
  speakers[i] = fn(speakers[i]);
  return { ...s, speakers };
}

function addToCount(s: DkState, sp: DkSpeaker, target: string, delta: 1 | -1): DkSpeaker {
  const next = countOf(sp, target) + delta;
  if (next < 0) throw new Error(`"${targetLabel(s, target)}" for ${sp.name || 'this speaker'} is already 0`);
  if (target === WOD_TARGET) return { ...sp, wod: next };
  const counts = { ...sp.counts };
  if (next === 0) delete counts[target];
  else counts[target] = next;
  return { ...sp, counts };
}

/** Removes the latest tap matching `pred` (if any). */
function dropLastTap(taps: Tap[], pred: (t: Tap) => boolean): Tap[] {
  for (let i = taps.length - 1; i >= 0; i--) {
    if (pred(taps[i])) return [...taps.slice(0, i), ...taps.slice(i + 1)];
  }
  return taps;
}

/** Trimmed, validated word text. Throws on empty, too long, or a duplicate of another word (ignoring case). */
export function validateWordText(s: DkState, text: string, selfId?: string): string {
  const t = text.trim();
  if (!t) throw new Error('A filler word cannot be empty');
  if (t.length > WORD_MAX_LENGTH) throw new Error(`A filler word can be at most ${WORD_MAX_LENGTH} characters`);
  const dup = s.words.find((w) => w.id !== selfId && w.text.toLowerCase() === t.toLowerCase());
  if (dup) throw new Error(`"${dup.text}" is already in the list`);
  return t;
}

/** Total counts for a word across all speakers. */
export function wordUses(s: DkState, wordId: string): number {
  return s.speakers.reduce((sum, sp) => sum + countOf(sp, wordId), 0);
}

function move<T>(list: T[], i: number, delta: -1 | 1): T[] | null {
  const j = i + delta;
  if (j < 0 || j >= list.length) return null;
  const out = list.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export function dkReducer(s: DkState, a: DkAction): DkState {
  switch (a.type) {
    case 'addSpeaker': {
      if (s.speakers.some((x) => x.id === a.id)) throw new Error(`Speaker id "${a.id}" already exists`);
      const insertAt = a.after === undefined ? s.speakers.length : speakerIndex(s, a.after) + 1;
      const speaker: DkSpeaker = {
        id: a.id,
        name: a.name ?? `Speaker ${s.speakers.length + 1}`,
        counts: {},
        wod: 0,
        notes: '',
      };
      const speakers = s.speakers.slice();
      speakers.splice(insertAt, 0, speaker);
      return { ...s, speakers, activeSpeakerId: a.id };
    }
    case 'removeSpeaker': {
      const i = speakerIndex(s, a.id);
      const speakers = s.speakers.filter((x) => x.id !== a.id);
      let activeSpeakerId = s.activeSpeakerId;
      if (activeSpeakerId === a.id) activeSpeakerId = (speakers[i] ?? speakers[i - 1])?.id ?? null;
      return { ...s, speakers, activeSpeakerId, taps: s.taps.filter((t) => t.speakerId !== a.id) };
    }
    case 'moveSpeaker': {
      const speakers = move(s.speakers, speakerIndex(s, a.id), a.delta);
      return speakers ? { ...s, speakers } : s;
    }
    case 'renameSpeaker':
      return updateSpeaker(s, a.id, (sp) => ({ ...sp, name: a.name }));
    case 'setNotes':
      return updateSpeaker(s, a.id, (sp) => ({ ...sp, notes: a.notes }));
    case 'select':
      speakerIndex(s, a.id);
      return { ...s, activeSpeakerId: a.id };
    case 'tap': {
      checkTarget(s, a.target);
      const next = updateSpeaker(s, a.id, (sp) => addToCount(s, sp, a.target, 1));
      return { ...next, taps: [...s.taps, { speakerId: a.id, target: a.target }] };
    }
    case 'untap': {
      checkTarget(s, a.target);
      const next = updateSpeaker(s, a.id, (sp) => addToCount(s, sp, a.target, -1));
      return { ...next, taps: dropLastTap(s.taps, (t) => t.speakerId === a.id && t.target === a.target) };
    }
    case 'undo': {
      const t = lastTap(s, a.id);
      if (!t) throw new Error(`Nothing to undo for "${s.speakers[speakerIndex(s, a.id)].name}"`);
      const next = updateSpeaker(s, a.id, (sp) => addToCount(s, sp, t.target, -1));
      return { ...next, taps: dropLastTap(s.taps, (x) => x === t) };
    }
    case 'addWord': {
      if (a.id === WOD_TARGET) throw new Error(`Word id "${WOD_TARGET}" is reserved`);
      if (s.words.some((w) => w.id === a.id)) throw new Error(`Word id "${a.id}" already exists`);
      const text = validateWordText(s, a.text);
      return { ...s, words: [...s.words, { id: a.id, text }] };
    }
    case 'renameWord': {
      const i = wordIndex(s, a.id);
      const text = validateWordText(s, a.text, a.id);
      const words = s.words.slice();
      words[i] = { ...words[i], text };
      return { ...s, words };
    }
    case 'removeWord': {
      const w = s.words[wordIndex(s, a.id)];
      const uses = wordUses(s, a.id);
      if (uses > 0 && !a.discardCounts) {
        throw new Error(`"${w.text}" has ${uses} count${uses === 1 ? '' : 's'}; removing it would delete them`);
      }
      return {
        ...s,
        words: s.words.filter((x) => x.id !== a.id),
        speakers: s.speakers.map((sp) => {
          if (!(a.id in sp.counts)) return sp;
          const counts = { ...sp.counts };
          delete counts[a.id];
          return { ...sp, counts };
        }),
        taps: s.taps.filter((t) => t.target !== a.id),
      };
    }
    case 'moveWord': {
      const words = move(s.words, wordIndex(s, a.id), a.delta);
      return words ? { ...s, words } : s;
    }
    case 'setWordOfTheDay':
      return {
        ...s,
        wordOfTheDay: {
          word: a.word ?? s.wordOfTheDay.word,
          meaning: a.meaning ?? s.wordOfTheDay.meaning,
          example: a.example ?? s.wordOfTheDay.example,
        },
      };
    case 'setCrutchThreshold': {
      if (!Number.isInteger(a.value) || a.value < 1 || a.value > CRUTCH_THRESHOLD_MAX) {
        throw new Error(`Crutch word threshold must be a whole number from 1 to ${CRUTCH_THRESHOLD_MAX}, got ${a.value}`);
      }
      return { ...s, crutchThreshold: a.value };
    }
    case 'setMeeting': {
      if (a.date !== undefined && !DATE_RE.test(a.date)) {
        throw new Error(`Meeting date must be YYYY-MM-DD, got "${a.date}"`);
      }
      return { ...s, meeting: { title: a.title ?? s.meeting.title, date: a.date ?? s.meeting.date } };
    }
    default: {
      const never: never = a;
      throw new Error(`Unknown action ${JSON.stringify(never)}`);
    }
  }
}
