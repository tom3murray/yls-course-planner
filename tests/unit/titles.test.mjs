import test from 'node:test'; import assert from 'node:assert/strict'; import { baseTitle, groupId, ALIASES, SPLITS, DIVIDED, setAutoAliases, addAlias, autoAliasesOf } from '../../scripts/titles.mjs';
test('variants of one course share an id', () => { assert.equal(groupId('[The] First Amendment'), groupId('First Amendment')); assert.equal(groupId('Contracts I: Section A'), groupId('Contracts I')); assert.equal(baseTitle('Veterans Legal Services Clinic:  Fieldwork'), 'Veterans Legal Services Clinic: Fieldwork'); });

test('renamed courses map to the current id, in one hop', () => {
  assert.equal(groupId('Reproductive Rights and Justice Project: Seminar'), groupId('Gender and Reproductive Justice Clinic: Seminar'));
  assert.equal(groupId('Criminal Law and Administration I'), 'criminal-law-and-administration');
  for (const to of Object.values(ALIASES)) assert.equal(ALIASES[to], undefined, `chain through ${to}`);
});
test('different kinds of course stay apart', () => {
  assert.notEqual(groupId('Property'), groupId('Advanced Property: Directed Research'));
  assert.notEqual(groupId('Federal Criminal Law'), groupId('Advanced Federal Criminal Law'));
});
test('one title for two courses, and classes divided into tracks', () => {
  const AI = 'Regulating Artificial Intelligence'; for (const t of ['202601', '202801']) assert.notEqual(groupId(AI, t + '-1', 'Ketan Ramakrishnan and Joe Carlsmith'), groupId(AI, t + '-2', 'Daniel Wilf-Townsend'), 'in every term');
  assert.equal(groupId(AI, '202701-22347', 'Daniel Wilf-Townsend'), 'regulating-artificial-intelligence', 'saved plans keep the id of the current course');
  for (const { id } of Object.values(SPLITS)) assert.equal(ALIASES[id], undefined);
  for (const x of Object.entries(DIVIDED).flat()) assert.equal(ALIASES[x], undefined, `${x} is an old id`);
  for (const t of ['Federal Jurisdiction', 'Federal Courts for Federal Clerks']) assert.equal(groupId(t), groupId('Federal Courts'));
  assert.equal(groupId('Advanced Legal Writing'), groupId('The Theory and Practice of Crafting Memos and Briefs'));
});
test('renames found by the scraper are followed, also through chains and back again', () => {
  const m = addAlias({}, 'old-name', 'new-name'); setAutoAliases(m); assert.equal(groupId('Old Name'), 'new-name');
  addAlias(m, 'new-name', 'newest-name'); assert.equal(groupId('Old Name'), 'newest-name'); assert.deepEqual(autoAliasesOf('newest-name').sort(), ['new-name', 'old-name']);
  addAlias(m, 'newest-name', 'old-name'); assert.equal(groupId('New Name'), 'old-name'); assert.equal(groupId('Old Name'), 'old-name'); setAutoAliases({});
});
test('long titles that differ only at the end are two courses, and those of before keep their id', () => {
  const long = (end) => `Criminal Procedure and the Administration of Justice in the States: Problems of Theory and Practice ${end}`; assert.notEqual(groupId(long('I')), groupId(long('II'))); assert.ok(groupId(long('I')).length <= 90); assert.equal(groupId(long('I')), groupId(long('I')));
  assert.equal(groupId('RdgGrp: Economic Governance in a Post-Neoliberal World: Networks, Platforms, and Utility Law'), 'reading-group-economic-governance-in-a-post-neoliberal-world-networks-platforms-and-utilit');
});
test('a reading group is one course however it is written', () => { for (const t of ['RdgGrp: Art', 'RdgGrp:Art', 'RdgGrp - Art', 'The RdgGrp: Art', 'Rdg Grp: Art', 'Reading Group – Art']) assert.equal(groupId(t), 'reading-group-art', t); });
