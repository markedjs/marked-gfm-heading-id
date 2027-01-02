import { Lexer, marked, Marked, Parser } from 'marked';
import { getHeadingList, gfmHeadingId, resetHeadings } from '../src/index.js';

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// $...$ rendered in the shape of KaTeX output
function math({ mathml = true, katex = true } = {}) {
  return {
    name: 'math',
    level: 'inline',
    start: (src) => src.indexOf('$'),
    tokenizer(src) {
      const match = /^\$([^$]+)\$/.exec(src);
      if (match) {
        return { type: 'math', raw: match[0], tex: match[1].trim() };
      }
    },
    renderer({ tex }) {
      const source = escape(tex);
      const annotation = `<annotation encoding="application/x-tex">${source}</annotation>`;
      const element = `<math><semantics><mrow><mi>${source}</mi></mrow>${annotation}</semantics></math>`;
      if (!katex) {
        return element;
      }
      const xml = mathml ? `<span class="katex-mathml">${element}</span>` : '';
      return `<span class="katex">${xml}<span class="katex-html" aria-hidden="true">${source}</span></span>`;
    },
  };
}

// $...$ rendered as any HTML
const formulaAs = (render) => ({ ...math(), renderer: render });

const wikiLink = {
  name: 'wikiLink',
  level: 'inline',
  start: (src) => src.indexOf('[['),
  tokenizer(src) {
    const match = /^\[\[([^|\]]+)\|([^\]]+)\]\]/.exec(src);
    if (match) {
      return { type: 'wikiLink', raw: match[0], href: match[1], label: match[2] };
    }
  },
  renderer: ({ href, label }) => `<a href="${href}">${label}</a>`,
};

// {{...}} holds other inline tokens
function box(field = 'tokens') {
  return {
    name: 'box',
    level: 'inline',
    childTokens: [field],
    start: (src) => src.indexOf('{{'),
    tokenizer(src) {
      const match = /^\{\{(.+?)\}\}/.exec(src);
      if (match) {
        return { type: 'box', raw: match[0], [field]: this.lexer.inlineTokens(match[1]) };
      }
    },
    renderer(token) {
      return `<span>${this.parser.parseInline(token[field])}</span>`;
    },
  };
}

function parseHeadings(markdown, ...extensions) {
  new Marked(gfmHeadingId(), { extensions }).parse(markdown);
  return getHeadingList();
}

describe('marked-gfm-heading-id', () => {
  beforeEach(() => {
    marked.setOptions(marked.getDefaults());
  });

  test('no options', () => {
    marked.use(gfmHeadingId());
    const markdown = `
# heading

# heading
`;

    expect(marked(markdown)).toMatchInlineSnapshot(`
"<h1 id="heading">heading</h1>
<h1 id="heading-1">heading</h1>
"
`);
  });

  test('prefix', () => {
    marked.use(gfmHeadingId({ prefix: 'my-prefix-' }));
    const markdown = `
# heading

# heading
`;

    expect(marked(markdown)).toMatchInlineSnapshot(`
"<h1 id="my-prefix-heading">heading</h1>
<h1 id="my-prefix-heading-1">heading</h1>
"
`);
  });

  test('reset for new marked call', () => {
    marked.use(gfmHeadingId());
    const markdown = `
# heading

# heading
`;

    expect(marked(markdown)).toMatchInlineSnapshot(`
"<h1 id="heading">heading</h1>
<h1 id="heading-1">heading</h1>
"
`);
    expect(marked(markdown)).toMatchInlineSnapshot(`
"<h1 id="heading">heading</h1>
<h1 id="heading-1">heading</h1>
"
`);
  });

  test('weird headings', () => {
    let headings = [];
    marked.use(gfmHeadingId(), {
      hooks: {
        postprocess(html) {
          headings = getHeadingList();
          return html;
        },
      },
    });

    const markdown = `
# foo 1

# foo

# foo

# Html in <em>header</em>

# just <tags>test

# just <tags>test 2</tags>

# just <tags> test 2 spaces </tags>

# just <tags>test 3</any>

# just <tags>test 4<any>

# just <non tags

# just <tags with>spaces

# just <#$%> weird chars

# followed <by#$%> weird chars

# followed <by test="$%^"> space then weird chars

# <!---->

# comment <!-- inside -->

# Hello **world!**

# <samp>Hello <ins>world!</ins></samp>

# just Cap<Tags with>spaces
`;

    expect(marked(markdown)).toMatchInlineSnapshot(`
"<h1 id="foo-1">foo 1</h1>
<h1 id="foo">foo</h1>
<h1 id="foo-2">foo</h1>
<h1 id="html-in-header">Html in <em>header</em></h1>
<h1 id="just-test">just <tags>test</h1>
<h1 id="just-test-2">just <tags>test 2</tags></h1>
<h1 id="just--test-2-spaces-">just <tags> test 2 spaces </tags></h1>
<h1 id="just-test-3">just <tags>test 3</any></h1>
<h1 id="just-test-4">just <tags>test 4<any></h1>
<h1 id="just-non-tags">just &lt;non tags</h1>
<h1 id="just-spaces">just <tags with>spaces</h1>
<h1 id="just--weird-chars">just &lt;#$%&gt; weird chars</h1>
<h1 id="followed-by-weird-chars">followed &lt;by#$%&gt; weird chars</h1>
<h1 id="followed--space-then-weird-chars">followed <by test="$%^"> space then weird chars</h1>
<h1 id=""><!----></h1>
<h1 id="comment-">comment <!-- inside --></h1>
<h1 id="hello-world">Hello <strong>world!</strong></h1>
<h1 id="hello-world-1"><samp>Hello <ins>world!</ins></samp></h1>
<h1 id="just-capspaces">just Cap<Tags with>spaces</h1>
"
`);

    expect(headings.length).toBe(19);
    expect(headings[0].id).toBe('foo-1');
    expect(headings[0].raw).toBe('foo 1');
    expect(headings[1].id).toBe('foo');
    expect(headings[1].raw).toBe('foo');
    expect(headings[2].id).toBe('foo-2');
    expect(headings[2].raw).toBe('foo');
    expect(headings[3].id).toBe('html-in-header');
    expect(headings[3].raw).toBe('Html in header');
    expect(headings[4].id).toBe('just-test');
    expect(headings[4].raw).toBe('just test');
    expect(headings[5].id).toBe('just-test-2');
    expect(headings[5].raw).toBe('just test 2');
    expect(headings[6].id).toBe('just--test-2-spaces-');
    expect(headings[6].raw).toBe('just  test 2 spaces ');
    expect(headings[7].id).toBe('just-test-3');
    expect(headings[7].raw).toBe('just test 3');
    expect(headings[8].id).toBe('just-test-4');
    expect(headings[8].raw).toBe('just test 4');
    expect(headings[9].id).toBe('just-non-tags');
    expect(headings[9].raw).toBe('just non tags');
    expect(headings[10].id).toBe('just-spaces');
    expect(headings[10].raw).toBe('just spaces');
    expect(headings[11].id).toBe('just--weird-chars');
    expect(headings[11].raw).toBe('just #$% weird chars');
    expect(headings[12].id).toBe('followed-by-weird-chars');
    expect(headings[12].raw).toBe('followed by#$% weird chars');
    expect(headings[13].id).toBe('followed--space-then-weird-chars');
    expect(headings[13].raw).toBe('followed  space then weird chars');
    expect(headings[14].id).toBe('');
    expect(headings[15].id).toBe('comment-');
    expect(headings[15].raw).toBe('comment ');
    expect(headings[16].id).toBe('hello-world');
    expect(headings[16].raw).toBe('Hello world!');
    expect(headings[17].id).toBe('hello-world-1');
    expect(headings[17].raw).toBe('Hello world!');
    expect(headings[18].id).toBe('just-capspaces');
    expect(headings[18].raw).toBe('just Capspaces');
  });

  test('globalSlugs usage - No Clearing.', () => {
    marked.use(gfmHeadingId({ globalSlugs: true }));
    const markdownOne = `
  # foo 1

  # foo

  # foo
  `;
    const markdownTwo = `
  # foo 1

  # foo

  # foo
  `;
    expect(marked(markdownOne)).toMatchInlineSnapshot(`
"<h1 id="foo-1-1">foo 1</h1>
<h1 id="foo-3">foo</h1>
<h1 id="foo-4">foo</h1>
"
`);
    expect(marked(markdownTwo)).toMatchInlineSnapshot(`
"<h1 id="foo-1-2">foo 1</h1>
<h1 id="foo-5">foo</h1>
<h1 id="foo-6">foo</h1>
"
`);
  });

  test('globalSlugs usage - Pre-Clearing.', () => {
    resetHeadings();
    marked.use(gfmHeadingId({ globalSlugs: true }));
    const markdownOne = `
  # foo 1

  # foo

  # foo
  `;
    const markdownTwo = `
  # foo 1

  # foo

  # foo
  `;
    expect(marked(markdownOne)).toMatchInlineSnapshot(`
"<h1 id="foo-1">foo 1</h1>
<h1 id="foo">foo</h1>
<h1 id="foo-2">foo</h1>
"
`);
    expect(marked(markdownTwo)).toMatchInlineSnapshot(`
"<h1 id="foo-1-1">foo 1</h1>
<h1 id="foo-3">foo</h1>
<h1 id="foo-4">foo</h1>
"
`);
  });

  test('globalSlugs usage - Pre and middle clearing.', () => {
    resetHeadings();
    marked.use(gfmHeadingId({ globalSlugs: true }));
    const markdownOne = `
  # foo 1

  # foo

  # foo
  `;
    const markdownTwo = `
  # foo 1

  # foo

  # foo
  `;
    expect(marked(markdownOne)).toMatchInlineSnapshot(`
"<h1 id="foo-1">foo 1</h1>
<h1 id="foo">foo</h1>
<h1 id="foo-2">foo</h1>
"
`);
    resetHeadings();
    expect(marked(markdownTwo)).toMatchInlineSnapshot(`
"<h1 id="foo-1">foo 1</h1>
<h1 id="foo">foo</h1>
<h1 id="foo-2">foo</h1>
"
`);
  });

  test('formulas from extensions use their source', () => {
    const [energy] = parseHeadings('# Energy $E=mc^2$', math());
    expect(energy.id).toBe('energy-emc2');
    expect(energy.raw).toBe('Energy $E=mc^2$');
    expect(energy.text).toBe(`Energy ${math().renderer({ tex: 'E=mc^2' })}`);

    const [nested] = parseHeadings('# **bold $x$** [link $x$](u) $x$', math());
    expect(nested.id).toBe('bold-x-link-x-x');
    expect(nested.raw).toBe('bold $x$ link $x$ $x$');

    const [sum] = parseHeadings('# Sum $a < b$ & $c&d$', math());
    expect(sum.id).toBe('sum-a--b--cd');
    expect(sum.raw).toBe('Sum $a  b$  $cd$');

    const [htmlOnly] = parseHeadings('# Energy $E=mc^2$', math({ mathml: false }));
    expect(htmlOnly.id).toBe('energy-emc2');
    expect(htmlOnly.raw).toBe('Energy $E=mc^2$');

    const [mathmlOnly] = parseHeadings('# Energy $E=mc^2$', math({ katex: false }));
    expect(mathmlOnly.id).toBe('energy-emc2');
  });

  test('other extensions and typed math keep their ids', () => {
    const [link, mixed] = parseHeadings('# See [[page|label]]\n\n# [[page|label]] $x$', math(), wikiLink);
    expect(link.id).toBe('see-label');
    expect(mixed.id).toBe('label-x');
    expect(mixed.raw).toBe('label $x$');

    const typed = '# <math><mi>x</mi></math> y';
    expect(parseHeadings(typed)[0].id).toBe('x-y');
    expect(parseHeadings(typed, math())[0].id).toBe('x-y');

    new Marked(gfmHeadingId()).parse(typed);
    expect(getHeadingList()[0].id).toBe('x-y');
  });

  test('extension renderers run once per token', () => {
    const calls = [];
    const counted = (extension) => ({
      ...extension,
      renderer(token) {
        calls.push(token.raw);
        return extension.renderer.call(this, token);
      },
    });
    const markdown = '# [[page|label]] $x$ $x$ **$y$ [[a|b]]** {{$z$}}';
    parseHeadings(markdown, counted(math()), counted(wikiLink), counted(box()));
    expect(calls).toEqual(['[[page|label]]', '$x$', '$x$', '$y$', '[[a|b]]', '{{$z$}}', '$z$']);
  });

  test('typed math in a container is not a formula', () => {
    expect(parseHeadings('# {{<math><mi>x</mi></math> y}}', box())[0].id).toBe('x-y');
    expect(parseHeadings('# {{<math><mi>x</mi></math> y}}', math(), box('children'))[0].id).toBe('x-y');

    // the container is called once, so its formulas keep the rendered text
    const [heading] = parseHeadings('# {{<math><mi>x</mi></math> $y$}}', math(), box());
    expect(heading.id).toBe('x-yyy');
    expect(heading.raw).toBe('x yyy');
  });

  test('typed math from an overridden html renderer is not a formula', () => {
    const html = { name: 'html', renderer: ({ text }) => text };
    expect(parseHeadings('# <math><mi>x</mi></math> y', html)[0].id).toBe('x-y');
  });

  test('parser options are restored when a renderer throws', () => {
    let before, functions, after;
    const wrap = {
      name: 'wrap',
      level: 'block',
      start: (src) => src.indexOf(':::'),
      tokenizer(src) {
        const match = /^:::\n([\s\S]*?)\n:::/.exec(src);
        if (match) {
          return { type: 'wrap', raw: match[0], tokens: this.lexer.blockTokens(match[1]) };
        }
      },
      renderer({ tokens }) {
        before = this.parser.options.extensions.renderers;
        functions = { ...before };
        try {
          return this.parser.parse(tokens);
        } catch {
          after = this.parser.options.extensions.renderers;
          return '';
        }
      },
    };
    const broken = {
      ...math(),
      renderer() {
        throw new Error('broken formula');
      },
    };
    parseHeadings(':::\n# A $x$\n:::', broken, wrap);
    expect(after).toBe(before);
    expect(after).toEqual(functions);
  });

  test('formula source is inserted without quotes', () => {
    const [quoted] = parseHeadings('# Say $"a"$', math());
    expect(quoted.raw).toBe('Say $a$');
  });

  test('only the formula is replaced, not the same HTML elsewhere', () => {
    const [alt] = parseHeadings('# a ![plot $x$](img.png) $ x $ b', math());
    expect(alt.raw).toBe('a  $ x $ b');

    const typed = math({ katex: false }).renderer({ tex: 'x' });
    const [heading] = parseHeadings(`# ${typed} $x$`, math({ katex: false }));
    expect(heading.raw).toBe('xx $x$');
  });

  test.each([
    '<mjx-container class="MathJax" jax="SVG"><svg><title>y</title></svg></mjx-container>',
    '<mjx-container class="MathJax" jax="CHTML"><mjx-math><mjx-mi>y</mjx-mi></mjx-math></mjx-container>',
    '<span class="foo katex">y</span>',
    '<span class=\'katex\'>y</span>',
    '<div class="eq"><span class="katex">y</span></div>',
  ])('formula output %s', (html) => {
    expect(parseHeadings('# a $x$ b', formulaAs(() => html))[0].id).toBe('a-x-b');
  });

  test.each([
    ['<a class="katex-docs">docs</a>', 'a-docs-b'],
    ['<a title="<math>">docs</a>', 'a-docs-b'],
    ['see <math><mi>y</mi></math>', 'a-see-y-b'],
    [undefined, 'a--b'],
    [false, 'a--b'],
  ])('other output %s', (html, id) => {
    expect(parseHeadings('# a $x$ b', formulaAs(() => html))[0].id).toBe(id);
  });

  test('a token without raw keeps the rendered text', () => {
    new Marked(gfmHeadingId(), {
      extensions: [math({ katex: false })],
      walkTokens(token) {
        if (token.type === 'math') {
          delete token.raw;
        }
      },
    }).parse('# a $x$');
    expect(getHeadingList()[0].id).toBe('a-xx');
  });

  test('a formula token with empty tokens is a formula', () => {
    const leaf = {
      ...math(),
      tokenizer(src) {
        const token = math().tokenizer(src);
        return token && { ...token, tokens: [] };
      },
    };
    expect(parseHeadings('# a $x$', leaf)[0].raw).toBe('a $x$');
  });

  test('an extension for a built-in type is not a formula', () => {
    const codespan = { name: 'codespan', renderer: () => '<math><mi>y</mi></math>' };
    expect(parseHeadings('# a `x` b', codespan)[0].raw).toBe('a y b');
  });

  test.each(['foo', 'toString'])('a %s token without a renderer fails like in marked', (name) => {
    const unrendered = {
      name,
      level: 'inline',
      start: (src) => src.indexOf('%'),
      tokenizer(src) {
        if (src.startsWith('%')) {
          return { type: name, raw: '%' };
        }
      },
    };
    const instance = new Marked(gfmHeadingId(), { extensions: [math(), unrendered] });
    if (name === 'foo') {
      instance.defaults.extensions.renderers.foo = undefined;
    }
    expect(() => instance.parse('# a %')).toThrow(`Token with "${name}" type was not found`);
  });

  test.each([
    ['this.parser', (parser, tokens) => parser.parse(tokens)],
    ['a new Parser', (parser, tokens) => new Parser(parser.options).parse(tokens)],
  ])('a heading rendered inside a heading with %s', (_, parse) => {
    const embed = {
      name: 'embed',
      level: 'inline',
      start: (src) => src.indexOf('!!'),
      tokenizer(src) {
        const match = /^!!(.+?)!!/.exec(src);
        if (match) {
          return { type: 'embed', raw: match[0], heading: match[1] };
        }
      },
      renderer({ heading }) {
        return parse(this.parser, Lexer.lex(`# ${heading}`, this.parser.options)).trim();
      },
    };
    const [inner, outer] = parseHeadings('# a !!inner $y$!! **$x$**', math({ katex: false }), embed);
    expect(inner.id).toBe('inner-y');
    // the embed is called once, so the formula inside it keeps the rendered text
    expect(outer.raw).toBe('a inner yy $x$');
  });

  test('an option set by an extension renderer in a heading is kept', () => {
    const count = formulaAs(function() {
      this.parser.options.count = (this.parser.options.count ?? 0) + 1;
      return `${this.parser.options.count}`;
    });
    const html = new Marked(gfmHeadingId(), { extensions: [count] }).parse('# $x$\n\n$x$');
    expect(html).toContain('<p>2</p>');
  });

  test('the wrapped renderers have no prototype', () => {
    let prototype;
    parseHeadings('# $x$', formulaAs(function() {
      prototype = Object.getPrototypeOf(this.parser.options.extensions.renderers);
      return '';
    }));
    expect(prototype).toBeNull();
  });

  test('a heading without a formula is rendered once', () => {
    let calls = 0;
    const renderer = {
      em() {
        calls++;
        return false;
      },
    };
    new Marked(gfmHeadingId(), { renderer, extensions: [wikiLink] }).parse('# *a* [[p|l]]');
    expect(calls).toBe(1);
  });

  test('parser options are untouched without extension renderers', () => {
    let before, during;
    new Marked(gfmHeadingId(), {
      renderer: {
        paragraph() {
          before = this.parser.options.extensions;
          return false;
        },
        em() {
          during = this.parser.options.extensions;
          return false;
        },
      },
    }).parse('a\n\n# *b*');
    expect(during).toBe(before);
  });
});
