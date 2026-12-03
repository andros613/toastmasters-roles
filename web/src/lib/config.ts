/**
 * YAML timing config: zod schema (single source of truth for the published JSON Schema),
 * strict parsing with path + line errors, applying to a session, and exporting back to YAML.
 */
import { Document, LineCounter, isScalar, parseDocument, visit } from 'yaml';
import { z } from 'zod';
import { LIMIT_KEYS, LimitsError, validateLimits, type LimitKey, type Limits } from './limits';
import { BUILTIN_PRESETS, DEFAULT_END_GRACE, clonePresets, type Preset } from './presets';
import { DATE_RE, elapsedSec, type Session, type Speaker } from './session';
import { formatDuration, parseDuration } from './time';

export const SCHEMA_URL = 'https://andros613.com/toastmasters-timer/timings.schema.json';

// ---------------------------------------------------------------- schema

const durationError = (iss: { input?: unknown }) =>
  `invalid duration ${JSON.stringify(iss.input)}: expected "m:ss" (e.g. "4:00") or whole seconds`;

const Duration = z
  .union([
    z.string().regex(/^\s*(\d+:[0-5]\d|\d+)\s*$/, { error: durationError }),
    z.number({ error: durationError }).int({ error: durationError }).min(0, { error: durationError }),
  ], { error: durationError })
  .meta({ description: 'A duration: "m:ss" (e.g. "4:00", "1:30") or a whole number of seconds.' });

const limitFields = {
  green: Duration.optional().meta({ description: 'Time at which the green card shows.' }),
  yellow: Duration.optional().meta({ description: 'Time at which the yellow card shows.' }),
  red: Duration.optional().meta({ description: 'Time at which the red card shows.' }),
  end: Duration.optional().meta({ description: 'Time the speaker is clearly over. Defaults to red + endGrace.' }),
};

const PresetConfig = z.strictObject({
  id: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]*$/, { error: 'id must be lowercase letters, digits and dashes' })
    .meta({ description: 'Preset id, referenced by speakers. Reusing a built-in id overrides it.' }),
  label: z.string().min(1).meta({ description: 'Name shown in the app, e.g. "Prepared speech".' }),
  green: limitFields.green.unwrap(),
  yellow: limitFields.yellow.unwrap(),
  red: limitFields.red.unwrap(),
  end: limitFields.end,
  next: z
    .string()
    .optional()
    .meta({ description: 'Preset for a speaker added with + directly below one using this preset, e.g. table-topics.' }),
});

const SpeakerConfig = z
  .strictObject({
    name: z.string().trim().min(1).meta({ description: 'Speaker name.' }),
    preset: z.string().optional().meta({ description: 'Preset id (built-in or from `presets`).' }),
    ...limitFields,
  })
  .meta({ description: 'A speaker. Give a preset, all of green/yellow/red, or a preset plus overrides.' });

export const ConfigSchema = z
  .strictObject({
    version: z.literal(1).meta({ description: 'Config format version. Must be 1.' }),
    meeting: z
      .strictObject({
        title: z.string().optional(),
        date: z.string().regex(DATE_RE, { error: 'date must be YYYY-MM-DD' }).optional(),
      })
      .optional(),
    endGrace: Duration.optional().meta({ description: 'Default gap between red and END. Defaults to "0:30".' }),
    presets: z.array(PresetConfig).optional(),
    speakers: z.array(SpeakerConfig).optional(),
  })
  .meta({
    title: 'Toastmasters Timer config',
    description:
      'Timings for https://andros613.com/toastmasters-timer/. Limits must satisfy 0 < green < yellow < red < end ' +
      '(checked by the app; JSON Schema cannot express it). Built-in presets: icebreaker, prepared, table-topics, evaluation.',
  });

export function buildJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(ConfigSchema, { target: 'draft-2020-12' }) as Record<string, unknown>;
  return { ...schema, $id: SCHEMA_URL };
}

// ---------------------------------------------------------------- parsing

export interface ResolvedSpeaker {
  name: string;
  presetId: string | null;
  limits: Limits;
}

export interface ResolvedConfig {
  meeting?: { title?: string; date?: string };
  endGrace: number;
  /** Built-ins merged with the config's presets. */
  presets: Preset[];
  speakers: ResolvedSpeaker[];
  /** False when the YAML has no `speakers` key: Apply then leaves the speakers as they are. */
  speakersGiven: boolean;
}

export class ConfigError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(issues.join('\n'));
    this.name = 'ConfigError';
    this.issues = issues;
  }
}

type PathSeg = string | number;

function fmtPath(path: readonly PathSeg[]): string {
  return path.reduce<string>((acc, seg) => (typeof seg === 'number' ? `${acc}[${seg}]` : acc ? `${acc}.${seg}` : seg), '');
}

export function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

/** Parse and fully resolve a YAML config. Throws ConfigError listing every problem found. */
export function parseConfigYaml(text: string): ResolvedConfig {
  const lineCounter = new LineCounter();
  const doc = parseDocument(text, { lineCounter, version: '1.2' });
  if (doc.errors.length) {
    throw new ConfigError(
      doc.errors.map((e) => `YAML syntax error (line ${e.linePos?.[0].line ?? '?'}): ${e.message.split('\n')[0]}`),
    );
  }
  if (doc.contents === null) throw new ConfigError(['Config is empty: expected at least `version: 1`']);

  const where = (path: readonly PathSeg[]): string => {
    let p = [...path];
    while (p.length) {
      const node = doc.getIn(p, true) as { range?: [number, number, number] } | undefined;
      if (node && typeof node === 'object' && node.range) {
        return `${fmtPath(path)} (line ${lineCounter.linePos(node.range[0]).line})`;
      }
      p = p.slice(0, -1);
    }
    return fmtPath(path) || '(root)';
  };

  const parsed = ConfigSchema.safeParse(doc.toJS());
  if (!parsed.success) {
    throw new ConfigError(
      parsed.error.issues.map((iss) => `${where(iss.path as PathSeg[])}: ${iss.message}`),
    );
  }
  const cfg = parsed.data;
  const issues: string[] = [];
  const endGrace = cfg.endGrace === undefined ? DEFAULT_END_GRACE : parseDuration(cfg.endGrace);

  const resolve = (path: PathSeg[], given: Partial<Record<LimitKey, string | number>>, base?: Limits): Limits | null => {
    const v: Partial<Limits> = { ...base };
    for (const k of LIMIT_KEYS) if (given[k] !== undefined) v[k] = parseDuration(given[k]!);
    if (given.end === undefined && (given.red !== undefined || base === undefined) && v.red !== undefined) {
      v.end = v.red + endGrace;
    }
    try {
      return validateLimits(v as Limits);
    } catch (e) {
      if (e instanceof LimitsError) {
        issues.push(`${where([...path, e.field])}: ${e.message}`);
        return null;
      }
      throw e;
    }
  };

  // Presets: built-ins first; same id overrides in place, a new id is appended.
  const presets = clonePresets(BUILTIN_PRESETS);
  const seenPresetIds = new Set<string>();
  (cfg.presets ?? []).forEach((p, i) => {
    if (seenPresetIds.has(p.id)) {
      issues.push(`${where(['presets', i, 'id'])}: duplicate preset id "${p.id}"`);
      return;
    }
    seenPresetIds.add(p.id);
    const limits = resolve(['presets', i], p);
    if (!limits) return;
    const preset: Preset = { id: p.id, label: p.label, limits, ...(p.next !== undefined ? { next: p.next } : {}) };
    const at = presets.findIndex((x) => x.id === p.id);
    if (at >= 0) presets[at] = preset;
    else presets.push(preset);
  });

  (cfg.presets ?? []).forEach((p, i) => {
    if (p.next !== undefined && !presets.some((x) => x.id === p.next)) {
      issues.push(`${where(['presets', i, 'next'])}: unknown preset "${p.next}"; known: ${presets.map((x) => x.id).join(', ')}`);
    }
  });

  const speakers: ResolvedSpeaker[] = [];
  const seenNames = new Set<string>();
  (cfg.speakers ?? []).forEach((sp, i) => {
    const key = normalizeName(sp.name);
    if (seenNames.has(key)) {
      issues.push(`${where(['speakers', i, 'name'])}: duplicate speaker name "${sp.name}"`);
      return;
    }
    seenNames.add(key);
    const overrides = LIMIT_KEYS.filter((k) => sp[k] !== undefined);
    let base: Limits | undefined;
    if (sp.preset !== undefined) {
      const preset = presets.find((p) => p.id === sp.preset);
      if (!preset) {
        issues.push(
          `${where(['speakers', i, 'preset'])}: unknown preset "${sp.preset}"; known: ${presets.map((p) => p.id).join(', ')}`,
        );
        return;
      }
      base = preset.limits;
    } else {
      const missing = (['green', 'yellow', 'red'] as const).filter((k) => sp[k] === undefined);
      if (missing.length) {
        issues.push(`${where(['speakers', i])}: needs a preset or all of green, yellow, red (missing ${missing.join(', ')})`);
        return;
      }
    }
    const limits = resolve(['speakers', i], sp, base);
    if (!limits) return;
    speakers.push({ name: sp.name, presetId: sp.preset !== undefined && overrides.length === 0 ? sp.preset : null, limits });
  });

  if (issues.length) throw new ConfigError(issues);
  return { meeting: cfg.meeting, endGrace, presets, speakers, speakersGiven: cfg.speakers !== undefined };
}

// ---------------------------------------------------------------- applying

/**
 * Applies a parsed config atomically (the config was validated by parseConfigYaml). Presets, endGrace and the
 * meeting fields given are replaced. The speakers become exactly the YAML's list, in its order: a speaker whose
 * name matches (case/whitespace-insensitive) keeps its notes and times; others are added; speakers not in the
 * YAML are removed. With no `speakers` key in the YAML, the speakers are left as they are.
 */
export function applyConfig(session: Session, cfg: ResolvedConfig, newId: () => string): Session {
  const byName = new Map(session.speakers.map((sp) => [normalizeName(sp.name), sp]));
  const speakers: Speaker[] = !cfg.speakersGiven
    ? session.speakers.map((sp) => ({ ...sp }))
    : cfg.speakers.map((rs) => {
        const existing = byName.get(normalizeName(rs.name));
        return existing
          ? { ...existing, limits: { ...rs.limits }, presetId: rs.presetId }
          : { id: newId(), name: rs.name, presetId: rs.presetId, limits: { ...rs.limits }, notes: '', segments: [] };
      });
  const active = speakers.some((sp) => sp.id === session.activeSpeakerId) ? session.activeSpeakerId : (speakers[0]?.id ?? null);
  return {
    ...session,
    meeting: {
      title: cfg.meeting?.title ?? session.meeting.title,
      date: cfg.meeting?.date ?? session.meeting.date,
    },
    endGrace: cfg.endGrace,
    presets: clonePresets(cfg.presets),
    speakers,
    activeSpeakerId: active,
  };
}

const limitsText = (l: Limits) => LIMIT_KEYS.map((k) => formatDuration(l[k])).join(' / ');

export interface ConfigPlan {
  added: string[];
  /** time is null when nothing was recorded. */
  removed: { name: string; time: string | null; hasNotes: boolean }[];
  limitsChanged: { name: string; from: string; to: string }[];
  reordered: boolean;
  /** Meeting title/date, END grace and preset changes, as short sentences. */
  other: string[];
  /** A removed speaker has recorded time or notes. */
  losesData: boolean;
  noChange: boolean;
}

/** What applyConfig would change, so the user can confirm before anything happens. */
export function planConfig(session: Session, cfg: ResolvedConfig, now: number): ConfigPlan {
  let n = 0;
  const next = applyConfig(session, cfg, () => `__new${++n}`);
  const beforeIds = new Set(session.speakers.map((sp) => sp.id));
  const afterIds = new Set(next.speakers.map((sp) => sp.id));
  const added = next.speakers.filter((sp) => !beforeIds.has(sp.id)).map((sp) => sp.name);
  const removed = session.speakers
    .filter((sp) => !afterIds.has(sp.id))
    .map((sp) => ({
      name: sp.name,
      time: sp.segments.length ? formatDuration(elapsedSec(sp, now)) : null,
      hasNotes: Boolean(sp.notes.trim()),
    }));
  const limitsChanged = next.speakers.flatMap((sp) => {
    const old = session.speakers.find((x) => x.id === sp.id);
    if (!old || LIMIT_KEYS.every((k) => old.limits[k] === sp.limits[k])) return [];
    return [{ name: sp.name, from: limitsText(old.limits), to: limitsText(sp.limits) }];
  });
  const kept = (ids: string[]) => ids.filter((id) => beforeIds.has(id) && afterIds.has(id));
  const reordered =
    kept(session.speakers.map((sp) => sp.id)).join() !== kept(next.speakers.map((sp) => sp.id)).join();
  const other: string[] = [];
  if (next.meeting.title !== session.meeting.title) other.push(`Meeting title → "${next.meeting.title}"`);
  if (next.meeting.date !== session.meeting.date) other.push(`Meeting date → ${next.meeting.date}`);
  if (next.endGrace !== session.endGrace) other.push(`Default END grace → ${formatDuration(next.endGrace)}`);
  if (JSON.stringify(next.presets) !== JSON.stringify(session.presets)) other.push('Presets updated');
  const losesData = removed.some((r) => r.time !== null || r.hasNotes);
  const noChange = !added.length && !removed.length && !limitsChanged.length && !reordered && !other.length;
  return { added, removed, limitsChanged, reordered, other, losesData, noChange };
}

// ---------------------------------------------------------------- export

const limitsToYaml = (l: Limits) => Object.fromEntries(LIMIT_KEYS.map((k) => [k, formatDuration(l[k])]));

/** Current presets and speakers as a YAML config (notes and times are not included). */
export function configToYaml(session: Session): string {
  const obj = {
    version: 1,
    meeting: { title: session.meeting.title, date: session.meeting.date },
    endGrace: formatDuration(session.endGrace),
    presets: session.presets.map((p) => ({
      id: p.id,
      label: p.label,
      ...limitsToYaml(p.limits),
      ...(p.next !== undefined ? { next: p.next } : {}),
    })),
    speakers: session.speakers.map((sp) => {
      const preset = sp.presetId === null ? undefined : session.presets.find((p) => p.id === sp.presetId);
      const same = preset && LIMIT_KEYS.every((k) => preset.limits[k] === sp.limits[k]);
      return same ? { name: sp.name, preset: preset.id } : { name: sp.name, ...limitsToYaml(sp.limits) };
    }),
  };
  const doc = new Document(obj);
  // Quote durations and dates so YAML 1.1 tools don't read them as sexagesimal numbers or timestamps.
  visit(doc, {
    Scalar(_key, node) {
      if (isScalar(node) && typeof node.value === 'string' && /^(\d+:\d\d|\d{4}-\d{2}-\d{2})$/.test(node.value)) {
        node.type = 'QUOTE_DOUBLE';
      }
    },
  });
  return `# yaml-language-server: $schema=${SCHEMA_URL}\n${doc.toString()}`;
}
