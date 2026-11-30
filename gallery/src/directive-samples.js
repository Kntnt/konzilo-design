// Invented pictures for the directive chapters: logos, badges and symbols of made-up names, self-contained as data URIs.
const image = (markup) => `data:image/svg+xml,${encodeURIComponent(markup)}`;
const svg = (width, height, body, sized = false) => image(`<svg xmlns="http://www.w3.org/2000/svg"${sized ? ` width="${width}" height="${height}"` : ''} viewBox="0 0 ${width} ${height}">${body}</svg>`);
const word = (x, y, size, text, fill = '#4d5b56') => `<text x="${x}" y="${y}" font-family="system-ui, sans-serif" font-size="${size}" font-weight="700" fill="${fill}">${text}</text>`;

// The invented studio's own mark in its light version, for the hero on a dark plate.
export const studioLogo = svg(320, 64, `<rect x="4" y="8" width="48" height="48" rx="10" fill="#f3efe4"/><path d="M16 44 28 18l12 26Z" fill="#2f6f66"/>${word(64, 44, 30, 'Juniper Atlas', '#f3efe4')}`);

// Logos of one band: wide, square and tall files, which the band shows at one height.
export const logos = {
  wide: svg(300, 80, `<circle cx="40" cy="40" r="26" fill="#7d8f88"/>${word(80, 52, 32, 'Orchard Hall')}`),
  square: svg(120, 120, `<rect x="10" y="10" width="100" height="100" rx="18" fill="#5f7a72"/>${word(26, 76, 40, 'NB', '#ffffff')}`),
  tall: svg(90, 140, `<path d="M45 10 80 70H10Z" fill="#6f8580"/>${word(8, 118, 22, 'Ridge')}`),
  press: svg(280, 70, `<rect x="8" y="14" width="42" height="42" rx="4" fill="none" stroke="#5f7a72" stroke-width="6"/>${word(64, 48, 30, 'River Press')}`),
};

// A badge beside a section's picture. Its file states its size: Firefox draws a badge without one at no size at all.
export const badge = svg(120, 120, '<circle cx="60" cy="60" r="54" fill="#f3d28d"/><circle cx="60" cy="60" r="40" fill="none" stroke="#8a6a21" stroke-width="5"/><path d="m60 34 7 16 17 2-13 11 4 17-15-9-15 9 4-17-13-11 17-2Z" fill="#8a6a21"/>', true);

// Symbols: a square, a wide and a very large file, which a card shows whole in a box the same on every card, each in
// one colour with its details cut out, since the card draws it in the accent by its shape alone.
export const symbols = {
  square: svg(48, 48, '<path fill-rule="evenodd" d="M14 4h20a10 10 0 0 1 10 10v20a10 10 0 0 1-10 10H14A10 10 0 0 1 4 34V14A10 10 0 0 1 14 4Zm10 11a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"/>'),
  wide: svg(96, 40, '<path fill-rule="evenodd" d="M16 6h64a14 14 0 0 1 0 28H16a14 14 0 0 1 0-28Zm8 6a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm24 0a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm24 0a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z"/>'),
  huge: svg(2400, 2400, '<path fill-rule="evenodd" d="M1200 100a1100 1100 0 1 1 0 2200 1100 1100 0 0 1 0-2200ZM700 1500h1000L1200 600Z"/>'),
};
