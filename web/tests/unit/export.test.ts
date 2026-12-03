import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { reportFilename, toMarkdown, toPdf } from '../../src/lib/export';
import { newSession, reducer, type Session } from '../../src/lib/session';

const T0 = 1_700_000_000_000;
const NOW = T0 + 1_050_000;

function fixture(): Session {
  let s = newSession('2026-12-02');
  s = reducer(s, { type: 'setMeeting', title: 'Weekly meeting' });
  s = reducer(s, { type: 'addSpeaker', id: 'j', name: 'Jane Doe', presetId: 'prepared' });
  s = reducer(s, { type: 'setNotes', id: 'j', notes: 'Great opening.\nWatch the ums.' });
  s = reducer(s, { type: 'start', id: 'j', now: T0 });
  s = reducer(s, { type: 'stop', now: T0 + 372_000 });
  s = reducer(s, { type: 'addSpeaker', id: 'b', name: 'Bob | Smith', presetId: 'table-topics' });
  s = reducer(s, { type: 'start', id: 'b', now: T0 + 500_000 });
  s = reducer(s, { type: 'stop', now: T0 + 635_000 });
  s = reducer(s, { type: 'addSpeaker', id: 'g', name: 'Guest' });
  s = reducer(s, { type: 'setLimits', id: 'g', limits: { green: 120, yellow: 150, red: 180, end: 200 } });
  s = reducer(s, { type: 'start', id: 'g', now: T0 + 1_000_000 });
  s = reducer(s, { type: 'addSpeaker', id: 'z', name: 'Zed', presetId: 'icebreaker' });
  return s;
}

describe('toMarkdown', () => {
  it('matches the golden report', () => {
    const golden = readFileSync(fileURLToPath(new URL('./__golden__/meeting.md', import.meta.url)), 'utf8');
    expect(toMarkdown(fixture(), NOW)).toBe(golden);
  });

  it('keeps the table intact when a name has a newline or pipe', () => {
    let s = newSession('2026-12-02');
    s = reducer(s, { type: 'addSpeaker', id: 'x', name: 'Two\nLines | Pipe' });
    const md = toMarkdown(s, NOW);
    const row = md.split('\n').find((l) => l.startsWith('| 1 |'))!;
    expect(row).toBe('| 1 | Two Lines \\| Pipe | Prepared speech | 0:00 | Not started | 5:00 | 6:00 | 7:00 | 7:30 |');
    expect(md).toContain('### 1. Two Lines | Pipe');
  });

  it('uses a generic heading when the meeting has no title', () => {
    expect(toMarkdown(newSession('2026-12-02'), NOW).split('\n')[0]).toBe('# Timer report');
  });
});

describe('reportFilename', () => {
  it('uses the meeting date', () => {
    expect(reportFilename(fixture(), 'pdf')).toBe('toastmasters-timer_2026-12-02.pdf');
  });
});

describe('toPdf', () => {
  it('returns a PDF blob that contains every speaker name', async () => {
    const blob = await toPdf(fixture(), NOW);
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBeGreaterThan(1000);
    const text = await blob.text();
    expect(text.startsWith('%PDF')).toBe(true);
    for (const name of ['Jane Doe', 'Guest', 'Zed', 'Weekly meeting', 'Great opening.']) {
      expect(text).toContain(name);
    }
  });

  it('shows each speaker\'s time and status next to their name in the Notes section', async () => {
    const text = await (await toPdf(fixture(), NOW)).text();
    expect(text).toMatch(/1\. Jane Doe .{1,3}6:12 .{1,3}On time/);
    expect(text).toMatch(/4\. Zed .{1,3}0:00 .{1,3}Not started/);
  });
});
