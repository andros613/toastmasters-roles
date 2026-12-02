import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { newSession } from '../../src/lib/session';
import {
  BUILTIN_TEMPLATE_YAML,
  TEMPLATE_KEY,
  loadTemplate,
  resetTemplate,
  saveTemplate,
  setEmptyTemplate,
  startNewMeeting,
  templateYaml,
} from '../../src/lib/template';

const CLUB = readFileSync(fileURLToPath(new URL('../../../examples/club-meeting.yaml', import.meta.url)), 'utf8');
const SMALL = 'version: 1\nspeakers:\n  - { name: Solo, preset: prepared }\n';

class MemoryStorage {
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

let n = 0;
const ids = () => `id${++n}`;

describe('default meeting template', () => {
  it('is the built-in club meeting until changed', () => {
    expect(BUILTIN_TEMPLATE_YAML).toBe(CLUB);
    expect(loadTemplate(new MemoryStorage())).toEqual({ kind: 'builtin', yaml: CLUB });
  });

  it('saves valid custom YAML and loads it back', () => {
    const st = new MemoryStorage();
    expect(saveTemplate(st, SMALL)).toEqual({ speakers: 1 });
    expect(loadTemplate(st)).toEqual({ kind: 'custom', yaml: SMALL });
  });

  it('refuses to save invalid YAML and keeps the previous default', () => {
    const st = new MemoryStorage();
    saveTemplate(st, SMALL);
    expect(() => saveTemplate(st, 'version: 1\nspeakers:\n  - { name: A, preset: nope }\n')).toThrow(/unknown preset "nope"/);
    expect(loadTemplate(st)).toEqual({ kind: 'custom', yaml: SMALL });
  });

  it('can be set to empty, and reset back to the built-in', () => {
    const st = new MemoryStorage();
    setEmptyTemplate(st);
    expect(loadTemplate(st)).toEqual({ kind: 'empty' });
    expect(templateYaml(loadTemplate(st))).toBeNull();
    resetTemplate(st);
    expect(st.getItem(TEMPLATE_KEY)).toBeNull();
    expect(loadTemplate(st).kind).toBe('builtin');
  });
});

describe('startNewMeeting', () => {
  it('without a template is a plain new session', () => {
    expect(startNewMeeting('2026-12-09', null, ids)).toEqual(newSession('2026-12-09'));
  });

  it('with the club template starts with its 15 speakers and presets, for today', () => {
    const s = startNewMeeting('2026-12-09', CLUB, ids);
    expect(s.meeting.date).toBe('2026-12-09');
    expect(s.speakers).toHaveLength(15);
    expect(s.speakers[0]).toMatchObject({ name: 'Toastmaster', notes: '', segments: [] });
    expect(s.presets.some((p) => p.id === 'table-topics-master')).toBe(true);
    expect(s.activeSpeakerId).toBe(s.speakers[0].id);
  });

  it('a template date never overrides today', () => {
    const s = startNewMeeting('2026-12-09', 'version: 1\nmeeting: { title: Club, date: "2020-01-01" }\n', ids);
    expect(s.meeting).toEqual({ title: 'Club', date: '2026-12-09' });
  });

  it('throws on an invalid template (caller must not clear)', () => {
    expect(() => startNewMeeting('2026-12-09', 'version: 2\n', ids)).toThrow(/version/);
  });
});
