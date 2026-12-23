import { createElement, Fragment, type ReactNode } from "react"
import type { Block, ImageData, Story } from "./content"
import { destination } from "./catalog"
import JournalImage from "./journal-image"
function photo(image: ImageData) {
  return (
    <figure className="my-10">
      <JournalImage
        src={image.src}
        alt={image.alt}
        width={image.width}
        height={image.height}
        sizes="(min-width: 680px) 640px, calc(100vw - 40px)"
        className="mx-auto h-auto max-w-full rounded-[4px]"
      />
      <figcaption className="mt-3 text-center text-xs text-muted-foreground">
        {[image.caption, image.credit].filter(Boolean).join(" · ")}
      </figcaption>
    </figure>
  )
}
function render(node: Block, lead = false): ReactNode {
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
      return (
        <p
          className={
            lead
              ? "text-foreground font-sans text-[17px] leading-[1.8] font-light lg:text-[19px] [&::first-letter]:float-left [&::first-letter]:mt-1 [&::first-letter]:mr-3 [&::first-letter]:font-serif [&::first-letter]:text-[64px] [&::first-letter]:leading-[0.78] [&::first-letter]:font-normal [&::first-letter]:text-[#0B2A1E]"
              : "text-foreground mt-7 font-sans text-[17px] leading-[1.8] font-light lg:text-[19px]"
          }
        >
          {children}
        </p>
      )
    case "quote":
      return (
        <blockquote className="border-gold-readable/30 my-12 border-y py-8 text-center font-serif text-[26px] leading-tight font-light italic lg:my-16 lg:text-[34px]">
          {children}
        </blockquote>
      )
    case "linebreak":
      return <br />
    case "horizontalrule":
      return <hr />
    case "listitem":
      // A nested list sits in its own item, which must not show a second marker.
      return (
        <li className={node.children?.[0]?.type === "list" ? "list-none" : "pl-1.5"}>{children}</li>
      )
    case "link":
      return (
        <a
          href={destination(node.href!)}
          {...(node.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {children}
        </a>
      )
    case "action":
      return (
        <p className="mt-8">
          <a
            className="journal-action"
            href={destination(node.href!)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {node.label} ↗
          </a>
        </p>
      )
    case "table":
      return (
        <div className="journal-table" role="region" aria-label="Table" tabIndex={0}>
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
      return createElement(
        node.tag === "ol" ? "ol" : "ul",
        {
          start: node.start,
          className:
            "text-foreground mt-6 space-y-2.5 pl-5 font-sans text-[17px] leading-[1.8] font-light lg:text-[19px] " +
            (node.tag === "ol" ? "list-decimal" : "list-disc"),
        },
        children
      )
    case "heading":
      return createElement(
        node.tag && /^h[2-6]$/.test(node.tag) ? node.tag : "h2",
        {
          className:
            node.tag === "h2"
              ? "text-foreground mt-12 font-serif text-[26px] leading-[1.2] font-light tracking-tight lg:mt-14 lg:text-[32px]"
              : "text-foreground mt-10 font-sans text-[13px] font-medium tracking-[0.16em] uppercase lg:mt-12",
        },
        children
      )
    default:
      return children
  }
}

export function Body({ post }: { post: Story }) {
  return (
    <article className="mx-auto max-w-[680px] px-5">
      {post.content.map((node, i) => (
        <Fragment key={i}>{render(node, i === 0)}</Fragment>
      ))}
      {post.gallery.map((image) => (
        <Fragment key={image.src}>{photo(image)}</Fragment>
      ))}
    </article>
  )
}
