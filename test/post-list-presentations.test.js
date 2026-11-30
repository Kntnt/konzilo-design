// The presentations of a post list (src/presentations/): teasers from posts in the shape the Konzilo core hands a
// presentation, `{ entry, url }` with the entry's data as its content collection holds it, the pager written from the
// core's data as its Pager.astro writes it, and a filtered list's rows and keys, with the core's `list` and without it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pageContext } from '../src/directives/render/context.js';
import { filterRowsOf, ownSummary, pagerHtml, presentationHtml, teaserCard, teaserOf, teaserRow, termsOf } from '../src/presentations/teasers.js';
import { render } from './helpers/render.js';
import { iconHtml } from '../src/directives/icons.js';
import { teaserPictures } from '../src/konzilo/images.js';
import { testDesign } from './helpers/konzilo-body.js';

const ref = (collection, id) => ({ collection, id });
const NAMES = { 'categories/guides': 'Guides', 'categories/news': 'News', 'topics/soil': 'Soil', 'topics/tools': 'Tools', 'topics/water': 'Water', 'authors/a-writer': 'A. Writer' };
// Astro's getEntry() for the terms, and its getImage() for a picture, as the presentation's component hands them.
const getEntry = async ({ collection, id }) => ({ id, collection, data: { name: NAMES[`${collection}/${id}`] } });
const getImage = async ({ src, widths }) => ({ src: `/_astro/${src.name}.webp`, srcSet: { attribute: widths.map((width) => `/_astro/${src.name}-${width}.webp ${width}w`).join(', ') }, attributes: { width: 1200, height: 800 } });
const article = (id, data) => ({ entry: { id, collection: 'articles', data: { title: id, ...data } }, url: `/${id}/` });
const POSTS = [
  article('soil', { headline: 'Know your soil', date: new Date('2026-10-01T08:00:00Z'), excerpt: 'What  lies\nbelow.', category: [ref('categories', 'guides')], topics: [ref('topics', 'soil')], image: { src: { name: 'soil', width: 1200, height: 800 }, alt: 'A spade in soil' } }),
  article('tools', { headline: 'The right tools', date: new Date('2026-09-14T08:00:00Z'), teaser: { text: 'Fewer, better.' }, category: [ref('categories', 'guides')], topics: [ref('topics', 'tools'), ref('topics', 'soil')] }),
  article('water', { headline: 'Water early', standfirst: 'Before the heat.', eyebrow: 'A note', topics: [ref('topics', 'water')] }),
];
const context = (options) => pageContext({ design: testDesign(), title: 'T', warn: () => {}, ...options });

test('a teaser takes the core\'s summary, the category\'s name or else the eyebrow, and the teaser\'s own headline and picture first', async () => {
  assert.equal(ownSummary({ excerpt: '  ', teaser: { text: 'Teaser\n text' }, standfirst: 'Standfirst' }), 'Teaser text');
  assert.equal(ownSummary({ standfirst: 'Standfirst' }), 'Standfirst');
  assert.equal(ownSummary({ description: 'Not a summary' }), '');
  // Its picture in the widths and with the sizes the presentation gives it (test/image-sizes.test.js holds them).
  assert.deepEqual(await teaserOf(POSTS[0], { getEntry, getImage, taxonomies: ['topics'], picture: { widths: [360, 509, 720], sizes: '(min-width: 40rem) 20rem, 100vw' } }), {
    href: '/soil/', headline: 'Know your soil', text: 'What lies below.', label: 'Guides',
    picture: { src: '/_astro/soil.webp', srcset: '/_astro/soil-360.webp 360w, /_astro/soil-509.webp 509w, /_astro/soil-720.webp 720w', sizes: '(min-width: 40rem) 20rem, 100vw', width: 1200, height: 800, alt: 'A spade in soil', loading: 'lazy', decoding: 'async' },
    terms: { topics: ['soil'] },
  });
  const water = await teaserOf(POSTS[2], { getEntry });
  assert.deepEqual([water.label, water.text, water.picture], ['A note', 'Before the heat.', null]);
  const own = await teaserOf({ entry: { data: { title: 'T', headline: 'H', teaser: { headline: 'Teaser headline', image: { src: '/public/p.webp', alt: 'P' } } } }, url: null });
  assert.deepEqual([own.headline, own.picture, own.href], ['Teaser headline', { src: '/public/p.webp', alt: 'P' }, null]);
  // The core's `list` names the terms, so no entry is read.
  const listed = await teaserOf(POSTS[0], { list: { terms: { category: [{ id: 'guides', name: 'Our guides', count: 2 }] } } });
  assert.equal(listed.label, 'Our guides');
  // A taxonomy of a site's own, held under another field, is found by its collection.
  assert.deepEqual(termsOf({ data: { region: [ref('regions', 'north')] } }, 'regions'), [ref('regions', 'north')]);
  assert.deepEqual(termsOf({ data: { places: [ref('categories', 'x')] } }, 'category'), [ref('categories', 'x')]);
});

test('a teaser card is a link as a whole on its plate, and without an address an open card', () => {
  const teaser = { href: '/a/', headline: 'A <headline>', text: 'Its text.', label: 'A category', picture: { src: '/a.webp', alt: 'A' }, terms: {} };
  assert.equal(teaserCard(teaser), '<article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture" src="/a.webp" alt="A"><p class="kn-card-eyebrow" data-kn-type="label">A category</p><h3 class="kn-card-heading" data-kn-type="heading-5"><a class="kn-card-link" href="/a/">A &lt;headline&gt;</a></h3><p class="kn-card-text" data-kn-type="small">Its text.</p></article>');
  assert.match(teaserCard(teaser, { ground: 'raised', type: 'heading-3' }), /data-kn-surface="page".*data-kn-type="heading-3"/);
  assert.equal(teaserCard({ ...teaser, href: null, picture: null, label: undefined, text: '' }), '<article class="kn-card"><h3 class="kn-card-heading" data-kn-type="heading-5">A &lt;headline&gt;</h3></article>');
});

test('the pager is the core\'s markup from its data, and none for a list of one page', () => {
  const pager = {
    label: 'Pages',
    items: [{ number: 1, url: '/news/', label: 'Page 1', current: false }, { gap: true }, { number: 4, url: '/news/page/4/', label: 'Page 4', current: true }, { number: 9, url: '/news/page/9/', label: 'Page 9', current: false }],
    previous: { url: '/news/page/3/', label: 'Previous page' },
    next: { url: '/news/page/5/', label: 'Next page' },
  };
  // As Pager.astro writes it, but for the white space between its elements.
  assert.equal(pagerHtml(pager), '<nav class="konzilo-pager" aria-label="Pages"><ul><li class="konzilo-pager-previous"><a href="/news/page/3/" rel="prev">Previous page</a></li><li><a href="/news/" aria-label="Page 1">1</a></li><li class="konzilo-pager-gap" aria-hidden="true">…</li><li><a href="/news/page/4/" aria-label="Page 4" aria-current="page">4</a></li><li><a href="/news/page/9/" aria-label="Page 9">9</a></li><li class="konzilo-pager-next"><a href="/news/page/5/" rel="next">Next page</a></li></ul></nav>');
  assert.equal(pagerHtml({ ...pager, items: [pager.items[0]] }), '');
  assert.equal(pagerHtml(null), '');
});

test('cards and featured write one root, the mark on it, the pager after the cards, and the list\'s text where nothing matches', async () => {
  const ctx = context();
  const pager = { label: 'Pages', items: [{ number: 1, url: '/', label: 'Page 1', current: true }, { number: 2, url: '/page/2/', label: 'Page 2', current: false }], previous: null, next: { url: '/page/2/', label: 'Next page' } };
  const cards = await presentationHtml('cards', { posts: POSTS, options: {}, empty: 'Nothing yet.', pager, 'data-konzilo-block': '2.1' }, ctx, { getEntry, getImage });
  assert.match(cards, /^<div data-konzilo-block="2\.1" class="kn-post-list" data-kn-presentation="cards"><div class="kn-card-grid kn-cards">(<article class="kn-card" data-kn-surface="raised">.*?<\/article>){3}<\/div><nav class="konzilo-pager" aria-label="Pages">.*<\/nav><\/div>$/);
  const featured = await presentationHtml('featured', { posts: POSTS, options: {} }, ctx, { getEntry, getImage });
  assert.match(featured, /^<div class="kn-post-list" data-kn-presentation="featured"><div class="kn-featured"><article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture" src="\/_astro\/soil\.webp" srcset="[^"]+" sizes="[^"]+"[^>]*><p class="kn-card-eyebrow" data-kn-type="label">Guides<\/p><h3 class="kn-card-heading" data-kn-type="heading-3">/);
  // The latest post's picture in the widths and sizes of its place in the list, of 3:2, up to 2036 px, its master's
  // 1200 px in place of those wider.
  const [latest] = teaserPictures(ctx.design.resolved, 'featured', POSTS.length, [1.5]);
  assert.deepEqual(latest.widths, [360, 509, 720, 1018, 1440, 2036]);
  assert.ok(featured.includes(`srcset="${[360, 509, 720, 1018, 1200].map((width) => `/_astro/soil-${width}.webp ${width}w`).join(', ')}" sizes="${latest.sizes}"`));
  assert.equal((featured.match(/data-kn-type="heading-5"/g) ?? []).length, 2);
  assert.equal(await presentationHtml('filtered', { posts: [], options: {}, empty: 'Nothing yet.', 'data-konzilo-block': '4' }, ctx), '<div data-konzilo-block="4" class="kn-post-list" data-kn-presentation="filtered"><p>Nothing yet.</p></div>');
  await assert.rejects(presentationHtml('table', { posts: [] }, ctx), /no presentation table/);
});

test('a presentation given the place its list stands in makes its teasers\' pictures in that place\'s widths and sizes, and given none or one it does not know, in the widest place\'s (issue #47)', async () => {
  const lost = [];
  const ctx = context({ warn: (message) => lost.push(message) });
  const r = ctx.design.resolved;
  // The latest post of `featured` beside a section's photo: drawn at most 36rem wide, so made up to 1440 px, where the
  // widest place a list stands in asks for 2036 px; the master's 1200 px stands in place of the widths above it.
  const pictureOf = (html) => /<img class="kn-card-picture" src="[^"]+" srcset="([^"]+)" sizes="([^"]+)"/.exec(html).slice(1);
  const [beside] = teaserPictures(r, 'featured', POSTS.length, [1.5], { place: 'beside' });
  assert.deepEqual(beside.widths, [360, 509, 720, 1018, 1440]);
  const placed = await presentationHtml('featured', { posts: POSTS, options: {}, place: 'beside' }, ctx, { getEntry, getImage });
  assert.deepEqual(pictureOf(placed), [[360, 509, 720, 1018, 1200].map((width) => `/_astro/soil-${width}.webp ${width}w`).join(', '), beside.sizes]);
  // An item hands the parts a list stands within, and an accordion's answer its accordion's place.
  for (const place of [{ within: ['tabs'] }, { accordion: 'narrow', questions: true }]) {
    const html = await presentationHtml('cards', { posts: POSTS, options: {}, place }, ctx, { getEntry, getImage });
    assert.equal(pictureOf(html)[1], teaserPictures(r, 'cards', POSTS.length, [1.5], { place })[0].sizes, JSON.stringify(place));
  }
  // Given none, the widest place's, as before; given one of a site's own, too, with a warning.
  const [widest] = teaserPictures(r, 'featured', POSTS.length, [1.5]);
  const none = await presentationHtml('featured', { posts: POSTS, options: {} }, ctx, { getEntry, getImage });
  assert.deepEqual(pictureOf(none)[1], widest.sizes);
  assert.deepEqual(lost, []);
  for (const place of ['sidebar', { columns: 2 }, { accordion: 'columns' }, { within: ['sidebar'] }]) {
    assert.equal(await presentationHtml('featured', { posts: POSTS, options: {}, place }, ctx, { getEntry, getImage }), none, JSON.stringify(place));
  }
  assert.equal(lost.length, 4);
  assert.match(lost[0], /^a post list's presentation featured was given the place "sidebar", which is none of this package's: it makes its teasers' pictures for the widest place a list stands in$/);
});

test('a filtered list\'s rows stand in a fixed order, the page\'s own left out, with topics where none is chosen', () => {
  assert.deepEqual(filterRowsOf('search topics category'), { taxonomies: ['category', 'topics'], search: true });
  assert.deepEqual(filterRowsOf('regions topics search category'), { taxonomies: ['category', 'topics', 'regions'], search: true });
  assert.deepEqual(filterRowsOf(undefined), { taxonomies: ['topics'], search: false });
  assert.deepEqual(filterRowsOf('category topics search', { taxonomy: 'category', term: 'guides' }), { taxonomies: ['topics'], search: true });
  assert.deepEqual(filterRowsOf('search'), { taxonomies: [], search: true });
});

test('a filtered list with the core\'s list: rows of its terms over every page, the count of all, and what a search sends', async () => {
  const list = {
    type: { name: 'article', label: 'Article', plural: 'Articles' },
    total: 17,
    terms: {
      category: [{ id: 'news', name: 'News', count: 3, url: '/category/news/' }, { id: 'guides', name: 'Guides', count: 14, url: '/category/guides/' }],
      topics: [{ id: 'water', name: 'Water', count: 2 }, { id: 'soil', name: 'Soil', count: 9 }, { id: 'tools', name: 'Tools', count: 9 }],
    },
    search: '/search/',
  };
  const html = await presentationHtml('filtered', { posts: POSTS, options: { filters: 'topics search category' }, list }, context(), { getEntry, getImage });
  const form = /<form class="kn-visitor-filters"[^>]*>.*<\/form>/s.exec(html)[0];
  assert.equal(form, [
    '<form class="kn-visitor-filters" role="search" method="get" action="/search/"><input type="hidden" name="type" value="article"><div class="kn-visitor-filter-panel">',
    '<fieldset class="kn-visitor-filter-group"><legend>Category</legend><div class="kn-visitor-filter-toggles">',
    '<label class="kn-pill"><input type="checkbox" name="category" value="guides" aria-controls="posts-1" data-kn-match="1-1">Guides</label>',
    '<label class="kn-pill"><input type="checkbox" name="category" value="news" aria-controls="posts-1" data-kn-match="1-2">News</label></div></fieldset>',
    '<fieldset class="kn-visitor-filter-group"><legend>Topic</legend><div class="kn-visitor-filter-toggles">',
    '<label class="kn-pill"><input type="checkbox" name="topics" value="soil" aria-controls="posts-1" data-kn-match="2-1">Soil</label>',
    '<label class="kn-pill"><input type="checkbox" name="topics" value="tools" aria-controls="posts-1" data-kn-match="2-2">Tools</label>',
    '<label class="kn-pill"><input type="checkbox" name="topics" value="water" aria-controls="posts-1" data-kn-match="2-3">Water</label></div></fieldset>',
    `<div class="kn-field kn-visitor-filter-search"><label class="kn-field-label" for="posts-1-search">Search</label><div class="kn-visitor-filter-input">${iconHtml('search')}<input class="kn-field-control" id="posts-1-search" name="q" type="search"></div></div>`,
    '<button class="kn-button kn-visitor-filter-submit" type="submit" data-kn-variant="outline">Search</button></div>',
    '<p class="kn-visitor-filter-count" data-kn-type="small">Showing 3 of 17 articles</p></form>',
  ].join(''));
  const cards = [...html.matchAll(/<article class="kn-card"([^>]*)>/g)].map((match) => match[1]);
  assert.deepEqual(cards, [
    ' data-kn-surface="raised" data-kn-item data-kn-matches="1-1 2-1"',
    ' data-kn-surface="raised" data-kn-item data-kn-matches="1-1 2-1 2-2"',
    ' data-kn-surface="raised" data-kn-item data-kn-matches="2-3"',
  ]);
  assert.match(html, /<div class="kn-card-grid kn-cards" id="posts-1">/);
  // On a category's page its row is left out, and a search keeps to the category.
  const settled = await presentationHtml('filtered', { posts: POSTS, options: { filters: 'category topics search' }, list, settled: { taxonomy: 'category', term: 'guides' } }, context(), { getEntry, getImage });
  assert.match(settled, /<input type="hidden" name="type" value="article"><input type="hidden" name="category" value="guides"><div class="kn-visitor-filter-panel"><fieldset class="kn-visitor-filter-group"><legend>Topic<\/legend>/);
  assert.doesNotMatch(settled, /<legend>Category/);
  // Pills alone: no search, no hidden field, a form to the page itself, an empty action, and "Show".
  const pills = await presentationHtml('filtered', { posts: POSTS, options: {}, list }, context({ words: { show: 'Visa', taxonomies: { topics: 'Ämnen' } } }), { getEntry, getImage });
  assert.match(pills, /<form class="kn-visitor-filters" role="search" method="get" action><div class="kn-visitor-filter-panel"><fieldset class="kn-visitor-filter-group"><legend>Ämnen<\/legend>.*<button[^>]*>Visa<\/button>/);
});

test('a filtered list without the core\'s list does the best its page\'s posts allow', async () => {
  const warned = [];
  const ctx = context({ search: '/search/', types: { articles: { name: 'article', plural: 'Articles' } }, warn: (message) => warned.push(message) });
  const html = await presentationHtml('filtered', { posts: POSTS, options: { filters: 'category topics authors regions search' } }, ctx, { getEntry, getImage });
  // The terms of the posts on the page, the most posts first, then by name, read from their entries.
  assert.match(html, /<legend>Category<\/legend><div class="kn-visitor-filter-toggles"><label class="kn-pill"><input type="checkbox" name="category" value="guides"[^>]*>Guides<\/label><\/div>/);
  assert.match(html, /<legend>Topic<\/legend><div class="kn-visitor-filter-toggles"><label class="kn-pill"><input[^>]*value="soil"[^>]*>Soil<\/label><label class="kn-pill"><input[^>]*value="tools"[^>]*>Tools<\/label><label class="kn-pill"><input[^>]*value="water"[^>]*>Water<\/label>/);
  assert.match(html, /action="\/search\/"><input type="hidden" name="type" value="article">/);
  assert.match(html, /Showing 3 articles<\/p>/);
  // At most three rows of pills, as the stylesheet knows; the fourth is left out, saying so. Authors and regions have none here.
  assert.equal(warned.length, 1);
  assert.match(warned[0], /at most 3 rows of pills/);
  // No search page known: the search row is left out, saying so, and the plural is the site's word.
  const lost = [];
  const plain = await presentationHtml('filtered', { posts: POSTS, options: { filters: 'topics search' } }, context({ warn: (message) => lost.push(message), words: { posts: 'inlägg' } }), { getEntry });
  assert.doesNotMatch(plain, /kn-visitor-filter-search|type="hidden"/);
  assert.match(plain, /Showing 3 inlägg/);
  assert.match(lost[0], /neither the core nor designPage\(Astro, \{ search \}\)/);
  // One post is counted in the singular, by the type's label.
  const one = await presentationHtml('filtered', { posts: POSTS.slice(0, 1), options: {} }, context({ types: { articles: { name: 'article', label: 'Article', plural: 'Articles' } } }), { getEntry });
  assert.match(one, /Showing 1 article<\/p>/);
  assert.match(await presentationHtml('filtered', { posts: POSTS.slice(0, 1), options: {} }, context(), { getEntry }), /Showing 1 post<\/p>/);
});

test('a list that asked for one post draws its teaser across its row in cards and featured, and every other lone teaser keeps its column (issue #17)', async () => {
  const ctx = context();
  const r = ctx.design.resolved;
  const [soil] = POSTS;
  // The number asked for, from the core's total over every page: one post shown of more it matches was asked for alone.
  for (const name of ['cards', 'featured']) {
    const html = await presentationHtml(name, { posts: [soil], options: {}, list: { total: 3 } }, ctx, { getEntry, getImage });
    const wrapper = name === 'cards' ? '<div class="kn-card-grid kn-cards">' : '<div class="kn-featured">';
    assert.match(html, new RegExp(`^<div class="kn-post-list" data-kn-presentation="${name}" data-kn-number="1">${wrapper}<article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture"[^>]*><div class="kn-card-body"><p class="kn-card-eyebrow" data-kn-type="label">Guides</p><h3 class="kn-card-heading" data-kn-type="heading-3"><a class="kn-card-link" href="/soil/">Know your soil</a></h3><p class="kn-card-text" data-kn-type="small">What lies below.</p></div></article></div></div>$`), name);
    const [one] = teaserPictures(r, name, 1, [1.5], { number: 1 });
    assert.match(html, new RegExp(`sizes="${one.sizes.replace(/[()]/g, '\\$&')}"`), name);
    assert.notEqual(one.sizes, teaserPictures(r, name, 1, [1.5])[0].sizes, name);
  }
  // Where the core hands no number in its list, as a core before Konzilo 0.15.0: a page past the first, as many shown as
  // its number before it.
  const page = (current, next) => ({ label: 'Pages', items: [1, 2, 3].map((number) => ({ number, url: `/${number}/`, label: `Page ${number}`, current: number === current })), previous: null, next: next ? { url: '/next/', label: 'Next' } : null });
  assert.match(await presentationHtml('cards', { posts: [soil], options: {}, list: { total: 3 }, pager: page(3, false) }, ctx, { getEntry, getImage }), /data-kn-number="1"/);
  // Filtered keeps its column; and so does a list that asked for more and found one, or whose number no one can tell,
  // one post of one, which it draws as before; and an option `number`, which no core hands.
  for (const props of [{ list: { total: 1 } }, {}, { list: { total: 7 }, pager: page(3, false) }, { options: { number: 1 } }]) {
    const html = await presentationHtml('cards', { posts: [soil], options: {}, ...props }, ctx, { getEntry, getImage });
    assert.match(html, /^<div class="kn-post-list" data-kn-presentation="cards"><div class="kn-card-grid kn-cards"><article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture"[^>]*><p class="kn-card-eyebrow"[^>]*>Guides<\/p><h3 class="kn-card-heading" data-kn-type="heading-5">/, JSON.stringify(props));
    assert.ok(html.includes(`sizes="${teaserPictures(r, 'cards', 1, [1.5])[0].sizes}"`), JSON.stringify(props));
  }
  const filtered = await presentationHtml('filtered', { posts: [soil], options: {}, list: { total: 3 } }, ctx, { getEntry, getImage });
  assert.doesNotMatch(filtered, /data-kn-number|kn-card-body/);
});

test('a list draws its teaser across its row where the core\'s list.number says it asked for one post, whatever it matches, and keeps its column where it asked for more (issue #53)', async () => {
  const ctx = context();
  const [soil] = POSTS;
  const page = (current, next) => ({ label: 'Pages', items: [1, 2, 3].map((number) => ({ number, url: `/${number}/`, label: `Page ${number}`, current: number === current })), previous: null, next: next ? { url: '/next/', label: 'Next' } : null });
  // Asked for one: one post of one, one of many, and the last of three pages, each across its row in cards and featured.
  for (const name of ['cards', 'featured']) for (const props of [{ list: { number: 1, total: 1 } }, { list: { number: 1, total: 5 } }, { list: { number: 1, total: 3 }, pager: page(3, false) }]) {
    const html = await presentationHtml(name, { posts: [soil], options: {}, ...props }, ctx, { getEntry, getImage });
    assert.match(html, new RegExp(`^<div class="kn-post-list" data-kn-presentation="${name}" data-kn-number="1"><div class="[^"]+"><article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture"[^>]*><div class="kn-card-body">`), `${name} ${JSON.stringify(props)}`);
  }
  // Asked for more and found one, on its only page or the last of several, its column; and one shown of four by a list
  // that asked for two, where the guess would have said one.
  for (const name of ['cards', 'featured']) for (const props of [{ list: { number: 3, total: 1 } }, { list: { number: 10, total: 1 } }, { list: { number: 3, total: 7 }, pager: page(3, false) }, { list: { number: 2, total: 4 } }]) {
    const html = await presentationHtml(name, { posts: [soil], options: {}, ...props }, ctx, { getEntry, getImage });
    assert.match(html, new RegExp(`^<div class="kn-post-list" data-kn-presentation="${name}"><div class="[^"]+"><article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture"[^>]*><p class="kn-card-eyebrow"`), `${name} ${JSON.stringify(props)}`);
  }
  // Filtered keeps its column though it asked for one.
  assert.doesNotMatch(await presentationHtml('filtered', { posts: [soil], options: {}, list: { number: 1, total: 1 } }, ctx, { getEntry, getImage }), /data-kn-number|kn-card-body/);
});

// ---------- rows (issue #12) ----------

test('rows draws each post as Content Row draws it: its label over its headline, which is the row\'s link, its date in the site\'s words and its teaser text, with no picture', async () => {
  const pager = { label: 'Pages', items: [{ number: 1, url: '/', label: 'Page 1', current: true }, { number: 2, url: '/page/2/', label: 'Page 2', current: false }], previous: null, next: { url: '/page/2/', label: 'Next page' } };
  const html = await presentationHtml('rows', { posts: POSTS, options: { pictures: false }, empty: 'Nothing yet.', pager, 'data-konzilo-block': '3' }, context(), { getEntry, getImage });
  const row = (body) => `<li class="kn-content-item"><article class="kn-content-row" data-kn-image-ratio="3:2"><div class="kn-content-body">${body}</div></article></li>`;
  const label = (text) => `<p class="kn-content-meta" data-kn-type="label" data-kn-meta="1" data-kn-separator="dot"><span class="kn-content-meta-item">${text}</span></p>`;
  const date = (datetime, text) => `<p class="kn-content-meta" data-kn-type="label" data-kn-meta="2" data-kn-separator="dot"><span class="kn-content-meta-item" data-kn-meta-kind="date"><time datetime="${datetime}">${text}</time></span></p>`;
  const heading = (href, text) => `<h3 class="kn-content-heading" data-kn-type="heading-5"><a class="kn-content-link" href="${href}">${text}</a></h3>`;
  const text = (words) => `<p class="kn-content-text" data-kn-type="small">${words}</p>`;
  assert.equal(html.replace(/<nav class="konzilo-pager".*<\/nav>/, '<nav/>'), '<div data-konzilo-block="3" class="kn-post-list" data-kn-presentation="rows"><ul class="kn-content-items kn-content-rows" role="list">'
    + row(label('Guides') + heading('/soil/', 'Know your soil') + date('2026-10-01T08:00:00.000Z', '1 October 2026') + text('What lies below.'))
    + row(label('Guides') + heading('/tools/', 'The right tools') + date('2026-09-14T08:00:00.000Z', '14 September 2026') + text('Fewer, better.'))
    + row(label('A note') + heading('/water/', 'Water early') + text('Before the heat.'))
    + '</ul><nav/></div>');
  assert.match(html, /<\/ul><nav class="konzilo-pager" aria-label="Pages">.*<\/nav><\/div>$/);
  // The date in the site's words, which a site gives in its language; and a list that matches nothing, its text.
  const swedish = await presentationHtml('rows', { posts: POSTS.slice(0, 1), options: {} }, context({ words: { date: (day) => new Intl.DateTimeFormat('sv-SE', { dateStyle: 'long', timeZone: 'UTC' }).format(day) } }), { getEntry });
  assert.match(swedish, /<time datetime="2026-10-01T08:00:00.000Z">1 oktober 2026<\/time>/);
  assert.equal(await presentationHtml('rows', { posts: [], options: {}, empty: 'Nothing yet.' }, context()), '<div class="kn-post-list" data-kn-presentation="rows"><p>Nothing yet.</p></div>');
});

test('a post with no address is a row without a link, and a list that asked for one post keeps its row', async () => {
  const open = { entry: { id: 'event', collection: 'events', data: { title: 'An open day', date: '2026-11-02T09:00:00Z', image: { src: { name: 'day', width: 1200, height: 800 }, alt: 'A gate' } } }, url: null };
  for (const pictures of [false, true]) {
    const html = await presentationHtml('rows', { posts: [open], options: { pictures }, list: { number: 1, total: 1 } }, context(), { getEntry, getImage });
    assert.doesNotMatch(html, /<a\b|data-kn-number/, String(pictures));
    assert.match(html, /<h3 class="kn-content-heading" data-kn-type="heading-5">An open day<\/h3><p class="kn-content-meta" data-kn-type="label" data-kn-meta="2" data-kn-separator="dot"><span class="kn-content-meta-item" data-kn-meta-kind="date"><time datetime="2026-11-02T09:00:00.000Z">2 November 2026<\/time><\/span><\/p><\/div><\/article>/, String(pictures));
  }
});

test('rows with the option pictures start each row with its teaser picture, small, made in the widths and sizes a row draws it at, and a post without one with Content Row\'s plate', async () => {
  const ctx = context();
  const r = ctx.design.resolved;
  for (const place of [undefined, 'beside']) {
    const html = await presentationHtml('rows', { posts: POSTS, options: { pictures: true }, place }, ctx, { getEntry, getImage });
    const [drawn] = teaserPictures(r, 'rows', POSTS.length, [1.5], { place });
    assert.equal((html.match(/<article class="kn-content-row"/g) ?? []).length, 3);
    // The first post's picture, linked as its heading is, hidden from a screen reader, which reads the heading.
    assert.ok(html.includes(`<article class="kn-content-row" data-kn-image-ratio="3:2"><a class="kn-content-picture" href="/soil/" aria-hidden="true" tabindex="-1"><img src="/_astro/soil.webp" srcset="${drawn.widths.map((width) => `/_astro/soil-${width}.webp ${width}w`).join(', ')}" sizes="${drawn.sizes}" width="1200" height="800" alt loading="lazy" decoding="async"></a><div class="kn-content-body"><p class="kn-content-meta"`), String(place));
    // The others have none: Content Row's plate.
    assert.equal((html.match(/<article class="kn-content-row" data-kn-image-ratio="3:2"><div class="kn-content-picture" data-kn-placeholder aria-hidden="true"><\/div><div class="kn-content-body">/g) ?? []).length, 2, String(place));
  }
  // A picture far smaller than a card's: 14rem at most beside its words.
  const [row] = teaserPictures(r, 'rows', 3, [1.5], { place: 'across' });
  assert.match(row.sizes, /14rem/);
  // Given as text, as a template may hand it.
  assert.match(await presentationHtml('rows', { posts: POSTS, options: { pictures: 'true' } }, ctx, { getEntry, getImage }), /kn-content-picture/);
});

test('a row of rows is Content Row\'s markup, as ContentRow.astro writes it from the same parts', async () => {
  // Astro writes the white space of its template between tags, and an empty alternative as alt="".
  const same = (html) => html.replace(/>\s+</g, '><').replace(/>\s+/g, '>').replace(/\s+</g, '<').replace(/ alt=""/g, ' alt');
  const words = context().words;
  const date = new Date('2026-10-01T08:00:00Z');
  const picture = { src: '/_astro/soil.webp', srcset: '/_astro/soil-360.webp 360w, /_astro/soil-720.webp 720w', sizes: '14rem', width: 1200, height: 800, alt: 'A spade', loading: 'lazy', decoding: 'async' };
  const teaser = { href: '/soil/', headline: 'Know <your> soil', text: 'What lies below.', label: 'Guides', picture, terms: {} };
  const parts = { title: 'Know <your> soil', href: '/soil/', meta1: [{ text: 'Guides' }], meta2: [{ text: '1 October 2026', datetime: date.toISOString(), kind: 'date' }], text: 'What lies below.' };
  for (const [pictures, given] of [[false, picture], [true, picture], [true, null]]) {
    const row = teaserRow({ ...teaser, picture: given }, { date, pictures, words });
    assert.equal(same(row), same(await render('ContentRow', { ...parts, images: pictures, picture: given ?? undefined })), `${pictures} ${!!given}`);
  }
});

test('rows without pictures read no post\'s image, whose original Astro\'s build would keep wherever its address is read', async () => {
  let read = 0;
  const image = { alt: 'A spade', get src() { read += 1; return { name: 'soil', width: 1200, height: 800 }; } };
  const post = { entry: { id: 'soil', collection: 'articles', data: { title: 'Soil', image } }, url: '/soil/' };
  await presentationHtml('rows', { posts: [post], options: {} }, context(), { getEntry, getImage });
  assert.equal(read, 0);
  await presentationHtml('rows', { posts: [post], options: { pictures: true } }, context(), { getEntry, getImage });
  assert.ok(read > 0);
});
