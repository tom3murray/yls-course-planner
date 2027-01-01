// Every route at three widths in both colour schemes.
import * as audit from '../audit.mjs';
import { sample, seeded, data } from '../helpers.mjs';

const { group, prof } = sample();
const routes = { home: '', next: 'next', plan: 'plan', courses: 'courses', course: `course/${group}`, profs: 'profs', prof: `prof/${prof}`, bid: 'bid', changes: 'changes', data: 'data', evals: 'evals', about: 'about', shared: 's/not-a-real-link' };
const sizes = [[360, 740], [768, 1000], [1280, 800]];

const check = (route, width, height, stateName) => async (t) => {
  const s = await t.open({ width, height, state: stateName === 'used' ? seeded() : undefined });
  await s.goto(route);
  const found = new Map();
  const add = (mode, list) => list.forEach((m) => found.set(m, [...(found.get(m) ?? []), mode]));
  for (const scheme of ['light', 'dark']) {
    await s.page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await s.page.waitForTimeout(250);
    add(scheme, await audit.structure(s.page, width));
    add(scheme, await audit.contrast(s.page));
  }
  add('both', await audit.names(s.page));
  if (width === 360) add('phone', await audit.touchTargets(s.page));
  if (width === 1280) add('keyboard', await audit.focusVisible(s.page));
  for (const [m, modes] of found) t.note(`[${modes.join('+')}] ${m}`);
};

const tests = {};
for (const [name, route] of Object.entries(routes)) for (const [w, h] of sizes) tests[`${name} ${w} used`] = check(route, w, h, 'used');
for (const name of ['home', 'next', 'plan', 'courses', 'bid', 'data']) tests[`${name} 360 first visit`] = check(routes[name], 360, 740, 'empty');
export default tests;
