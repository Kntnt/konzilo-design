// The colours of a design's logos (issue #9; docs/spec/directives.md, `hero` and `type="logos"`): the design's
// `logos.colors`, written by the core as --kn-logos-colors, which logos.css reads by a style query, since a site writes
// its logos' HTML itself. In one colour, the default, a hero's logo and each logo of a list of logos is a one-colour
// picture (one-color.css) in the text's colour of the Surface it stands on; in their own colours, each is drawn as its
// file, as before. Drawn by the real stylesheet, with no script, in every engine Playwright has here.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright-core';
import { coreCss } from '../src/css/index.js';
import { componentsCss } from '../src/css/components.js';
import { derive, defaultInputs, validateInputs } from '../src/generator/index.js';
import { LOGO_COLORS, withDefaults } from '../src/generator/defaults.js';
import { designMd } from '../src/design-md/index.js';
import { oneColor } from '../src/components/one-color.js';
import schema from '../schema/design-file.schema.json' with { type: 'json' };
import { decodePng } from './helpers/ink.js';
import { encodePng } from './helpers/png.js';
import { steady } from './helpers/settle.js';

const inputs = (logos) => ({ 'brand-colors': { primary: '#168b83' }, ...(logos ? { logos } : {}) });

test('a design draws its logos in one colour unless told otherwise, and the core CSS carries the choice', () => {
  assert.deepEqual(defaultInputs().logos, { colors: 'one' });
  // The words the tool's and the gallery's controls take name every value the schema allows, and no other.
  assert.deepEqual(LOGO_COLORS.map(([value]) => value), ['one', 'own']);
  assert.deepEqual(LOGO_COLORS.map(([value]) => value), schema.$defs['logos-settings'].properties.colors.enum);
  for (const where of ['inputs', 'resolved']) assert.deepEqual(schema.$defs[where].properties.logos, { $ref: '#/$defs/logos-settings' }, where);
  assert.deepEqual(derive(inputs()).logos, { colors: 'one' }, 'in one colour unless told otherwise');
  for (const colors of ['one', 'own']) {
    const resolved = derive(inputs({ colors }));
    assert.deepEqual(resolved.logos, { colors });
    assert.match(coreCss(resolved), new RegExp(`^  --kn-logos-colors: ${colors};$`, 'm'));
  }
  assert.throws(() => validateInputs(inputs({ colors: 'two' })), /unsupported value/);
  assert.throws(() => validateInputs(inputs({ colour: 'one' })), /unknown property colour/);
  // A file resolved before the choice existed has no logos, and its logos are drawn in one colour.
  const { logos, ...earlier } = derive(inputs({ colors: 'own' }));
  assert.match(coreCss(earlier), /^  --kn-logos-colors: one;$/m);
});

test('the export for AI says the colours this design draws its logos in, in the Logos recipe', () => {
  const recipe = (colors) => {
    const text = designMd({ inputs: withDefaults(inputs(colors && { colors })), project: { name: 'Name' }, resolved: derive(inputs(colors && { colors })) }, 'name.design.json');
    return text.match(/^- \*\*Logos:\*\*[^\n]*(?:\n {2}[^\n]*)*/m)[0];
  };
  const one = recipe();
  assert.match(one, /\*\*Colours:\*\* a hero's logo and each logo of a list in one colour, `text` of the Surface it stands on, by its own shape/);
  assert.match(one, /A picture with no transparency, such as a photo, is drawn as it is/);
  assert.equal(recipe('one'), one, 'the default is one colour');
  assert.match(recipe('own'), /\*\*Colours:\*\* a hero's logo and each logo of a list in their own colours, as their files have them/);
  assert.doesNotMatch(recipe('own'), /by its own shape/);
  // A page may choose the other for its hero's logo or a list of logos (issue #52).
  assert.match(one, /A page may draw its hero's logo, or a list's logos, in their own colours instead: `logoColors="own"` on the hero, `colors="own"` on the list\./);
  assert.match(recipe('own'), /A page may draw its hero's logo, or a list's logos, in one colour instead, `text` of the Surface it stands on, a photo as it is: `logoColors="one"` on the hero, `colors="one"` on the list\./);
});

// The pictures: a black one-colour SVG, the same shape as a PNG with transparency, a wide wordmark, and a green PNG with
// none, a photo's case. The middle of each is its shape.
const SIZE = 400;
const disc = (x, y) => (x - SIZE / 2) ** 2 + (y - SIZE / 2) ** 2 < (0.45 * SIZE) ** 2;
const FILES = {
  'black.svg': ['image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.8"/></svg>'],
  'clear.png': ['image/png', encodePng(SIZE, SIZE, (x, y) => (disc(x, y) ? [0, 0, 0, 255] : [0, 0, 0, 0]))],
  'wide.svg': ['image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 24"><rect x="4" y="4" width="88" height="16" rx="4"/></svg>'],
  // A wordmark ten times as wide as high, wider than a hero's logo may be, so drawn narrower and lower than its file.
  'banner.png': ['image/png', encodePng(1000, 100, (x, y) => (x >= 20 && x < 980 && y >= 20 && y < 80 ? [0, 0, 0, 255] : [0, 0, 0, 0]))],
  'photo.png': ['image/png', encodePng(SIZE, SIZE, () => [0, 160, 0, 255])],
};
const BLACK = [0, 0, 0];
const GREEN = [0, 160, 0];
const BROWSERS = Object.entries({ chromium, firefox, webkit }).filter(([, type]) => existsSync(type.executablePath()));
const SURFACES = ['page', 'inverse'];
const near = (a, b) => a.every((value, i) => Math.abs(value - b[i]) <= 8);

let components;
const browsers = [];
before(async () => {
  components = await componentsCss();
  for (const [name, type] of BROWSERS) browsers.push([name, await type.launch()]);
}, { timeout: 120000 });
after(() => Promise.all(browsers.map(([, browser]) => browser.close())));

// A logo as the renderer writes it: its <img> in `.kn-logo`, a one-colour picture of it (src/directives/render/render.js).
const logo = (file, alt, img = '', colors = undefined) => {
  const attributes = Object.entries(oneColor(`/${file}`, { class: 'kn-logo', ...(colors ? { 'data-kn-colors': colors } : {}) })).map(([name, value]) => `${name}="${value.replace(/"/g, '&quot;')}"`).join(' ');
  return `<span ${attributes}><img${img} src="/${file}" alt="${alt}"></span>`;
};
// On each Surface, a list of logos, one of them a link, and a hero for each picture; and a hero with a picture behind its
// text, under each overlay. Beside each, a swatch of the text's colour, which a logo's shape is to take.
const swatch = '<i class="swatch" style="display: block; inline-size: 2rem; block-size: 2rem; background: var(--kn-text)"></i>';
// A list or a hero given colours of its own (issue #52) has `data-kn-colors` as the renderer writes it, and an id of its own.
const list = (surface, colors = undefined) => `<section class="kn-band kn-section" data-kn-surface="${surface}" id="list-${surface}${colors ? `-${colors}` : ''}"><div class="kn-band-content">${swatch}
  <div class="kn-logos"${colors ? ` data-kn-colors="${colors}"` : ''}><p class="kn-logos-label" data-kn-type="label">Trusted by</p><ul class="kn-logos-list" role="list">
    <li>${logo('black.svg', 'Black')}</li><li><a href="#clear">${logo('clear.png', 'Clear')}</a></li><li>${logo('wide.svg', 'Wide')}</li><li>${logo('banner.png', 'Banner')}</li><li>${logo('photo.png', 'Photo')}</li>
  </ul></div></div></section>`;
const hero = (surface, file, id, behind = '', colors = undefined) => `<section class="kn-band kn-hero" data-kn-surface="${surface}" data-kn-height="third" data-kn-place="bottom" id="${id}"><div class="kn-band-content kn-hero-content"><div class="kn-hero-text">
  ${logo(file, file, ' class="kn-hero-logo" loading="eager"', colors)}<hgroup class="kn-heading-group"><h1 class="kn-heading-group-heading" data-kn-type="heading-1">A title</h1></hgroup>${swatch}
  </div></div>${behind}</section>`;
const LOGOS = ['black.svg', 'clear.png', 'wide.svg', 'banner.png', 'photo.png'];
const BODY = [
  ...SURFACES.flatMap((surface) => [list(surface), ...LOGOS.map((file, n) => hero(surface, file, `hero-${surface}-${n + 1}`))]),
  ...['dark', 'light'].flatMap((overlay) => LOGOS.map((file, n) => hero(`picture-${overlay}`, file, `hero-picture-${overlay}-${n + 1}`, '<img class="kn-band-picture" src="/photo.png" alt="A field" loading="eager">'))),
].join('');

async function open(browser, mode, { colors, body = BODY, width = 1280 } = {}) {
  const tab = await browser.newPage({ viewport: { width, height: 900 } });
  await tab.route('https://fixture.test/**', (route) => {
    const file = FILES[new URL(route.request().url()).pathname.slice(1)];
    return file ? route.fulfill({ body: file[1], contentType: file[0] }) : route.fulfill({ body: '<!doctype html><title>Fixture</title>', contentType: 'text/html' });
  });
  await tab.goto('https://fixture.test/');
  const styles = `${coreCss(derive(inputs(colors && { colors })))}${components}`;
  await tab.setContent(`<!doctype html><html lang="en" data-kn-mode="${mode}"><head><base href="https://fixture.test/"><style>${styles}</style></head><body data-kn-surface="page"><div class="kn-page"><main>${body}</main></div></body></html>`, { waitUntil: 'load' });
  // Every face and picture in place, and every mask's picture decoded, which the page asks for apart from its own load;
  // what is then drawn is screenshot once it holds still (drawn, below).
  await tab.evaluate(() => Promise.all([
    ...[...document.images].map((image) => image.decode()),
    ...[...document.querySelectorAll('.kn-one-color')].map((logo) => {
      const picture = new Image();
      picture.src = /url\(\s*(["']?)(.*?)\1\s*\)/.exec(getComputedStyle(logo).getPropertyValue('--kn-one-color-shape'))[2];
      return picture.decode();
    }),
    document.fonts.ready,
  ]));
  return tab;
}

// The colour a screenshot shows in the middle of an element.
async function drawn(locator) {
  const shot = decodePng(await steady(locator));
  const at = (Math.floor(shot.height / 2) * shot.width + Math.floor(shot.width / 2)) * shot.channels;
  return [...shot.pixels.subarray(at, at + 3)];
}
const BANDS = [...SURFACES.map((surface) => `#list-${surface}`), ...[...SURFACES, 'picture-dark', 'picture-light'].flatMap((surface) => LOGOS.map((_, n) => `#hero-${surface}-${n + 1}`))];

test('in one colour, the default, a list\'s logos and a hero\'s logo take the text\'s colour of their Surface by their shape, and a photo is drawn as it is', { timeout: 300000 }, async () => {
  for (const [name, browser] of browsers) for (const mode of ['light', 'dark']) {
    const tab = await open(browser, mode);
    for (const band of BANDS) {
      const where = `${name}, ${mode}, ${band}`;
      const read = await tab.$eval(band, (element) => [...element.querySelectorAll('.kn-logo')].map((one) => {
        const probe = one.appendChild(document.createElement('i'));
        probe.style.backgroundColor = 'var(--kn-text)';
        const role = getComputedStyle(probe).backgroundColor;
        probe.remove();
        const [outer, inner] = [one.getBoundingClientRect(), one.querySelector('img').getBoundingClientRect()];
        return { filled: getComputedStyle(one, '::before').backgroundColor === role, fits: ['left', 'top', 'width', 'height'].every((side) => Math.abs(outer[side] - inner[side]) < 0.5) };
      }));
      assert.ok(read.length > 0 && read.every(({ filled }) => filled), `${where}: the mask is filled with the text's colour`);
      assert.ok(read.every(({ fits }) => fits), `${where}: each logo's box is its picture's`);
      const text = await drawn(tab.locator(`${band} .swatch`));
      const logos = tab.locator(`${band} .kn-logo`);
      for (let n = 0; n < await logos.count(); n++) {
        const shown = await drawn(logos.nth(n));
        const file = band.startsWith('#list') ? LOGOS[n] : LOGOS[Number(band.slice(-1)) - 1];
        if (file === 'photo.png') assert.ok(near(shown, GREEN), `${where}: the photo is drawn as it is, ${shown}`);
        else assert.ok(near(shown, text), `${where}: ${file} is ${shown}, the text ${text}`);
      }
    }
    await tab.close();
  }
});

// The page as it was drawn before the logos were one-colour pictures: each <img> where the renderer wrote it.
const unwrapped = (html) => html.replace(/<span class="kn-logo[^"]*"(?: style="[^"]*")?>(<img[^>]*>)<\/span>/g, '$1');

test('in their own colours, every logo is drawn as its file, the page exactly as it was before', { timeout: 300000 }, async () => {
  assert.equal(unwrapped(BODY).includes('kn-logo"'), false);
  for (const [name, browser] of browsers) for (const mode of ['light', 'dark']) {
    const own = await open(browser, mode, { colors: 'own' });
    for (const [band, file] of [['#list-inverse', 0], ['#hero-inverse-2', 0], ['#hero-picture-dark-3', 0], ['#list-page', 4]]) {
      const shown = await drawn(own.locator(`${band} .kn-logo`).nth(file));
      assert.ok(near(shown, file === 4 ? GREEN : BLACK), `${name}, ${mode}, ${band}: ${shown}`);
    }
    const before = await open(browser, mode, { colors: 'own', body: unwrapped(BODY) });
    const [now, then] = await Promise.all([own, before].map((tab) => steady(tab, { fullPage: true })));
    assert.ok(now.equals(then), `${name}, ${mode}: the page is drawn byte for byte as before`);
    await Promise.all([own.close(), before.close()]);
  }
  // In the narrowest window too, where a wide logo is as wide as its row.
  for (const [name, browser] of browsers) {
    const [now, then] = await Promise.all([BODY, unwrapped(BODY)].map(async (body) => {
      const tab = await open(browser, 'light', { colors: 'own', body, width: 320 });
      const shot = await steady(tab, { fullPage: true });
      await tab.close();
      return shot;
    }));
    assert.ok(now.equals(then), `${name}, 320px: the page is drawn byte for byte as before`);
    const tab = await open(browser, 'light', { width: 320 });
    const misfits = await tab.$$eval('.kn-logo', (logos) => logos.filter((one) => {
      const [outer, inner] = [one.getBoundingClientRect(), one.querySelector('img').getBoundingClientRect()];
      return !['left', 'top', 'width', 'height'].every((side) => Math.abs(outer[side] - inner[side]) < 0.5);
    }).map((one) => one.querySelector('img').alt));
    assert.deepEqual(misfits, [], `${name}, 320px: each logo's box is its picture's`);
    await tab.close();
  }
});

test('a logo keeps its alternative text and its link, stays visible in forced colours and prints in the text\'s colour', { timeout: 240000 }, async () => {
  for (const [name, browser] of browsers) {
    const tab = await open(browser, 'light', { body: list('page') + list('inverse') });
    assert.deepEqual(await tab.locator('#list-page').getByRole('img').evaluateAll((images) => images.map((image) => image.alt)), ['Black', 'Clear', 'Wide', 'Banner', 'Photo'], `${name}: each named by its alternative text`);
    assert.equal(await tab.locator('#list-page').getByRole('link', { name: 'Clear' }).count(), 1, `${name}: a logo that is a link is named by its picture`);
    // On paper a dark band takes the page's light colours (issue #46), and the logo the text's colour there.
    await tab.emulateMedia({ media: 'print' });
    const text = await drawn(tab.locator('#list-inverse .swatch'));
    const printed = await tab.$eval('#list-inverse .kn-logo', (one) => { const style = getComputedStyle(one, '::before'); return style.printColorAdjust ?? style.webkitPrintColorAdjust; });
    assert.equal(printed, 'exact', `${name}: the fill prints`);
    assert.ok(near(await drawn(tab.locator('#list-inverse .kn-logo').first()), text), `${name}: in print`);
    await tab.emulateMedia({ media: 'screen', forcedColors: 'active' });
    if (await tab.evaluate(() => matchMedia('(forced-colors: active)').matches)) {
      for (const n of [0, 1]) {
        const ground = await drawn(tab.locator('#list-page .kn-logos-label'));
        const shape = await drawn(tab.locator('#list-page .kn-logo').nth(n));
        assert.ok(!near(shape, ground), `${name}: in forced colours logo ${n + 1} shows, ${shape} on ${ground}`);
      }
    }
    await tab.close();
  }
});

// Colours of a logo's own where it stands (issue #52; directives.md, `hero` and `type="logos"`): a hero's `logoColors`
// and a list's `colors`, written as `data-kn-colors`, decide over the design's `logos.colors`, and another list on the
// same page keeps the design's. A photo is drawn as it is either way, and the fill prints as it does.
const BEHIND = '<img class="kn-band-picture" src="/photo.png" alt="A field" loading="eager">';
const chosen = (colors) => [
  list('inverse'), list('inverse', colors), list('page', colors),
  ...LOGOS.map((file, n) => hero('inverse', file, `chosen-inverse-${n + 1}`, '', colors)),
  ...LOGOS.map((file, n) => hero('picture-dark', file, `chosen-behind-${n + 1}`, BEHIND, colors)),
].join('');

test('a hero\'s logo and a list of logos drawn in colours of their own, over the design\'s, while another list keeps the design\'s', { timeout: 300000 }, async () => {
  for (const [design, colors] of [['one', 'own'], ['own', 'one']]) for (const [name, browser] of browsers) for (const mode of ['light', 'dark']) {
    const tab = await open(browser, mode, { colors: design, body: chosen(colors) });
    const bands = [['#list-inverse', design], [`#list-inverse-${colors}`, colors], [`#list-page-${colors}`, colors], ...LOGOS.flatMap((_, n) => [[`#chosen-inverse-${n + 1}`, colors], [`#chosen-behind-${n + 1}`, colors]])];
    for (const [band, drawnIn] of bands) {
      const where = `design ${design}, ${name}, ${mode}, ${band}`;
      const text = await drawn(tab.locator(`${band} .swatch`));
      const logos = tab.locator(`${band} .kn-logo`);
      for (let n = 0; n < await logos.count(); n++) {
        const shown = await drawn(logos.nth(n));
        const file = band.startsWith('#list') ? LOGOS[n] : LOGOS[Number(band.slice(-1)) - 1];
        const expected = file === 'photo.png' ? GREEN : drawnIn === 'one' ? text : BLACK;
        assert.ok(near(shown, expected), `${where}: ${file} is ${shown}, drawn ${drawnIn === 'one' ? `in the text's colour ${text}` : 'as its file'}`);
      }
    }
    if (colors === 'one' && mode === 'light') {
      await tab.emulateMedia({ media: 'print' });
      const text = await drawn(tab.locator('#list-inverse-one .swatch'));
      const printed = await tab.$eval('#list-inverse-one .kn-logo', (one) => { const style = getComputedStyle(one, '::before'); return style.printColorAdjust ?? style.webkitPrintColorAdjust; });
      assert.equal(printed, 'exact', `design own, ${name}: the fill of a list in one colour prints`);
      assert.ok(near(await drawn(tab.locator('#list-inverse-one .kn-logo').first()), text), `design own, ${name}: in print`);
    }
    await tab.close();
  }
});
