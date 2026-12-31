// Turns catalog titles into stable course identities ("groups") so the same course matches across terms.
export const clean = (t) => String(t ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
// Course number is unreliable across terms, so identity is the normalised title.
export function baseTitle(title) {
  return clean(title)
    .replace(/^\[The\]\s*/i, 'The ')
    .replace(/:\s*(Group|Section)\s+\w+$/i, '')
    .replace(/^RdgGrp:\s*/i, 'Reading Group: ')
    .replace(/^The\s+(?=[A-Z])/, '');
}
export const slug = (s) => clean(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90);
// Known renames: old slug -> current slug. Add a line here when the registrar renames a course.
export const ALIASES = {};
export const groupId = (title) => { const s = slug(baseTitle(title)); return ALIASES[s] ?? s; };
