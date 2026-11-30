// The one-colour picture (src/components/one-color.js and one-color.css): a picture drawn in one colour by its own
// shape, as a CSS mask filled with the colour of the text round it, which a card's symbol uses (docs/spec/directives.md,
// `symbol="item"` and `symbol="heading"`), read in every engine Playwright has here on a card's symbol.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright-core';
import { derive, defaultInputs } from '../src/generator/index.js';
import { coreCss } from '../src/css/index.js';
import { componentsCss } from '../src/css/components.js';
import { decodePng } from './helpers/ink.js';
import { encodePng } from './helpers/png.js';
import { narrowestVersion, oneColor } from '../src/components/one-color.js';
import * as directives from '../src/directives/index.js';

test('oneColor names the picture as the mask\'s source, beside the classes and the style it is given', () => {
  assert.deepEqual(oneColor('/media/mark.svg'), { class: 'kn-one-color', style: '--kn-one-color-shape: url("/media/mark.svg")' });
  assert.deepEqual(oneColor('/_astro/mark.H4sh_400w.webp', { class: 'kn-card-symbol', style: 'inline-size: 4rem' }),
    { class: 'kn-card-symbol kn-one-color', style: 'inline-size: 4rem; --kn-one-color-shape: url("/_astro/mark.H4sh_400w.webp")' });
  // An address with a quotation mark, a backslash or a line break stays one string in CSS.
  assert.equal(oneColor('/media/a"b\\c\nd.svg').style, '--kn-one-color-shape: url("/media/a\\"b\\\\c\\a d.svg")');
  // An address relative to the page is left as it is, drawn as its file: a browser reads one in a custom property from
  // the folder of the stylesheet that uses it. The core writes every address from the site's root.
  assert.deepEqual(oneColor('media/mark.svg', { class: 'kn-card-symbol' }), { class: 'kn-card-symbol' });
  assert.deepEqual(oneColor('../media/mark.svg'), {});
  assert.equal(oneColor('https://cdn.example/mark.svg').class, 'kn-one-color');
  assert.equal(oneColor('data:image/svg+xml,%3Csvg%3E').class, 'kn-one-color');
  assert.equal(oneColor('//cdn.example/mark.svg').class, 'kn-one-color');
  // Without a picture there is nothing to draw, and the attributes stay as they were.
  assert.deepEqual(oneColor(undefined, { class: 'kn-card-symbol' }), { class: 'kn-card-symbol' });
  assert.deepEqual(oneColor('', { class: 'kn-card-symbol' }), { class: 'kn-card-symbol' });
  assert.equal(directives.oneColor, oneColor, 'the directives module exports it');
  assert.equal(directives.narrowestVersion, narrowestVersion, 'the directives module exports narrowestVersion too');
});

// Identifiers follow CSS's own spelling, `color`, and prose keeps British spelling (docs/spec/names.md, Naming
// principles): no class, custom property or file the package writes is spelt "colour", nor a name a module exports.
test('no class, custom property, file or export of the package is spelt colour', async () => {
  const root = new URL('../src/', import.meta.url);
  const files = readdirSync(root, { recursive: true }).map(String);
  assert.deepEqual(files.filter((file) => /colour/i.test(file)), [], 'file names');
  const css = files.filter((file) => /\.(css|js)$/.test(file)).flatMap((file) =>
    [...readFileSync(new URL(file, root), 'utf8').matchAll(/(?:--|\.|\b)kn-[\w-]*colour[\w-]*/gi)].map(([name]) => `${file}: ${name}`));
  assert.deepEqual(css, [], 'classes and custom properties');
  const modules = ['directives/index.js', 'components/one-color.js'];
  for (const module of modules) assert.deepEqual(Object.keys(await import(new URL(module, root))).filter((name) => /colour/i.test(name)), [], module);
});

test('narrowestVersion takes the narrowest version a srcset names, or the src where it names none', () => {
  assert.equal(narrowestVersion('/a.webp', '/a-720.webp 720w, /a-360.webp 360w, /a-1600.webp 1600w'), '/a-360.webp');
  assert.equal(narrowestVersion('/a.webp', ' /a,b-509.webp 509w ,/a-1018.webp 1018w'), '/a,b-509.webp');
  assert.equal(narrowestVersion('/a.svg', undefined), '/a.svg');
  assert.equal(narrowestVersion('/a.webp', ''), '/a.webp');
  // A srcset by densities says nothing of widths, and the src stands.
  assert.equal(narrowestVersion('/a.webp', '/a-2x.webp 2x, /a-1x.webp 1x'), '/a.webp');
  // At least so wide, as a logo's mask asks: the narrowest that is, or the widest where none is (issue #9).
  assert.equal(narrowestVersion('/a.webp', '/a-720.webp 720w, /a-360.webp 360w, /a-1600.webp 1600w', 576), '/a-720.webp');
  assert.equal(narrowestVersion('/a.webp', '/a-720.webp 720w, /a-360.webp 360w', 720), '/a-720.webp');
  assert.equal(narrowestVersion('/a.webp', '/a-509.webp 509w, /a-360.webp 360w', 576), '/a-509.webp');
  assert.equal(narrowestVersion('/a.svg', undefined, 576), '/a.svg');
});

// The pictures: a black one-colour SVG, the same shape as a PNG with transparency, and a green PNG with none, a photo's
// case. Each is square, a disc in the middle of the transparent ones, so the middle of the box's start is the shape.
const SIZE = 400;
const disc = (x, y) => (x - SIZE / 2) ** 2 + (y - SIZE / 2) ** 2 < (0.45 * SIZE) ** 2;
const FILES = {
  'black.svg': ['image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.8"/></svg>'],
  'clear.png': ['image/png', encodePng(SIZE, SIZE, (x, y) => (disc(x, y) ? [0, 0, 0, 255] : [0, 0, 0, 0]))],
  'photo.png': ['image/png', encodePng(SIZE, SIZE, () => [0, 160, 0, 255])],
  // A drawing that fills its whole frame, of other proportions than the box, has no transparency either.
  'photo.svg': ['image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#00a000"/></svg>'],
};
const GREEN = [0, 160, 0];
const BROWSERS = Object.entries({ chromium, firefox, webkit }).filter(([, type]) => existsSync(type.executablePath()));
const SURFACES = ['page', 'inverse', 'brand'];
let styles;
const browsers = [];
before(async () => {
  styles = `${coreCss(derive(defaultInputs()))}${await componentsCss()}`;
  for (const [name, type] of BROWSERS) browsers.push([name, await type.launch()]);
}, { timeout: 120000 });
after(() => Promise.all(browsers.map(([, browser]) => browser.close())));

// A card with each picture as its symbol, by the card, on each Surface, as the renderer writes it; and beside each
// series a swatch of the accent, which the symbol's shape is to take.
const symbol = (file, alt = '') => `<span ${Object.entries(oneColor(`/${file}`, { class: 'kn-card-symbol' })).map(([name, value]) => `${name}="${value.replace(/"/g, '&quot;')}"`).join(' ')}><img src="/${file}" alt="${alt}"></span>`;
const series = (surface) => `<section class="kn-band kn-section" data-kn-surface="${surface}" id="on-${surface}"><div class="kn-band-content">
  <i class="swatch" style="display: block; inline-size: 2rem; block-size: 2rem; background: var(--kn-accent)"></i>
  <div class="kn-card-grid kn-cards" data-kn-symbol="item">${Object.keys(FILES).map((file) => `<article class="kn-card">${symbol(file)}<h3 class="kn-card-heading" data-kn-type="heading-5">${file}</h3></article>`).join('')}</div>
</div></section>`;

async function page(browser, mode, body = SURFACES.map(series).join('')) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('https://fixture.test/**', (route) => {
    const file = FILES[new URL(route.request().url()).pathname.slice(1)];
    return file ? route.fulfill({ body: file[1], contentType: file[0] }) : route.fulfill({ body: '<!doctype html><title>Fixture</title>', contentType: 'text/html' });
  });
  await tab.goto('https://fixture.test/');
  await tab.setContent(`<!doctype html><html lang="en" data-kn-mode="${mode}"><head><base href="https://fixture.test/"><style>${styles}</style></head><body data-kn-surface="page"><div class="kn-page">${body}</div></body></html>`, { waitUntil: 'load' });
  await tab.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  return tab;
}

// The colour a screenshot shows in the middle of an element's start square, where each picture is drawn.
async function drawn(tab, selector) {
  const element = tab.locator(selector);
  const box = await element.boundingBox();
  const shot = decodePng(await tab.screenshot({ clip: { x: box.x, y: box.y, width: box.height, height: box.height } }));
  const at = (Math.floor(shot.height / 2) * shot.width + Math.floor(shot.width / 2)) * shot.channels;
  return [...shot.pixels.subarray(at, at + 3)];
}
const near = (a, b) => a.every((value, i) => Math.abs(value - b[i]) <= 6);

test('a card\'s symbol takes the accent of its Surface by its shape, an SVG and a PNG with transparency alike, and a photo is drawn as it is', { timeout: 240000 }, async () => {
  for (const [name, browser] of browsers) for (const mode of ['light', 'dark']) {
    const tab = await page(browser, mode);
    for (const surface of SURFACES) {
      const accent = await drawn(tab, `#on-${surface} .swatch`);
      const fills = await tab.$$eval(`#on-${surface} .kn-card-symbol`, (symbols) => symbols.map((one) => {
        const probe = one.appendChild(document.createElement('i'));
        probe.style.backgroundColor = 'var(--kn-accent)';
        const role = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return getComputedStyle(one, '::before').backgroundColor === role;
      }));
      assert.deepEqual(fills, [true, true, true, true], `${name}, ${mode}, ${surface}: the mask is filled with the accent`);
      const [svg, png, photo, drawing] = await Promise.all([1, 2, 3, 4].map((n) => drawn(tab, `#on-${surface} .kn-card:nth-child(${n}) .kn-card-symbol`)));
      assert.ok(near(svg, accent), `${name}, ${mode}, ${surface}: the SVG is ${svg}, the accent ${accent}`);
      assert.ok(near(png, accent), `${name}, ${mode}, ${surface}: the PNG is ${png}, the accent ${accent}`);
      assert.ok(near(photo, GREEN), `${name}, ${mode}, ${surface}: the photo is ${photo}`);
      assert.ok(near(drawing, GREEN), `${name}, ${mode}, ${surface}: the drawing that fills its frame is ${drawing}`);
    }
    await tab.close();
  }
});

test('the symbol keeps its alternative text as its name, stays visible in forced colours and prints in the accent', { timeout: 240000 }, async () => {
  const named = `<section class="kn-band kn-section" data-kn-surface="page" id="named"><div class="kn-band-content"><div class="kn-card-grid kn-cards" data-kn-symbol="heading">
    <article class="kn-card"><h3 class="kn-card-heading" data-kn-type="heading-5">${symbol('black.svg', 'A disc')}Named</h3></article>
    <article class="kn-card"><h3 class="kn-card-heading" data-kn-type="heading-5">${symbol('clear.png')}Decorative</h3></article>
  </div></div></section>`;
  for (const [name, browser] of browsers) {
    const tab = await page(browser, 'light', named + series('page'));
    assert.equal(await tab.getByRole('img', { name: 'A disc' }).count(), 1, `${name}: the picture is named by its alternative text`);
    assert.equal(await tab.locator('#named').getByRole('img').count(), 1, `${name}: an empty alternative text leaves the picture decorative`);
    // In the heading too the shape takes the accent.
    const accent = await drawn(tab, '#on-page .swatch');
    assert.ok(near(await drawn(tab, '#named .kn-card:nth-child(2) .kn-card-symbol'), accent), `${name}: a symbol in its heading`);

    await tab.emulateMedia({ media: 'print' });
    const printed = await tab.$eval('#on-page .kn-card-symbol', (one) => { const style = getComputedStyle(one, '::before'); return style.printColorAdjust ?? style.webkitPrintColorAdjust; });
    assert.equal(printed, 'exact', `${name}: the fill prints`);
    assert.ok(near(await drawn(tab, '#on-page .kn-card:nth-child(1) .kn-card-symbol'), accent), `${name}: in print`);
    await tab.emulateMedia({ media: 'screen', forcedColors: 'active' });
    // WebKit answers the media query but forces no colour, and has no forced-color-adjust: there the symbol need only show.
    if (await tab.evaluate(() => matchMedia('(forced-colors: active)').matches)) {
      const forces = await tab.evaluate(() => CSS.supports('forced-color-adjust', 'none'));
      const ground = await drawn(tab, '#on-page .kn-card:nth-child(1) .kn-card-heading');
      const shape = await drawn(tab, '#on-page .kn-card:nth-child(1) .kn-card-symbol');
      const text = await tab.$eval('#on-page .kn-card-symbol', (one) => {
        const probe = one.appendChild(document.createElement('i'));
        probe.style.cssText = 'forced-color-adjust: none; background-color: CanvasText';
        const colour = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return colour === getComputedStyle(one, '::before').backgroundColor;
      });
      if (forces) assert.ok(text, `${name}: in forced colours the fill is the system's text colour`);
      assert.ok(!near(shape, ground), `${name}: in forced colours the symbol shows, ${shape} on ${ground}`);
    }
    await tab.close();
  }
});

test('in a page written from right to left the symbol stands at the start of its box, at the right', { timeout: 120000 }, async () => {
  for (const [name, browser] of browsers) {
    const tab = await page(browser, 'light', `<div dir="rtl">${series('page')}</div>`);
    const accent = await drawn(tab, '#on-page .swatch');
    const box = await tab.locator('#on-page .kn-card:nth-child(1) .kn-card-symbol').boundingBox();
    const shot = decodePng(await tab.screenshot({ clip: { x: box.x + box.width - box.height, y: box.y, width: box.height, height: box.height } }));
    const at = (Math.floor(shot.height / 2) * shot.width + Math.floor(shot.width / 2)) * shot.channels;
    assert.ok(near([...shot.pixels.subarray(at, at + 3)], accent), name);
    await tab.close();
  }
});

test('without its shape, where a site\'s policy refuses the style, the picture is drawn as its file and no fill shows', { timeout: 120000 }, async () => {
  for (const [name, browser] of browsers) {
    const tab = await page(browser, 'light', series('page').replace(/ style="--kn-one-color-shape: [^"]*"/g, ''));
    for (const [n, colour] of [[1, [0, 0, 0]], [3, GREEN]]) {
      const shown = await drawn(tab, `#on-page .kn-card:nth-child(${n}) .kn-card-symbol`);
      assert.ok(near(shown, colour), `${name}, card ${n}: ${shown}`);
    }
    await tab.close();
  }
});
