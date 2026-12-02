import { describe, expect, it } from 'vitest';
import { newSession, reducer } from '../../src/lib/session';
import { STORAGE_KEY, loadSession, saveSession } from '../../src/lib/storage';

class MemoryStorage implements Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.has(k) ? this.data.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

function sample() {
  let s = newSession('2026-12-02');
  s = reducer(s, { type: 'addSpeaker', id: 'a', name: 'A' });
  s = reducer(s, { type: 'setNotes', id: 'a', notes: 'n' });
  s = reducer(s, { type: 'start', id: 'a', now: 1000 });
  return s;
}

describe('storage', () => {
  it('returns null session when nothing is stored', () => {
    expect(loadSession(new MemoryStorage())).toEqual({ ok: true, session: null });
  });

  it('round-trips losslessly, including an open segment', () => {
    const st = new MemoryStorage();
    const s = sample();
    expect(saveSession(st, s)).toEqual({ ok: true });
    expect(loadSession(st)).toEqual({ ok: true, session: s });
  });

  it('reports corrupt JSON without deleting it', () => {
    const st = new MemoryStorage();
    st.setItem(STORAGE_KEY, '{not json');
    const r = loadSession(st);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toMatch(/not valid JSON/);
      expect(r.raw).toBe('{not json');
    }
    expect(st.getItem(STORAGE_KEY)).toBe('{not json');
  });

  it('reports schema-invalid data without deleting it', () => {
    const st = new MemoryStorage();
    const bad = { ...sample(), version: 9 };
    st.setItem(STORAGE_KEY, JSON.stringify(bad));
    const r = loadSession(st);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/version/);
    expect(st.getItem(STORAGE_KEY)).not.toBeNull();
  });

  it('rejects stored limits that break the ordering invariant', () => {
    const st = new MemoryStorage();
    const s = sample();
    s.speakers[0].limits = { green: 10, yellow: 5, red: 30, end: 40 };
    st.setItem(STORAGE_KEY, JSON.stringify(s));
    const r = loadSession(st);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/speakers\.0\.limits.*yellow/);
  });

  it('rejects two running speakers', () => {
    const st = new MemoryStorage();
    let s = sample();
    s = reducer(s, { type: 'addSpeaker', id: 'b', name: 'B' });
    s.speakers[1].segments = [{ start: 2000, stop: null }];
    st.setItem(STORAGE_KEY, JSON.stringify(s));
    const r = loadSession(st);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/more than one speaker is running/);
  });

  it('surfaces a failing setItem (quota) as an error result', () => {
    const st = new MemoryStorage();
    st.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    const r = saveSession(st, sample());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/QuotaExceededError/);
  });
});
