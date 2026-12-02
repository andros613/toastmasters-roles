import { useRef, useState } from 'react';
import { downloadText, newId } from '../lib/browser';
import { applyConfig, configToYaml, parseConfigYaml } from '../lib/config';
import {
  BUILTIN_TEMPLATE_LABEL,
  BUILTIN_TEMPLATE_YAML,
  loadTemplate,
  resetTemplate,
  saveTemplate,
  setEmptyTemplate,
  type Template,
} from '../lib/template';
import { reportFilename } from '../lib/export';
import type { Session } from '../lib/session';

interface Props {
  session: Session;
  onApply: (next: Session) => void;
}

export function describeTemplate(t: Template): string {
  if (t.kind === 'builtin') return `${BUILTIN_TEMPLATE_LABEL} (built-in)`;
  if (t.kind === 'empty') return 'empty (no speakers)';
  try {
    const n = parseConfigYaml(t.yaml).speakers.length;
    return `your saved setup (${n} speaker${n === 1 ? '' : 's'})`;
  } catch {
    return 'your saved setup (INVALID, fix or reset it)';
  }
}

export function ConfigPanel({ session, onApply }: Props) {
  const [template, setTemplate] = useState<Template>(() => loadTemplate(window.localStorage));
  const [templateMsg, setTemplateMsg] = useState<string | null>(null);
  const changeTemplate = (fn: () => void) => {
    try {
      fn();
      setTemplate(loadTemplate(window.localStorage));
      setTemplateMsg(null);
    } catch (e) {
      setTemplateMsg((e as Error).message);
    }
  };
  const [text, setText] = useState(() => configToYaml(session));
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const base = import.meta.env.BASE_URL;

  const apply = (yaml: string) => {
    setApplied(null);
    try {
      const cfg = parseConfigYaml(yaml);
      onApply(applyConfig(session, cfg, newId));
      setError(null);
      setApplied(`Applied: ${cfg.presets.length} presets, ${cfg.speakers.length} speakers from the config.`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const importFile = async (file: File) => {
    const content = await file.text();
    setText(content);
    apply(content);
  };

  return (
    <section className="config" aria-label="Config">
      <h2>Timings config (YAML)</h2>
      <p className="muted">
        Edit and click Apply. Speakers are matched by name: their limits update and their notes and times are kept;
        new names are added; nobody is removed. Format: <a href={`${base}timings.schema.json`}>JSON Schema</a> ·{' '}
        <a href="https://github.com/andros613/toastmasters-timer/blob/main/examples/meeting.yaml">example</a>.
      </p>
      <div className="field block">
        <label htmlFor="config-yaml">Config YAML</label>
        <textarea
          id="config-yaml"
          className="yaml"
          spellCheck={false}
          rows={22}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      {error && (
        <pre className="field-error" role="alert" data-testid="config-error">
          {error}
        </pre>
      )}
      {applied && <p className="ok" role="status">{applied}</p>}
      <div className="row wrap">
        <button type="button" className="primary" onClick={() => apply(text)}>
          Apply
        </button>
        <button type="button" onClick={() => { setText(configToYaml(session)); setError(null); setApplied(null); }}>
          Show current setup
        </button>
        <button type="button" onClick={() => fileRef.current?.click()}>
          Import file…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".yaml,.yml,text/yaml"
          hidden
          aria-label="Import file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importFile(f);
            e.target.value = '';
          }}
        />
        <button type="button" onClick={() => downloadText(configToYaml(session), reportFilename(session, 'yaml'), 'text/yaml')}>
          Download YAML
        </button>
        <button type="button" onClick={() => { setText(BUILTIN_TEMPLATE_YAML); setError(null); setApplied(null); }}>
          Load example: {BUILTIN_TEMPLATE_LABEL}
        </button>
      </div>

      <h2 className="section">Default setup for new meetings</h2>
      <p data-testid="template-status">
        The first visit and <strong>Clear &amp; start new meeting</strong> start with: <strong>{describeTemplate(template)}</strong>
      </p>
      {templateMsg && (
        <pre className="field-error" role="alert">
          {templateMsg}
        </pre>
      )}
      <div className="row wrap">
        <button type="button" onClick={() => changeTemplate(() => saveTemplate(window.localStorage, text))}>
          Use as default for new meetings
        </button>
        <button type="button" onClick={() => changeTemplate(() => resetTemplate(window.localStorage))}>
          Reset default to {BUILTIN_TEMPLATE_LABEL}
        </button>
        <button type="button" onClick={() => changeTemplate(() => setEmptyTemplate(window.localStorage))}>
          Start new meetings empty
        </button>
      </div>
    </section>
  );
}
