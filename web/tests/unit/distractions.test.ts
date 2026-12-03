import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import {
  CRUTCH_THRESHOLD_DEFAULT,
  DEFAULT_FILLER_WORDS,
  WOD_TARGET,
  countOf,
  crutchWords,
  dkReducer,
  lastTap,
  newDistractions,
  startDistractionsMeeting,
  totalFillers,
  type DkAction,
  type DkState,
} from '../../src/lib/distractions';

const TODAY = '2026-12-02';
const CLUB = readFileSync(fileURLToPath(new URL('../../../examples/club-meeting.yaml', import.meta.url)), 'utf8');

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

function base(): DkState {
  return newDistractions(TODAY, [
    { id: 'a', name: 'Ann' },
    { id: 'b', name: 'Bob' },
  ]);
}

function run(s: DkState, ...actions: DkAction[]): DkState {
  return actions.reduce(dkReducer, s);
}

const tap = (id: string, target: string): DkAction => ({ type: 'tap', id, target });

describe('defaults', () => {
  it('has the user-requested filler words and a crutch threshold of 5', () => {
    expect(DEFAULT_FILLER_WORDS.map((w) => w.text)).toEqual(['uh', 'um', 'so', 'and', 'you know', 'like', 'basically', 'right', 'tongue click']);
    expect(CRUTCH_THRESHOLD_DEFAULT).toBe(5);
  });

  it('newDistractions starts with no counts and selects the first speaker', () => {
    const s = base();
    expect(s.words).toEqual(DEFAULT_FILLER_WORDS);
    expect(s.crutchThreshold).toBe(5);
    expect(s.activeSpeakerId).toBe('a');
    expect(s.speakers[0]).toEqual({ id: 'a', name: 'Ann', counts: {}, wod: 0, notes: '' });
    expect(s.wordOfTheDay).toEqual({ word: '', meaning: '', example: '' });
    expect(s.taps).toEqual([]);
    expect(newDistractions(TODAY, []).activeSpeakerId).toBeNull();
  });

  it('newDistractions rejects a bad date', () => {
    expect(() => newDistractions('12/02/2026', [])).toThrow(/YYYY-MM-DD/);
  });
});

describe('startDistractionsMeeting', () => {
  let n = 0;
  const ids = () => `id${++n}`;

  it('uses the built-in club meeting speakers', () => {
    const s = startDistractionsMeeting(TODAY, CLUB, ids);
    const names = (parse(CLUB) as { speakers: { name: string }[] }).speakers.map((x) => x.name);
    expect(s.speakers.map((x) => x.name)).toEqual(names);
    expect(s.speakers).toHaveLength(15);
    expect(s.meeting.date).toBe(TODAY);
    expect(s.activeSpeakerId).toBe(s.speakers[0].id);
  });

  it('starts empty from a null template and throws on an invalid one', () => {
    expect(startDistractionsMeeting(TODAY, null, ids).speakers).toEqual([]);
    expect(() => startDistractionsMeeting(TODAY, 'version: 1\nspeakers:\n  - { name: A, preset: nope }\n', ids)).toThrow(
      /unknown preset "nope"/,
    );
  });

  it('keeps the filler words and threshold, but not the Word of the Day', () => {
    let prev = run(
      base(),
      { type: 'addWord', id: 'w1', text: 'actually' },
      { type: 'setCrutchThreshold', value: 3 },
      { type: 'setWordOfTheDay', word: 'ebullient' },
    );
    prev = run(prev, tap('a', 'w1'));
    const s = startDistractionsMeeting(TODAY, null, ids, prev);
    expect(s.words).toEqual(prev.words);
    expect(s.crutchThreshold).toBe(3);
    expect(s.wordOfTheDay.word).toBe('');
    expect(s.taps).toEqual([]);
  });
});

describe('tap, untap and undo', () => {
  it('tap adds one and logs it; untap removes one', () => {
    let s = run(base(), tap('a', 'um'), tap('a', 'um'));
    expect(countOf(s.speakers[0], 'um')).toBe(2);
    expect(s.taps).toEqual([
      { speakerId: 'a', target: 'um' },
      { speakerId: 'a', target: 'um' },
    ]);
    s = run(s, { type: 'untap', id: 'a', target: 'um' });
    expect(countOf(s.speakers[0], 'um')).toBe(1);
  });

  it('untap at zero throws and leaves the state unchanged', () => {
    const s = deepFreeze(base());
    expect(() => dkReducer(s, { type: 'untap', id: 'a', target: 'um' })).toThrow(/already 0/);
    expect(countOf(s.speakers[0], 'um')).toBe(0);
  });

  it('a count back at zero has no key', () => {
    const s = run(base(), tap('a', 'um'), { type: 'untap', id: 'a', target: 'um' });
    expect(s.speakers[0].counts).toEqual({});
  });

  it('undo reverses only that speaker’s latest tap', () => {
    const s = run(base(), tap('a', 'uh'), tap('a', 'um'), tap('b', 'so'), { type: 'undo', id: 'a' });
    expect(countOf(s.speakers[0], 'uh')).toBe(1);
    expect(countOf(s.speakers[0], 'um')).toBe(0);
    expect(countOf(s.speakers[1], 'so')).toBe(1);
    expect(lastTap(s, 'a')).toEqual({ speakerId: 'a', target: 'uh' });
    expect(lastTap(s, 'b')).toEqual({ speakerId: 'b', target: 'so' });
  });

  it('undo with nothing to undo throws', () => {
    expect(() => dkReducer(base(), { type: 'undo', id: 'a' })).toThrow(/Nothing to undo/);
  });

  it('tap, tap, untap, undo ends at zero (no double count)', () => {
    const s = run(base(), tap('a', 'um'), tap('a', 'um'), { type: 'untap', id: 'a', target: 'um' }, { type: 'undo', id: 'a' });
    expect(countOf(s.speakers[0], 'um')).toBe(0);
    expect(lastTap(s, 'a')).toBeUndefined();
  });

  it('unknown targets and speakers throw', () => {
    expect(() => dkReducer(base(), tap('a', 'nope'))).toThrow(/Unknown filler word "nope"/);
    expect(() => dkReducer(base(), tap('zz', 'um'))).toThrow(/Unknown speaker "zz"/);
  });

  it('counts Word of the Day uses separately from fillers', () => {
    const s = run(base(), tap('a', WOD_TARGET), tap('a', WOD_TARGET), tap('a', 'um'));
    expect(s.speakers[0].wod).toBe(2);
    expect(countOf(s.speakers[0], WOD_TARGET)).toBe(2);
    expect(totalFillers(s, s.speakers[0])).toBe(1);
    const u = run(s, { type: 'undo', id: 'a' }, { type: 'undo', id: 'a' });
    expect(u.speakers[0].wod).toBe(1);
  });
});

describe('crutch words', () => {
  it('flags a word at the threshold (5), not below', () => {
    let s = run(base(), ...Array.from({ length: 4 }, () => tap('a', 'um')));
    expect(crutchWords(s, s.speakers[0])).toEqual([]);
    s = run(s, tap('a', 'um'));
    expect(crutchWords(s, s.speakers[0]).map((w) => w.text)).toEqual(['um']);
  });

  it('uses the configured threshold', () => {
    const s = run(base(), { type: 'setCrutchThreshold', value: 3 }, tap('a', 'so'), tap('a', 'so'), tap('a', 'so'));
    expect(crutchWords(s, s.speakers[0]).map((w) => w.text)).toEqual(['so']);
  });

  it('rejects invalid thresholds', () => {
    for (const value of [0, 1.5, 100]) {
      expect(() => dkReducer(base(), { type: 'setCrutchThreshold', value })).toThrow(/whole number from 1 to 99/);
    }
  });
});

describe('filler words', () => {
  it('adds a trimmed word', () => {
    const s = dkReducer(base(), { type: 'addWord', id: 'w1', text: '  actually  ' });
    expect(s.words.at(-1)).toEqual({ id: 'w1', text: 'actually' });
  });

  it('rejects empty, too long, duplicate and reserved words', () => {
    expect(() => dkReducer(base(), { type: 'addWord', id: 'w1', text: '  ' })).toThrow(/cannot be empty/);
    expect(() => dkReducer(base(), { type: 'addWord', id: 'w1', text: 'x'.repeat(41) })).toThrow(/40 characters/);
    expect(() => dkReducer(base(), { type: 'addWord', id: 'w1', text: 'UM' })).toThrow(/already in the list/);
    expect(() => dkReducer(base(), { type: 'addWord', id: WOD_TARGET, text: 'actually' })).toThrow(/reserved/);
    expect(() => dkReducer(base(), { type: 'addWord', id: 'um', text: 'actually' })).toThrow(/already exists/);
  });

  it('rename keeps counts; renaming to a duplicate throws', () => {
    let s = run(base(), tap('a', 'um'));
    s = dkReducer(s, { type: 'renameWord', id: 'um', text: 'umm' });
    expect(s.words.find((w) => w.id === 'um')?.text).toBe('umm');
    expect(countOf(s.speakers[0], 'um')).toBe(1);
    expect(() => dkReducer(s, { type: 'renameWord', id: 'um', text: 'Uh' })).toThrow(/already in the list/);
    // Renaming to itself with a different case is fine.
    expect(dkReducer(s, { type: 'renameWord', id: 'um', text: 'UMM' }).words.find((w) => w.id === 'um')?.text).toBe('UMM');
  });

  it('removes a word without counts', () => {
    const s = dkReducer(base(), { type: 'removeWord', id: 'so' });
    expect(s.words.map((w) => w.id)).not.toContain('so');
  });

  it('refuses to remove a word with counts unless told to discard them', () => {
    const s = deepFreeze(run(base(), tap('a', 'um'), tap('b', 'um'), tap('a', 'uh')));
    expect(() => dkReducer(s, { type: 'removeWord', id: 'um' })).toThrow(/has 2 counts/);
    expect(s.words.map((w) => w.id)).toContain('um');
    const r = dkReducer(s, { type: 'removeWord', id: 'um', discardCounts: true });
    expect(r.words.map((w) => w.id)).not.toContain('um');
    expect(r.speakers[0].counts).toEqual({ uh: 1 });
    expect(r.speakers[1].counts).toEqual({});
    expect(r.taps).toEqual([{ speakerId: 'a', target: 'uh' }]);
  });

  it('moves words up and down, ignoring moves past the ends', () => {
    let s = dkReducer(base(), { type: 'moveWord', id: 'um', delta: -1 });
    expect(s.words.slice(0, 2).map((w) => w.id)).toEqual(['um', 'uh']);
    s = dkReducer(s, { type: 'moveWord', id: 'um', delta: -1 });
    expect(s.words[0].id).toBe('um');
  });
});

describe('speakers', () => {
  it('adds below the selected speaker and selects it', () => {
    const s = dkReducer(base(), { type: 'addSpeaker', id: 'c', after: 'a' });
    expect(s.speakers.map((x) => x.id)).toEqual(['a', 'c', 'b']);
    expect(s.speakers[1].name).toBe('Speaker 3');
    expect(s.activeSpeakerId).toBe('c');
    const t = dkReducer(base(), { type: 'addSpeaker', id: 'c', name: 'Cy' });
    expect(t.speakers.map((x) => x.name)).toEqual(['Ann', 'Bob', 'Cy']);
  });

  it('rejects a duplicate id', () => {
    expect(() => dkReducer(base(), { type: 'addSpeaker', id: 'a' })).toThrow(/already exists/);
  });

  it('remove drops the speaker’s taps and selects the neighbor', () => {
    const s = run(base(), tap('a', 'um'), tap('b', 'um'), { type: 'removeSpeaker', id: 'a' });
    expect(s.speakers.map((x) => x.id)).toEqual(['b']);
    expect(s.taps).toEqual([{ speakerId: 'b', target: 'um' }]);
    expect(s.activeSpeakerId).toBe('b');
    const t = run(base(), { type: 'select', id: 'b' }, { type: 'removeSpeaker', id: 'b' });
    expect(t.activeSpeakerId).toBe('a');
  });

  it('moves, renames, sets notes and selects', () => {
    const s = run(
      base(),
      { type: 'moveSpeaker', id: 'b', delta: -1 },
      { type: 'renameSpeaker', id: 'a', name: 'Anne' },
      { type: 'setNotes', id: 'a', notes: 'Nice phrase' },
      { type: 'select', id: 'b' },
    );
    expect(s.speakers.map((x) => x.name)).toEqual(['Bob', 'Anne']);
    expect(s.speakers[1].notes).toBe('Nice phrase');
    expect(s.activeSpeakerId).toBe('b');
    expect(() => dkReducer(s, { type: 'select', id: 'zz' })).toThrow(/Unknown speaker/);
  });
});

describe('meeting settings', () => {
  it('setWordOfTheDay keeps counts', () => {
    const s = run(base(), tap('a', WOD_TARGET), { type: 'setWordOfTheDay', word: 'ebullient', meaning: 'cheerful' });
    expect(s.wordOfTheDay).toEqual({ word: 'ebullient', meaning: 'cheerful', example: '' });
    expect(s.speakers[0].wod).toBe(1);
  });

  it('setMeeting rejects a bad date', () => {
    expect(() => dkReducer(base(), { type: 'setMeeting', date: '2026-1-2' })).toThrow(/YYYY-MM-DD/);
    expect(dkReducer(base(), { type: 'setMeeting', title: 'Weekly' }).meeting).toEqual({ title: 'Weekly', date: TODAY });
  });

  it('never mutates its input', () => {
    const s = deepFreeze(run(base(), tap('a', 'um')));
    const actions: DkAction[] = [
      tap('a', 'um'),
      { type: 'untap', id: 'a', target: 'um' },
      { type: 'undo', id: 'a' },
      { type: 'addWord', id: 'w1', text: 'actually' },
      { type: 'renameWord', id: 'uh', text: 'uhh' },
      { type: 'moveWord', id: 'um', delta: 1 },
      { type: 'removeWord', id: 'um', discardCounts: true },
      { type: 'addSpeaker', id: 'c', after: 'a' },
      { type: 'removeSpeaker', id: 'a' },
      { type: 'moveSpeaker', id: 'a', delta: 1 },
      { type: 'renameSpeaker', id: 'a', name: 'X' },
      { type: 'setNotes', id: 'a', notes: 'x' },
      { type: 'setWordOfTheDay', word: 'x' },
      { type: 'setCrutchThreshold', value: 2 },
      { type: 'setMeeting', title: 'x' },
    ];
    for (const a of actions) expect(() => dkReducer(s, a)).not.toThrow();
  });
});
