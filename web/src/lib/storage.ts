/**
 * localStorage persistence. Loaded data is validated; invalid data is reported, never silently wiped.
 */
import { z } from 'zod';
import { LimitsError, validateLimits, type Limits } from './limits';
import { DATE_RE, type Session } from './session';

export const STORAGE_KEY = 'toastmasters-timer:v1';

type KV = Pick<Storage, 'getItem' | 'setItem'>;

const LimitsSchema = z
  .strictObject({
    green: z.number().int(),
    yellow: z.number().int(),
    red: z.number().int(),
    end: z.number().int(),
  })
  .superRefine((l, ctx) => {
    try {
      validateLimits(l as Limits);
    } catch (e) {
      if (!(e instanceof LimitsError)) throw e;
      ctx.addIssue({ code: 'custom', message: e.message, path: [e.field] });
    }
  });

const SegmentSchema = z
  .strictObject({ start: z.number(), stop: z.number().nullable() })
  .refine((s) => s.stop === null || s.stop >= s.start, { error: 'segment stop is before start' });

const SessionSchema = z
  .strictObject({
    version: z.literal(1),
    meeting: z.strictObject({ title: z.string(), date: z.string().regex(DATE_RE) }),
    endGrace: z.number().int().min(0),
    presets: z.array(
      z.strictObject({ id: z.string(), label: z.string(), limits: LimitsSchema, next: z.string().optional() }),
    ),
    speakers: z.array(
      z.strictObject({
        id: z.string(),
        name: z.string(),
        presetId: z.string().nullable(),
        limits: LimitsSchema,
        notes: z.string(),
        segments: z.array(SegmentSchema),
      }),
    ),
    activeSpeakerId: z.string().nullable(),
  })
  .superRefine((s, ctx) => {
    const running = s.speakers.filter((sp) => sp.segments.some((seg) => seg.stop === null));
    if (running.length > 1) {
      ctx.addIssue({ code: 'custom', message: `more than one speaker is running (${running.map((r) => r.name).join(', ')})` });
    }
    if (s.activeSpeakerId !== null && !s.speakers.some((sp) => sp.id === s.activeSpeakerId)) {
      ctx.addIssue({ code: 'custom', path: ['activeSpeakerId'], message: 'active speaker does not exist' });
    }
  });

export type LoadResult = { ok: true; session: Session | null } | { ok: false; error: string; raw: string };
export type SaveResult = { ok: true } | { ok: false; error: string };

export function loadSession(storage: KV): LoadResult {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null) return { ok: true, session: null };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    return { ok: false, error: `Saved data is not valid JSON: ${(e as Error).message}`, raw };
  }
  const parsed = SessionSchema.safeParse(data);
  if (!parsed.success) {
    const error = parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('\n');
    return { ok: false, error: `Saved data is invalid:\n${error}`, raw };
  }
  return { ok: true, session: parsed.data as Session };
}

export function saveSession(storage: KV, session: Session): SaveResult {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(session));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `Could not save to browser storage: ${(e as Error).message || String(e)}` };
  }
}
