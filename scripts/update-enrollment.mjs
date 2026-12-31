// Rewrites site/data/enrollment.json, the public file of past enrollment and seat caps. Run by the maintainer.
//   node scripts/update-enrollment.mjs <file> [--as-of 2026-11-20] [--check] [--accept]
// <file>: the planner spreadsheet (.xlsx; needs --as-of, the day its numbers were read) or the .json that
// scripts/export-catalog-signed-in.js downloads. --check changes nothing. --accept overrides a refusal you have looked into.
// Only term, CRN, enrollment and seats are ever read from the file. The coming term is left out: its numbers are not final.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const MAX = 1000, KEEP = 0.9; // a term may lose at most a tenth of its rows, or of its students, before we ask
const whole = (v) => (/^\d{1,4}$/.test(String(v ?? '').trim()) && Number(v) <= MAX ? Number(v) : null);

/** rows: [[term, crn, enrolled, seats]]. Returns {out, notes, problems}. problems must be empty, or accepted by a person. */
export function merge(rows, old, core, asOf) {
  const seen = {}, notes = [], problems = [];
  for (const [t, c, e, s] of rows) {
    const term = String(t ?? '').trim(), crn = String(c ?? '').trim(), n = whole(e), cap = whole(s ?? 0);
    if (!/^20\d\d0[1-3]$/.test(term) || !/^\d{4,6}$/.test(crn) || n === null || cap === null) { problems.push(`a row is not readable: ${JSON.stringify([t, c, e, s]).slice(0, 80)}`); continue; }
    const was = (seen[term] ??= {})[crn];
    if (was && (was[0] !== n || was[1] !== cap)) problems.push(`${term} lists CRN ${crn} twice with different numbers`);
    seen[term][crn] = [n, cap];
  }
  if (!Object.keys(seen).length) problems.push('no classes were found in the file');
  if (old?.asOf > asOf) problems.push(`these numbers are from ${asOf}, older than the ${old.asOf} ones already published`);
  const total = (x) => Object.values(x).reduce((a, [n]) => a + n, 0), terms = { ...old?.terms };
  for (const [term, now] of Object.entries(seen).sort()) {
    const was = old?.terms[term], rows = Object.keys(now), listed = core.offerings.filter((o) => o.t === term);
    if (term >= core.next) { notes.push(`${term}: left out, not finished yet`); continue; }
    if (!total(now)) { notes.push(`${term}: left out, every count is 0`); if (was) problems.push(`${term} had students before and shows none now. Was the export made while signed in?`); continue; }
    if (was && rows.length < Object.keys(was).length * KEEP) problems.push(`${term} had ${Object.keys(was).length} classes and has only ${rows.length} now`);
    if (was && total(now) < total(was) * KEEP) problems.push(`${term} had ${total(was)} students in all and has only ${total(now)} now`);
    if (listed.filter((o) => now[o.crn]).length < listed.length * KEEP) problems.push(`${term} misses many classes that the public catalog lists`);
    terms[term] = now; notes.push(`${term}: ${rows.length} classes`);
  }
  for (const t of Object.keys(old?.terms ?? {})) if (!seen[t]) notes.push(`${t}: not in this file, kept as it was`);
  return { out: { v: 1, asOf, terms: Object.fromEntries(Object.entries(terms).sort()) }, notes, problems };
}
export async function readRows(buf) {
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    const { readPlanner } = await import('../site/js/lib/evals-xlsx.js');
    const rows = await readPlanner(new Uint8Array(buf).buffer, { term: 'Term Code', crn: 'CRN', n: 'Enr', cap: 'Cap' });
    return { rows: rows.filter((r) => r.term || r.crn).map((r) => [r.term, r.crn, r.n, r.cap]), asOf: null };
  }
  const j = JSON.parse(buf.toString('utf8')); if (!Array.isArray(j?.catalog)) throw new Error('The file has no catalog list.');
  return { rows: j.catalog.map((c) => [c?.TermCode, c?.CRN, c?.Enrolled, c?.MaxCapacity]), asOf: /^20\d\d-\d\d-\d\d/.exec(j.exportedAt)?.[0] };
}

async function main() {
  const args = process.argv.slice(2), at = args.indexOf('--as-of'), given = at >= 0 ? args.splice(at, 2)[1] : null, file = args.find((a) => !a.startsWith('--'));
  if (!file) throw new Error('Usage: node scripts/update-enrollment.mjs <file.xlsx or .json> [--as-of YYYY-MM-DD] [--check] [--accept]');
  const target = new URL('../site/data/enrollment.json', import.meta.url), text = await readFile(target, 'utf8').catch(() => null);
  const core = JSON.parse(await readFile(new URL('../site/data/core.json', import.meta.url), 'utf8')), { rows, asOf } = await readRows(await readFile(file));
  const day = given ?? asOf; if (!/^20\d\d-\d\d-\d\d$/.test(day ?? '') || Number.isNaN(Date.parse(day)) || Date.parse(day) > Date.now()) throw new Error('Say which day the numbers were read: --as-of YYYY-MM-DD');
  const { out, notes, problems } = merge(rows, text && JSON.parse(text), core, day), next = JSON.stringify(out);
  console.log(notes.join('\n'));
  if (problems.length) { console.error('\nThis does not look right:\n- ' + problems.slice(0, 12).join('\n- ') + (problems.length > 12 ? `\n- and ${problems.length - 12} more` : '')); if (!args.includes('--accept')) { console.error('\nNothing was changed. If you have checked this, run it again with --accept.'); process.exitCode = 1; return; } }
  const same = text?.trim() === next; console.log(same ? '\nNo changes.' : args.includes('--check') ? '\nThe file would change.' : '\nWrote site/data/enrollment.json.');
  if (!same && !args.includes('--check')) await writeFile(target, next);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
