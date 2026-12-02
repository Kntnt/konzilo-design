// Each page of the report: its id, the components on it, its specimens and those behind its disclosure. The directives
// and the post lists' presentations stand among them, each by the components of its theme (issue #14). The design tool
// lists the same components, in the same order, and its preview shows each in a section named for it (catalogue.js).
export const componentPages = [
  ['header', ['Header'], ['header-a-menu'], []],
  ['footer', ['Footer'], ['footer'], []],
  ['page', ['Page'], ['page-layout', 'preview'], []],
  ['breadcrumbs', ['Breadcrumb Navigation'], ['breadcrumbs'], []],
  ['opening', ['Hero', 'Opening directive'], ['hero', 'directive-hero'], []],
  ['sections', ['Band', 'Section', 'Section directive', 'Text and Image', 'CTA Band', 'Key Figures', 'Logos'], ['band', 'section-pictures', 'directive-section', 'text-image', 'cta-band', 'logos'], ['text-image-start']],
  ['text', ['Body Text', 'Heading Group', 'Text role directives', 'Reading Area', 'Table of Contents', 'Table of contents directive', 'Accordion', 'Accordion directive', 'Quotation', 'Callout', 'Fact box directive', 'Table', 'Styled list directive', 'Tabs', 'Tabs directive', 'Choice directive'], ['body-text', 'directive-text-roles', 'reading-area', 'directive-toc', 'accordion', 'directive-accordion', 'quotation', 'callout', 'directive-aside', 'table', 'directive-lists', 'tabs', 'directive-tabs', 'directive-choice'], ['callout-more', 'accordion-more', 'table-more']],
  ['buttons', ['Button and Link Group', 'Link', 'Icon'], ['button-default', 'icon'], ['buttons', 'links']],
  ['cards', ['Card', 'Content Card and Content Row', 'Card Grid', 'Timeline', 'Cards directive'], ['card', 'card-person', 'content-card', 'timeline', 'directive-cards'], ['card-unplated', 'card-grid']],
  ['media', ['Figure', 'Video Player', 'Embed'], ['figure', 'embed'], []],
  ['finding', ['Content Loop', 'Post-list presentations', 'Visitor Filters', 'Pagination'], ['content-loop', 'post-lists', 'visitor-filters', 'search', 'pagination'], []],
  ['forms', ['Form', 'Field', 'Consent Banner'], ['form', 'consent-banner'], ['form-more', 'form-states', 'form-brand']],
];

// A specimen of the directives or the post lists' presentations (specimens/Directives.astro).
export const isDirectiveSpecimen = (id) => id.startsWith('directive-') || id === 'post-lists';

// What frames every page comes first, and then what can stand on one.
export const FRAME_PAGES = ['header', 'footer', 'page', 'breadcrumbs'];

// The Shadow page's scenes, one for each shadow a site shows, named for it: `specimens/Shadow.astro`.
export const SHADOW_SCENES = ['header', 'panel', 'page', 'box', 'box-lifted'];

export const ids = [...new Set([
  'preview',
  'article',
  'space-section',
  ...SHADOW_SCENES.map((name) => `shadow-${name}`),
  ...componentPages.flatMap(([, , defaults, variants]) => [...defaults, ...variants]),
])];

export function pageList() {
  const groups = [
    ['start', ['start']],
    ['colour', ['colour-scale', 'colour-together']],
    ['typography', ['main-typeface', 'type-scale', 'other-typefaces', 'typography-use']],
    ['space', ['space', 'corners', 'shadow']],
    ['frame', FRAME_PAGES],
    ['components', componentPages.map(([id]) => id).filter((id) => !FRAME_PAGES.includes(id))],
    ['details', ['details']],
    ['comments', ['comments']],
  ];
  return groups.flatMap(([chapter, entries]) => entries.map((id) => ({
    id,
    chapter,
    catalog: componentPages.find(([name]) => name === id)?.[1] || [],
  })));
}
