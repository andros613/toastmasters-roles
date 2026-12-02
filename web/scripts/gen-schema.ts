// Regenerates web/public/timings.schema.json from the zod schema in src/lib/config.ts.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildJsonSchema } from '../src/lib/config';

const out = fileURLToPath(new URL('../public/timings.schema.json', import.meta.url));
writeFileSync(out, JSON.stringify(buildJsonSchema(), null, 2) + '\n');
console.log(`Wrote ${out}`);
