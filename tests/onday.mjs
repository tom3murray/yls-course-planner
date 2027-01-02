// For a test that speaks of a date still ahead: it runs on that day, whatever day the others run on.
import { setClock } from '../site/js/lib/format.js';
const noon = (day) => Date.parse(day + 'T17:00:00Z'), to = (at) => { setClock(0, true); setClock(at, true); };
export const onDay = (day, fn) => async (...a) => { to(noon(day)); try { return await fn(...a); } finally { to(Date.now()); } };
