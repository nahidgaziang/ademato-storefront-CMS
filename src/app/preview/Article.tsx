import { RichText, type JSXConvertersFunction } from "@payloadcms/richtext-lexical/react"
import type { ReactNode } from "react"
import type { Media, Post } from "../../payload-types"
import { action, isEditorialLink, linkedArticle } from "../../editorialLinks"
import { site } from "../../seo/defaults"
function Photograph({
  image,
  hero = false,
  fallbackCaption,
}: {
  image: Media | number | null | undefined
  hero?: boolean
  fallbackCaption?: string
}) {
  if (!image || typeof image !== "object" || !image.filename) return null
  const src = (filename: string) =>
    "/api/media/file/" + encodeURIComponent(filename) + "?v=" + encodeURIComponent(image.updatedAt)
  // The storefront applies the focal point to the uncropped inline asset.
  const variant = image.sizes?.inline
  const caption = [image.caption, image.credit].filter(Boolean).join(" · ") || fallbackCaption
  return (
    <figure className={hero ? "hero" : undefined}>
      <picture>
        {variant?.filename && variant.mimeType && (
          <source type={variant.mimeType} srcSet={src(variant.filename)} />
        )}
        <img
          src={src(image.filename)}
          alt={image.alt}
          width={image.width || undefined}
          height={image.height || undefined}
          loading={hero ? "eager" : "lazy"}
          style={{ objectPosition: (image.focalX ?? 50) + "% " + (image.focalY ?? 50) + "%" }}
        />
      </picture>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}

function link(url: unknown, children: ReactNode) {
  if (!isEditorialLink(url)) return children
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

function button({ node }: { node: { fields: unknown } }) {
  const link = action(node.fields)
  if (!link) return <p>Complete this link before publishing.</p>
  return (
    <p>
      <a
        className="journal-action"
        target="_blank"
        rel="noopener noreferrer"
        href={new URL(link.href, site).href}
      >
        {link.label} ↗
      </a>
    </p>
  )
}
// Reviewers can follow a chosen article even before the link is live for readers.
function textLink(fields: unknown, children: ReactNode) {
  const article = linkedArticle(fields)
  if (!article) {
    const url = fields && typeof fields === "object" && "url" in fields ? fields.url : null
    return link(url, children)
  }
  if (article.live && article.slug) return link(site + "/journal/" + article.slug, children)
  return (
    <a href={"/preview/" + article.id} title="This article is not published yet">
      {children}
    </a>
  )
}

const converters: JSXConvertersFunction = ({ defaultConverters }) => ({
  ...defaultConverters,
  blocks: { callToAction: button, watchLink: button },
  table: ({ node, nodesToJSX }) => (
    <div className="journal-table" role="region" aria-label="Table" tabIndex={0}>
      <table>
        <tbody>{nodesToJSX({ nodes: node.children })}</tbody>
      </table>
    </div>
  ),
  tablerow: ({ node, nodesToJSX }) => <tr>{nodesToJSX({ nodes: node.children })}</tr>,
  tablecell: ({ node, nodesToJSX }) => {
    const Tag = node.headerState ? "th" : "td"
    return (
      <Tag rowSpan={node.rowSpan} colSpan={node.colSpan}>
        {nodesToJSX({ nodes: node.children })}
      </Tag>
    )
  },
  link: ({ node, nodesToJSX }) => textLink(node.fields, nodesToJSX({ nodes: node.children })),
  autolink: ({ node, nodesToJSX }) => link(node.fields?.url, nodesToJSX({ nodes: node.children })),
  upload: ({ node }) =>
    node.relationTo === "media" ? <Photograph image={node.value as Media} /> : null,
  heading: ({ node, nodesToJSX }) => {
    const Tag = (["h2", "h3", "h4", "h5", "h6"].includes(node.tag) ? node.tag : "h2") as
      "h2" | "h3" | "h4" | "h5" | "h6"
    return <Tag>{nodesToJSX({ nodes: node.children })}</Tag>
  },
})

function words(node: unknown): number {
  if (!node || typeof node !== "object") return 0
  if ("text" in node && typeof node.text === "string") return node.text.match(/\S+/g)?.length || 0
  if ("children" in node && Array.isArray(node.children))
    return node.children.reduce((sum, child) => sum + words(child), 0)
  return 0
}

export function Article({ doc }: { doc: Post }) {
  const id = doc.id
  const section = [doc.category, doc.subcategory]
    .map((item) => (item && typeof item === "object" ? item.name : ""))
    .filter(Boolean)
  const byline = doc.author && typeof doc.author === "object" ? doc.author.name : "Author pending"
  const published = doc.publicationDate || doc.publishedAt
  const date =
    published &&
    new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(
      new Date(published)
    )
  const chosen = Math.max(0, Math.round(doc.readingMinutes ?? 0))
  const minutes = chosen || Math.max(1, Math.ceil(words(doc.content?.root) / 220))
  return (
    <>
      <nav>
        <a href={"/admin/collections/posts/" + id}>← Back to editor</a>
        <span>
          Private preview ·{" "}
          {doc.archivedAt ? "Archived" : doc._status === "published" ? "Published" : "Draft"}
        </span>
      </nav>
      <main>
        <header>
          <div className="masthead">The Journal</div>
          {section.length > 0 && <p className="section">{section.join(" · ")}</p>}
          <h1>{doc.title || "Untitled article"}</h1>
          {doc.excerpt && <p className="excerpt">{doc.excerpt}</p>}
          <div className="details">
            <span>{byline}</span>
            <span>{[date, minutes + " min read"].filter(Boolean).join("   |   ")}</span>
          </div>
        </header>
        <Photograph
          image={doc.coverImage}
          hero
          fallbackCaption={section[0] ? section[0] + " — Ademato archive" : "Ademato archive"}
        />
        <article>
          {doc.content?.root?.children?.length ? (
            <RichText className="rich-text" data={doc.content} converters={converters} />
          ) : (
            <p className="empty">Article text will appear here once saved.</p>
          )}
          {doc.gallery?.map((image, i) => (
            <Photograph key={i} image={image} />
          ))}
        </article>
      </main>
    </>
  )
}
