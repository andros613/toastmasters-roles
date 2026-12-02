import { formatDuration } from './time';

/** Green/yellow/red/END marks in whole seconds. Invariant: 0 < green < yellow < red < end. */
export interface Limits {
  green: number;
  yellow: number;
  red: number;
  end: number;
}

export const LIMIT_KEYS = ['green', 'yellow', 'red', 'end'] as const;
export type LimitKey = (typeof LIMIT_KEYS)[number];

export type Phase = 'none' | 'green' | 'yellow' | 'red' | 'end';
export type Status = 'not-started' | 'under' | 'on-time' | 'over' | 'past-end';

export const STATUS_LABEL: Record<Status, string> = {
  'not-started': 'Not started',
  under: 'Under',
  'on-time': 'On time',
  over: 'Over',
  'past-end': 'Past END',
};

/** Thrown by validateLimits; `field` names the limit that broke the rule. */
export class LimitsError extends Error {
  readonly field: LimitKey;
  constructor(field: LimitKey, message: string) {
    super(message);
    this.field = field;
    this.name = 'LimitsError';
  }
}

/** Returns the limits unchanged if valid; throws a LimitsError naming the offending field otherwise. */
export function validateLimits(limits: Limits): Limits {
  for (const k of LIMIT_KEYS) {
    if (!Number.isInteger(limits[k])) {
      throw new LimitsError(k, `${k} must be a whole number of seconds, got ${limits[k]}`);
    }
  }
  if (limits.green <= 0) throw new LimitsError('green', `green must be greater than 0:00`);
  for (let i = 1; i < LIMIT_KEYS.length; i++) {
    const prev = LIMIT_KEYS[i - 1];
    const cur = LIMIT_KEYS[i];
    if (limits[cur] <= limits[prev]) {
      throw new LimitsError(
        cur,
        `${cur} (${formatDuration(limits[cur])}) must be greater than ${prev} (${formatDuration(limits[prev])})`,
      );
    }
  }
  return limits;
}

/** Which color band the timer is in. Each boundary is inclusive at the mark. */
export function phaseAt(limits: Limits, elapsedSec: number): Phase {
  if (elapsedSec >= limits.end) return 'end';
  if (elapsedSec >= limits.red) return 'red';
  if (elapsedSec >= limits.yellow) return 'yellow';
  if (elapsedSec >= limits.green) return 'green';
  return 'none';
}

/** Summary status for a speaker's total time. */
export function statusFor(limits: Limits, elapsedSec: number, started: boolean): Status {
  if (!started) return 'not-started';
  if (elapsedSec < limits.green) return 'under';
  if (elapsedSec <= limits.red) return 'on-time';
  if (elapsedSec <= limits.end) return 'over';
  return 'past-end';
}
