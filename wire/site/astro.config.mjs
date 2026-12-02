import { defineConfig } from 'astro/config';
import konzilo from '@kntnt/konzilo/astro';
import { DESIGN_DIRECTIVES, DESIGN_PRESENTATIONS, fromDesign } from '@kntnt/konzilo-design/konzilo';

// Every page is built for the site's public host, which the build's environment
// names. A local copy answers at Astro's dev server.
process.env.KONZILO_ORIGIN ??= 'http://localhost:4321';

export default defineConfig({
  // Konzilo's integration, with the site's design from Konzilo Design, whose
  // `konzilo-design wire` wrote this file; it is the site's own from then on.
  // fromDesign() reads the design file and gives the body styles it generates,
  // with the typefaces in design/fonts/, the custom properties that hold the
  // site's colours, the web app manifest's and each page's theme-color, and the
  // widths and sizes each image is drawn in. Astro's dev server does not watch
  // the design file: restart it after a change to the design. The package's
  // components draw its directives, and the site's own form component a form.
  // Each post list stands in the package's presentation it names, of those
  // site-description.json declares. The search page stands at the address
  // site-description.json declares, and a term's page at the address of each
  // taxonomy that declares one.
  integrations: [konzilo({
    ...await fromDesign('./design/site.design.json'),
    directives: { ...DESIGN_DIRECTIVES, form: './src/components/Form.astro' },
    presentations: { ...DESIGN_PRESENTATIONS },
    searchPage: './src/components/SearchPage.astro',
    termPage: './src/components/TermPage.astro',
  })],
  // Code blocks take their colours from the custom properties konzilo.css
  // gives them.
  markdown: {
    shikiConfig: { theme: 'css-variables' },
  },
  // The dev server shows the pages as the public site does. Astro's dev
  // toolbar would sit over them at the foot of the window, where the
  // consent banner is.
  devToolbar: { enabled: false },
});
