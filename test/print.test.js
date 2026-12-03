// Print (components.md, Print; issue #46): every component's rule for paper, in Gecko, WebKit and Chromium. A page in
// dark Mode prints in its light Mode, and a band, a hero, a section or a card on a dark Surface in the page's light
// colours with no background of its own; type is fixed at the type scale's narrow Breakpoint; the header prints its
// identity alone and the footer nothing; what works only on screen is left out; and the link notes and a paged list's
// line the Konzilo core writes (its docs/site-design.md, Printing) are drawn in small type. Chromium's PDF, read back
// by Firefox's own pdf.js, holds the same on A4 and Letter, with two margins, with and without backgrounds.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generate, parse as parseCss, walk } from 'css-tree';
import { chromium, firefox, webkit } from 'playwright-core';
import { render } from './helpers/render.js';
import { serve } from './helpers/serve.js';
import { renderMarkdown, testDesign } from './helpers/konzilo-body.js';
import { contrast, derive, defaultInputs } from '../src/generator/index.js';
import { sizeAt } from '../src/generator/type.js';
import { rem } from '../src/generator/fluid.js';
import { coreCss } from '../src/css/index.js';
import { componentsCss } from '../src/css/components.js';
import { pageContext } from '../src/directives/render/context.js';
import { presentationHtml } from '../src/presentations/teasers.js';
import { oneColor } from '../src/components/one-color.js';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const read = (path) => readFileSync(here(path), 'utf8');

// The core's own rule, as its release 0.20.0 writes it into the head of a page (src/astro/link-notes.js, PRINT_STYLE):
// what it writes for paper hidden on screen, and the pager on paper.
const CORE_RULE = '@media not print{.konzilo-link-note,.konzilo-link-notes,.konzilo-printed-page,.konzilo-embed-printed-address{display:none!important}}@media print{.konzilo-pager{display:none!important}}';

// ---------- The rules, as written ----------

// The rules of a stylesheet that apply on paper, each `{ selector, declarations }`, from its print blocks.
function printRules(css) {
  const rules = [];
  walk(parseCss(css), {
    visit: 'Rule',
    enter(node) {
      const media = this.atrule;
      if (!media || media.name !== 'media' || generate(media.prelude) !== 'print') return;
      const declarations = {};
      node.block.children.forEach((declaration) => { if (declaration.type === 'Declaration') declarations[declaration.property] = generate(declaration.value).trim() + (declaration.important ? ' !important' : ''); });
      rules.push({ selector: generate(node.prelude), declarations });
    },
  });
  return rules;
}

const OTHER_SCALE = (() => {
  const inputs = defaultInputs();
  inputs.type = { ...inputs.type, 'body-size': { min: 15, max: 20 }, ratio: { min: 1.2, max: 1.3 } };
  return inputs;
})();

test('on paper every size of the type scale is its size at the narrow Breakpoint, by one rule from the design\'s own scale', () => {
  for (const inputs of [defaultInputs(), OTHER_SCALE]) {
    const resolved = derive(inputs);
    const css = coreCss(resolved);
    const fixed = printRules(css).filter(({ selector }) => selector === ':root');
    // Where a browser has pow(), the scale's formula at the start of its window; where it has not, the clamp()'s smaller end.
    assert.ok(fixed.some(({ declarations }) => declarations['--kn-type-window'] === '0'), 'the window of the formula at its start');
    const sizes = Object.assign({}, ...fixed.map(({ declarations }) => declarations));
    for (const [name, { size }] of Object.entries(resolved.type)) assert.equal(sizes[`--kn-type-${name}-size`], rem(size.min), name);
    // And so the body text of the default design is 17 px.
    if (inputs === OTHER_SCALE) assert.equal(sizes['--kn-type-body-size'], '0.9375rem');
    else assert.equal(sizes['--kn-type-body-size'], '1.0625rem');
  }
});

// Every stylesheet a site loads: the generated core, the components, and what draws the core's markup.
const STYLESHEETS = async () => ({
  core: coreCss(derive(defaultInputs())),
  components: await componentsCss(),
  'konzilo.css': read('../src/konzilo/konzilo.css'),
});

test('no @page rule sets a margin box, a counter, a size or margins, so the reader\'s print dialog has the sheet', async () => {
  for (const [name, css] of Object.entries(await STYLESHEETS())) {
    walk(parseCss(css), { visit: 'Atrule', enter(node) { assert.notEqual(node.name, 'page', `${name}: ${generate(node)}`); } });
    assert.doesNotMatch(css, /counter\(\s*pages?\s*\)/, name);
  }
});

test('no Surface is forced onto paper: only a One-colour picture\'s fill and a formula\'s enclosure keep their background', async () => {
  const forced = [];
  for (const [name, css] of Object.entries(await STYLESHEETS())) {
    walk(parseCss(css), {
      visit: 'Declaration',
      enter(node) {
        if (!/print-color-adjust$/.test(node.property) || generate(node.value) !== 'exact') return;
        forced.push(`${name}: ${generate(this.rule.prelude)}`);
      },
    });
  }
  assert.ok(forced.every((rule) => !rule.includes('data-kn-surface')), forced.join('\n'));
  assert.ok(forced.length > 0 && forced.every((rule) => /\.kn-one-color|menclose/.test(rule)), forced.join('\n'));
});

// What each component's stylesheet does on paper: what it leaves out, what it keeps on one sheet, what it replaces.
const PRINT_RULES = {
  'base.css': ['h2'],
  'button.css': ['button:not(:has(img,picture,video))', 'button.kn-button:not(:has(img,picture,video))', '.kn-button'],
  'card.css': ['.kn-card'],
  'figure.css': ['.kn-figure'],
  'key-figures.css': ['.kn-key-figures-item'],
  'callout.css': ['.kn-callout'],
  'quotation.css': ['.kn-quotation'],
  'fact-box.css': ['.kn-fact-box'],
  'table.css': ['tr'],
  'visitor-filters.css': ['.kn-visitor-filters'],
  'pagination.css': ['.kn-pagination'],
  'search-box.css': ['.kn-search-box'],
  'table-of-contents.css': ['.kn-toc[data-kn-follow]'],
  'embed.css': ['.kn-embed-poster', '.kn-embed-consent'],
  'video.css': ['.kn-video video'],
  'content-loop.css': ['.kn-content-row', '.kn-pill'],
  'timeline.css': ['.kn-timeline-item'],
  'footer.css': ['.kn-footer'],
  'header.css': ['.kn-header-control', '.kn-skip-link'],
  'page.css': ['.kn-page-main'],
  'reading-area.css': ['.kn-reading-area'],
};

test('every component\'s stylesheet that leaves out, replaces or keeps together on paper has a rule for print', () => {
  for (const [file, selectors] of Object.entries(PRINT_RULES)) {
    const css = read(`../src/components/${file}`);
    const printed = printRules(css);
    for (const selector of selectors) assert.ok(printed.some((rule) => rule.selector.includes(selector)), `${file} has a print rule for ${selector}`);
  }
  const konzilo = printRules(read('../src/konzilo/konzilo.css')).map(({ selector }) => selector).join('\n');
  // The reset layer holds no component's rule on paper, and no !important that no site could undo (components.md, Layers).
  for (const { selector, declarations } of printRules(read('../src/components/base.css'))) {
    assert.ok(!/button|\.kn-/.test(selector), `base.css: ${selector}`);
    assert.ok(Object.values(declarations).every((value) => !value.endsWith('!important')), `base.css: ${selector}`);
  }
  for (const name of ['.konzilo-form-send', '.konzilo-link-note', '.konzilo-link-notes', '.konzilo-link-notes-heading', '.konzilo-link-notes-item', '.konzilo-link-notes-number', '.konzilo-printed-page', 'figure.konzilo-embed']) {
    assert.ok(konzilo.includes(name), `konzilo.css draws ${name} on paper`);
  }
});

// ---------- In each engine's print media ----------

const BROWSERS = Object.entries({ chromium, firefox, webkit }).filter(([, type]) => existsSync(type.executablePath()));
// The printable width of A4 and of Letter, at 96 CSS pixels to the inch, with Chromium's default margins of 1 cm.
const CM = 96 / 2.54;
const SHEETS = { A4: { width: 794, height: 1123 }, Letter: { width: 816, height: 1056 } };
const WIDTHS = Object.fromEntries(Object.entries(SHEETS).map(([name, { width, height }]) => [name, { width: Math.floor(width - 2 * CM), height: Math.floor(height - 2 * CM) }]));
const MODES = ['light', 'dark'];

const ref = (collection, id) => ({ collection, id });
const NAMES = { 'categories/guides': 'Guides', 'categories/news': 'News', 'topics/soil': 'Soil', 'topics/tools': 'Tools', 'topics/water': 'Water' };
const getEntry = async ({ collection, id }) => ({ id, collection, data: { name: NAMES[`${collection}/${id}`] } });
const getImage = async ({ src }) => ({ src: `/${src.name}.webp`, srcSet: { attribute: `/${src.name}.webp 1200w` }, attributes: { width: 1200, height: 800 } });
const post = (id, data) => ({ entry: { id, collection: 'articles', data: { title: id, ...data } }, url: `/${id}/` });
const POSTS = [
  post('soil', { headline: 'Know your soil', date: new Date('2026-10-01T08:00:00Z'), excerpt: 'What lies below.', category: [ref('categories', 'guides')], topics: [ref('topics', 'soil')], image: { src: { name: 'landscape-1', width: 1200, height: 800 }, alt: 'A field' } }),
  post('tools', { headline: 'The right tools', date: new Date('2026-09-14T08:00:00Z'), excerpt: 'Fewer, better.', category: [ref('categories', 'guides')], topics: [ref('topics', 'tools')] }),
  post('water', { headline: 'Water early', date: new Date('2026-09-01T08:00:00Z'), excerpt: 'Before the heat.', category: [ref('categories', 'news')], topics: [ref('topics', 'water')] }),
];
const PAGER = { label: 'Pages', items: [{ number: 1, url: '/news/', label: 'Page 1', current: false }, { number: 2, url: '/news/page/2/', label: 'Page 2', current: true }, { number: 3, url: '/news/page/3/', label: 'Page 3', current: false }], previous: { url: '/news/', label: 'Previous page' }, next: { url: '/news/page/3/', label: 'Next page' } };
// The line the core writes after each pager, as its release 0.20.0 writes it.
const LINE = '<p class="konzilo-printed-page" data-konzilo-print>Page 2 of 3 of the list at https://www.example.com/news/</p>';
const PRESENTATIONS = ['cards', 'featured', 'filtered', 'rows'];

// A body's text with its links' numbers, a footnote and the list of addresses, as the core's release 0.20.0 writes them.
const NOTED = '<p class="print-noted">Read <a href="https://example.org/guide/">the guide</a><span class="konzilo-link-note" data-konzilo-print>[1]</span> and <a href="/pages/legal/">our terms</a><span class="konzilo-link-note" data-konzilo-print>[2]</span>, a note<sup><a href="#user-content-fn-1" id="user-content-fnref-1" data-footnote-ref>1</a></sup>, and <a href="https://example.org/guide/">the guide again</a><span class="konzilo-link-note" data-konzilo-print>[1]</span>.</p><section data-footnotes class="footnotes"><h2 class="sr-only" id="footnote-label">Footnotes</h2><ol><li id="user-content-fn-1"><p>A footnote. <a href="#user-content-fnref-1" data-footnote-backref aria-label="Back to reference 1">↩</a></p></li></ol></section>';
const NOTES = '<div class="konzilo-link-notes" data-konzilo-print><p class="konzilo-link-notes-heading">Links</p><p class="konzilo-link-notes-item"><span class="konzilo-link-notes-number">[1]</span> https://example.org/guide/</p><p class="konzilo-link-notes-item"><span class="konzilo-link-notes-number">[2]</span> https://www.example.com/pages/legal/a-rather-long-address-that-runs-on-and-on-past-the-end-of-any-line-on-a-sheet-of-paper/</p></div>';
// The core's embed, before consent and once allowed, with the address it keeps for paper.
const CORE_EMBEDS = '<figure class="konzilo-embed" data-embed="sample-video"><p class="konzilo-embed-question">Allow Sample Video to play this content?</p><p class="konzilo-embed-storage">Sample Video may store data in your browser.</p><button type="button" class="konzilo-embed-allow">Allow and play</button><a href="https://video.example/watch/1">https://video.example/watch/1</a></figure>'
  + '<figure class="konzilo-embed" data-embed="sample-video"><iframe title="Sample Video" style="display: block; width: 100%; aspect-ratio: 16 / 9; border: 0"></iframe><a href="https://video.example/watch/2" class="konzilo-embed-printed-address" data-konzilo-print>https://video.example/watch/2</a></figure>';
// The core's form, as its release 0.20.0 writes it, with its button to send.
const CORE_FORM = '<form class="konzilo-form" id="konzilo-form-contact" method="post" action="/_konzilo/forms/contact" aria-label="Contact us"><div class="konzilo-form-fields"><button type="submit" class="konzilo-form-send">Send it</button></div></form>';
// A site's own stylesheet, unlayered, as components.md promises it can depart from every library default: it keeps a
// button of its own on paper.
const SITE_RULE = '@media print { .print-site-kept { display: inline-flex; } }';
const SPECIMEN = (names) => names.map((name) => `<p class="print-type" data-kn-type="${name}">The ${name} style</p>`).join('');
const logo = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="36" height="36"><circle cx="18" cy="18" r="16" fill="#222"/></svg>')}`;
const CARDS = `::::section{surface="inverse"}\n\n## Plans\n\n:::cards{picture="behind"}\n\n${['Plan the first week', 'What a visit costs', 'Tools we rely on'].map((heading, i) => `### ${heading}\n\n![A landscape](/landscape-${i + 1}.webp)\n\nThe words of the card.`).join('\n\n')}\n\n:::\n\n::::`;

// An Embed as its script paints it once the reader has allowed its service (embed.js, paint()): the stage shown, the
// question and the link beside it hidden, and the thumbnail that starts a heavy player, or the player itself.
const painted = (html, state) => html
  .replace(/(<div class="kn-embed-stage"[^>]*) hidden>/, '$1>')
  .replace(/(<div class="kn-embed-consent")/, '$1 hidden')
  .replace(/(<button type="button" class="kn-embed-thumbnail"[^>]*) hidden>/, state === 'thumbnail' ? '$1>' : '$1 hidden>')
  .replace(/<div class="kn-embed-frame" hidden><\/div>/, state === 'player' ? '<div class="kn-embed-frame"><iframe title="A player"></iframe></div>' : '<div class="kn-embed-frame" hidden></div>')
  .replace(/(<a class="kn-embed-original")/, '$1 hidden');

// A page of every component, in each Mode, for a design's CSS.
async function printPage(resolved, mode) {
  const css = [coreCss(resolved), await componentsCss(), read('../src/konzilo/konzilo.css')].join('\n');
  const ctx = pageContext({ design: testDesign(), title: 'Print', warn: () => {} });
  const band = (surface, content, id) => render('Band', { surface, id }, { default: content });
  const header = await render('Header', { identity: { label: 'Example', href: '#home', name: 'Example Gardens', logo: { light: logo } }, menu: ['Products', 'Services'].map((label, i) => ({ label, href: `#m${i}`, linkMenu: true })), linkMenu: true, search: { action: '#search' }, cta: { label: 'Get in touch', href: '#contact' }, attachment: 'sticky' });
  const footer = await render('Footer', { upper: { surface: 'brand', cells: { a1: { text: 'Footer words' }, b2: { links: [{ label: 'About us', href: '#about' }] } } }, lower: { surface: 'inverse', cells: { a1: { text: 'Street 1' } } } });
  const lists = [];
  for (const name of PRESENTATIONS) {
    const html = await presentationHtml(name, { posts: POSTS, options: name === 'filtered' ? { filters: 'category topics search' } : {}, pager: PAGER, list: { number: 3, total: 9 } }, ctx, { getEntry, getImage });
    lists.push(html.replace('</nav>', `</nav>${LINE}`));
  }
  const main = [
    await render('SkipLink', { href: '#content' }),
    // The page's opening at the default design's height, a share of the window that means nothing on paper.
    await render('Hero', { heading: 'Print a clear page', eyebrow: 'On paper', deck: 'A deck on the brand.', surface: 'brand', height: 'two-thirds', class: 'print-hero' }, { default: `${await render('Button', { href: '#go' }, { default: 'Get started' })} ${await render('Button', { href: '#more', variant: 'outline' }, { default: 'Learn more' })}` }),
    await band(undefined, `<div class="kn-body-text">${NOTED}${SPECIMEN(Object.keys(resolved.type))}
      ${await render('Callout', { variant: 'warning', title: 'A useful note', level: 3 }, { default: '<p>Bring a notebook.</p>' })}
      ${await render('Quotation', { name: 'Rowan Vale', context: 'Juniper Atlas', surface: 'tint' }, { default: '<p>Keep a question nearby.</p>' })}
      ${await render('Table', { caption: 'Open workshops', columns: [{ label: 'Season' }, { label: 'Days' }], rows: [['Spring', '6'], ['Autumn', '4']] })}
      ${await render('Figure', { src: '/landscape-2.webp', alt: 'A landscape', caption: 'A caption.' })}
      ${await render('KeyFigures', { figures: ['1,200', '98 %', '24', '7'].map((value, i) => ({ value, label: `Figure ${i + 1}` })) })}
      ${await render('TableOfContents', { headings: [{ depth: 2, slug: 'a', text: 'First part' }, { depth: 2, slug: 'b', text: 'Second part' }, { depth: 3, slug: 'c', text: 'A detail' }], 'data-kn-follow': '' })}
      ${await render('Embed', { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', title: 'A made-up film', poster: '/landscape-3.webp' })}
      ${painted(await render('Embed', { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', title: 'An allowed film', poster: '/landscape-3.webp' }), 'thumbnail')}
      ${painted(await render('Embed', { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', title: 'A playing film', poster: '/landscape-3.webp' }), 'player')}
      ${painted(await render('Embed', { url: 'https://open.spotify.com/track/abc123', title: 'An allowed song' }), 'player')}
      ${await render('VideoPlayer', { title: 'A garden walk', poster: '/landscape-4.webp', sources: [{ src: '/walk.webm', type: 'video/webm' }] })}
      ${CORE_EMBEDS}
      ${CORE_FORM}
      <p>A site's own button, which its stylesheet keeps on paper: <button type="button" class="kn-button print-site-kept">A kept term</button></p>
      ${await render('VisitorFilters', { for: 'notes', variant: 'search', search: { label: 'Find notes' }, total: 3 })}
      ${await render('Pagination', { page: 2, pages: 3, base: '/notes/' })}</div>`, 'content'),
    await render('Hero', { heading: 'A picture beside', level: 2, type: 'heading-2', picture: '/landscape-1.webp', alt: 'A landscape', height: 'half', class: 'print-hero-beside' }),
    await band('inverse', '<h2 class="print-inverse">An inverse band</h2><p class="print-inverse-text">Its words, and <a href="#x">a link</a>.</p>'),
    renderMarkdown('::::section{surface="brand"}\n\n## A brand section\n\nIts words.\n\n:::cards\n\n### A card\n\nIts words, [read on](/on/).\n\n### Another card\n\nMore words.\n\n:::\n\n::::'),
    await band(undefined, `${await render('Card', { surface: 'brand', heading: 'A card on the brand', text: 'Its words.', class: 'print-dark-card' })}`),
    renderMarkdown(CARDS),
    renderMarkdown(':::cards{markers="heading"}\n\n### 2024\n\nWords.\n\n### 2025\n\nMore words.\n\n:::'),
    renderMarkdown(':::aside\n\n### In short\n\nThe facts in a box.\n\n:::'),
    // A part of the page in dark Mode, whatever Mode the page has: a band, and a card on a light Surface in it.
    (await band(undefined, `<h2 class="print-dark-mode">A band in dark Mode</h2>${await render('Card', { surface: 'raised', heading: 'A raised card', text: 'Its words.', class: 'print-dark-mode-card' })}`)).replace('class="kn-band', 'data-kn-mode="dark" class="kn-band'),
    await band(undefined, lists.join('')),
    NOTES,
  ].join('');
  const body = await render('Page', {}, { header, default: main, footer });
  return `<!doctype html><html lang="en" data-kn-mode="${mode}"><head><meta charset="utf-8"><title>Print</title><style>${css}</style><style>${CORE_RULE}</style><style>${SITE_RULE}</style></head><body>${body}</body></html>`;
}

// What draws content by a background, which must print with backgrounds off, each on a sheet of its own: a One-colour
// picture on the page and in a dark band, a white shape, so that only its fill in the text colour inks the sheet, and a formula's enclosure as the core's Temml writes `\cancel{\phantom{MMMM}}`,
// whose stroke Chromium draws by a background, and whose phantom has no ink of its own.
const picture = (shape) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10" height="10">${shape}</svg>`)}`;
const oneColorOf = (src) => {
  const { class: className, style } = oneColor(src);
  return `<div class="${className}" style="${style.replace(/"/g, '&quot;')}; inline-size: 12rem"><img src="${src}" alt="" width="192" height="192" style="display: block; inline-size: 100%; block-size: auto"></div>`;
};
const ONE_COLOR = oneColorOf(picture('<circle cx="5" cy="5" r="4" fill="#fff"/>'));
// A picture with no transparency, as a photo, which is drawn as it is (one-color.css): a light one, so that a fill drawn
// over it would show as ink.
const OPAQUE = oneColorOf(picture('<rect width="10" height="10" fill="#ff0"/>'));
const CANCEL = '<p style="font-size: 4rem"><math><mrow><menclose notation="updiagonalstrike"><mphantom><mi>MMMM</mi></mphantom><mrow class="tml-cancel upstrike"></mrow></menclose></mrow></math></p>';
const INKED = ['a One-colour picture', 'a One-colour picture in a dark band', "a formula's enclosure"];
async function inkPage(resolved, mode) {
  const css = [coreCss(resolved), await componentsCss(), read('../src/konzilo/konzilo.css')].join('\n');
  const sheet = (html) => `<div style="break-before: page">${html}</div>`;
  const main = [
    await render('Band', {}, { default: ONE_COLOR }),
    sheet(await render('Band', { surface: 'inverse' }, { default: ONE_COLOR })),
    sheet(await render('Band', {}, { default: CANCEL })),
    sheet(await render('Band', {}, { default: OPAQUE })),
  ].join('');
  return `<!doctype html><html lang="en" data-kn-mode="${mode}"><head><meta charset="utf-8"><title>Ink</title><style>${css}</style></head><body>${await render('Page', {}, { default: main })}</body></html>`;
}

let server;
const browsers = [];
before(async () => {
  const pages = new Map();
  for (const mode of MODES) {
    pages.set(`/print-${mode}.html`, await printPage(derive(defaultInputs()), mode));
    pages.set(`/scale-${mode}.html`, await printPage(derive(OTHER_SCALE), mode));
    pages.set(`/ink-${mode}.html`, await inkPage(derive(defaultInputs()), mode));
  }
  server = await serve(fileURLToPath(new URL('../presentation/pictures/', import.meta.url)), { pages });
  for (const [name, type] of BROWSERS) browsers.push([name, await type.launch()]);
}, { timeout: 120000 });
after(async () => {
  await Promise.all(browsers.map(([, browser]) => browser.close()));
  await server?.close();
});

// What paper leaves out, and what it shows.
const LEFT_OUT = {
  'Visitor Filters': '.kn-visitor-filters',
  'the search box': '.kn-search-box',
  pager: '.kn-pagination, .konzilo-pager',
  'skip link': '.kn-skip-link',
  "an embed's player and what asks for consent": '.kn-embed-consent, .kn-embed-frame, .kn-embed-play, figure.konzilo-embed > :not(a)',
  'screen-only buttons': 'button:not(:has(img)):not(.print-site-kept)',
  "a video's player": '.kn-video video',
  footer: '.kn-footer',
  "the header's menu, controls and call to action": '.kn-header-link-menu, .kn-header-control, .kn-header-cta, .kn-header-panel',
};
const SHOWN = {
  "the header's identity": '.kn-header-identity',
  "an embed's poster": '.kn-embed .kn-embed-poster',
  "an embed's link": '.kn-embed-original, figure.konzilo-embed > a',
  "a video's poster": '.kn-video .kn-video-poster',
  "a video's link": '.kn-video-address',
  "a link's number": '.konzilo-link-note',
  'the list of addresses': '.konzilo-link-notes, .konzilo-link-notes-item',
  "a paged list's line": '.konzilo-printed-page',
  'a button a site keeps by its own unlayered rule': '.print-site-kept',
};
const KEPT = { card: '.kn-card', figure: '.kn-figure', 'key figure': '.kn-key-figures-item', callout: '.kn-callout', quotation: '.kn-quotation', 'fact box': '.kn-fact-box', "a table's row": '.kn-table tr' };
// The parts on a dark Surface, and parts of the page's own, whose colours paper must hold.
const DARK = { hero: '.print-hero', 'hero heading': '.print-hero .kn-heading-group-heading', 'inverse band': '.print-inverse', section: '.kn-section[data-kn-surface="brand"]', 'section heading': '.kn-section[data-kn-surface="brand"] h2', 'card on the brand': '.print-dark-card', 'card behind in a dark band': '.kn-cards[data-kn-picture="behind"] .kn-card', 'dark band of cards': '.kn-section[data-kn-surface="inverse"]', 'heading in a band in dark Mode': '.print-dark-mode' };
// A card on a light Surface in a band in dark Mode, which takes the Surface's light colours on paper.
const RAISED = derive(defaultInputs()).surfaces.raised.light.roles;
const OWN = { 'raised card in dark Mode': '.print-dark-mode-card', body: '.print-noted', heading: '.print-type[data-kn-type="heading-2"]', link: '.print-noted a', 'filled button': '.print-hero .kn-button[data-kn-variant="filled"]', 'outline button': '.print-hero .kn-button[data-kn-variant="outline"]', 'timeline mark': '.kn-timeline-heading', 'card in the brand section': '.kn-section[data-kn-surface="brand"] .kn-card' };

function readPrint({ left, shown, kept, dark, own }) {
  const rendered = (node) => node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
  const nodes = (selector) => [...document.querySelectorAll(selector)];
  const style = (node) => {
    const s = getComputedStyle(node);
    return { color: s.color, background: s.backgroundColor, image: s.backgroundImage, border: [s.borderBlockStartWidth, s.borderBlockStartStyle, s.borderBlockStartColor].join(' '), scheme: s.colorScheme };
  };
  const pageStyle = getComputedStyle(document.querySelector('.kn-page'));
  const header = document.querySelector('.kn-header');
  // What the header shows that is not its identity: any element with words or a picture of its own.
  const headerParts = [...header.querySelectorAll('*')].filter((node) => rendered(node) && !node.closest('.kn-header-identity') && ([...node.childNodes].some((child) => child.nodeType === 3 && child.textContent.trim()) || node.matches('img, svg')));
  const size = (selector) => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize);
  return {
    page: { color: pageStyle.color, background: pageStyle.backgroundColor, small: size('.print-type[data-kn-type="small"]'), muted: getComputedStyle(document.querySelector('.konzilo-link-notes')).color },
    left: Object.fromEntries(Object.entries(left).map(([name, selector]) => [name, nodes(selector).filter(rendered).map((node) => node.outerHTML.slice(0, 120))])),
    found: Object.fromEntries(Object.entries({ ...left, ...shown }).map(([name, selector]) => [name, nodes(selector).length])),
    shown: Object.fromEntries(Object.entries(shown).map(([name, selector]) => [name, nodes(selector).filter((node) => !rendered(node)).map((node) => node.outerHTML.slice(0, 120))])),
    kept: Object.fromEntries(Object.entries(kept).map(([name, selector]) => [name, [...new Set(nodes(selector).map((node) => getComputedStyle(node).breakInside))]])),
    headings: [...new Set(nodes('h2, h3, [data-kn-type^="heading-"]').map((node) => getComputedStyle(node).breakAfter))],
    // Each hero's height, and what it holds: its content and its own padding and borders.
    heroes: nodes('.kn-hero').map((node) => {
      const s = getComputedStyle(node);
      const edges = ['paddingBlockStart', 'paddingBlockEnd', 'borderBlockStartWidth', 'borderBlockEndWidth'].reduce((sum, key) => sum + parseFloat(s[key]), 0);
      return { hero: node.className, height: node.getBoundingClientRect().height, holds: node.querySelector(':scope > .kn-hero-content').getBoundingClientRect().height + edges };
    }),
    dark: Object.fromEntries(Object.entries(dark).map(([name, selector]) => [name, nodes(selector).map(style)])),
    own: Object.fromEntries(Object.entries(own).map(([name, selector]) => [name, nodes(selector).map(style)])),
    headerParts: headerParts.map((node) => node.outerHTML.slice(0, 120)),
    type: Object.fromEntries(nodes('.print-type').map((node) => [node.dataset.knType, parseFloat(getComputedStyle(node).fontSize)])),
    notes: {
      note: nodes('.konzilo-link-note').map((node) => { const s = getComputedStyle(node); return { size: parseFloat(s.fontSize), align: s.verticalAlign, text: node.textContent }; }),
      mark: (() => { const s = getComputedStyle(document.querySelector('[data-footnote-ref]').parentElement); return { align: s.verticalAlign }; })(),
      list: nodes('.konzilo-link-notes-item').map((node) => { const box = node.getBoundingClientRect(); return { size: parseFloat(getComputedStyle(node).fontSize), right: box.right, width: document.documentElement.clientWidth }; }),
      // Where each line of an item's address starts, the space before it left out: the first line's and a wrapped one's.
      hang: nodes('.konzilo-link-notes-item').map((node) => {
        const words = node.lastChild;
        const range = document.createRange();
        range.setStart(words, words.textContent.length - words.textContent.trimStart().length);
        range.setEnd(words, words.textContent.length);
        return [...new Set([...range.getClientRects()].filter((box) => box.width > 0).map((box) => Math.round(box.left * 10) / 10))];
      }),
      line: nodes('.konzilo-printed-page').map((node) => ({ size: parseFloat(getComputedStyle(node).fontSize), list: node.closest('.kn-post-list')?.dataset.knPresentation })),
    },
  };
}
const PROBES = { left: LEFT_OUT, shown: SHOWN, kept: KEPT, dark: DARK, own: OWN };

// Each engine's print media at A4's and Letter's printable width, for both Modes of a page.
async function printed(page) {
  const seen = [];
  for (const [engine, browser] of browsers) for (const [sheet, viewport] of Object.entries(WIDTHS)) {
    const tab = await browser.newPage({ viewport });
    try {
      await tab.emulateMedia({ media: 'print' });
      const modes = {};
      for (const mode of MODES) {
        await tab.goto(`${server.origin}/${page}-${mode}.html`);
        modes[mode] = await tab.evaluate(readPrint, PROBES);
      }
      seen.push({ label: `${engine}, ${sheet}`, ...modes });
    } finally {
      await tab.close();
    }
  }
  return seen;
}

const TRANSPARENT = 'rgba(0, 0, 0, 0)';
const hex = (color) => `#${color.match(/[\d.]+/g).slice(0, 3).map((channel) => Math.round(Number(channel)).toString(16).padStart(2, '0')).join('')}`;
const LIGHT = derive(defaultInputs()).surfaces.page.light.roles;

test('in print, in each engine at the width of A4 and Letter, every component prints as components.md\'s Print says', { timeout: 600000 }, async (t) => {
  const seen = await printed('print');
  for (const { label, light, dark } of seen) {
    for (const [mode, report] of Object.entries({ light, dark })) {
      const at = `${label}, ${mode} mode`;
      await t.test(`${at}: what works only on screen is left out, the footer and all of the header but its identity`, () => {
        for (const [name, selector] of Object.entries(LEFT_OUT)) {
          assert.ok(report.found[name] > 0, `${at}: the page holds ${name} (${selector})`);
          assert.deepEqual(report.left[name], [], `${at}: ${name} prints`);
        }
        assert.deepEqual(report.headerParts, [], `${at}: the header prints its identity alone`);
      });
      await t.test(`${at}: an embed and a video print their poster and link, and the core's notes and line show`, () => {
        for (const [name, selector] of Object.entries(SHOWN)) {
          assert.ok(report.found[name] > 0, `${at}: the page holds ${name} (${selector})`);
          assert.deepEqual(report.shown[name], [], `${at}: ${name} does not print`);
        }
      });
      await t.test(`${at}: a card, a figure, a key figure, a callout, a quotation, a fact box and a table's row stay on one sheet, and no heading ends one`, () => {
        for (const [name, values] of Object.entries(report.kept)) assert.deepEqual(values, ['avoid'], `${at}: ${name}`);
        assert.ok(report.headings.every((value) => value === 'avoid' || value === 'avoid-page'), `${at}: headings break after as ${report.headings}`);
      });
      await t.test(`${at}: a hero, with or without a picture beside it, is as tall as what it holds, whatever its height on screen`, () => {
        assert.deepEqual(report.heroes.map(({ hero }) => hero), ['kn-band kn-hero print-hero', 'kn-band kn-hero print-hero-beside'], `${at}: the page holds both heroes`);
        for (const { hero, height, holds } of report.heroes) assert.ok(Math.abs(height - holds) < 1, `${at}: ${hero} is ${height} px tall, holding ${holds} px`);
      });
      await t.test(`${at}: a band, a hero, a section and a card on a dark Surface print in the page's light colours, with no background`, () => {
        assert.equal(hex(report.page.color), LIGHT.text, `${at}: the page's text`);
        assert.equal(hex(report.page.background), LIGHT.background, `${at}: the page's background`);
        for (const [name, styles] of Object.entries(report.dark)) {
          assert.ok(styles.length > 0, `${at}: the page holds ${name}`);
          for (const style of styles) {
            assert.equal(hex(style.color), LIGHT.text, `${at}: ${name} in the page's text colour`);
            assert.equal(style.background, TRANSPARENT, `${at}: ${name} has no background colour`);
            assert.equal(style.image, 'none', `${at}: ${name} has no background picture`);
          }
        }
        for (const style of report.own['raised card in dark Mode']) assert.deepEqual([hex(style.color), hex(style.background), style.scheme], [RAISED.text, RAISED.background, 'light'], `${at}: a raised card in a band in dark Mode takes the light Mode's colours`);
        assert.equal(report.own['raised card in dark Mode'].length, 1, `${at}: the page holds a raised card in a band in dark Mode`);
        // A plate whose fill is gone keeps its edge.
        for (const style of report.dark['card on the brand']) assert.match(style.border, /^1px solid/, `${at}: a card on a dark Surface has a hairline`);
      });
      await t.test(`${at}: a filled button's label and a step's mark print in the text colour, with a hairline for their shape`, () => {
        for (const name of ['filled button', 'outline button', 'timeline mark']) {
          for (const style of report.own[name]) {
            assert.ok(contrast(hex(style.color), LIGHT.background) >= contrast(LIGHT['text-muted'], LIGHT.background) - 0.01, `${at}: ${name} prints ${style.color}`);
            assert.equal(style.background, TRANSPARENT, `${at}: ${name} has no fill`);
            assert.match(style.border, /^1px solid/, `${at}: ${name} has a hairline`);
          }
        }
      });
      await t.test(`${at}: type is fixed at the type scale's narrow Breakpoint`, () => {
        const resolved = derive(defaultInputs());
        assert.equal(report.type.body, 17, `${at}: body text`);
        for (const [name, { step }] of Object.entries(resolved.type)) {
          const expected = sizeAt(resolved['type-scale'], step, resolved['type-scale'].breakpoints.min);
          assert.ok(Math.abs(report.type[name] - expected) < 0.05, `${at}: ${name} is ${report.type[name]} px, not ${expected}`);
        }
      });
      await t.test(`${at}: the link notes and a paged list's line are in small type, the numbers not raised as a footnote's mark is`, () => {
        assert.ok(report.notes.note.length === 3 && report.notes.note.every(({ size, align, text }) => size === report.page.small && align === 'baseline' && /^\[\d\]$/.test(text)), `${at}: ${JSON.stringify(report.notes.note)}`);
        assert.notEqual(report.notes.mark.align, 'baseline', `${at}: a footnote's mark is raised`);
        assert.ok(report.notes.list.length === 2 && report.notes.list.every(({ size, right, width }) => size === report.page.small && right <= width + 0.5), `${at}: the list's items in small type within the sheet, ${JSON.stringify(report.notes.list)}`);
        // The numbers hang: every line of an address, the first and a wrapped one, starts at the same place.
        assert.ok(report.notes.hang.length === 2 && report.notes.hang.every((starts) => starts.length === 1), `${at}: an address's lines start at ${JSON.stringify(report.notes.hang)}`);
        assert.deepEqual(report.notes.line.map(({ list }) => list), PRESENTATIONS, `${at}: a line in each presentation`);
        assert.ok(report.notes.line.every(({ size }) => size === report.page.small), `${at}: the line in small type`);
      });
    }
    await t.test(`${label}: a page in dark Mode prints its light Mode's colours`, () => {
      for (const group of ['dark', 'own']) assert.deepEqual(dark[group], light[group], `${label}: ${group}`);
      assert.deepEqual(dark.page, light.page, label);
    });
  }
});

test('in print a design whose type scale differs from the default prints at its own sizes at its narrow Breakpoint, in each engine', { timeout: 300000 }, async () => {
  const resolved = derive(OTHER_SCALE);
  for (const { label, light, dark } of await printed('scale')) for (const report of [light, dark]) {
    assert.equal(report.type.body, 15, `${label}: body text`);
    for (const [name, { step }] of Object.entries(resolved.type)) {
      const expected = sizeAt(resolved['type-scale'], step, resolved['type-scale'].breakpoints.min);
      assert.ok(Math.abs(report.type[name] - expected) < 0.05, `${label}: ${name} is ${report.type[name]} px, not ${expected}`);
    }
  }
});

test('on screen the core\'s notes, list, line and an embed\'s kept address stay hidden, and the pager and the footer show, in each engine', { timeout: 300000 }, async () => {
  for (const [engine, browser] of browsers) {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    try {
      await tab.goto(`${server.origin}/print-light.html`);
      const seen = await tab.evaluate(() => {
        const rendered = (selector) => [...document.querySelectorAll(selector)].filter((node) => node.getClientRects().length > 0).length;
        return Object.fromEntries(['.konzilo-link-note', '.konzilo-link-notes', '.konzilo-printed-page', '.konzilo-embed-printed-address', '.kn-video-poster', '.kn-video-address', '.kn-pagination', '.konzilo-pager', '.kn-footer'].map((selector) => [selector, rendered(selector)]));
      });
      assert.deepEqual(seen, { '.konzilo-link-note': 0, '.konzilo-link-notes': 0, '.konzilo-printed-page': 0, '.konzilo-embed-printed-address': 0, '.kn-video-poster': 0, '.kn-video-address': 0, '.kn-pagination': 1, '.konzilo-pager': 4, '.kn-footer': 1 }, engine);
    } finally {
      await tab.close();
    }
  }
});

// ---------- In Chromium's PDF ----------

// Every line of text on every sheet of a PDF as Firefox's own pdf.js reads it: its words, its size in CSS pixels, and
// the ink and the paper it prints as, the pixel least like the paper and the commonest one in its box, drawn at twice
// the size. Playwright turns pdf.js off, and a preference turns it on again.
async function readPdf(viewer, pdf) {
  const tab = await viewer.newPage({ viewport: { width: 1000, height: 1300 } });
  try {
    await tab.route('**/sheet.pdf', (route) => route.fulfill({ body: pdf, contentType: 'application/pdf' }));
    await tab.goto('http://sheet.test/sheet.pdf');
    // pdf.js opens a document of a dozen sheets in seconds, and on a loaded machine in tens of them.
    await tab.waitForFunction(() => window.PDFViewerApplication?.pdfDocument, undefined, { timeout: 120000 });
    return await tab.evaluate(async () => {
      const documentOf = window.PDFViewerApplication.pdfDocument;
      const lines = [];
      for (let number = 1; number <= documentOf.numPages; number++) {
        const page = await documentOf.getPage(number);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        await page.render({ canvasContext: context, viewport }).promise;
        const { items } = await page.getTextContent();
        for (const item of items) {
          if (!item.str.trim()) continue;
          const [, , , size, x, y] = item.transform;
          const [left, bottom] = viewport.convertToViewportPoint(x, y);
          const [right, top] = viewport.convertToViewportPoint(x + item.width, y + size);
          const box = { left: Math.floor(Math.min(left, right)), top: Math.floor(Math.min(top, bottom)), width: Math.max(1, Math.ceil(Math.abs(right - left))), height: Math.max(1, Math.ceil(Math.abs(bottom - top))) };
          const pixels = context.getImageData(box.left, box.top, box.width, box.height).data;
          const counts = new Map();
          const lightness = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
          for (let i = 0; i < pixels.length; i += 4) {
            const key = `${pixels[i]},${pixels[i + 1]},${pixels[i + 2]}`;
            counts.set(key, (counts.get(key) ?? 0) + 1);
          }
          const paper = [...counts].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
          let ink = paper;
          for (let i = 0; i < pixels.length; i += 4) {
            if (Math.abs(lightness(pixels[i], pixels[i + 1], pixels[i + 2]) - lightness(...paper)) > Math.abs(lightness(...ink) - lightness(...paper))) ink = [pixels[i], pixels[i + 1], pixels[i + 2]];
          }
          // A point is 4/3 of a CSS pixel.
          lines.push({ page: number, text: item.str, size: Math.round(size * 4 / 3 * 100) / 100, ink, paper });
        }
      }
      return lines;
    });
  } finally {
    await tab.close();
  }
}
const lightnessOf = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const rgbOf = (color) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
const MARGINS = { default: '1cm', narrow: '0.25in' };

test('Chromium\'s PDF on A4 and Letter, with either margin and with or without backgrounds, holds what print media does, read from the PDF', { timeout: 600000, skip: !BROWSERS.some(([name]) => name === 'chromium') || !existsSync(firefox.executablePath()) }, async (t) => {
  const [, maker] = browsers.find(([name]) => name === 'chromium');
  const viewer = await firefox.launch({ firefoxUserPrefs: { 'pdfjs.disabled': false } });
  const resolved = derive(defaultInputs());
  const muted = lightnessOf(rgbOf(LIGHT['text-muted']));
  const tab = await maker.newPage();
  try {
    for (const mode of MODES) {
      await tab.goto(`${server.origin}/print-${mode}.html`);
      // Every picture loaded, as a browser loads them all before it prints. A picture decodes in a moment, and on a
      // loaded machine in seconds, so one that has not in a minute is not coming, and is named. The load these waits are
      // proved under is in test/helpers/settle.js.
      await tab.evaluate(() => Promise.all([...document.images].map((image) => {
        image.loading = 'eager';
        return Promise.race([
          image.decode().catch(() => {}),
          new Promise((_, refuse) => setTimeout(() => refuse(new Error(`${image.currentSrc || image.src} did not decode in 60 s`)), 60000)),
        ]);
      })));
      for (const format of Object.keys(SHEETS)) for (const [margins, margin] of Object.entries(MARGINS)) for (const printBackground of [false, true]) {
        const label = `${mode} mode, ${format}, ${margins} margins, ${printBackground ? 'with' : 'without'} backgrounds`;
        const pdf = await tab.pdf({ format, printBackground, margin: { top: margin, right: margin, bottom: margin, left: margin } });
        const lines = await readPdf(viewer, pdf);
        const text = lines.map((line) => line.text).join('\n');
        const line = (words) => lines.find((one) => one.text.includes(words));
        // Type at the narrow Breakpoint: the body text 17 px, each heading its size there.
        assert.equal(line('Read ')?.size, 17, `${label}: body text`);
        for (const name of ['heading-1', 'heading-2', 'heading-4', 'small']) {
          const expected = sizeAt(resolved['type-scale'], resolved.type[name].step, resolved['type-scale'].breakpoints.min);
          assert.ok(Math.abs(line(`The ${name} style`).size - expected) < 0.1, `${label}: ${name} is ${line(`The ${name} style`).size}, not ${expected}`);
        }
        // The header's identity alone, no footer, no pager, no filters; the notes and the line.
        assert.ok(text.includes('Example Gardens'), `${label}: the identity`);
        for (const absent of ['Products', 'Get in touch', 'Footer words', 'About us', 'Next page', 'Find notes', 'Allow and play', 'Skip to content', 'Send it']) assert.ok(!text.includes(absent), `${label}: ${absent} prints`);
        for (const present of ['[1]', 'https://example.org/guide/', 'Page 2 of 3 of the list at', 'https://video.example/watch/1', 'https://video.example/watch/2', 'A garden walk', 'An allowed film', 'A playing film', 'An allowed song', 'A kept term']) assert.ok(text.includes(present), `${label}: ${present} does not print`);
        assert.equal(lines.filter((one) => one.text.includes('Page 2 of 3')).length, PRESENTATIONS.length, `${label}: a line for each list`);
        // No text lighter than the page's muted text, and none on a dark fill: on the paper, or with backgrounds on a light
        // Surface's.
        for (const one of lines) {
          assert.ok(lightnessOf(one.paper) >= (printBackground ? 200 : 250), `${label}: "${one.text}" prints on ${one.paper}`);
          assert.ok(lightnessOf(one.ink) <= muted + 24, `${label}: "${one.text}" prints in ${one.ink}, lighter than the muted text`);
        }
        t.diagnostic(`${label}: ${lines.length} lines on ${lines.at(-1).page} sheets`);
      }
    }
  } finally {
    await tab.close();
    await viewer.close();
  }
});

// The ink on each sheet of a PDF as pdf.js draws it at twice the size: the number of its pixels darker than mid-grey.
async function inkOf(viewer, pdf) {
  const tab = await viewer.newPage({ viewport: { width: 1000, height: 1300 } });
  try {
    await tab.route('**/sheet.pdf', (route) => route.fulfill({ body: pdf, contentType: 'application/pdf' }));
    await tab.goto('http://sheet.test/sheet.pdf');
    // pdf.js opens a document of a dozen sheets in seconds, and on a loaded machine in tens of them.
    await tab.waitForFunction(() => window.PDFViewerApplication?.pdfDocument, undefined, { timeout: 120000 });
    return await tab.evaluate(async () => {
      const documentOf = window.PDFViewerApplication.pdfDocument;
      const sheets = [];
      for (let number = 1; number <= documentOf.numPages; number++) {
        const page = await documentOf.getPage(number);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        await page.render({ canvasContext: context, viewport }).promise;
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        let dark = 0;
        for (let i = 0; i < data.length; i += 4) if (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2] < 128) dark += 1;
        sheets.push(dark);
      }
      return sheets;
    });
  } finally {
    await tab.close();
  }
}

test('Chromium\'s PDF without backgrounds prints a One-colour picture in one colour, in a dark band too, and a formula\'s enclosure, which draw by a background', { timeout: 300000, skip: !BROWSERS.some(([name]) => name === 'chromium') || !existsSync(firefox.executablePath()) }, async () => {
  const [, maker] = browsers.find(([name]) => name === 'chromium');
  const viewer = await firefox.launch({ firefoxUserPrefs: { 'pdfjs.disabled': false } });
  const tab = await maker.newPage();
  try {
    for (const mode of MODES) {
      await tab.goto(`${server.origin}/ink-${mode}.html`);
      const sheets = await inkOf(viewer, await tab.pdf({ format: 'A4', printBackground: false }));
      assert.equal(sheets.length, INKED.length + 1, `${mode} mode: a sheet for each`);
      // The circle, 12rem across at twice the size, is some 40,000 pixels; the stroke some 2,000.
      INKED.forEach((name, i) => assert.ok(sheets[i] > 1000, `${mode} mode: ${name} prints ${sheets[i]} dark pixels`));
      // And a picture with no transparency prints as itself, with no fill over it.
      assert.ok(sheets[INKED.length] < 100, `${mode} mode: a One-colour picture with no transparency prints ${sheets[INKED.length]} dark pixels`);
    }
  } finally {
    await tab.close();
    await viewer.close();
  }
});
