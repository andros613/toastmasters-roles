import { describe, expect, it } from 'vitest';
import { ADHOC_ID, adHocReset, adHocSetLimits, adHocSetPreset, adHocStart, adHocStop, newAdHoc } from '../../src/lib/adhoc';
import { BUILTIN_PRESETS } from '../../src/lib/presets';
import { elapsedSec, isRunning } from '../../src/lib/session';

const tt = BUILTIN_PRESETS.find((p) => p.id === 'table-topics')!;
const prepared = BUILTIN_PRESETS.find((p) => p.id === 'prepared')!;

describe('ad-hoc timer', () => {
  it('starts from a preset with no time', () => {
    const a = newAdHoc(tt);
    expect(a.id).toBe(ADHOC_ID);
    expect(a.limits).toEqual(tt.limits);
    expect(a.segments).toEqual([]);
  });

  it('starts, stops and accumulates time across segments', () => {
    let a = newAdHoc(tt);
    a = adHocStart(a, 1000, false);
    expect(isRunning(a)).toBe(true);
    a = adHocStop(a, 31_000);
    a = adHocStart(a, 50_000, false);
    a = adHocStop(a, 60_000);
    expect(elapsedSec(a, 99_000)).toBe(40);
    expect(elapsedSec(adHocReset(a), 99_000)).toBe(0);
  });

  it('refuses to start while a meeting speaker is running (only one timer at a time)', () => {
    expect(() => adHocStart(newAdHoc(tt), 0, true)).toThrow(/Stop the meeting timer first/);
  });

  it('fails loudly on start when already running and on stop when not running', () => {
    const running = adHocStart(newAdHoc(tt), 0, false);
    expect(() => adHocStart(running, 5, false)).toThrow(/already running/);
    expect(() => adHocStop(newAdHoc(tt), 5)).toThrow(/not running/);
  });

  it('changes preset or limits and keeps the time', () => {
    let a = adHocStop(adHocStart(newAdHoc(tt), 0, false), 70_000);
    a = adHocSetPreset(a, prepared);
    expect(a.presetId).toBe('prepared');
    expect(a.limits).toEqual(prepared.limits);
    a = adHocSetLimits(a, { green: 10, yellow: 20, red: 30, end: 40 });
    expect(a.presetId).toBeNull();
    expect(elapsedSec(a, 0)).toBe(70);
  });

  it('validates custom limits', () => {
    expect(() => adHocSetLimits(newAdHoc(tt), { green: 30, yellow: 20, red: 40, end: 50 })).toThrow();
  });
});
