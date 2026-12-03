/**
 * localStorage persistence for the Distractions Keeper page, under its own key (the Timer's data is never touched).
 * Loaded data is validated against every invariant of DkState; invalid data is reported, never silently wiped.
 */
import { z } from 'zod';
import { CRUTCH_THRESHOLD_MAX, WOD_TARGET, WORD_MAX_LENGTH, type DkState } from './distractions';
import { DATE_RE } from './session';

export const DK_STORAGE_KEY = 'toastmasters-timer:distractions:v1';

type KV = Pick<Storage, 'getItem' | 'setItem'>;

const count = z.number().int().min(0);

const DkStateSchema = z
  .strictObject({
    version: z.literal(1),
    meeting: z.strictObject({ title: z.string(), date: z.string().regex(DATE_RE) }),
    words: z.array(
      z.strictObject({
        id: z.string().min(1),
        text: z.string().trim().min(1).max(WORD_MAX_LENGTH),
      }),
    ),
    wordOfTheDay: z.strictObject({ word: z.string(), meaning: z.string(), example: z.string() }),
    crutchThreshold: z.number().int().min(1).max(CRUTCH_THRESHOLD_MAX),
    speakers: z.array(
      z.strictObject({
        id: z.string(),
        name: z.string(),
        counts: z.record(z.string(), count.min(1)),
        wod: count,
        notes: z.string(),
      }),
    ),
    activeSpeakerId: z.string().nullable(),
    taps: z.array(z.strictObject({ speakerId: z.string(), target: z.string() })),
  })
  .superRefine((s, ctx) => {
    const wordIds = new Set<string>();
    const texts = new Set<string>();
    s.words.forEach((w, i) => {
      if (w.id === WOD_TARGET) ctx.addIssue({ code: 'custom', path: ['words', i, 'id'], message: `"${WOD_TARGET}" is reserved` });
      if (wordIds.has(w.id)) ctx.addIssue({ code: 'custom', path: ['words', i, 'id'], message: `duplicate word id "${w.id}"` });
      const t = w.text.toLowerCase();
      if (texts.has(t)) ctx.addIssue({ code: 'custom', path: ['words', i, 'text'], message: `duplicate filler word "${w.text}"` });
      wordIds.add(w.id);
      texts.add(t);
    });
    const speakerIds = new Set<string>();
    s.speakers.forEach((sp, i) => {
      if (speakerIds.has(sp.id)) {
        ctx.addIssue({ code: 'custom', path: ['speakers', i, 'id'], message: `duplicate speaker id "${sp.id}"` });
      }
      speakerIds.add(sp.id);
      for (const k of Object.keys(sp.counts)) {
        if (!wordIds.has(k)) {
          ctx.addIssue({ code: 'custom', path: ['speakers', i, 'counts', k], message: `unknown filler word "${k}"` });
        }
      }
    });
    s.taps.forEach((t, i) => {
      if (!speakerIds.has(t.speakerId)) {
        ctx.addIssue({ code: 'custom', path: ['taps', i], message: `unknown speaker "${t.speakerId}"` });
      }
      if (t.target !== WOD_TARGET && !wordIds.has(t.target)) {
        ctx.addIssue({ code: 'custom', path: ['taps', i], message: `unknown filler word "${t.target}"` });
      }
    });
    if (s.activeSpeakerId !== null && !speakerIds.has(s.activeSpeakerId)) {
      ctx.addIssue({ code: 'custom', path: ['activeSpeakerId'], message: 'active speaker does not exist' });
    }
  });

export type DkLoadResult = { ok: true; state: DkState | null } | { ok: false; error: string; raw: string };
export type DkSaveResult = { ok: true } | { ok: false; error: string };

export function loadDistractions(storage: KV): DkLoadResult {
  const raw = storage.getItem(DK_STORAGE_KEY);
  if (raw === null) return { ok: true, state: null };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    return { ok: false, error: `Saved data is not valid JSON: ${(e as Error).message}`, raw };
  }
  const parsed = DkStateSchema.safeParse(data);
  if (!parsed.success) {
    const error = parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('\n');
    return { ok: false, error: `Saved data is invalid:\n${error}`, raw };
  }
  return { ok: true, state: parsed.data as DkState };
}

export function saveDistractions(storage: KV, state: DkState): DkSaveResult {
  try {
    storage.setItem(DK_STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `Could not save to browser storage: ${(e as Error).message || String(e)}` };
  }
}
