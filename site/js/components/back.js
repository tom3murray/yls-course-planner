// The way back on a course or professor page: to where the student came from, keeping its place.
// A page opened from a link has nowhere to go back to, so it leads to `href` instead.
import { h, icon } from '../lib/dom.js';

export function backLink(href, name) {
  const can = window.navigation ? navigation.canGoBack : history.length > 1;
  return h('a.back', { href, onClick: (e) => { if (can && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); history.back(); } } }, icon('left'), can ? 'Back' : name);
}
