import schema from '../../schema/design-file.schema.json' with { type: 'json' };

// Validates the deliberately small JSON Schema vocabulary used by this schema.
// This is not a general-purpose JSON Schema implementation.
function validate(value, rule, path) {
  if (rule.$ref) return validate(value, schema.$defs[rule.$ref.split('/').at(-1)], path);
  const fail = (message) => { throw new TypeError(`${path}: ${message}`); };
  if (rule.const !== undefined && value !== rule.const) fail(`expected ${JSON.stringify(rule.const)}`);
  if (rule.enum && !rule.enum.includes(value)) fail('unsupported value');
  const type = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  if (rule.type && !(Array.isArray(rule.type) ? rule.type : [rule.type]).some((t) => t === type || (t === 'integer' && Number.isInteger(value)))) fail(`expected ${rule.type}`);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) fail('expected a finite number');
    if (value < (rule.minimum ?? -Infinity) || value > (rule.maximum ?? Infinity)) fail('out of range');
  }
  if (typeof value === 'string') {
    if (value.length < (rule.minLength ?? 0)) fail('empty value');
    if (rule.pattern && !new RegExp(rule.pattern).test(value)) fail('invalid format');
  }
  if (type === 'array' && rule.items) value.forEach((item, index) => validate(item, rule.items, `${path}[${index}]`));
  if (type === 'object') {
    for (const key of rule.required ?? []) if (!Object.hasOwn(value, key)) fail(`missing ${key}`);
    for (const [key, v] of Object.entries(value)) {
      if (Object.hasOwn(rule.properties ?? {}, key)) validate(v, rule.properties[key], `${path}.${key}`);
      else if (rule.additionalProperties === false) fail(`unknown property ${key}`);
      else if (typeof rule.additionalProperties === 'object') validate(v, rule.additionalProperties, `${path}.${key}`);
    }
    for (const [key, required] of Object.entries(rule.dependentRequired ?? {})) {
      if (Object.hasOwn(value, key)) for (const other of required) if (!Object.hasOwn(value, other)) fail(`${key} requires ${other}`);
    }
  }
}

// The shape of a design file, as this version reads it. It is raised only when that shape breaks, and the schema holds
// the number. `project.version` is a client's review version and `resolved.generator-version` the generator that made
// the values: neither says how to read the file.
export const DESIGN_FORMAT = schema.properties.format.const;

// Refuses a file of any other format, in words that say what to do. A file with no number is one from before there were
// numbers, and writing it once gives it one; a higher number is a file this version cannot know the shape of.
export function checkFormat(file) {
  const format = file?.format;
  if (format === DESIGN_FORMAT) return file;
  if (format === undefined) throw new Error(`This design file has no format number, and this version of the design system reads format ${DESIGN_FORMAT}. Run "konzilo-design resolve <file>", or make a change to it in the design tool, which writes the number.`);
  if (Number.isInteger(format) && format > DESIGN_FORMAT) throw new Error(`This design file is format ${format}, and this version of the design system reads format ${DESIGN_FORMAT}. Upgrade @kntnt/konzilo-design to a version that reads format ${format}.`);
  throw new Error(`This design file says its format is ${JSON.stringify(format)}, and this version of the design system reads format ${DESIGN_FORMAT}. Set "format" to ${DESIGN_FORMAT}, or make the file again in the design tool.`);
}

// The recipes by which the generator turns Inputs into Resolved values. Raise it by one in the same change as anything
// that makes a resolve give other values for the same Inputs, and rewrite the record of the example designs' values
// with `node scripts/recipes-record.js` (test/recipes.test.js holds both). Every resolve writes it into `resolved`, and
// a site's build refuses a file resolved by other recipes until it is resolved again.
export const RECIPES_VERSION = 1;

// A file resolved before there were recipe versions was resolved by the first.
export const recipesOf = (file) => file?.resolved?.['recipes-version'] ?? 1;

const resolveAgain = (name) => `npx konzilo-design resolve ${name}`;

// Refuses a file whose values other recipes made, older or newer, in words naming the file, both versions and the way
// out. Nothing is resolved here: what a site builds on is what its file holds. A value that is no whole number is left
// to the schema.
export function checkRecipes(file, name = '<file>') {
  const version = recipesOf(file);
  if (!Number.isInteger(version) || version === RECIPES_VERSION) return file;
  if (version < RECIPES_VERSION) throw new Error(`${name} was resolved by recipes version ${version}, and this version of @kntnt/konzilo-design resolves by recipes version ${RECIPES_VERSION}, which give other values for the same inputs, so nothing is built on the old ones. Run "${resolveAgain(name)}", or open it in the design tool and make a change, which saves the new values.`);
  throw new Error(`${name} was resolved by recipes version ${version}, which is newer than this version of @kntnt/konzilo-design knows: it resolves by recipes version ${RECIPES_VERSION}, so nothing is built on values it cannot make. Upgrade @kntnt/konzilo-design to a version that resolves by recipes version ${version}, or run "${resolveAgain(name)}" to resolve the file again by this version's recipes.`);
}

// For what resolves afresh whenever it draws, the Presentation and the Export for AI: one line that the file's own
// values came from other recipes than what was drawn, or null.
export function recipesNote(file, name = 'The design file') {
  const version = recipesOf(file);
  if (!file?.resolved || version === RECIPES_VERSION) return null;
  return `${name} was resolved by recipes version ${version}, ${version < RECIPES_VERSION ? 'older' : 'newer'} than this version's ${RECIPES_VERSION}, so what was drawn comes from recipes version ${RECIPES_VERSION}; the design file is left as it was.`;
}

// For whatever writes a file or reads only its inputs: a file with no number gets this version's, as a missing input
// gets its default, and any other is refused. The format stands first in the file.
export const withFormat = (file) => ({ format: DESIGN_FORMAT, ...(file.format === undefined ? file : checkFormat(file)) });

// Keys an earlier version wrote that this one no longer reads, each with what stands in its place. A file that still
// holds one is read as if it did not, with a warning, so that it keeps working until it is resolved again or saved in
// the design tool, which drop it. `table.caption-place` put a table's caption under the table (issue #60), until a
// table's title and its note each had a place of their own (issue #61).
const RETIRED = Object.freeze([
  ['table', 'caption-place', 'a table\'s caption always stands above it, and its note under it'],
]);

// Inputs or resolved values without the retired keys, and without a group they leave empty; the same object where they
// hold none.
export function withoutRetired(values) {
  if (!values || !RETIRED.some(([group]) => Object.hasOwn(values, group))) return values;
  const copy = { ...values };
  for (const [group, key] of RETIRED) {
    if (!Object.hasOwn(copy, group)) continue;
    const { [key]: retired, ...rest } = copy[group] ?? {};
    if (Object.keys(rest).length) copy[group] = rest;
    else delete copy[group];
  }
  return copy;
}

// One line for each retired key a design file holds, in its inputs or its resolved values.
export const retiredNotes = (file, name = 'The design file') => RETIRED
  .filter(([group, key]) => [file?.inputs, file?.resolved].some((values) => values?.[group] && Object.hasOwn(values[group], key)))
  .map(([group, key, instead]) => `${name} holds ${group}.${key}, which is no longer read: ${instead}. Resolve the file again, or make a change to it in the design tool, which takes the key out.`);

// Warns of each retired key a design file holds, in the same words wherever the file is read: the CLI, the design tool
// and `fromDesign`.
export function warnRetired(file, name, write = console.warn) {
  for (const note of retiredNotes(file, name)) write(`@kntnt/konzilo-design: ${note}`);
}

// The inputs as the generator reads them: checked, and without a retired key, so that what is returned can be resolved
// and written. Inputs that hold no retired key are returned as they are.
export function validateInputs(inputs) {
  const read = withoutRetired(inputs);
  validate(read, schema.$defs.inputs, 'inputs');
  return read;
}

export function validateDesignFile(file) {
  checkFormat(file);
  validate(file && { ...file, inputs: withoutRetired(file.inputs), resolved: withoutRetired(file.resolved) }, schema, 'design-file');
  return file;
}
