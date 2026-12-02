// The one piece of Markdown the client's footer words take: a link, written `[words](address)`. The frame draws it
// (frame.js), and the tool's Start page writes a link pasted from a site in this form (tool/app.js).

// The words take no brackets, and the address no space, control character or round bracket.
export const LINK = /\[([^[\]\n]+)\]\(([^\s()\x00-\x1f\x7f]+)\)/g;
// The addresses a link may have: the web's, mail, a phone, and one without a scheme, a relative path, a query or a
// fragment, but not one that leaves the scheme to the page (`//host`). Any other scheme, such as `javascript:`, makes
// no link.
export const linkable = (address) => /^(?:https?:|mailto:|tel:)/i.test(address) || !/^[a-z][a-z\d+.-]*:|^\/\//i.test(address);
