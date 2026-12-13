import { createElement, Fragment, type ReactNode } from "react"
import { notFound } from "next/navigation"
import { data, date, type Block, type Story, type ImageData } from "../../content"

export const dynamic = "force-dynamic"
function photo(image: ImageData) {
  return (
    <figure>
      <img src={image.src} alt={image.alt} />
      <figcaption>{[image.caption, image.credit].filter(Boolean).join(" · ")}</figcaption>
    </figure>
  )
}
function render(node: Block): ReactNode {
  const children = node.children?.map((child, i) => <Fragment key={i}>{render(child)}</Fragment>)
  switch (node.type) {
    case "image":
      return node.image && photo(node.image)
    case "text": {
      let text: ReactNode = node.text
      const tags = ["strong", "em", "s", "u", "code", "sub", "sup"]
      tags.forEach((tag, i) => {
        if ((node.format || 0) & (1 << i)) text = createElement(tag, null, text)
      })
      return text
    }
    case "paragraph":
      return <p>{children}</p>
    case "quote":
      return <blockquote>{children}</blockquote>
    case "linebreak":
      return <br />
    case "horizontalrule":
      return <hr />
    case "listitem":
      return <li>{children}</li>
    case "link":
      return <a href={node.href}>{children}</a>
    case "action":
      return (
        <p>
          <a
            className="journal-action"
            href={new URL(node.href!, "https://www.adematowatches.com").href}
            target="_blank"
            rel="noopener noreferrer"
          >
            {node.label} ↗
          </a>
        </p>
      )
    case "table":
      return (
        <div className="journal-table">
          <table>
            <tbody>{children}</tbody>
          </table>
        </div>
      )
    case "tablerow":
      return <tr>{children}</tr>
    case "tablecell": {
      const Cell = node.header ? "th" : "td"
      return (
        <Cell colSpan={node.colSpan} rowSpan={node.rowSpan}>
          {children}
        </Cell>
      )
    }
    case "list":
      return node.tag === "ol" ? <ol>{children}</ol> : <ul>{children}</ul>
    case "heading":
      return createElement(node.tag && /^h[2-6]$/.test(node.tag) ? node.tag : "h2", null, children)
    default:
      return children
  }
}

export default async function Reader({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) notFound()
  const story = await data<Story>("journal/" + slug)
  return (
    <>
      <a className="back" href="/journal">
        ← Journal
      </a>
      {!story ? (
        <p role="alert">The story is temporarily unavailable. Refresh to try again.</p>
      ) : (
        <>
          <header className="mast">
            <p className="eyebrow">{story.category?.name}</p>
            <h1>{story.title}</h1>
            <p>{story.excerpt}</p>
            <small>
              {story.author} · {date(story.publishedAt)} · {story.readingMinutes} min read
            </small>
          </header>
          {story.cover && photo(story.cover)}
          <article>
            {story.content.map((block, i) => (
              <Fragment key={i}>{render(block)}</Fragment>
            ))}
          </article>
          {story.gallery.map((image, i) => (
            <Fragment key={i}>{photo(image)}</Fragment>
          ))}
          {!!story.related?.length && (
            <aside className="related">
              <p className="eyebrow">Related articles</p>
              {story.related.map((item) => (
                <a key={item.slug} href={"/journal/" + item.slug}>
                  {item.title} →
                </a>
              ))}
            </aside>
          )}
        </>
      )}
    </>
  )
}
