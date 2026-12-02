// The components a Konzilo site registers for this package's directives and post-list presentations, by name, each the
// package's own path, in the form konzilo({ directives, presentations }) takes them (docs/spec/konzilo.md, How a site takes
// its design). A site spreads them and adds its own, such as its form component; the core refuses a presentation its site
// description does not declare, so a site takes only those it declares.
const PACKAGE = '@kntnt/konzilo-design';

export const DESIGN_DIRECTIVES = Object.freeze({
  hero: `${PACKAGE}/directives/Hero.astro`,
  section: `${PACKAGE}/directives/Section.astro`,
  aside: `${PACKAGE}/directives/Aside.astro`,
  list: `${PACKAGE}/directives/List.astro`,
  cards: `${PACKAGE}/directives/Cards.astro`,
  accordion: `${PACKAGE}/directives/Accordion.astro`,
  tabs: `${PACKAGE}/directives/Tabs.astro`,
  toc: `${PACKAGE}/directives/Toc.astro`,
  choice: `${PACKAGE}/directives/Choice.astro`,
  eyebrow: `${PACKAGE}/directives/Eyebrow.astro`,
  small: `${PACKAGE}/directives/Small.astro`,
  breadcrumbs: `${PACKAGE}/directives/Breadcrumbs.astro`,
});

export const DESIGN_PRESENTATIONS = Object.freeze({
  cards: `${PACKAGE}/presentations/Cards.astro`,
  featured: `${PACKAGE}/presentations/Featured.astro`,
  filtered: `${PACKAGE}/presentations/Filtered.astro`,
  rows: `${PACKAGE}/presentations/Rows.astro`,
});

// What a site description names the directives by among a type's elements (docs/spec/konzilo.md, The directives and the
// presentations): each by its name, but the list, `list-directive`, since the core's Markdown list is `list`. A page and
// a canvas are bands, so every directive stands in them; an article and a report are a reading column, so those that
// stand in a column do.
const element = (name) => (name === 'list' ? 'list-directive' : name);
const IN_A_COLUMN = ['aside', 'list', 'accordion', 'tabs', 'choice', 'small'];
export const DESIGN_DIRECTIVE_ELEMENTS = Object.freeze({
  bands: Object.freeze(Object.keys(DESIGN_DIRECTIVES).map(element)),
  column: Object.freeze(Object.keys(DESIGN_DIRECTIVES).filter((name) => IN_A_COLUMN.includes(name)).map(element)),
});

// How a site description declares the presentations of DESIGN_PRESENTATIONS: each one's label and the options its
// component reads, in the package's British English.
const frozen = (value) => {
  if (Array.isArray(value)) return Object.freeze(value.map(frozen));
  return value && typeof value === 'object' ? Object.freeze(Object.fromEntries(Object.entries(value).map(([key, item]) => [key, frozen(item)]))) : value;
};
export const DESIGN_PRESENTATION_DECLARATIONS = frozen({
  cards: { label: 'Cards' },
  featured: { label: 'Featured' },
  filtered: { label: 'Filtered', options: { filters: { label: 'Filters', type: 'string', control: 'text' } } },
  rows: { label: 'Rows', options: { pictures: { label: 'Pictures', type: 'boolean', control: 'toggle' }, group: { label: 'Group', type: 'string', control: 'select', options: ['year'] } } },
});

// Where a site's description takes the declarations and the checks of the directives from.
export const DESIGN_COMPONENTS_FROM = `${PACKAGE}/directives/components.json`;
export const DESIGN_COMPONENT_CHECKS = `${PACKAGE}/directives/checks`;
