import { describe, expect, it } from 'vitest';
import { BUILTIN_PRESETS } from '../../src/lib/presets';
import { elapsedMs, isRunning, newSession, reducer, runningSpeaker, type Session } from '../../src/lib/session';

const T0 = 1_700_000_000_000;

function withSpeakers(...names: string[]): Session {
  let s = newSession('2026-12-02');
  names.forEach((name, i) => {
    s = reducer(s, { type: 'addSpeaker', id: `s${i + 1}`, name, presetId: 'icebreaker' });
  });
  return s;
}

describe('newSession', () => {
  it('has built-in presets, the given date and no speakers', () => {
    const s = newSession('2026-12-02');
    expect(s.presets).toEqual(BUILTIN_PRESETS);
    expect(s.meeting.date).toBe('2026-12-02');
    expect(s.speakers).toEqual([]);
    expect(s.endGrace).toBe(30);
  });
});

describe('elapsedMs', () => {
  it('sums closed segments and adds now - start for an open one', () => {
    const sp = {
      ...withSpeakers('A').speakers[0],
      segments: [
        { start: T0, stop: T0 + 10_000 },
        { start: T0 + 20_000, stop: null },
      ],
    };
    expect(elapsedMs(sp, T0 + 25_000)).toBe(15_000);
    expect(isRunning(sp)).toBe(true);
  });
});

describe('reducer: timing', () => {
  it('starting B closes A at the same instant so only one runs', () => {
    let s = withSpeakers('A', 'B');
    s = reducer(s, { type: 'start', id: 's1', now: T0 });
    s = reducer(s, { type: 'start', id: 's2', now: T0 + 5000 });
    expect(s.speakers[0].segments).toEqual([{ start: T0, stop: T0 + 5000 }]);
    expect(s.speakers[1].segments).toEqual([{ start: T0 + 5000, stop: null }]);
    expect(s.speakers.filter(isRunning)).toHaveLength(1);
    expect(runningSpeaker(s)?.id).toBe('s2');
    expect(s.activeSpeakerId).toBe('s2');
  });

  it('stop then start accumulates', () => {
    let s = withSpeakers('A');
    s = reducer(s, { type: 'start', id: 's1', now: T0 });
    s = reducer(s, { type: 'stop', now: T0 + 10_000 });
    s = reducer(s, { type: 'start', id: 's1', now: T0 + 60_000 });
    expect(elapsedMs(s.speakers[0], T0 + 65_000)).toBe(15_000);
  });

  it('reset clears segments', () => {
    let s = withSpeakers('A');
    s = reducer(s, { type: 'start', id: 's1', now: T0 });
    s = reducer(s, { type: 'reset', id: 's1' });
    expect(s.speakers[0].segments).toEqual([]);
  });

  it('stop with nothing running throws', () => {
    expect(() => reducer(withSpeakers('A'), { type: 'stop', now: T0 })).toThrow(/No speaker is running/);
  });

  it('start on an already running speaker throws', () => {
    const s = reducer(withSpeakers('A'), { type: 'start', id: 's1', now: T0 });
    expect(() => reducer(s, { type: 'start', id: 's1', now: T0 + 1 })).toThrow(/already running/);
  });

  it('stop before start throws', () => {
    const s = reducer(withSpeakers('A'), { type: 'start', id: 's1', now: T0 });
    expect(() => reducer(s, { type: 'stop', now: T0 - 1 })).toThrow(/before it started/);
  });

  it('unknown speaker id throws', () => {
    expect(() => reducer(withSpeakers('A'), { type: 'start', id: 'nope', now: T0 })).toThrow(/Unknown speaker "nope"/);
  });
});

describe('reducer: editing', () => {
  it('adds with the given preset limits, defaulting to the last speaker preset', () => {
    let s = newSession('2026-12-02');
    s = reducer(s, { type: 'addSpeaker', id: 'a' });
    expect(s.speakers[0].presetId).toBe('prepared');
    expect(s.speakers[0].limits).toEqual({ green: 300, yellow: 360, red: 420, end: 450 });
    s = reducer(s, { type: 'addSpeaker', id: 'b', presetId: 'table-topics' });
    s = reducer(s, { type: 'addSpeaker', id: 'c' });
    expect(s.speakers[2].presetId).toBe('table-topics');
    expect(s.activeSpeakerId).toBe('c');
  });

  it('rejects duplicate ids and unknown presets', () => {
    const s = withSpeakers('A');
    expect(() => reducer(s, { type: 'addSpeaker', id: 's1' })).toThrow(/already exists/);
    expect(() => reducer(s, { type: 'addSpeaker', id: 'x', presetId: 'nope' })).toThrow(/Unknown preset "nope"/);
  });

  it('removes, reorders and renames', () => {
    let s = withSpeakers('A', 'B', 'C');
    s = reducer(s, { type: 'moveSpeaker', id: 's3', delta: -1 });
    expect(s.speakers.map((x) => x.name)).toEqual(['A', 'C', 'B']);
    s = reducer(s, { type: 'moveSpeaker', id: 's1', delta: -1 }); // no-op at top
    expect(s.speakers.map((x) => x.name)).toEqual(['A', 'C', 'B']);
    s = reducer(s, { type: 'renameSpeaker', id: 's2', name: 'Bee' });
    s = reducer(s, { type: 'removeSpeaker', id: 's1' });
    expect(s.speakers.map((x) => x.name)).toEqual(['C', 'Bee']);
  });

  it('removing the active speaker selects another', () => {
    let s = withSpeakers('A', 'B');
    s = reducer(s, { type: 'select', id: 's2' });
    s = reducer(s, { type: 'removeSpeaker', id: 's2' });
    expect(s.activeSpeakerId).toBe('s1');
  });

  it('setLimits marks the speaker custom; invalid limits throw and leave state unchanged', () => {
    let s = withSpeakers('A');
    s = reducer(s, { type: 'setLimits', id: 's1', limits: { green: 30, yellow: 45, red: 60, end: 70 } });
    expect(s.speakers[0].presetId).toBeNull();
    expect(s.speakers[0].limits.end).toBe(70);
    const before = structuredClone(s);
    expect(() =>
      reducer(s, { type: 'setLimits', id: 's1', limits: { green: 30, yellow: 20, red: 60, end: 70 } }),
    ).toThrow(/yellow.*greater than green/);
    expect(s).toEqual(before);
  });

  it('setPreset copies the preset limits', () => {
    let s = withSpeakers('A');
    s = reducer(s, { type: 'setPreset', id: 's1', presetId: 'evaluation' });
    expect(s.speakers[0].limits).toEqual({ green: 120, yellow: 150, red: 180, end: 210 });
  });

  it('sets notes and meeting info', () => {
    let s = withSpeakers('A');
    s = reducer(s, { type: 'setNotes', id: 's1', notes: 'Great eye contact' });
    s = reducer(s, { type: 'setMeeting', title: 'Club night' });
    expect(s.speakers[0].notes).toBe('Great eye contact');
    expect(s.meeting).toEqual({ title: 'Club night', date: '2026-12-02' });
    expect(() => reducer(s, { type: 'setMeeting', date: '12/02/2026' })).toThrow(/YYYY-MM-DD/);
  });

  it('clear returns a fresh session for today', () => {
    let s = withSpeakers('A');
    s = reducer(s, { type: 'clear', today: '2026-12-09' });
    expect(s).toEqual(newSession('2026-12-09'));
  });

  it('does not mutate the input state', () => {
    const s = withSpeakers('A');
    const before = structuredClone(s);
    reducer(s, { type: 'start', id: 's1', now: T0 });
    reducer(s, { type: 'setNotes', id: 's1', notes: 'x' });
    expect(s).toEqual(before);
  });
});

describe('reducer: add after the selected speaker', () => {
  function clubLike(): Session {
    let s = newSession('2026-12-02');
    s = { ...s, presets: [...s.presets, { id: 'ttm', label: 'Table Topics Master', limits: { green: 60, yellow: 90, red: 120, end: 150 }, next: 'table-topics' }] };
    s = reducer(s, { type: 'addSpeaker', id: 'm', name: 'Master', presetId: 'ttm' });
    s = reducer(s, { type: 'addSpeaker', id: 'e', name: 'Evaluator', presetId: 'evaluation' });
    return s;
  }

  it('inserts directly below the given speaker and selects the new one', () => {
    let s = clubLike();
    s = reducer(s, { type: 'addSpeaker', id: 't1', after: 'm' });
    s = reducer(s, { type: 'addSpeaker', id: 't2', after: 't1' });
    expect(s.speakers.map((x) => x.id)).toEqual(['m', 't1', 't2', 'e']);
    expect(s.activeSpeakerId).toBe('t2');
  });

  it("uses the preset's `next` when set, otherwise copies the preset above", () => {
    let s = clubLike();
    s = reducer(s, { type: 'addSpeaker', id: 't1', after: 'm' });
    expect(s.speakers[1].presetId).toBe('table-topics');
    s = reducer(s, { type: 'addSpeaker', id: 't2', after: 't1' });
    expect(s.speakers[2].presetId).toBe('table-topics');
    s = reducer(s, { type: 'addSpeaker', id: 'e2', after: 'e' });
    expect(s.speakers[4].presetId).toBe('evaluation');
  });

  it('names new speakers after their preset, numbered', () => {
    let s = clubLike();
    s = reducer(s, { type: 'addSpeaker', id: 't1', after: 'm' });
    s = reducer(s, { type: 'addSpeaker', id: 't2', after: 't1' });
    expect(s.speakers.slice(1, 3).map((x) => x.name)).toEqual(['Table Topics: Speaker 1', 'Table Topics: Speaker 2']);
  });

  it('copies custom limits from a custom speaker above', () => {
    let s = clubLike();
    s = reducer(s, { type: 'setLimits', id: 'e', limits: { green: 10, yellow: 20, red: 30, end: 40 } });
    s = reducer(s, { type: 'addSpeaker', id: 'c', after: 'e' });
    expect(s.speakers[2].presetId).toBeNull();
    expect(s.speakers[2].limits).toEqual({ green: 10, yellow: 20, red: 30, end: 40 });
  });

  it('an explicit presetId wins over the speaker above', () => {
    const s = reducer(clubLike(), { type: 'addSpeaker', id: 'x', after: 'm', presetId: 'icebreaker' });
    expect(s.speakers[1].presetId).toBe('icebreaker');
  });

  it('throws for an unknown `after` id', () => {
    expect(() => reducer(clubLike(), { type: 'addSpeaker', id: 'x', after: 'nope' })).toThrow(/Unknown speaker "nope"/);
  });
});
