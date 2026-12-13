import config from "@payload-config"
import { RichText, type JSXConvertersFunction } from "@payloadcms/richtext-lexical/react"
import { headers } from "next/headers"
import { notFound } from "next/navigation"
import { getPayload } from "payload"
import type { ReactNode } from "react"
import type { Media } from "../../../payload-types"

export const dynamic = "force-dynamic"

function Photograph({
  image,
  hero = false,
}: {
  image: Media | number | null | undefined
  hero?: boolean
}) {
  if (!image || typeof image !== "object" || !image.filename) return null
  const src = (filename: string) =>
    "/api/media/file/" + encodeURIComponent(filename) + "?v=" + encodeURIComponent(image.updatedAt)
  const variant = hero ? image.sizes?.desktopHero : image.sizes?.inline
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
      {(image.caption || image.credit) && (
        <figcaption>{[image.caption, image.credit].filter(Boolean).join(" · ")}</figcaption>
      )}
    </figure>
  )
}

function link(url: unknown, children: ReactNode) {
  if (typeof url !== "string" || !/^(https?:\/\/|mailto:|tel:|#|\/(?![\/\\]))/i.test(url))
    return children
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

const converters: JSXConvertersFunction = ({ defaultConverters }) => ({
  ...defaultConverters,
  link: ({ node, nodesToJSX }) => link(node.fields?.url, nodesToJSX({ nodes: node.children })),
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

export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound()
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) notFound()
  const doc = await payload.findByID({
    collection: "posts",
    id: Number(id),
    user,
    draft: true,
    overrideAccess: false,
    depth: 1,
    disableErrors: true,
  })
  if (!doc) notFound()
  const section = [doc.category, doc.subcategory]
    .map((item) => (item && typeof item === "object" ? item.name : ""))
    .filter(Boolean)
  const byline = doc.author && typeof doc.author === "object" ? doc.author.name : "Author pending"
  const date =
    doc.publishedAt &&
    new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(
      new Date(doc.publishedAt)
    )
  const minutes = doc.readingMinutes || Math.ceil(words(doc.content?.root) / 220)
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
            {[byline, date, minutes && minutes + " min read"]
              .filter(Boolean)
              .join("   |   ")}
          </div>
        </header>
        <Photograph image={doc.coverImage} hero />
        <article>
          {doc.content?.root?.children?.length ? (
            <RichText data={doc.content} converters={converters} />
          ) : (
            <p className="empty">Article text will appear here once saved.</p>
          )}
        </article>
        {!!doc.gallery?.length && (
          <section aria-label="Photo gallery" className="gallery">
            {doc.gallery.map((image, i) => (
              <Photograph key={i} image={image} />
            ))}
          </section>
        )}
      </main>
    </>
  )
}
