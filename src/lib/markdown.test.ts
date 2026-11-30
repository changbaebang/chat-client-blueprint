import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Markdown, parseMarkdown } from './markdown'

const html = (text: string) => renderToStaticMarkup(createElement(Markdown, { text })).replace(/^<div class="markdown">|<\/div>$/g, '')

describe('Markdown', () => {
  test('draws headings below the heading of the screen, and paragraphs', () => {
    expect(html('# One\n## Two\n### Three\n\nA line\nand more.\n\nNext.')).toBe(
      '<h2>One</h2><h3>Two</h3><h4>Three</h4><p>A line\nand more.</p><p>Next.</p>',
    )
  })

  test('draws lists of one level, with and without numbers', () => {
    expect(html('- a\n- b\n  still b\n\n3. c\n4. d')).toBe('<ul><li>a</li><li>b still b</li></ul><ol start="3"><li>c</li><li>d</li></ol>')
    expect(html('* a')).toBe('<ul><li>a</li></ul>')
    expect(html('Text\n- item')).toBe('<p>Text</p><ul><li>item</li></ul>')
  })

  test('draws a code block as it is, marks inside it included', () => {
    expect(html('```ts\nconst a = "<b>" // **not bold**\n\n- not a list\n```\nafter')).toBe(
      '<pre tabindex="0"><code>const a = &quot;&lt;b&gt;&quot; // **not bold**\n\n- not a list</code></pre><p>after</p>',
    )
  })

  test('draws a table', () => {
    expect(html('| A | B |\n| --- | :-: |\n| 1 | **2** |\n| 3 |')).toBe(
      '<div class="markdown__table"><table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td><strong>2</strong></td></tr><tr><td>3</td><td></td></tr></tbody></table></div>',
    )
  })

  test('draws inline code, bold, italic and links', () => {
    expect(html('`a*b*` **bold** and *it* [site](https://example.com/a_(b)) [mail](mailto:a@b.c)')).toBe(
      '<p><code>a*b*</code> <strong>bold</strong> and <em>it</em> <a href="https://example.com/a_(b)" target="_blank" rel="noopener noreferrer">site</a> <a href="mailto:a@b.c" target="_blank" rel="noopener noreferrer">mail</a></p>',
    )
    expect(html('2 * 3 * 4')).toBe('<p>2 * 3 * 4</p>')
  })

  // COMP-9.
  test('keeps any other link as text, and HTML as text', () => {
    for (const url of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,x', '/chats', '//evil.example', 'vbscript:x']) {
      const out = html(`[go](${url})`)
      expect(out).not.toContain('<a')
      expect(out).toContain('[go](')
    }
    expect(html('<img src=x onerror="alert(1)">')).toBe('<p>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</p>')
  })

  // LIB-8: an answer arrives in pieces, so what is drawn is often unfinished.
  describe('ends for any input', () => {
    const parse = (text: string) => {
      let steps = 0
      const limit = text.length * 4 + 100
      return parseMarkdown(text, () => {
        if (++steps > limit) throw new Error(`no end for ${JSON.stringify(text.slice(0, 40))}`)
      })
    }
    for (const [what, text] of [
      ['the head of a table without its line', '| A | B |'],
      ['a line of # only', '#'],
      ['# and a space', '## \ntext'],
      ['an open code block', '```\nhalf'],
      ['an open bold', 'a **half'],
      ['an open link', '[half](https://'],
      ['marks alone', '*\n-\n1.\n|\n``\n**\n[]()'],
      ['blank lines and spaces', '\n\n   \n\t\n'],
    ] as const) {
      test(what, () => expect(() => parse(text)).not.toThrow())
    }

    test('every start of a long answer', () => {
      const text = '## T\n\n| A |\n| - |\n| 1 |\n\n- x **y** `z` [l](https://a.b)\n\n```js\n1\n```\n1. n'
      for (let end = 0; end <= text.length; end++) parse(text.slice(0, end))
    })

    test('keeps the unfinished text readable', () => {
      expect(html('a **half')).toBe('<p>a **half</p>')
      expect(html('#')).toBe('<p>#</p>')
      expect(html('| A | B |')).toBe('<p>| A | B |</p>')
      expect(html('```\nhalf')).toBe('<pre tabindex="0"><code>half</code></pre>')
    })
  })
})
