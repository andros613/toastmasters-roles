import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import { applyConfig, buildJsonSchema, configToYaml, parseConfigYaml, planConfig } from '../../src/lib/config';
import { BUILTIN_PRESETS } from '../../src/lib/presets';
import { newSession, reducer } from '../../src/lib/session';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const EXAMPLE = read('../../../examples/meeting.yaml');
const CLUB = read('../../../examples/club-meeting.yaml');

describe('built-in presets', () => {
  it('match the spec table', () => {
    const byId = Object.fromEntries(BUILTIN_PRESETS.map((p) => [p.id, p.limits]));
    expect(byId).toEqual({
      icebreaker: { green: 240, yellow: 300, red: 360, end: 390 },
      prepared: { green: 300, yellow: 360, red: 420, end: 450 },
      'table-topics': { green: 60, yellow: 90, red: 120, end: 150 },
      evaluation: { green: 120, yellow: 150, red: 180, end: 210 },
    });
  });
});

describe('parseConfigYaml: valid', () => {
  it('parses the example', () => {
    const c = parseConfigYaml(EXAMPLE);
    expect(c.meeting).toEqual({ title: 'Weekly meeting', date: '2026-12-02' });
    expect(c.presets.map((p) => p.id)).toEqual(['icebreaker', 'prepared', 'table-topics', 'evaluation', 'humorous']);
    expect(c.presets.find((p) => p.id === 'humorous')?.limits).toEqual({ green: 300, yellow: 360, red: 420, end: 450 });
    const [jane, bob, guest] = c.speakers;
    expect(jane).toEqual({ name: 'Jane Doe', presetId: 'prepared', limits: { green: 300, yellow: 360, red: 420, end: 450 } });
    expect(bob.limits).toEqual({ green: 60, yellow: 90, red: 135, end: 165 });
    expect(bob.presetId).toBeNull(); // overridden → custom
    expect(guest).toEqual({ name: 'Guest', presetId: null, limits: { green: 120, yellow: 150, red: 180, end: 200 } });
  });

  it('endGrace changes the default END; explicit end wins', () => {
    const c = parseConfigYaml(`
version: 1
endGrace: "0:20"
presets:
  - { id: a, label: A, green: 60, yellow: 90, red: 120 }
  - { id: b, label: B, green: 60, yellow: 90, red: 120, end: "2:05" }
`);
    expect(c.endGrace).toBe(20);
    expect(c.presets.find((p) => p.id === 'a')?.limits.end).toBe(140);
    expect(c.presets.find((p) => p.id === 'b')?.limits.end).toBe(125);
  });

  it('a preset with a built-in id overrides it in place', () => {
    const c = parseConfigYaml(`
version: 1
presets:
  - { id: prepared, label: Prepared (long), green: "6:00", yellow: "7:00", red: "8:00" }
`);
    expect(c.presets[1]).toEqual({ id: 'prepared', label: 'Prepared (long)', limits: { green: 360, yellow: 420, red: 480, end: 510 } });
    expect(c.presets).toHaveLength(4);
  });

  it('accepts unquoted m:ss (YAML 1.2 reads it as a string)', () => {
    const c = parseConfigYaml('version: 1\nspeakers:\n  - { name: X, green: 1:00, yellow: 1:30, red: 2:00 }\n');
    expect(c.speakers[0].limits).toEqual({ green: 60, yellow: 90, red: 120, end: 150 });
  });
});

describe('parseConfigYaml: errors', () => {
  it.each([
    ['YAML syntax error', 'version: 1\nspeakers: [\n', /YAML syntax error.*line/],
    ['wrong version', 'version: 2\n', /version.*1/],
    ['missing version', 'speakers: []\n', /version/],
    ['unknown top-level key', 'version: 1\ncolour: red\n', /colour/],
    ['unknown speaker key', 'version: 1\nspeakers:\n  - { name: A, preset: prepared, grean: 1 }\n', /speakers\[0\].*grean/],
    ['unknown preset id', 'version: 1\nspeakers:\n  - { name: A, preset: nope }\n', /speakers\[0\]\.preset \(line 3\).*unknown preset "nope"/],
    ['missing limit without preset', 'version: 1\nspeakers:\n  - { name: A, green: 60, yellow: 90 }\n', /speakers\[0\].*missing red/],
    [
      'yellow not above green',
      'version: 1\nspeakers:\n  - name: A\n    green: "1:30"\n    yellow: "1:00"\n    red: "2:00"\n',
      /speakers\[0\]\.yellow \(line 5\).*greater than green \(1:30\)/,
    ],
    ['malformed duration', 'version: 1\nspeakers:\n  - { name: A, preset: prepared, red: "7:99" }\n', /speakers\[0\]\.red.*7:99/],
    ['duplicate preset id', 'version: 1\npresets:\n  - { id: a, label: A, green: 1, yellow: 2, red: 3 }\n  - { id: a, label: A2, green: 1, yellow: 2, red: 3 }\n', /presets\[1\]\.id.*duplicate/],
    ['duplicate speaker name', 'version: 1\nspeakers:\n  - { name: A, preset: prepared }\n  - { name: " a ", preset: prepared }\n', /speakers\[1\]\.name.*duplicate/],
    ['empty document', '', /empty/],
    ['bad date', 'version: 1\nmeeting: { date: "12/02/2026" }\n', /meeting\.date/],
  ])('%s', (_label, yaml, pattern) => {
    expect(() => parseConfigYaml(yaml)).toThrow(pattern);
  });
});

describe('applyConfig', () => {
  const ids = () => {
    let n = 0;
    return () => `new${++n}`;
  };

  it('makes the agenda match the YAML: its names, order and removals; matched names keep notes and times', () => {
    let s = newSession('2026-12-01');
    s = reducer(s, { type: 'addSpeaker', id: 'z', name: 'Zed', presetId: 'icebreaker' });
    s = reducer(s, { type: 'addSpeaker', id: 'j', name: '  jane doe ', presetId: 'icebreaker' });
    s = reducer(s, { type: 'setNotes', id: 'j', notes: 'keep me' });
    s = reducer(s, { type: 'start', id: 'j', now: 1000 });
    s = reducer(s, { type: 'stop', now: 5000 });

    const out = applyConfig(s, parseConfigYaml(EXAMPLE), ids());
    // YAML order (Jane Doe, Bob, Guest); Zed is not in the YAML, so he is removed.
    expect(out.speakers.map((x) => x.name)).toEqual(['  jane doe ', 'Bob', 'Guest']);
    const jane = out.speakers[0];
    expect(jane.id).toBe('j');
    expect(jane.limits.red).toBe(420);
    expect(jane.presetId).toBe('prepared');
    expect(jane.notes).toBe('keep me');
    expect(jane.segments).toEqual([{ start: 1000, stop: 5000 }]);
    expect(out.speakers[1].id).toBe('new1');
    expect(out.meeting).toEqual({ title: 'Weekly meeting', date: '2026-12-02' });
    expect(out.presets.some((p) => p.id === 'humorous')).toBe(true);
  });

  it('selects the first speaker when the selected one is removed', () => {
    let s = reducer(newSession('2026-12-01'), { type: 'addSpeaker', id: 'z', name: 'Zed' });
    s = reducer(s, { type: 'select', id: 'z' });
    const out = applyConfig(s, parseConfigYaml(EXAMPLE), ids());
    expect(out.activeSpeakerId).toBe(out.speakers[0].id);
  });

  it('leaves the speakers alone when the YAML has no speakers key, and empties them for "speakers: []"', () => {
    const s = reducer(newSession('2026-12-01'), { type: 'addSpeaker', id: 'a', name: 'A' });
    expect(applyConfig(s, parseConfigYaml('version: 1\n'), ids()).speakers.map((x) => x.id)).toEqual(['a']);
    expect(applyConfig(s, parseConfigYaml('version: 1\nspeakers: []\n'), ids()).speakers).toEqual([]);
  });

  it('is atomic: an invalid config throws before anything changes', () => {
    const s = reducer(newSession('2026-12-01'), { type: 'addSpeaker', id: 'a', name: 'A' });
    const before = structuredClone(s);
    expect(() => applyConfig(s, parseConfigYaml('version: 1\nspeakers:\n  - { name: A, preset: nope }\n'), ids())).toThrow();
    expect(s).toEqual(before);
  });

  it('keeps meeting info when the YAML omits it', () => {
    let s = newSession('2026-12-01');
    s = reducer(s, { type: 'setMeeting', title: 'Mine' });
    const out = applyConfig(s, parseConfigYaml('version: 1\n'), ids());
    expect(out.meeting).toEqual({ title: 'Mine', date: '2026-12-01' });
  });
});

describe('planConfig: what Apply will change, shown before confirming', () => {
  const setup = () => {
    let s = newSession('2026-12-01');
    s = reducer(s, { type: 'addSpeaker', id: 'z', name: 'Zed', presetId: 'icebreaker' });
    s = reducer(s, { type: 'addSpeaker', id: 'q', name: 'Quiet', presetId: 'icebreaker' });
    s = reducer(s, { type: 'addSpeaker', id: 'b', name: 'Bob', presetId: 'table-topics' });
    s = reducer(s, { type: 'setNotes', id: 'z', notes: 'gestures' });
    s = reducer(s, { type: 'start', id: 'z', now: 0 });
    s = reducer(s, { type: 'stop', now: 290_000 });
    return s;
  };

  it('lists added, removed (with what would be lost), limit changes and reordering', () => {
    const plan = planConfig(setup(), parseConfigYaml(EXAMPLE), 999_999);
    expect(plan.added).toEqual(['Jane Doe', 'Guest']);
    expect(plan.removed).toEqual([
      { name: 'Zed', time: '4:50', hasNotes: true },
      { name: 'Quiet', time: null, hasNotes: false },
    ]);
    expect(plan.limitsChanged.map((c) => c.name)).toEqual(['Bob']);
    expect(plan.limitsChanged[0].from).toBe('1:00 / 1:30 / 2:00 / 2:30');
    expect(plan.reordered).toBe(false); // only Bob is kept, so there is nothing to reorder
    expect(plan.losesData).toBe(true);
    expect(plan.noChange).toBe(false);
  });

  it('reports no change when the YAML is the current setup', () => {
    const s = setup();
    const plan = planConfig(s, parseConfigYaml(configToYaml(s)), 999_999);
    expect(plan).toMatchObject({ added: [], removed: [], limitsChanged: [], reordered: false, losesData: false, noChange: true });
  });

  it('a speaker order change alone is reported', () => {
    const s = setup();
    const yaml = 'version: 1\nspeakers:\n  - { name: Bob, preset: table-topics }\n  - { name: Zed, preset: icebreaker }\n  - { name: Quiet, preset: icebreaker }\n';
    expect(planConfig(s, parseConfigYaml(yaml), 0)).toMatchObject({ reordered: true, added: [], removed: [], noChange: false });
  });
});

describe('configToYaml', () => {
  it('round-trips presets and speaker limits', () => {
    let s = applyConfig(newSession('2026-12-02'), parseConfigYaml(EXAMPLE), () => crypto.randomUUID());
    s = reducer(s, { type: 'setLimits', id: s.speakers[0].id, limits: { green: 10, yellow: 20, red: 30, end: 31 } });
    const yaml = configToYaml(s);
    expect(yaml).toMatch(/^# yaml-language-server: \$schema=https:\/\/andros613\.com\/toastmasters-timer\/timings\.schema\.json/);
    const back = parseConfigYaml(yaml);
    expect(back.presets).toEqual(s.presets);
    expect(back.speakers.map((x) => [x.name, x.limits])).toEqual(s.speakers.map((x) => [x.name, x.limits]));
    expect(back.meeting).toEqual(s.meeting);
  });
});

describe('JSON Schema', () => {
  const committed = JSON.parse(read('../../public/timings.schema.json'));

  it('committed schema matches the generated one (run `make schema` if this fails)', () => {
    expect(committed).toEqual(buildJsonSchema());
  });

  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const validate = ajv.compile(committed);

  it('ajv accepts the example', () => {
    expect(validate(parseYaml(EXAMPLE)), JSON.stringify(validate.errors)).toBe(true);
  });

  it.each([
    ['unknown key', { version: 1, colour: 'red' }],
    ['bad duration', { version: 1, speakers: [{ name: 'A', preset: 'prepared', red: '7:99' }] }],
    ['wrong version', { version: 2 }],
  ])('ajv rejects %s', (_l, doc) => {
    expect(validate(doc)).toBe(false);
  });
});

describe('club-meeting example and preset `next`', () => {
  it('parses the club agenda in order with the right timings', () => {
    const c = parseConfigYaml(CLUB);
    expect(c.speakers.map((x) => x.name)).toEqual([
      'Toastmaster', 'Timer', 'Grammarian / Distractions Keeper', 'Toastie Tip', 'Speaker 1', 'Speaker 2', 'Speaker 3',
      'Table Topics Master', 'Table Topics: Speaker 1', 'Table Topics: Speaker 2', 'Table Topics: Speaker 3', 'Evaluator 1', 'Evaluator 2', 'Evaluator 3', 'General Evaluator',
    ]);
    const by = Object.fromEntries(c.speakers.map((x) => [x.name, x.limits]));
    expect(by['Timer']).toEqual({ green: 30, yellow: 60, red: 90, end: 120 });
    expect(by['Speaker 1']).toEqual({ green: 240, yellow: 300, red: 360, end: 390 });
    expect(by['Speaker 2']).toEqual({ green: 300, yellow: 360, red: 420, end: 450 });
    expect(by['Table Topics Master']).toEqual({ green: 60, yellow: 90, red: 120, end: 150 });
    expect(by['Table Topics: Speaker 3']).toEqual({ green: 60, yellow: 90, red: 120, end: 150 });
    expect(by['General Evaluator']).toEqual({ green: 120, yellow: 150, red: 180, end: 210 });
    expect(c.presets.find((p) => p.id === 'table-topics-master')?.next).toBe('table-topics');
  });

  it('rejects a `next` that names an unknown preset', () => {
    expect(() =>
      parseConfigYaml('version: 1\npresets:\n  - { id: a, label: A, green: 1, yellow: 2, red: 3, next: nope }\n'),
    ).toThrow(/presets\[0\]\.next \(line 3\).*unknown preset "nope"/);
  });

  it('round-trips `next` through configToYaml', () => {
    const s = applyConfig(newSession('2026-12-02'), parseConfigYaml(CLUB), () => crypto.randomUUID());
    expect(parseConfigYaml(configToYaml(s)).presets).toEqual(s.presets);
  });

  it('ajv accepts the club example', () => {
    const v = new Ajv2020({ allErrors: true, strict: false }).compile(JSON.parse(read('../../public/timings.schema.json')));
    expect(v(parseYaml(CLUB)), JSON.stringify(v.errors)).toBe(true);
  });
});
