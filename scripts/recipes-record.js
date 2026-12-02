#!/usr/bin/env node
// Write test/fixtures/recipes-record.json: for each example design, a hash of each family of its Resolved values, kept
// for the recipes version that made them. test/recipes.test.js resolves the designs again and fails where a value has
// moved and the recipes version has not been raised.
//
//   node scripts/recipes-record.js    write the record, after raising RECIPES_VERSION in src/generator/validate.js
//
// It refuses to write a design's values over others kept for the same recipes version: a change of what a resolve gives
// is a change of recipes, which a site's build must hear of. A design not yet in the record is added at any version.

import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { RECIPES_VERSION, canonicalJson, defaultInputs, resolve } from '../src/generator/index.js';
import { newDesign } from '../tool/new-design.js';

const root = new URL('../', import.meta.url);
export const RECORD = new URL('test/fixtures/recipes-record.json', root);
const inputsIn = async (path) => JSON.parse(await readFile(new URL(path, root), 'utf8')).inputs;

// The designs the record holds: the checked-in example, the stress fixture, a new design and the defaults.
export const DESIGNS = {
  example: () => inputsIn('examples/example.design.json'),
  stress: () => inputsIn('test/fixtures/stress.design.json'),
  'new design': async () => (await newDesign()).inputs,
  defaults: async () => defaultInputs(),
};

const hash = (value) => createHash('sha256').update(canonicalJson(value)).digest('hex').slice(0, 16);

// Each family of a design's Resolved values as a hash, so a failure names the families that moved. The package's
// version is left out, since every release raises it, and so is the recipes version, which the record holds once.
export async function recipesRecord() {
  const designs = {};
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    const { 'generator-version': _, 'recipes-version': __, ...resolved } = await resolve(await inputs());
    designs[name] = Object.fromEntries(Object.keys(resolved).sort().map((family) => [family, hash(resolved[family])]));
  }
  return { 'recipes-version': RECIPES_VERSION, designs };
}

// The families of each design whose values differ from the record's, by design.
export function moved(record, now) {
  const changes = {};
  for (const [name, families] of Object.entries(now.designs)) {
    const kept = record.designs?.[name];
    if (!kept) continue;
    const names = [...new Set([...Object.keys(kept), ...Object.keys(families)])].filter((family) => kept[family] !== families[family]);
    if (names.length) changes[name] = names.sort();
  }
  return changes;
}

export const readRecord = async () => JSON.parse(await readFile(RECORD, 'utf8'));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const now = await recipesRecord();
  const record = await readRecord().catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  const changes = record?.['recipes-version'] === RECIPES_VERSION ? moved(record, now) : {};
  if (Object.keys(changes).length) {
    process.stderr.write(`The recipes give other values than the record keeps for recipes version ${RECIPES_VERSION}:\n${Object.entries(changes).map(([name, families]) => `- ${name}: ${families.join(', ')}\n`).join('')}Raise RECIPES_VERSION in src/generator/validate.js, and run this again.\n`);
    process.exitCode = 1;
  } else {
    await writeFile(RECORD, `${JSON.stringify(now, null, 2)}\n`);
    process.stdout.write(`Wrote ${fileURLToPath(RECORD)} for recipes version ${RECIPES_VERSION}.\n`);
  }
}
