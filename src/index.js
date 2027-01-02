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

const builtInTypes = ['escape', 'html', 'link', 'image', 'checkbox', 'strong', 'em', 'codespan', 'br', 'del', 'text'];

// KaTeX, MathJax and MathML output starts with one of these tags, other tags can be around it
const leadingTags = /^(?:\s*<[^<>]+>)+/;
const formulaTag = /<(?:math|mjx-container)[\s>]|\sclass=["'](?:[^"'<>]*\s)?katex[\s"']/i;

function isFormula(token, html) {
  return token.raw
    && typeof html === 'string'
    && !builtInTypes.includes(token.type)
    // a container can hold typed math
    && !Object.values(token).flat(Infinity).some((value) => value?.type)
    && formulaTag.test(leadingTags.exec(html)?.[0]);
}

// render a heading and also return it with the source of formulas from extensions, GitHub uses the source for the id
function renderHeading(tokens, parser) {
  const { options } = parser;
  const { extensions } = options;
  const entries = Object.entries(extensions?.renderers ?? {})
    .filter(([, renderer]) => typeof renderer === 'function');
  if (!entries.length) {
    const text = parser.parseInline(tokens);
    return { text, source: text };
  }

  const outputs = new Map();
  let replay = false;
  const renderers = Object.create(null);
  for (const [name, renderer] of entries) {
    renderers[name] = function(token) {
      if (!replay || !outputs.has(token)) {
        outputs.set(token, renderer.call(this, token));
      }
      return outputs.get(token);
    };
  }

  options.extensions = { ...extensions, renderers };
  try {
    const text = parser.parseInline(tokens);
    const formulas = [...outputs].filter(([token, html]) => isFormula(token, html));
    if (!formulas.length) {
      return { text, source: text };
    }

    // render again for the id, extensions are not called a second time
    replay = true;
    for (const [token] of formulas) {
      // unescape() drops these characters from normal text too
      outputs.set(token, token.raw.replace(/[&<>"]/g, ''));
    }
    return { text, source: parser.parseInline(tokens) };
  } finally {
    options.extensions = extensions;
  }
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
