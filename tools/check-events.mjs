// Checks the seasonal event packs in hosting/public/events before they go
// live (npm run check-events; the hosting workflow runs it before deploying).
// The game and the app check everything again; this catches a mistake while
// it's still on GitHub. See docs/events.md.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../hosting/public/events/', import.meta.url).pathname;
const MAX_BYTES = 3 * 1024 * 1024;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const FILE = /^[a-z0-9][a-z0-9._-]*\.(json|webp|png)$/i;
const problems = [];
const bad = (m) => problems.push(m);

const list = JSON.parse(readFileSync(join(ROOT, 'current.json'), 'utf8'));
if (!Array.isArray(list.events)) bad('current.json: "events" must be a list');
for (const e of list.events ?? []) {
  const at = `current.json ${e.id}`;
  if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(e.id ?? '')) { bad(`${at}: id must be lower case letters, numbers and dashes`); continue; }
  if (!Number.isInteger(e.version) || e.version < 1) bad(`${at}: version must be a whole number from 1 (raise it whenever the pack changes)`);
  if (!DATE.test(e.start ?? '') || !DATE.test(e.end ?? '') || e.end < e.start) bad(`${at}: start and end must be dates (YYYY-MM-DD), end after start`);
  const dir = join(ROOT, e.id);
  if (!existsSync(dir)) { bad(`${at}: folder events/${e.id}/ is missing`); continue; }
  if (!Array.isArray(e.files) || !e.files.includes('event.json')) bad(`${at}: files must list event.json`);
  let bytes = 0;
  for (const f of e.files ?? []) {
    if (!FILE.test(f)) bad(`${at}: file name "${f}" (use lower case, .webp, .png or .json)`);
    else if (!existsSync(join(dir, f))) bad(`${at}: ${f} is listed but not in the folder`);
    else bytes += statSync(join(dir, f)).size;
  }
  for (const f of readdirSync(dir)) if (!(e.files ?? []).includes(f)) bad(`${at}: ${f} is in the folder but not listed (phones won't get it)`);
  if (bytes > MAX_BYTES) bad(`${at}: ${(bytes / 1048576).toFixed(1)} MB, more than 3 MB`);
  let pack;
  try {
    pack = JSON.parse(readFileSync(join(dir, 'event.json'), 'utf8'));
  } catch (err) {
    bad(`${e.id}/event.json: not valid JSON (${err.message})`);
    continue;
  }
  if (pack.id !== e.id || pack.start !== e.start || pack.end !== e.end || pack.version !== e.version) bad(`${e.id}/event.json: id, version, start and end must match current.json`);
  if (!pack.name || !pack.item?.one || !pack.item?.many || !pack.item?.emoji) bad(`${e.id}/event.json: name and item (one, many, emoji) are needed`);
  if (!(e.files ?? []).includes(pack.item?.art)) bad(`${e.id}/event.json: item.art "${pack.item?.art}" must be one of the files`);
  if (pack.icon && !(e.files ?? []).includes(pack.icon)) bad(`${e.id}/event.json: icon "${pack.icon}" must be one of the files`);
  const track = pack.track ?? [];
  if (!track.length) bad(`${e.id}/event.json: the reward track is empty`);
  track.forEach((s, i) => {
    if (i && s.at <= track[i - 1].at) bad(`${e.id}/event.json: track step ${i + 1} must need more than the one before`);
    if (!['treats', 'item', 'trophy'].includes(s.kind)) bad(`${e.id}/event.json: track step ${i + 1} kind must be treats, item or trophy`);
  });
  console.log(`  ${e.id} v${e.version}: ${e.start} to ${e.end}, ${(e.files ?? []).length} files, ${(bytes / 1024).toFixed(0)} KB, ${track.length} rewards`);
}
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('Event packs OK');
