// The recipes version: what a resolve writes, the record that makes a change of recipes raise it, and who refuses a
// design file resolved by other recipes than the package's (docs/spec/konzilo.md, The versions). An older file needs a
// package whose recipes are newer than any file can be, so some tests run a copy of the checkout with the version raised
// by its one line, as the next change of recipes will raise it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { DESIGN_FORMAT, RECIPES_VERSION, checkRecipes, defaultInputs, derive, fingerprint, recipesNote, recipesOf, resolve, validateDesignFile } from '../src/generator/index.js';
import { emitCss } from '../src/css/index.js';
import { copyFonts } from '../src/konzilo/fonts.js';
import { fromDesign } from '../src/konzilo/index.js';
import { loadDesign } from '../tool/server.js';
import { recipesWords } from '../tool/logic.js';
import { DESIGNS, inputsChanged, moved, readRecord, recipesRecord } from '../scripts/recipes-record.js';

const run = promisify(execFile);
const repo = fileURLToPath(new URL('../', import.meta.url));
const RAISED = RECIPES_VERSION + 1;
let scratch;
let raised;
before(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'kn-recipes-'));
  raised = await raisedCheckout(join(scratch, 'raised'));
});
after(() => rm(scratch, { recursive: true, force: true }));

// The parts of the checkout the commands and the tool's loading read, with the recipes version raised by its line.
async function raisedCheckout(checkout) {
  const ignored = new Set(['node_modules', 'dist', '.astro', '.DS_Store']);
  for (const part of ['bin', 'src', 'tool', 'presentation', 'schema', 'package.json']) {
    await cp(join(repo, part), join(checkout, part), { recursive: true, filter: (source) => !ignored.has(source.split('/').pop()) });
  }
  await mkdir(join(checkout, 'node_modules'));
  for (const name of await readdir(join(repo, 'node_modules'))) {
    if (!name.startsWith('.')) await symlink(join(repo, 'node_modules', name), join(checkout, 'node_modules', name));
  }
  const validate = join(checkout, 'src/generator/validate.js');
  const line = `export const RECIPES_VERSION = ${RECIPES_VERSION};`;
  const source = await readFile(validate, 'utf8');
  assert.equal(source.split(line).length, 2, 'raising the recipes version is one line in src/generator/validate.js');
  await writeFile(validate, source.replace(line, `export const RECIPES_VERSION = ${RAISED};`));
  const from = (path) => import(pathToFileURL(join(checkout, path)));
  const [generator, css, fonts, konzilo, server] = await Promise.all(['src/generator/index.js', 'src/css/index.js', 'src/konzilo/fonts.js', 'src/konzilo/index.js', 'tool/server.js'].map(from));
  assert.equal(generator.RECIPES_VERSION, RAISED);
  return { cli: join(checkout, 'bin/konzilo-design.js'), generator, css, fonts, konzilo, server };
}

// A site's folder with a design file in `design/`, in the form the tool writes; `change` makes it another.
let sites = 0;
async function site(change = (file) => file) {
  const root = join(scratch, `site-${sites += 1}`);
  await mkdir(join(root, 'design'), { recursive: true });
  const inputs = defaultInputs();
  const file = change({ format: DESIGN_FORMAT, inputs, project: { name: 'Example' }, resolved: await resolve(inputs) });
  const path = join(root, 'design/site.design.json');
  await writeFile(path, JSON.stringify(file, null, 2));
  return { root, path };
}
const withRecipes = (version) => (file) => ({ ...file, resolved: { ...file.resolved, 'recipes-version': version } });
const withoutRecipes = (file) => {
  const { 'recipes-version': _, ...resolved } = file.resolved;
  return { ...file, resolved };
};
const command = (cli, ...args) => run(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 110000 }).then(
  ({ stdout, stderr }) => ({ status: 0, stdout, stderr }),
  (error) => ({ status: error.code, stdout: error.stdout, stderr: error.stderr }),
);
const there = (path) => readFile(path).then(() => true, () => false);

// What each of the four readers says of a file, by the package `reader` holds; null where it passes.
async function readers({ cli, css, fonts, konzilo }, { root, path }) {
  const said = {};
  const check = await command(cli, 'check', path);
  said.check = check.status === 0 ? null : check.stderr;
  const cssOut = join(root, 'out.css');
  const sheet = await command(cli, 'css', path, '-o', cssOut);
  said.css = sheet.status === 0 ? null : `${sheet.stderr}${await there(cssOut) ? ' (and wrote out.css)' : ''}`;
  await css.emitCss(JSON.parse(await readFile(path, 'utf8')), path).then(() => { said.emitCss = null; }, (error) => { said.emitCss = error.message; });
  const folder = join(root, 'design/fonts');
  await fonts.copyFonts(path, folder).then(() => { said.fonts = null; }, async (error) => { said.fonts = `${error.message}${await there(folder) ? ' (and made the folder)' : ''}`; });
  await konzilo.fromDesign('./design/site.design.json', { root }).then(() => { said.fromDesign = null; }, async (error) => {
    said.fromDesign = `${error.message}${await there(join(root, 'node_modules/.cache/konzilo-design/site.core.css')) ? ' (and wrote the core CSS)' : ''}`;
  });
  return said;
}
const current = () => ({ cli: join(repo, 'bin/konzilo-design.js'), css: { emitCss }, fonts: { copyFonts }, konzilo: { fromDesign } });

test('a resolve writes the recipes version, which starts at 1, and the schema reads it', async () => {
  assert.equal(RECIPES_VERSION, 1);
  const inputs = defaultInputs();
  const resolved = await resolve(inputs);
  assert.equal(resolved['recipes-version'], RECIPES_VERSION);
  assert.equal(derive(inputs)['recipes-version'], RECIPES_VERSION);
  const file = { format: DESIGN_FORMAT, inputs, project: {}, resolved };
  assert.equal(validateDesignFile(file), file);
  assert.equal(validateDesignFile(withoutRecipes(file)).resolved['recipes-version'], undefined, 'a file without it is still a design file');
  for (const wrong of [0, 1.5, '1']) assert.throws(() => validateDesignFile(withRecipes(wrong)(file)), /recipes-version/);
  assert.equal(recipesOf(withoutRecipes(file)), 1, 'a file without it was resolved by the first recipes');
  const example = JSON.parse(await readFile(join(repo, 'examples/example.design.json'), 'utf8'));
  assert.equal(example.resolved['recipes-version'], RECIPES_VERSION);
});

test('the Fingerprint covers the Inputs alone, and an unchanged file keeps it', async () => {
  const example = JSON.parse(await readFile(join(repo, 'examples/example.design.json'), 'utf8'));
  assert.equal(await fingerprint(example.inputs), example.resolved['inputs-fingerprint']);
  assert.equal((await resolve(example.inputs))['inputs-fingerprint'], example.resolved['inputs-fingerprint']);
  assert.equal((await raised.generator.resolve(example.inputs))['inputs-fingerprint'], example.resolved['inputs-fingerprint'], 'other recipes, the same Fingerprint');
});

test('the example designs resolve to the values the record keeps for this recipes version', async () => {
  const record = await readRecord();
  const now = await recipesRecord();
  assert.equal(record['recipes-version'], RECIPES_VERSION, 'The recipes version was raised and the record was not rewritten: run "node scripts/recipes-record.js".');
  assert.deepEqual(Object.keys(record.designs).sort(), Object.keys(now.designs).sort(), 'Every example design has its values in the record: run "node scripts/recipes-record.js".');
  const changed = inputsChanged(record, now);
  assert.deepEqual(changed, [], `The inputs of ${changed.join(', ')} changed, not the recipes: run "node scripts/recipes-record.js", which records their values again without a raise.`);
  const changes = moved(record, now);
  assert.deepEqual(changes, {}, `The recipes give other values for the same inputs (${Object.entries(changes).map(([name, families]) => `${name}: ${families.join(', ')}`).join('; ')}). If that is meant, raise RECIPES_VERSION in src/generator/validate.js and run "node scripts/recipes-record.js", in the same change; a site's build then stops until its design file is resolved again.`);
});

test('the record finds a moved value by the family it is in, and the script will not write over it without a raise', async () => {
  const record = await readRecord();
  const now = structuredClone(record);
  now.designs.example.surfaces = 'moved';
  delete now.designs.stress.type;
  assert.deepEqual(moved(record, now), { example: ['surfaces'], stress: ['type'] });
  const script = await readFile(join(repo, 'scripts/recipes-record.js'), 'utf8');
  assert.match(script, /Raise RECIPES_VERSION in src\/generator\/validate\.js/);
});

test('a design whose inputs changed has not moved: its values are recorded again without a raise', async () => {
  const record = await readRecord();
  const now = structuredClone(record);
  // The example's inputs were edited: its Fingerprint and its values change, and the recipes did not.
  now.designs.example['inputs-fingerprint'] = 'other inputs';
  now.designs.example.surfaces = 'moved with them';
  now.designs.stress.type = 'moved';
  assert.deepEqual(moved(record, now), { stress: ['type'] });
  assert.deepEqual(inputsChanged(record, now), ['example']);
  // The defaults are held under fixed inputs too, so a change of what an absent key gives is still a change of recipes,
  // whatever happens to the defaults' own inputs.
  assert.ok(Object.keys(record.designs).includes('fixed'), 'the record holds a design of fixed inputs');
  assert.deepEqual(Object.keys(await DESIGNS.fixed()), ['brand-colors']);
});

test('a file without a recipes version, or with the package\'s, passes check, css, fonts and fromDesign', async () => {
  for (const change of [withoutRecipes, (file) => file]) {
    const place = await site(change);
    assert.deepEqual(await readers(current(), place), { check: null, css: null, emitCss: null, fonts: null, fromDesign: null });
  }
});

test('a file of newer recipes is refused by check, css, fonts and fromDesign, writing nothing, and resolve writes this package\'s', async () => {
  const place = await site(withRecipes(RAISED));
  const before = await readFile(place.path, 'utf8');
  const said = await readers(current(), place);
  for (const [reader, words] of Object.entries(said)) {
    assert.ok(words, `${reader} refuses it`);
    assert.ok(words.includes(place.path) || words.includes('design/site.design.json'), `${reader} names the file: ${words}`);
    assert.match(words, new RegExp(`recipes version ${RAISED}, which is newer.*recipes version ${RECIPES_VERSION}`), reader);
    assert.match(words, new RegExp(`Upgrade @kntnt/konzilo-design to a version that resolves by recipes version ${RAISED}`), reader);
    assert.match(words, /npx konzilo-design resolve .*design\/site\.design\.json/, reader);
    assert.doesNotMatch(words, /\(and (wrote|made)/, `${reader} writes nothing`);
  }
  assert.equal(await readFile(place.path, 'utf8'), before, 'the design file is as it was');
  assert.equal((await command(current().cli, 'resolve', place.path)).status, 0);
  assert.equal(JSON.parse(await readFile(place.path, 'utf8')).resolved['recipes-version'], RECIPES_VERSION);
  assert.deepEqual(await readers(current(), place), { check: null, css: null, emitCss: null, fonts: null, fromDesign: null });
});

test('with the recipes version raised, check, css, fonts and fromDesign refuse a file of the older, writing nothing, until it is resolved again', async () => {
  for (const change of [(file) => file, withoutRecipes]) {
    const place = await site(change);
    const before = await readFile(place.path, 'utf8');
    const said = await readers(raised, place);
    for (const [reader, words] of Object.entries(said)) {
      assert.ok(words, `${reader} refuses it`);
      assert.ok(words.includes(place.path) || words.includes('design/site.design.json'), `${reader} names the file: ${words}`);
      assert.match(words, new RegExp(`resolved by recipes version ${RECIPES_VERSION}, and this version of @kntnt/konzilo-design resolves by recipes version ${RAISED}`), reader);
      assert.match(words, /Run "npx konzilo-design resolve .*design\/site\.design\.json", or open it in the design tool/, reader);
      assert.doesNotMatch(words, /\(and (wrote|made)/, `${reader} writes nothing`);
    }
    assert.equal(await readFile(place.path, 'utf8'), before, 'the design file is as it was');
    assert.equal((await command(raised.cli, 'resolve', place.path)).status, 0);
    const written = JSON.parse(await readFile(place.path, 'utf8'));
    assert.equal(written.resolved['recipes-version'], RAISED);
    assert.equal(written.resolved['inputs-fingerprint'], JSON.parse(before).resolved['inputs-fingerprint']);
    assert.deepEqual(await readers(raised, place), { check: null, css: null, emitCss: null, fonts: null, fromDesign: null });
    // The package that made it then meets a newer file, and says so.
    assert.match((await readers(current(), place)).check, /which is newer/);
  }
});

test('the tool opens a file of other recipes as the package\'s recipes give it, and says which, writing nothing', async () => {
  for (const [load, version, expected] of [[loadDesign, RAISED, { file: RAISED, package: RECIPES_VERSION }], [raised.server.loadDesign, RECIPES_VERSION, { file: RECIPES_VERSION, package: RAISED }]]) {
    const { path } = await site(withRecipes(version));
    const before = await readFile(path, 'utf8');
    const model = await load(path);
    assert.deepEqual(model.recipes, expected);
    assert.equal(await readFile(path, 'utf8'), before, 'opening writes nothing');
  }
  const { path } = await site();
  assert.equal((await loadDesign(path)).recipes, undefined, 'a file of the package\'s recipes has no notice');
  assert.equal((await raised.server.loadDesign(path)).recipes.file, 1, 'a file without a version counts as the first');
  assert.match(recipesWords({ file: 1, package: 2 }), /recipes version 1, older than this tool's recipes version 2\..*shown as recipes version 2 gives it.*next save writes/);
  assert.match(recipesWords({ file: 3, package: 2 }), /recipes version 3, newer than this tool's recipes version 2/);
});

test('the refusal and the note name both versions, and the note says the file is left as it was', async () => {
  const file = { resolved: { 'recipes-version': RAISED } };
  assert.throws(() => checkRecipes(file, 'site.design.json'), new RegExp(`site\\.design\\.json was resolved by recipes version ${RAISED}`));
  const first = { resolved: {} };
  assert.equal(checkRecipes(first), first, 'a file without a version passes, as the first recipes');
  assert.equal(recipesNote({ resolved: { 'recipes-version': RECIPES_VERSION } }), null);
  assert.equal(recipesNote({ inputs: {} }), null, 'a file never resolved has no recipes to differ');
  assert.match(recipesNote(file, 'x.design.json'), new RegExp(`^x\\.design\\.json was resolved by recipes version ${RAISED}, newer than this version's ${RECIPES_VERSION}, so what was drawn comes from recipes version ${RECIPES_VERSION}; the design file is left as it was\\.$`));
});

test('design-md and presentation draw a file of other recipes, say so in one line, and leave the file as it was', { timeout: 240000 }, async () => {
  const newer = await site(withRecipes(RAISED));
  const before = await readFile(newer.path, 'utf8');
  const md = await command(current().cli, 'design-md', newer.path, '-o', join(newer.root, 'DESIGN.md'));
  assert.equal(md.status, 0, md.stderr);
  assert.equal(md.stderr.trim().split('\n').length, 1);
  assert.match(md.stderr, new RegExp(`recipes version ${RAISED}, newer than this version's ${RECIPES_VERSION}, so what was drawn comes from recipes version ${RECIPES_VERSION}`));
  assert.equal(await readFile(newer.path, 'utf8'), before);

  const older = await site();
  const was = await readFile(older.path, 'utf8');
  for (const args of [['design-md', older.path, '-o', join(older.root, 'DESIGN.md')], ['presentation', older.path, '-o', join(older.root, 'presentation.zip')]]) {
    const done = await command(raised.cli, ...args);
    assert.equal(done.status, 0, done.stderr);
    assert.equal(done.stderr.trim().split('\n').length, 1, `${args[0]} says one line: ${done.stderr}`);
    assert.match(done.stderr, new RegExp(`recipes version ${RECIPES_VERSION}, older than this version's ${RAISED}, so what was drawn comes from recipes version ${RAISED}`), args[0]);
    assert.equal(await readFile(older.path, 'utf8'), was, `${args[0]} leaves the design file as it was`);
  }

  const same = await site();
  const quiet = await command(current().cli, 'design-md', same.path, '-o', join(same.root, 'DESIGN.md'));
  assert.equal(quiet.stderr, '', 'a file of the package\'s recipes gets no line');
});

test('the tool shows a file of other recipes with a notice until a change is saved, which writes this package\'s and keeps the old file', { timeout: 180000 }, async () => {
  const { chromium } = await import('playwright-core');
  const { startTool } = await import('../tool/server.js');
  const { path } = await site(withRecipes(RAISED));
  const before = await readFile(path, 'utf8');
  const tool = await startTool({ designFile: path, port: 0, open: false });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(tool.url);
    await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
    const notice = page.locator('#notice');
    await notice.waitFor({ state: 'visible' });
    assert.match(await notice.textContent(), new RegExp(`recipes version ${RAISED}, newer than this tool's recipes version ${RECIPES_VERSION}\\..*next save writes`));
    assert.equal(await notice.getAttribute('data-kind'), 'recipes');
    // The controls and the preview show the package's values: the design resolved afresh.
    assert.equal(await page.evaluate(() => document.getElementById('kn-live-core').textContent.includes('--kn-background')), true);
    await page.waitForTimeout(600);
    assert.equal(await readFile(path, 'utf8'), before, 'opening writes nothing');
    assert.equal(await there(path.replace(/\.json$/, '.bak.json')), false, 'nor a backup');
    // Another notice may take its place, but once that one is closed it is back, since nothing has been saved.
    await page.locator('[data-logo="logo"]').setInputFiles({ name: 'logo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) });
    await page.waitForFunction(() => document.getElementById('notice').textContent.includes('Choose an SVG or PNG logo'));
    await notice.locator('button[aria-label="Close this message"]').click();
    await notice.waitFor({ state: 'visible' });
    assert.equal(await notice.getAttribute('data-kind'), 'recipes');
    assert.match(await notice.textContent(), /next save writes/);
    // Closed by its own cross, it stays closed.
    await notice.locator('button[aria-label="Close this message"]').click();
    await notice.waitFor({ state: 'hidden' });
    await page.locator('[data-logo="logo"]').setInputFiles({ name: 'logo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) });
    await page.waitForFunction(() => document.getElementById('notice').textContent.includes('Choose an SVG or PNG logo'));
    await notice.locator('button[aria-label="Close this message"]').click();
    await notice.waitFor({ state: 'hidden' });
    assert.equal(await readFile(path, 'utf8'), before, 'still nothing written');

    await page.locator('.chapter[data-chapter="frame"]').click();
    await page.locator('[data-flag="inputs.header.cta"]').click();
    await page.waitForFunction(() => document.getElementById('status').dataset.state === 'saved' && document.getElementById('status-text').textContent === 'Saved');
    await notice.waitFor({ state: 'hidden' });
    const saved = JSON.parse(await readFile(path, 'utf8'));
    assert.equal(saved.resolved['recipes-version'], RECIPES_VERSION, 'the save writes this package\'s recipes version');
    assert.equal(await readFile(path.replace(/\.json$/, '.bak.json'), 'utf8'), before, 'the backup holds the old file');
    await page.reload();
    await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
    await page.waitForTimeout(300);
    assert.equal(await notice.isVisible(), false, 'a file of this package\'s recipes has no notice');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await tool.close();
  }
});
