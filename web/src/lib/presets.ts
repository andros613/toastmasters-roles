import type { Limits } from './limits';

export interface Preset {
  id: string;
  label: string;
  limits: Limits;
  /** Preset for a speaker added with + directly below one using this preset (default: the same preset). */
  next?: string;
}

export const DEFAULT_END_GRACE = 30;
export const TABLE_TOPICS_ID = 'table-topics';
export const DEFAULT_PRESET_ID = 'prepared';

export const BUILTIN_PRESETS: readonly Preset[] = Object.freeze([
  { id: 'icebreaker', label: 'Ice Breaker', limits: { green: 240, yellow: 300, red: 360, end: 390 } },
  { id: 'prepared', label: 'Prepared speech', limits: { green: 300, yellow: 360, red: 420, end: 450 } },
  { id: TABLE_TOPICS_ID, label: 'Table Topics', limits: { green: 60, yellow: 90, red: 120, end: 150 } },
  { id: 'evaluation', label: 'Evaluation', limits: { green: 120, yellow: 150, red: 180, end: 210 } },
]);

export function clonePresets(presets: readonly Preset[]): Preset[] {
  return presets.map((p) => ({ ...p, limits: { ...p.limits } }));
}
