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

const closeTag = /<\/[a-z][a-z0-9-]*\s*>/iy;
const openTag = /<[a-z][a-z0-9-]*(?:\s+[a-z:_][\w.:-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>/iy;
const declStart = /<![a-z]/iy;

function findCloser(text, key, delim, from, noCloser) {
  if (noCloser[key]) {
    return -1;
  }
  const idx = text.indexOf(delim, from);
  if (idx === -1) {
    noCloser[key] = true;
    return -1;
  }
  return idx + delim.length;
}

function matchHtmlTagEnd(text, start, noCloser) {
  const next = text[start + 1];
  if (next === '!') {
    if (text.startsWith('<!--', start)) {
      if (text[start + 4] === '>') {
        return start + 5;
      }
      if (text.startsWith('->', start + 4)) {
        return start + 6;
      }
      return findCloser(text, 'comment', '-->', start + 4, noCloser);
    }
    if (text.startsWith('<![CDATA[', start)) {
      return findCloser(text, 'cdata', ']]>', start + 9, noCloser);
    }
    declStart.lastIndex = start;
    if (declStart.test(text)) {
      return findCloser(text, 'decl', '>', start + 3, noCloser);
    }
    return -1;
  }
  if (next === '?') {
    return findCloser(text, 'pi', '?>', start + 2, noCloser);
  }
  if (next === '/') {
    closeTag.lastIndex = start;
    return closeTag.test(text) ? closeTag.lastIndex : -1;
  }
  openTag.lastIndex = start;
  return openTag.test(text) ? openTag.lastIndex : -1;
}

function extractRawText(text) {
  const noCloser = {};
  let out = '';
  let lastEnd = 0;
  let hasTag = false;

  for (let pos = text.indexOf('<'); pos !== -1;) {
    const end = matchHtmlTagEnd(text, pos, noCloser);
    if (end !== -1) {
      const segment = unescape(text.slice(lastEnd, pos));
      out += hasTag ? segment : segment.trimStart();
      hasTag = true;
      lastEnd = end;
      pos = text.indexOf('<', end);
    } else {
      pos = text.indexOf('<', pos + 1);
    }
  }

  const tail = unescape(text.slice(lastEnd));
  return hasTag ? out + tail.trimEnd() : tail.trim();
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
        const text = this.parser.parseInline(tokens);
        const raw = extractRawText(text);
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
