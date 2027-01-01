// The schedule of a classmate that was opened last, so that More on the Schedule tab leads back to it. It is the link itself, kept in this browser only.
const KEY = 'yls-planner.friend'; // removed with everything else under My data, where every key that starts with yls goes
export const keepFriend = (x) => { try { localStorage.setItem(KEY, JSON.stringify(x)); } catch {} };
/** {term, by, link}, or null when no link for that term was opened. */
export const friend = (term) => { try { const x = JSON.parse(localStorage.getItem(KEY)); return x?.term === term && /^[\w-]+$/.test(x.link) ? { ...x, by: typeof x.by === 'string' ? x.by.slice(0, 40) : '' } : null; } catch { return null; } };
