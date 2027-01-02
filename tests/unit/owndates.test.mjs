// A class that does not meet in every week of the term: its own sentence stands beside the time and in the calendar file, and no date is worked out from it.
import './known.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { ownDates } from '../../scripts/owndates.mjs'; import { makeICS } from '../../site/js/lib/ics.js'; import { ownLine } from '../../site/js/lib/format.js';
const at = (f) => JSON.parse(readFileSync(new URL('../fixtures/' + f, import.meta.url)));
test('the sentence about the weeks, in the words of the description', () => {
  for (const s of ['The course will be held during the first seven weeks of the spring semester.', 'This course will meet weekly for ten weeks in the first half of the term.', 'This course will meet on the Yale College calendar.', 'The workshop meets on alternating Thursdays.', 'The Workshop meets six or seven times over the course of the semester.', 'This course will meet on the following dates: September 20 and 27, October 4 and 11.']) assert.equal(ownDates(`<b>Note:</b> ${s} A paper is required. <br>`), s);
  assert.match(ownDates('The class will meet fourteen times: Jan. 20 (orientation class) ; Feb. 8; Apr. 12, 2027. On the first day it meets here.'), /Apr\. 12, 2027\.$/, 'with the days it names');
});
test('what is taught in some weeks, and the calendar of the Law School, say nothing', () => {
  for (const s of ['The first seven weeks will cover theory.', 'The course covers torts in the first half of the term.', 'We will devote two weeks to each issue.', 'The first half of this course will review historic episodes.', 'The course will spend the second half of the semester on monopolies.', 'This course will follow the Law School calendar.', 'This course will meet according to the calendar of the Yale Law School.', 'All seminars will coincide with the academic calendar.', 'The course will no longer meet on the Yale College calendar.', 'The class will not meet for the first two weeks of the term.', 'Students must attend several seminar sessions.', 'The seminar will meet twice a week.', 'This course will meet five hours per week.', '', undefined]) assert.equal(ownDates(s), '', s);
});
test('over the whole catalog: read by eye on 2 January 2027, 119 sentences and none of them false', () => {
  const D = at('core.json'), all = D.terms.flatMap(({ code }) => { const d = at(`desc-${code}.json`); return D.offerings.filter((o) => o.t === code && o.m.length).map((o) => [code, o.crn, ownDates(d[o.crn])]).filter((x) => x[2]); });
  assert.deepEqual(all.filter((x) => x[0] === '202701').map((x) => x[1]).sort(), ['22033', '22219', '22352', '22367', '22510', '23088']); assert.equal(all.length, 119);
});
test('the calendar file says it in the entry, and a row keeps it short', () => {
  const o = { id: '202603-1', crn: '11111', title: 'Torts', prof: [], m: [[1, 600, 710]] }, own = 'This course will meet for the first seven weeks of the term.', flat = (x) => makeICS(x, '202603').replace(/\r\n /g, '');
  assert.ok(flat([{ ...o, own }]).includes(`The description says: ${own}`)); assert.doesNotMatch(flat([o]), /description says/); assert.equal(flat([{ ...o, own }]).match(/RRULE.*/)[0], flat([o]).match(/RRULE.*/)[0], 'no date is worked out');
  assert.equal(ownLine({ own }), own); assert.equal(ownLine({}), ''); const l = ownLine({ own: own + ' And more of it.'.repeat(20) }); assert.ok(l.length < 132 && l.endsWith('…'));
});
test('meetings beside the weekly hours count too: extra days, and sessions that move', () => {
  for (const s of ['While this course regularly meets Tuesday and Thursday, enrolled students are expected to attend four classes on Friday mornings, 10am-1pm, on the following dates September 11 and November 6.', 'Please note that some sessions will be cancelled, and that we will have frequent make-up sessions on Fridays.', 'This course has a mandatory weekly lab meeting most Fridays from 9:30a-12:30p.']) assert.equal(ownDates(`<b>Note:</b> ${s} Recordings exist for those who cannot attend.`), s);
  for (const s of ['Students are expected to attend all classes.', 'There will be no make-up sessions on Fridays.', 'Students must attend the mandatory weekly meeting.']) assert.equal(ownDates(s), '');
});
test('a class without a time in the catalog still shows the days its description names', async (t) => {
  const { execFileSync } = await import('node:child_process'), { mkdtempSync, mkdirSync, rmSync, writeFileSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path'), dir = mkdtempSync(join(tmpdir(), 'yls-own-')), raw = join(dir, 'data/raw'), out = join(dir, 'out'); t.after(() => rmSync(dir, { recursive: true, force: true })); mkdirSync(raw, { recursive: true });
  const r = at('data/raw/202603.json'), s = r.courses.find((c) => c.crn === '16824'); assert.equal(s.meets.length, 0); writeFileSync(join(raw, '202603.json'), JSON.stringify(r)); writeFileSync(join(raw, '_status.json'), JSON.stringify({ checkedAt: '2026-12-01T00:00:00Z', terms: [{ code: '202603', label: 'Fall 2026' }] }));
  execFileSync(process.execPath, ['scripts/build-data.mjs'], { cwd: new URL('../../', import.meta.url), env: { ...process.env, RAW_DIR: raw, OUT_DIR: out, BUILD_DAY: '2026-12-01' } }); const o = JSON.parse(readFileSync(join(out, 'core.json'))).offerings.find((x) => x.crn === '16824');
  assert.deepEqual(o.m, []); assert.match(o.own, /^The class will meet Friday, November 6th, from 11:30 AM to 8:30 PM/);
});
