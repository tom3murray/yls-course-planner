// The way back on a course or professor page: to where the student came from, keeping its place.
// A page opened from a link has nowhere to go back to, so it leads to `href` instead.
import { h, icon } from '../lib/dom.js';

/** On paper the page says where it comes from, since the head and the foot of the site are not printed. */
export const printedBy = (D) => h('p.printed-by', `From YLS Course Planner, unofficial and student-run. ${D.checkedAt ? `Course list read on ${new Date(D.checkedAt).toLocaleDateString('en-US', { dateStyle: 'long' })}. ` : ''}Estimates are this site’s own.`);

export function backLink(href, name) {
  const can = window.navigation ? navigation.canGoBack : history.length > 1;
  return h('a.back', { href, onClick: (e) => { if (can && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); history.back(); } } }, icon('left'), can ? 'Back' : name);
}
