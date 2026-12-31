import test from 'node:test'; import assert from 'node:assert/strict'; import { baseTitle, groupId, ALIASES, setAutoAliases, addAlias, autoAliasesOf } from '../../scripts/titles.mjs';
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
test('renames found by the scraper are followed, also through chains and back again', () => {
  const m = addAlias({}, 'old-name', 'new-name'); setAutoAliases(m); assert.equal(groupId('Old Name'), 'new-name');
  addAlias(m, 'new-name', 'newest-name'); assert.equal(groupId('Old Name'), 'newest-name'); assert.deepEqual(autoAliasesOf('newest-name').sort(), ['new-name', 'old-name']);
  addAlias(m, 'newest-name', 'old-name'); assert.equal(groupId('New Name'), 'old-name'); assert.equal(groupId('Old Name'), 'old-name'); setAutoAliases({});
});
