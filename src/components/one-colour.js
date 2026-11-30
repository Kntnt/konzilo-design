// A picture drawn in one colour by its own shape (one-colour.css): the attributes of the element round its <img>,
// which name the picture as the mask's source. A card's symbol is drawn so (docs/spec/directives.md, `symbol="item"`
// and `symbol="heading"`), and any other picture a design draws in one colour may be.

// A CSS string of any text: a quotation mark and a backslash escaped, and a line break as its code point.
const cssString = (text) => `"${String(text).replace(/[\\"]/g, '\\$&').replace(/\r\n|[\n\r\f]/g, '\\a ')}"`;

// An address a browser reads the same from a page and from a stylesheet: one with a scheme, or from the root or the host.
// One relative to the page it would read from the folder of the stylesheet that uses the custom property.
const SETTLED = /^(?:[a-z][a-z\d+.-]*:|\/)/i;

/**
 * The attributes that draw the picture at `src` in one colour, with the classes and the style given: the class
 * `kn-one-colour` and the custom property `--kn-one-colour-shape`. Without a `src`, or with one relative to the page,
 * the attributes stay as they are, and the picture is drawn as its file.
 * @param {string | undefined} src The picture's address, as the <img> inside has it.
 * @param {{ class?: string, style?: string, [name: string]: unknown }} [attributes]
 */
export function oneColour(src, { class: own, style, ...rest } = {}) {
  if (typeof src !== 'string' || !SETTLED.test(src)) return { ...(own === undefined ? {} : { class: own }), ...(style === undefined ? {} : { style }), ...rest };
  return {
    ...rest,
    class: [own, 'kn-one-colour'].filter(Boolean).join(' '),
    style: [style, `--kn-one-colour-shape: url(${cssString(src)})`].filter(Boolean).join('; '),
  };
}

/**
 * The narrowest version a `srcset` of widths names, or `src` where it names none, as for an SVG, which has no versions.
 * A card's symbol takes it as the mask's source: a symbol is drawn at most about 4rem wide, which the narrowest version
 * the core makes covers at any density, and a photo, drawn as it is, fetches no wide version only to be told apart.
 * @param {string | undefined} src @param {string | undefined} srcset
 */
export function narrowestVersion(src, srcset) {
  const versions = [...(srcset ?? '').matchAll(/(?:^|,)\s*(\S+)\s+(\d+)w\s*(?=,|$)/g)].map(([, url, width]) => ({ url, width: Number(width) }));
  return versions.length === 0 ? src : versions.reduce((least, one) => (one.width < least.width ? one : least)).url;
}
