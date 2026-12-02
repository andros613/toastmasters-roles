/** Duration helpers. All durations are whole seconds. */

const MMSS = /^(\d+):([0-5]\d)$/;
const SECS = /^\d+$/;

/**
 * Parse a duration given as "m:ss" (e.g. "4:00", "1:30") or as whole seconds (90 or "90").
 * Throws on anything else; never guesses.
 */
export function parseDuration(input: string | number): number {
  if (typeof input === 'number') {
    if (!Number.isInteger(input) || input < 0) {
      throw new Error(`Invalid duration ${JSON.stringify(input)}: expected "m:ss" or whole seconds`);
    }
    return input;
  }
  const s = input.trim();
  const mmss = MMSS.exec(s);
  if (mmss) return Number(mmss[1]) * 60 + Number(mmss[2]);
  if (SECS.test(s)) return Number(s);
  throw new Error(`Invalid duration "${input}": expected "m:ss" (e.g. "4:00") or whole seconds`);
}

/** Format whole seconds as "m:ss". */
export function formatDuration(totalSeconds: number): string {
  if (!Number.isInteger(totalSeconds) || totalSeconds < 0) {
    throw new Error(`formatDuration expects a non-negative integer, got ${totalSeconds}`);
  }
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
