// The unit tests read a frozen copy of the courses, so they also run on a frozen day. Otherwise a date that passes could one day
// stop a fix from being published. TEST_DAY=2027-04-02 npm test runs them on another day; `npm run later` does that for a year of them.
const Real = Date, day = process.env.TEST_DAY || '2027-01-01', from = Real.parse(day.length > 10 ? day : day + 'T17:00:00Z') - Real.now();
if (Number.isNaN(from)) throw new Error('TEST_DAY is not a date: ' + day);
// A person edits data/degree-rules.json whenever Yale changes a rule, so nothing but the test that looks at that file may depend on it.
process.env.DEGREE_FILE ??= decodeURIComponent(new URL('fixtures/degree-rules.json', import.meta.url).pathname);
globalThis.Date = class Date extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + from); } static now() { return Real.now() + from; } };
