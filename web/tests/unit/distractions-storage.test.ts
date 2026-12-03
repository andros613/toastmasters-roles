import { describe, expect, it } from 'vitest';
import { WOD_TARGET, dkReducer, newDistractions, type DkState } from '../../src/lib/distractions';
import { DK_STORAGE_KEY, loadDistractions, saveDistractions } from '../../src/lib/distractions-storage';

class MemoryStorage implements Pick<Storage, 'getItem' | 'setItem'> {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.has(k) ? this.data.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}

function sample(): DkState {
  let s = newDistractions('2026-12-02', [
    { id: 'a', name: 'Ann' },
    { id: 'b', name: 'Bob' },
  ]);
  s = dkReducer(s, { type: 'addWord', id: 'w1', text: 'actually' });
  s = dkReducer(s, { type: 'tap', id: 'a', target: 'um' });
  s = dkReducer(s, { type: 'tap', id: 'a', target: 'w1' });
  s = dkReducer(s, { type: 'tap', id: 'b', target: WOD_TARGET });
  s = dkReducer(s, { type: 'setNotes', id: 'a', notes: 'n' });
  s = dkReducer(s, { type: 'setWordOfTheDay', word: 'ebullient', meaning: 'cheerful', example: 'An ebullient host.' });
  return s;
}

function stored(mutate: (d: Record<string, any>) => void): MemoryStorage {
  const d = JSON.parse(JSON.stringify(sample()));
  mutate(d);
  const st = new MemoryStorage();
  st.setItem(DK_STORAGE_KEY, JSON.stringify(d));
  return st;
}

describe('distractions storage', () => {
  it('uses its own key', () => {
    expect(DK_STORAGE_KEY).toBe('toastmasters-timer:distractions:v1');
  });

  it('returns null when nothing is stored', () => {
    expect(loadDistractions(new MemoryStorage())).toEqual({ ok: true, state: null });
  });

  it('round-trips losslessly', () => {
    const st = new MemoryStorage();
    const s = sample();
    expect(saveDistractions(st, s)).toEqual({ ok: true });
    expect(loadDistractions(st)).toEqual({ ok: true, state: s });
  });

  it('reports corrupt JSON without deleting it', () => {
    const st = new MemoryStorage();
    st.setItem(DK_STORAGE_KEY, '{not json');
    const r = loadDistractions(st);
    expect(r).toMatchObject({ ok: false, raw: '{not json' });
    if (!r.ok) expect(r.error).toMatch(/not valid JSON/);
    expect(st.getItem(DK_STORAGE_KEY)).toBe('{not json');
  });

  const invalid: [string, (d: Record<string, any>) => void, RegExp][] = [
    ['a count for an unknown word', (d) => (d.speakers[0].counts.ghost = 2), /unknown filler word "ghost"/],
    ['a negative count', (d) => (d.speakers[0].counts.um = -1), /speakers\.0\.counts\.um/],
    ['a zero threshold', (d) => (d.crutchThreshold = 0), /crutchThreshold/],
    ['a tap for an unknown speaker', (d) => d.taps.push({ speakerId: 'zz', target: 'um' }), /unknown speaker "zz"/],
    ['a duplicate word text', (d) => (d.words[1].text = 'UH'), /duplicate filler word "UH"/],
    ['an unknown key', (d) => (d.extra = 1), /extra|Unrecognized/],
    ['a missing active speaker', (d) => (d.activeSpeakerId = 'zz'), /activeSpeakerId/],
  ];

  for (const [what, mutate, msg] of invalid) {
    it(`reports ${what} without deleting it`, () => {
      const st = stored(mutate);
      const raw = st.getItem(DK_STORAGE_KEY);
      const r = loadDistractions(st);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error).toMatch(/Saved data is invalid/);
        expect(r.error).toMatch(msg);
        expect(r.raw).toBe(raw);
      }
      expect(st.getItem(DK_STORAGE_KEY)).toBe(raw);
    });
  }

  it('surfaces a failing setItem (quota) as an error', () => {
    const st = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const r = saveDistractions(st, sample());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/Could not save.*QuotaExceededError/);
  });
});
