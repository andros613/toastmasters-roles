/**
 * The default setup a new meeting starts from (first visit, and "Clear & start new meeting").
 *
 * Stored under TEMPLATE_KEY:
 *   key absent   → the built-in club meeting (examples/club-meeting.yaml)
 *   ""           → start empty
 *   YAML string  → the user's saved setup (validated before it is saved)
 */
import BUILTIN_YAML from '../../../examples/club-meeting.yaml?raw';
import { applyConfig, parseConfigYaml } from './config';
import { newSession, type Session } from './session';

export const TEMPLATE_KEY = 'toastmasters-timer:template:v1';
export const BUILTIN_TEMPLATE_YAML: string = BUILTIN_YAML;
export const BUILTIN_TEMPLATE_LABEL = 'Club meeting';

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type Template = { kind: 'builtin'; yaml: string } | { kind: 'custom'; yaml: string } | { kind: 'empty' };

export function loadTemplate(storage: KV): Template {
  const raw = storage.getItem(TEMPLATE_KEY);
  if (raw === null) return { kind: 'builtin', yaml: BUILTIN_TEMPLATE_YAML };
  if (raw === '') return { kind: 'empty' };
  return { kind: 'custom', yaml: raw };
}

export function templateYaml(t: Template): string | null {
  return t.kind === 'empty' ? null : t.yaml;
}

/** Validates, then saves YAML as the default. Throws ConfigError (and saves nothing) if invalid. */
export function saveTemplate(storage: KV, yaml: string): { speakers: number } {
  const cfg = parseConfigYaml(yaml);
  storage.setItem(TEMPLATE_KEY, yaml);
  return { speakers: cfg.speakers.length };
}

export function setEmptyTemplate(storage: KV): void {
  storage.setItem(TEMPLATE_KEY, '');
}

export function resetTemplate(storage: KV): void {
  storage.removeItem(TEMPLATE_KEY);
}

/** A fresh session for `today`, built from the template if given. Throws if the template is invalid. */
export function startNewMeeting(today: string, yaml: string | null, newId: () => string): Session {
  const fresh = newSession(today);
  if (yaml === null) return fresh;
  const cfg = parseConfigYaml(yaml);
  // The meeting date is always today; a title from the template is kept.
  return applyConfig(fresh, { ...cfg, meeting: { title: cfg.meeting?.title, date: today } }, newId);
}
