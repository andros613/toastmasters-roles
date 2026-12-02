import { describe, expect, it } from 'vitest';
import { phaseAt, statusFor, validateLimits, type Limits } from '../../src/lib/limits';

const ICEBREAKER: Limits = { green: 240, yellow: 300, red: 360, end: 390 };

describe('validateLimits', () => {
  it('accepts ascending positive limits', () => {
    expect(validateLimits(ICEBREAKER)).toEqual(ICEBREAKER);
  });

  it('rejects equal values, naming the fields', () => {
    expect(() => validateLimits({ ...ICEBREAKER, yellow: 240 })).toThrow(/yellow.*greater than green/);
  });

  it('rejects descending values', () => {
    expect(() => validateLimits({ ...ICEBREAKER, end: 300 })).toThrow(/end.*greater than red/);
    expect(() => validateLimits({ ...ICEBREAKER, red: 299 })).toThrow(/red.*greater than yellow/);
  });

  it('rejects zero or negative green', () => {
    expect(() => validateLimits({ ...ICEBREAKER, green: 0 })).toThrow(/green.*greater than 0/);
  });

  it('rejects non-integer values', () => {
    expect(() => validateLimits({ ...ICEBREAKER, green: 1.5 })).toThrow(/green.*whole number/);
  });
});

describe('phaseAt', () => {
  it.each([
    [0, 'none'],
    [239, 'none'],
    [240, 'green'],
    [299, 'green'],
    [300, 'yellow'],
    [359, 'yellow'],
    [360, 'red'],
    [389, 'red'],
    [390, 'end'],
    [10_000, 'end'],
  ] as const)('at %is is %s', (sec, phase) => {
    expect(phaseAt(ICEBREAKER, sec)).toBe(phase);
  });
});

describe('statusFor', () => {
  it('is not-started when the speaker never started', () => {
    expect(statusFor(ICEBREAKER, 0, false)).toBe('not-started');
  });
  it('is under before green', () => {
    expect(statusFor(ICEBREAKER, 239, true)).toBe('under');
  });
  it('is on-time at exactly green and exactly red', () => {
    expect(statusFor(ICEBREAKER, 240, true)).toBe('on-time');
    expect(statusFor(ICEBREAKER, 360, true)).toBe('on-time');
  });
  it('is over just after red, through end', () => {
    expect(statusFor(ICEBREAKER, 361, true)).toBe('over');
    expect(statusFor(ICEBREAKER, 390, true)).toBe('over');
  });
  it('is past-end after end', () => {
    expect(statusFor(ICEBREAKER, 391, true)).toBe('past-end');
  });
});
