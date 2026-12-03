/**
 * The ad-hoc timer: a quick, standalone timer that is deliberately NOT part of the meeting.
 * It is never saved (no localStorage, no summary, no export). The app keeps it in memory only.
 * It has the same shape as a Speaker so the big timer display can be reused.
 */
import { validateLimits, type Limits } from './limits';
import type { Preset } from './presets';
import { isRunning, type Speaker } from './session';

export const ADHOC_ID = 'ad-hoc';
export type AdHoc = Speaker;

export function newAdHoc(preset: Preset): AdHoc {
  return { id: ADHOC_ID, name: 'Ad-hoc timer', presetId: preset.id, limits: { ...preset.limits }, notes: '', segments: [] };
}

/** Throws if the meeting timer is running: only one timer runs at a time. */
export function adHocStart(a: AdHoc, now: number, meetingRunning: boolean): AdHoc {
  if (meetingRunning) throw new Error('Stop the meeting timer first: only one timer runs at a time.');
  if (isRunning(a)) throw new Error('The ad-hoc timer is already running');
  return { ...a, segments: [...a.segments, { start: now, stop: null }] };
}

export function adHocStop(a: AdHoc, now: number): AdHoc {
  if (!isRunning(a)) throw new Error('The ad-hoc timer is not running');
  return { ...a, segments: a.segments.map((s) => (s.stop === null ? { ...s, stop: now } : s)) };
}

export function adHocReset(a: AdHoc): AdHoc {
  return { ...a, segments: [] };
}

export function adHocSetPreset(a: AdHoc, preset: Preset): AdHoc {
  return { ...a, presetId: preset.id, limits: { ...preset.limits } };
}

export function adHocSetLimits(a: AdHoc, limits: Limits): AdHoc {
  validateLimits(limits);
  return { ...a, presetId: null, limits: { ...limits } };
}
