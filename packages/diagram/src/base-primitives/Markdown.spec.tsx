import { Builder } from '@likec4/core/builder'
import { RichText } from '@likec4/core/types'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createCustomization } from '../customization/createCustomization'
import { Markdown } from './Markdown'

function renderMermaidDiagrams(markdown: string, render: (markdown: string) => string): string {
  const parts: string[] = []
  let last = 0
  for (const match of markdown.matchAll(/```(?:mermaid|mmd)\n([\s\S]*?)```/g)) {
    parts.push(render(markdown.slice(last, match.index)))
    parts.push(`<pre class="mermaid">${match[1]}</pre>`)
    last = match.index + match[0].length
  }
  parts.push(render(markdown.slice(last)))
  return parts.join('')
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
    expect(html).toContain('</pre><p>Rendered with <strong>Mermaid</strong>.</p>')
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
