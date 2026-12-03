import { useEffect, useId, useState } from 'react';
import { LIMIT_KEYS, LimitsError, validateLimits, type LimitKey, type Limits } from '../lib/limits';
import type { Preset } from '../lib/presets';
import type { Speaker } from '../lib/session';
import { formatDuration, parseDuration } from '../lib/time';

/** "Evaluation ( 2:00 | 2:30 | 3:00 )": the green/yellow/red times, as on the agenda chips. */
export const presetOptionLabel = (p: Preset) =>
  `${p.label} ( ${(['green', 'yellow', 'red'] as const).map((k) => formatDuration(p.limits[k])).join(' | ')} )`;

const LABEL: Record<LimitKey, string> = { green: 'Green', yellow: 'Yellow', red: 'Red', end: 'END' };

interface Props {
  speaker: Speaker;
  presets: Preset[];
  onRename: (name: string) => void;
  onPreset: (presetId: string) => void;
  onLimits: (limits: Limits) => void;
  /** Hide the name field (the ad-hoc timer has no speaker). */
  showName?: boolean;
}

type Drafts = Record<LimitKey, string>;
const toDrafts = (l: Limits): Drafts =>
  Object.fromEntries(LIMIT_KEYS.map((k) => [k, formatDuration(l[k])])) as Drafts;

export function SpeakerEditor({ speaker, presets, onRename, onPreset, onLimits, showName = true }: Props) {
  const [drafts, setDrafts] = useState<Drafts>(() => toDrafts(speaker.limits));
  const [error, setError] = useState<{ field: LimitKey | null; message: string } | null>(null);
  const uid = useId();
  const limitsKey = LIMIT_KEYS.map((k) => speaker.limits[k]).join(',');

  // Reset drafts when the selected speaker or its saved limits change.
  useEffect(() => {
    setDrafts(toDrafts(speaker.limits));
    setError(null);
  }, [speaker.id, limitsKey]);

  const commit = () => {
    const parsed: Partial<Limits> = {};
    for (const k of LIMIT_KEYS) {
      try {
        parsed[k] = parseDuration(drafts[k]);
      } catch (e) {
        setError({ field: k, message: `${LABEL[k]}: ${(e as Error).message}` });
        return;
      }
    }
    const limits = parsed as Limits;
    if (LIMIT_KEYS.every((k) => limits[k] === speaker.limits[k])) {
      setError(null);
      return;
    }
    try {
      validateLimits(limits);
    } catch (e) {
      if (!(e instanceof LimitsError)) throw e;
      setError({ field: e.field, message: e.message });
      return;
    }
    setError(null);
    onLimits(limits);
  };

  return (
    <section className="editor" aria-label="Speaker settings">
      <div className="row wrap">
        {showName && (
          <div className="field grow">
            <label htmlFor={`${uid}-name`}>Speaker name</label>
            <input id={`${uid}-name`} value={speaker.name} onChange={(e) => onRename(e.target.value)} />
          </div>
        )}
        <div className="field">
          <label htmlFor={`${uid}-preset`}>Preset</label>
          <select id={`${uid}-preset`} value={speaker.presetId ?? ''} onChange={(e) => e.target.value && onPreset(e.target.value)}>
            {speaker.presetId === null && <option value="">Custom</option>}
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {presetOptionLabel(p)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="row wrap limits">
        {LIMIT_KEYS.map((k) => (
          <div key={k} className={`field limit limit-${k}`}>
            <label htmlFor={`${uid}-${k}`}>{LABEL[k]}</label>
            <input
              id={`${uid}-${k}`}
              inputMode="numeric"
              value={drafts[k]}
              aria-invalid={error?.field === k ? 'true' : undefined}
              onChange={(e) => setDrafts((d) => ({ ...d, [k]: e.target.value }))}
              onBlur={commit}
              onKeyDown={(e) => e.key === 'Enter' && commit()}
            />
          </div>
        ))}
      </div>
      {error && (
        <p className="field-error" role="alert" data-testid="limits-error">
          {error.message}
        </p>
      )}
    </section>
  );
}
