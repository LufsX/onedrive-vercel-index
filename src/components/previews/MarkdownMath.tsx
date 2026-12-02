import ReactMarkdown, { type ExtraProps } from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'

export default function MarkdownMath({ node }: Required<ExtraProps>) {
  return (
    <ReactMarkdown
      skipHtml
      rehypePlugins={[
        // Pass the parsed formula (including its pre wrapper for display math) to KaTeX.
        () => () => ({ type: 'root', children: [node] }),
        rehypeKatex,
      ]}
    />
  )
}
