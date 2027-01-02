import { Builder } from '@likec4/core/builder'
import { RichText } from '@likec4/core/types'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createCustomization } from '../customization/createCustomization'
import { Markdown } from './Markdown'

// Same as the example in `apps/docs/src/content/docs/tooling/customization.mdx`
function renderMermaidDiagrams(markdown: string, render: (markdown: string) => string): string {
  const mermaidBlock = /<pre><code class="language-(?:mermaid|mmd)">([\s\S]*?)<\/code><\/pre>/g
  return render(markdown).replace(mermaidBlock, (_, code: string) => {
    const source = code.replace(/<\/?span[^>]*>/g, '')
    return `<pre class="mermaid">${source}</pre>`
  })
}

describe('Markdown customization', () => {
  it('renders markdown with the built-in renderer by default', () => {
    const html = renderToStaticMarkup(<Markdown value={RichText.from({ md: '**Hello**' })} />)
    expect(html).toContain('<strong>Hello</strong>')
  })

  it('uses markdownToHtml from the customization provider', () => {
    const Customization = createCustomization({
      markdownToHtml: (markdown, { render }) => `<section data-custom>${render(markdown)}</section>`,
    })
    const html = renderToStaticMarkup(
      <Customization>
        <Markdown value={RichText.from({ md: '**Hello**' })} />
      </Customization>,
    )
    expect(html).toContain('<section data-custom><p><strong>Hello</strong></p></section>')
  })

  it('passes the model ref resolver to render', () => {
    const model = Builder.specification({ elements: ['system'] })
      .model((m, _) => _(m.system('cloud', { title: 'Cloud' })))
      .toLikeC4Model()
    const description = RichText.from({ md: 'See [[cloud]]' }, model.resolveMarkdownRef)
    const Customization = createCustomization({
      markdownToHtml: (markdown, { render }) => render(markdown),
    })
    const html = renderToStaticMarkup(
      <Customization>
        <Markdown value={description} />
      </Customization>,
    )
    expect(html).toContain('data-likec4-ref="cloud"')
    expect(html).toContain('>Cloud</a>')
  })

  it.each(['mermaid', 'mmd'] as const)('renders a Mermaid YAML diagram from a `%s` code block', (fence) => {
    const markdown = [
      '## Service',
      '',
      `\`\`\`${fence}`,
      'yaml',
      'service: web-app',
      'replicas: 3',
      'database:',
      '  host: db.internal',
      '  port: 5432',
      '  ssl: true',
      'routes:',
      '  - path: /api/health',
      '    method: GET',
      '  - path: /api/orders',
      '    method: POST',
      '```',
      '',
      'Rendered with **Mermaid**.',
    ].join('\n')
    const Customization = createCustomization({
      markdownToHtml: (markdown, { render }) => renderMermaidDiagrams(markdown, render),
    })
    const html = renderToStaticMarkup(
      <Customization>
        <Markdown value={RichText.from({ md: markdown })} />
      </Customization>,
    )
    expect(html).toContain('<h2>Service</h2>')
    expect(html).toContain('<pre class="mermaid">yaml\nservice: web-app\nreplicas: 3')
    expect(html).toContain('  host: db.internal\n  port: 5432\n  ssl: true')
    expect(html).toContain('  - path: /api/health\n    method: GET')
    expect(html).toContain('  - path: /api/orders\n    method: POST')
    expect(html).toContain('</pre>\n<p>Rendered with <strong>Mermaid</strong>.</p>')
  })

  it.for([
    {
      name: 'accepts CRLF line endings',
      md: '```mermaid\r\ngraph TD\r\n```',
      expected: '<pre class="mermaid">graph TD\n</pre>',
    },
    {
      name: 'escapes the source',
      md: '```mermaid\n</pre><img src=x onerror=alert(1)>\n```',
      expected: '<pre class="mermaid">&#x3C;/pre>&#x3C;img src=x onerror=alert(1)>\n</pre>',
    },
    {
      name: 'keeps reference definitions after the block',
      md: '[Docs][docs]\n\n```mermaid\ngraph TD\n```\n\n[docs]: https://example.com',
      expected: '<a href="https://example.com">Docs</a>',
    },
    {
      name: 'leaves a Mermaid example inside another code block',
      md: '````md\n```mermaid\ngraph TD\n```\n````',
      expected: '<code class="language-md">',
      unexpected: 'class="mermaid"',
    },
  ])('Mermaid block: $name', ({ md, expected, unexpected }, { expect }) => {
    const Customization = createCustomization({
      markdownToHtml: (markdown, { render }) => renderMermaidDiagrams(markdown, render),
    })
    const html = renderToStaticMarkup(
      <Customization>
        <Markdown value={RichText.from({ md })} />
      </Customization>,
    )
    expect(html).toContain(expected)
    if (unexpected) {
      expect(html).not.toContain(unexpected)
    }
  })

  it('does not reuse the cached html when markdownToHtml changes', () => {
    const value = RichText.from({ md: '**Hello**' })
    const First = createCustomization({ markdownToHtml: () => '<p>first</p>' })
    const Second = createCustomization({ markdownToHtml: () => '<p>second</p>' })
    expect(renderToStaticMarkup(
      <First>
        <Markdown value={value} />
      </First>,
    )).toContain('<p>first</p>')
    expect(renderToStaticMarkup(
      <Second>
        <Markdown value={value} />
      </Second>,
    )).toContain('<p>second</p>')
  })
})
