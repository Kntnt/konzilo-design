// The directives and the post lists' presentations among the Presentation's component pages (issue #14): which stand on
// which page, that every directive, each of the list's types and each presentation is shown, and that each is drawn by
// the component a Konzilo site registers for it, from sample input of the shape a site hands it. What a page shows is
// looked at in presentation.test.js and catalogue.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DESIGN_DIRECTIVES, DESIGN_PRESENTATIONS } from '../src/konzilo/directives.js';
import components from '../src/directives/components.json' with { type: 'json' };
import { componentPages, ids } from '../presentation/src/catalog.js';
import { CATALOGUE } from '../presentation/src/catalogue.js';
import { DIRECTIVE_SPECIMENS, PAGE, attributesOf, postList } from '../presentation/src/directive-samples.js';
import { pictures } from '../presentation/src/samples.js';
import { derive, defaultInputs } from '../src/generator/index.js';

const resolved = derive(defaultInputs());
const images = pictures(resolved.ramps);
// Every directive in the samples, with its attributes, as `data-directive` and `data-*` write them.
const written = Object.fromEntries(Object.entries(DIRECTIVE_SPECIMENS).map(([id, variants]) => [id, variants(images, resolved).flatMap(({ body }) => [...body.matchAll(/<div data-directive="([a-z-]+)"([^>]*)>/g)].map(([, name, rest]) => ({ name, attributes: Object.fromEntries([...rest.matchAll(/data-([a-z-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])) })))]));
const all = Object.values(written).flat();

test('every directive stands on a component page at least once, the list in each of its types and each post list\'s presentation once', () => {
  assert.deepEqual([...new Set(all.map(({ name }) => name))].filter((name) => name !== 'post-list').sort(), Object.keys(DESIGN_DIRECTIVES).sort());
  const types = all.filter(({ name }) => name === 'list').map(({ attributes }) => attributes.type).filter(Boolean);
  for (const type of components.list.attributes.type.values) assert.ok(types.includes(type), `a list of the type ${type}`);
  assert.deepEqual(written['directive-lists'].filter(({ name }) => name === 'list').map(({ attributes }) => attributes.type ?? `markers ${attributes.markers}`), ['markers 1./a)', 'description', 'values', 'logos', 'actions', 'figures']);
  assert.deepEqual(written['post-lists'].filter(({ name }) => name === 'post-list').map(({ attributes }) => attributes.presentation), Object.keys(DESIGN_PRESENTATIONS));
  assert.ok(all.some(({ name }) => name === 'choice'), 'a choice');
});

test('each stands with the components of its theme, on a page there was, and the design tool\'s preview shows it on the same page', () => {
  const placed = Object.fromEntries(componentPages.map(([page, , defaults, variants]) => [page, [...defaults, ...variants].filter((id) => Object.hasOwn(DIRECTIVE_SPECIMENS, id))]));
  assert.deepEqual(placed, {
    header: [], footer: [], page: [], breadcrumbs: [],
    opening: ['directive-hero'],
    sections: ['directive-section'],
    text: ['directive-text-roles', 'directive-toc', 'directive-accordion', 'directive-aside', 'directive-lists', 'directive-tabs', 'directive-choice'],
    buttons: [],
    cards: ['directive-cards'],
    media: [],
    finding: ['post-lists'],
    forms: [],
  });
  // Each among the variants a page shows at once, none behind a disclosure.
  for (const [, , , variants] of componentPages) assert.deepEqual(variants.filter((id) => Object.hasOwn(DIRECTIVE_SPECIMENS, id)), []);
  for (const [page, specimens] of Object.entries(placed)) {
    if (specimens.length === 0) continue;
    assert.deepEqual(CATALOGUE[page].flatMap((section) => section.specimens.map(([id]) => id)).filter((id) => Object.hasOwn(DIRECTIVE_SPECIMENS, id)), specimens, page);
  }
  assert.deepEqual(Object.keys(DIRECTIVE_SPECIMENS).filter((id) => !ids.includes(id)), []);
  // The opening draws the post's title as its heading, and the trail draws the page's levels.
  assert.equal(typeof PAGE.title, 'string');
  assert.ok(PAGE.breadcrumbs.length > 1);
});

test('each is drawn by the component a site registers for it, and a post list by its presentation\'s', async () => {
  const block = await readFile('presentation/src/specimens/Block.astro', 'utf8');
  const imported = Object.fromEntries([...block.matchAll(/^import (\w+) from '\.\.\/\.\.\/\.\.\/src\/(directives\/astro|presentations)\/(\w+)\.astro';$/gm)].map(([, local, folder, file]) => [local, `${folder === 'directives/astro' ? 'directives' : 'presentations'}/${file}.astro`]));
  const mapped = (name) => Object.fromEntries([...block.match(new RegExp(`const ${name} = \\{([^}]*)\\}`))[1].matchAll(/(\w+): (\w+)/g)].map(([, key, local]) => [key, `@kntnt/konzilo-design/${imported[local]}`]));
  assert.deepEqual(mapped('DIRECTIVES'), { ...DESIGN_DIRECTIVES });
  assert.deepEqual(mapped('PRESENTATIONS'), { ...DESIGN_PRESENTATIONS });
});

test('a directive is handed its attributes as the core hands them, typed with their defaults, and a post list what the core hands a presentation', () => {
  assert.deepEqual(attributesOf('accordion', { dataDirective: 'accordion', dataFirst: 'open' }), { first: 'open', expand: 'many' });
  assert.deepEqual(attributesOf('section', { dataDirective: 'section', dataBody: 'columns', dataKonziloBlock: '0' }), { surface: 'page', align: 'start', body: 'columns' });
  assert.deepEqual(attributesOf('post-list', { dataDirective: 'post-list', dataType: 'article', dataNumber: '3', dataPresentation: 'rows', dataPictures: 'true' }), { type: 'article', number: '3', presentation: 'rows', pictures: 'true' });
  const list = postList({ type: 'article', number: '2', presentation: 'filtered', filters: 'category topics search' }, images);
  assert.equal(list.posts.length, 2);
  assert.deepEqual(list.options, { filters: 'category topics search' });
  assert.equal(list.list.number, 2);
  for (const { entry, url } of list.posts) {
    assert.match(url, /^#/);
    assert.ok(entry.data.title && entry.data.excerpt && entry.data.image.src && entry.data.date instanceof Date);
  }
});
