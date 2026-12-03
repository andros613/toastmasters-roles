import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { WOD_TARGET, dkReducer, newDistractions, type DkAction, type DkState } from '../../src/lib/distractions';
import { dkReportFilename, dkReportRows, toDkMarkdown, toDkPdf } from '../../src/lib/distractions-export';

const GOLDEN = fileURLToPath(new URL('./__golden__/distractions.md', import.meta.url));

function fixture(): DkState {
  const s = newDistractions('2026-12-02', [
    { id: 'a', name: 'Ann' },
    { id: 'b', name: 'Bob' },
  ]);
  const taps = (id: string, target: string, n: number): DkAction[] =>
    Array.from({ length: n }, () => ({ type: 'tap', id, target }));
  return [
    { type: 'setMeeting', title: 'Weekly meeting' },
    { type: 'setWordOfTheDay', word: 'ebullient', meaning: 'cheerful and full of energy', example: 'Her ebullient welcome set the tone.' },
    ...taps('a', 'um', 5),
    ...taps('a', 'uh', 2),
    ...taps('a', WOD_TARGET, 1),
    ...taps('b', 'so', 1),
    { type: 'setNotes', id: 'a', notes: 'Strong opening.\nWatch "so" at transitions.' },
  ].reduce<DkState>((acc, a) => dkReducer(acc, a as DkAction), s);
}

describe('distractions report', () => {
  it('rows hold counts, totals and crutch words', () => {
    const [ann, bob] = dkReportRows(fixture());
    expect(ann).toMatchObject({ index: 1, name: 'Ann', total: 7, wod: 1, crutchWords: ['um'] });
    expect(ann.counts).toEqual([2, 5, 0, 0, 0, 0, 0, 0, 0]);
    expect(ann.crutch).toEqual([false, true, false, false, false, false, false, false, false]);
    expect(bob).toMatchObject({ total: 1, wod: 0, crutchWords: [] });
  });

  it('Markdown matches the golden file', () => {
    expect(toDkMarkdown(fixture())).toBe(readFileSync(GOLDEN, 'utf8'));
  });

  it('a pipe or newline in a name, word or note does not break the table', () => {
    let s = fixture();
    s = dkReducer(s, { type: 'renameSpeaker', id: 'b', name: 'B|o\nb' });
    s = dkReducer(s, { type: 'renameWord', id: 'like', text: 'li|ke' });
    const md = toDkMarkdown(s);
    const table = md.split('\n').filter((l) => l.startsWith('|'));
    expect(table).toHaveLength(4);
    const cols = (l: string) => l.split(/(?<!\\)\|/).length;
    for (const l of table) expect(cols(l)).toBe(cols(table[0]));
    expect(md).toContain('B\\|o b');
    expect(md).toContain('li\\|ke');
  });

  it('says so when there is no Word of the Day or notes', () => {
    const md = toDkMarkdown(newDistractions('2026-12-02', [{ id: 'a', name: 'Ann' }]));
    expect(md).toContain('**Word of the Day:** _not set_');
    expect(md).toContain('_No notes._');
    expect(md).toMatch(/^# Distractions Keeper report\n/);
  });

  it('names files distractions-keeper_<date>', () => {
    expect(dkReportFilename(fixture(), 'md')).toBe('distractions-keeper_2026-12-02.md');
    expect(dkReportFilename(fixture(), 'pdf')).toBe('distractions-keeper_2026-12-02.pdf');
  });
});

describe('toDkPdf', () => {
  it('returns a PDF containing every speaker name', async () => {
    const blob = await toDkPdf(fixture());
    expect(blob.type).toBe('application/pdf');
    const text = Buffer.from(await blob.arrayBuffer()).toString('latin1');
    expect(text.startsWith('%PDF')).toBe(true);
    expect(text).toContain('Ann');
    expect(text).toContain('Bob');
  });
});
