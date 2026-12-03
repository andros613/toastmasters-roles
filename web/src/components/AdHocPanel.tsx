import { adHocReset, adHocSetLimits, adHocSetPreset, type AdHoc } from '../lib/adhoc';
import type { Preset } from '../lib/presets';
import { BigTimer } from './BigTimer';
import { SpeakerEditor } from './SpeakerEditor';

interface Props {
  adhoc: AdHoc;
  presets: Preset[];
  now: number;
  onToggle: () => void;
  onChange: (a: AdHoc) => void;
  onError: (message: string) => void;
}

/** A quick standalone timer. Deliberately not part of the meeting and never saved. */
export function AdHocPanel({ adhoc, presets, now, onToggle, onChange, onError }: Props) {
  const label = presets.find((p) => p.id === adhoc.presetId)?.label ?? 'Custom';
  const guard = (f: () => AdHoc) => {
    try {
      onChange(f());
    } catch (e) {
      onError((e as Error).message);
    }
  };
  return (
    <div className="adhoc">
      <div className="banner adhoc-warning" role="note" data-testid="adhoc-warning">
        <strong>NOT SAVED.</strong> The ad-hoc timer is for a quick timing outside the agenda. Its time is{' '}
        <strong>not recorded</strong> in the meeting, the summary or the exports, and it is lost when you reload or
        close the page. To record a speaker, use the Timer tab.
      </div>
      <BigTimer
        speaker={adhoc}
        presetLabel={label}
        now={now}
        unsaved
        onStart={onToggle}
        onStop={onToggle}
        onReset={() => onChange(adHocReset(adhoc))}
      />
      <SpeakerEditor
        speaker={adhoc}
        presets={presets}
        showName={false}
        onRename={() => {}}
        onPreset={(id) => {
          const p = presets.find((x) => x.id === id);
          if (!p) throw new Error(`Unknown preset "${id}"`);
          guard(() => adHocSetPreset(adhoc, p));
        }}
        onLimits={(limits) => guard(() => adHocSetLimits(adhoc, limits))}
      />
    </div>
  );
}
