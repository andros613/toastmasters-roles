import { describe, expect, it } from 'vitest';
import { formatDuration, parseDuration } from '../../src/lib/time';

describe('parseDuration', () => {
  it.each([
    ['4:00', 240],
    ['1:30', 90],
    ['0:05', 5],
    ['12:00', 720],
    ['90', 90],
    [' 2:15 ', 135],
  ])('parses %j as %i seconds', (input, expected) => {
    expect(parseDuration(input)).toBe(expected);
  });

  it('accepts integer seconds', () => {
    expect(parseDuration(90)).toBe(90);
    expect(parseDuration(0)).toBe(0);
  });

  it.each(['', '1:75', '-1:00', '1:5', 'abc', '1:00:00', '1.5'])(
    'rejects %j with a message naming the input',
    (input) => {
      expect(() => parseDuration(input)).toThrow(new RegExp(`Invalid duration.*"${input.replace('.', '\\.')}"`));
    },
  );

  it.each([1.5, -3, Number.NaN, Number.POSITIVE_INFINITY])('rejects number %d', (input) => {
    expect(() => parseDuration(input)).toThrow(/Invalid duration/);
  });
});

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [5, '0:05'],
    [65, '1:05'],
    [3600, '60:00'],
  ])('formats %i as %s', (sec, expected) => {
    expect(formatDuration(sec)).toBe(expected);
  });

  it('round-trips with parseDuration', () => {
    for (const s of [0, 1, 59, 60, 61, 240, 389, 3599]) {
      expect(parseDuration(formatDuration(s))).toBe(s);
    }
  });

  it('rejects negative or non-integer seconds', () => {
    expect(() => formatDuration(-1)).toThrow(/non-negative integer/);
    expect(() => formatDuration(1.2)).toThrow(/non-negative integer/);
  });
});
