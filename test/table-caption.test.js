// Where a table's caption stands (issue #60): the design's `table.caption-place`, above the table as before or under it,
// written by the core CSS as --kn-table-caption-place, since a site writes its tables' HTML itself. In Node the design
// file and the CSS; in every engine Playwright has here, a table the Konzilo core writes in its box and bare in body
// text, and the Table component, each with its caption where the design says.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright-core';
import { derive, defaultInputs, resolve, validateInputs } from '../src/generator/index.js';
import { coreCss } from '../src/css/index.js';
import { componentsCss } from '../src/css/components.js';
import { designMd } from '../src/design-md/index.js';
import { withDefaults } from '../src/generator/defaults.js';
import { render } from './helpers/render.js';

const inputs = (more = {}) => ({ 'brand-colors': { primary: '#168b83' }, ...more });

test('a design may put a table\'s caption under the table, and one without the key resolves and writes its CSS as before', async () => {
  // No key, no setting: nothing in the resolved values, nor in the core CSS, so a design file resolved before stays fresh.
  assert.equal(defaultInputs().table, undefined);
  assert.equal(Object.hasOwn(derive(inputs()), 'table'), false);
  assert.doesNotMatch(coreCss(derive(inputs())), /--kn-table-caption-place/);
  for (const place of ['above', 'below']) {
    const resolved = derive(inputs({ table: { 'caption-place': place } }));
    assert.deepEqual(resolved.table, { 'caption-place': place });
    assert.match(coreCss(resolved), new RegExp(`^  --kn-table-caption-place: ${place};$`, 'm'));
  }
  // An empty group says nothing either.
  assert.equal(Object.hasOwn(derive(inputs({ table: {} })), 'table'), false);
  assert.throws(() => validateInputs(inputs({ table: { 'caption-place': 'bottom' } })), /unsupported value/);
  assert.throws(() => validateInputs(inputs({ table: { caption: 'below' } })), /unknown property caption/);
  // A resolved file carries it, and its schema takes it.
  const file = await resolve(inputs({ table: { 'caption-place': 'below' } }));
  assert.deepEqual(file.table, { 'caption-place': 'below' });
  // DESIGN.md says where a table's caption stands.
  const md = (more) => designMd({ inputs: withDefaults(inputs(more)), project: { name: 'Name' }, resolved: derive(inputs(more)) }, 'name.design.json');
  assert.match(md({ table: { 'caption-place': 'below' } }), /\*\*Table:\*\*[^\n]*The caption stands under the table, small, `text-muted`, start-aligned, 0\.75em under it\./);
  assert.match(md({}), /\*\*Table:\*\*[^\n]*The caption stands above, small, `text-muted`, start-aligned, 0\.75em above the table\./);
});

const BROWSERS = Object.entries({ chromium, firefox, webkit }).filter(([, type]) => existsSync(type.executablePath()));
const browsers = [];
let components, table;
before(async () => {
  components = `${await componentsCss()}${readFileSync(new URL('../src/konzilo/konzilo.css', import.meta.url), 'utf8')}`;
  table = await render('Table', { caption: 'Source: the garden survey', columns: [{ label: 'Plan' }, { label: 'Price', numeric: true }], rows: [['Small', '10'], ['Large', '30']] });
  for (const [name, type] of BROWSERS) browsers.push([name, await type.launch()]);
}, { timeout: 120000 });
after(() => Promise.all(browsers.map(([, browser]) => browser.close())));

// A table with its caption as the Konzilo core writes one, in its box and bare, and the Table component, in body text.
const CORE = '<table><caption>Source: the garden survey</caption><thead><tr><th>Plan</th><th>Price</th></tr></thead><tbody><tr><td>Small</td><td data-align="end">10</td></tr><tr><td>Large</td><td data-align="end">30</td></tr></tbody></table>';
const page = () => `<div class="kn-body-text" style="inline-size: min(100%, 40rem)"><p>Before.</p>
  <div class="konzilo-table" id="core">${CORE}</div><p>Between.</p>
  <div id="bare-holder">${CORE.replace('<table', '<table id="bare"')}</div><p>Between.</p>
  <div id="component">${table}</div><p>After.</p></div>`;

async function open(browser, place, { dir = 'ltr' } = {}) {
  const resolved = derive(inputs(place ? { table: { 'caption-place': place } } : {}));
  const context = await browser.newContext({ viewport: { width: 1024, height: 900 }, javaScriptEnabled: false });
  const tab = await context.newPage();
  await tab.setContent(`<!doctype html><html lang="en" dir="${dir}"><head><style>${coreCss(resolved)}${components}</style></head><body data-kn-surface="page">${page()}</body></html>`);
  tab.on('close', () => context.close().catch(() => {}));
  return tab;
}

// Each table's caption: the box of its words, the rows' box, and the caption's look.
const measure = (tab) => tab.evaluate(() => Object.fromEntries([['core', '#core table'], ['bare', '#bare'], ['component', '#component table']].map(([id, selector]) => {
  const tableEl = document.querySelector(selector);
  const caption = tableEl.querySelector('caption');
  const range = document.createRange();
  range.selectNodeContents(caption);
  const words = range.getBoundingClientRect();
  const rows = [...tableEl.querySelectorAll('tr')].map((row) => row.getBoundingClientRect());
  const style = getComputedStyle(caption);
  return [id, {
    words: { top: words.top, bottom: words.bottom, left: words.left, right: words.right },
    rows: { top: Math.min(...rows.map((row) => row.top)), bottom: Math.max(...rows.map((row) => row.bottom)), left: Math.min(...rows.map((row) => row.left)), right: Math.max(...rows.map((row) => row.right)) },
    side: style.captionSide, color: style.color, size: Number.parseFloat(style.fontSize), align: style.textAlign,
  }];
})));
const near = (one, other, words, by = 1.5) => assert.ok(Math.abs(one - other) <= by, `${words}: ${one} and ${other}`);

test('a table\'s caption stands above its table unless the design puts it under, in the core\'s box, bare and in the Table component', { timeout: 180000 }, async () => {
  for (const [name, browser] of browsers) {
    const plain = await open(browser), before = await measure(plain);
    await plain.close();
    for (const place of [undefined, 'above', 'below']) for (const dir of ['ltr', 'rtl']) {
      const tab = await open(browser, place, { dir }), found = await measure(tab);
      for (const [id, one] of Object.entries(found)) {
        const label = `${name}: ${place ?? 'no key'} ${dir}, ${id}`;
        // The caption's words above the rows, or under them, as far from them either way.
        if (place === 'below') {
          assert.ok(one.words.top >= one.rows.bottom, `${label}: the caption under the rows`);
          near(one.words.top - one.rows.bottom, before[id].rows.top - before[id].words.bottom, `${label}: as far under the rows as above them`);
        } else {
          assert.ok(one.words.bottom <= one.rows.top, `${label}: the caption above the rows`);
          near(one.rows.top - one.words.bottom, before[id].rows.top - before[id].words.bottom, `${label}: as far above the rows as before`);
        }
        // At the table's start edge, in the same look wherever it stands.
        if (dir === 'rtl') near(one.words.right, one.rows.right, `${label}: at the start edge`);
        else near(one.words.left, one.rows.left, `${label}: at the start edge`);
        assert.deepEqual([one.color, one.size], [before[id].color, before[id].size], `${label}: the caption's look`);
      }
      await tab.close();
    }
  }
});
