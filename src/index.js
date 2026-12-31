import GithubSlugger from 'github-slugger';
let slugger = new GithubSlugger();

let headings = [];

// unescape from marked helpers
const unescapeTest = /&(#(?:\d+)|(?:#x[0-9A-Fa-f]+)|(?:\w+));?/ig;
/* istanbul ignore next */
export function unescape(html) {
  // explicitly match decimal, hex, and named HTML entities
  return html.replace(unescapeTest, (_, n) => {
    n = n.toLowerCase();
    if (n === 'colon') return ':';
    if (n.charAt(0) === '#') {
      return n.charAt(1) === 'x'
        ? String.fromCharCode(parseInt(n.substring(2), 16))
        : String.fromCharCode(+n.substring(1));
    }
    return '';
  });
}

// KaTeX and MathML output holds a formula more than once or without its operators
const formulaTest = /<math[\s>]|class="katex/i;

// render a heading and also return it with the source of formulas from extensions, GitHub uses the source for the id
function renderHeading(tokens, parser) {
  const { options } = parser;
  const renderers = { ...options.extensions?.renderers };
  const formulas = [];
  for (const [name, renderer] of Object.entries(renderers)) {
    renderers[name] = function(token) {
      const html = renderer.call(this, token);
      // a container or typed HTML is not a formula, even with <math> inside
      if (token.raw && !token.tokens && token.type !== 'html' && formulaTest.test(html)) {
        formulas.push([html, token.raw]);
      }
      return html;
    };
  }

  parser.options = { ...options, extensions: { ...options.extensions, renderers } };
  let text;
  try {
    text = parser.parseInline(tokens);
  } finally {
    parser.options = options;
  }

  let source = text;
  for (const [html, raw] of formulas) {
    // unescape() drops these characters from normal text too
    source = source.replace(html, () => raw.replace(/[&<>"]/g, ''));
  }
  return { text, source };
}

export function gfmHeadingId({ prefix = '', globalSlugs = false } = {}) {
  return {
    headerIds: false, // prevent deprecation warning; remove this once headerIds option is removed
    hooks: {
      preprocess(src) {
        if (!globalSlugs) {
          resetHeadings();
        }
        return src;
      },
    },
    useNewRenderer: true,
    renderer: {
      heading({ tokens, depth }) {
        const { text, source } = renderHeading(tokens, this.parser);
        const raw = unescape(source)
          .trim()
          .replace(/<[!\/a-z].*?>/gi, '');
        const level = depth;
        const id = `${prefix}${slugger.slug(raw.toLowerCase())}`;
        const heading = { level, text, id, raw };
        headings.push(heading);

        return `<h${level} id="${id}">${text}</h${level}>\n`;
      },
    },
  };
}

export function getHeadingList() {
  return headings;
}

export function resetHeadings() {
  headings = [];
  slugger = new GithubSlugger();
}
