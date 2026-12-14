import { createHash } from "node:crypto"
import type { Media, Placement, Post } from "../payload-types"
import { resolveCopy } from "../seo/defaults"
import { action } from "../editorialLinks"
import { slots } from "../placementCatalog"

function populated<T>(value: number | T | null | undefined) {
  return value && typeof value === "object" ? value : null
}

// An image address belongs to a published record. Resolve it from that record
// again at download time so unpublishing also removes access to its images.
export type Assets = Map<string, { filename: string; mimeType: string }>
function photographs(owner: string, assets?: Assets) {
  return (input: Post["coverImage"]) => {
    const image = populated<Media>(input)
    if (!image) return null
    const file = image.sizes?.inline?.filename ? image.sizes.inline : image
    const { filename, mimeType, width, height } = file
    if (!filename || !mimeType || !/^image\/(jpeg|png|webp|avif)$/.test(mimeType)) return null
    const key = createHash("sha256")
      .update(filename + ":" + image.updatedAt)
      .digest("hex")
      .slice(0, 32)
    assets?.set(key, { filename, mimeType })
    return {
      src: "/editorial-media/" + owner + "/" + key,
      width,
      height,
      alt: image.alt,
      caption: image.caption,
      credit: image.credit,
      focalX: image.focalX ?? 50,
      focalY: image.focalY ?? 50,
    }
  }
}

export function placement(doc: Placement, assets?: Assets) {
  const photo = photographs("placements/" + doc.slot, assets)
  const original = slots.find((slot) => slot.key === doc.slot)?.file
  function selection(input: Placement["image"] | Placement["mobileImage"]) {
    const file = photo(input)
    return (
      file && { ...file, original: !!original && populated<Media>(input)?.sourcePath === original }
    )
  }
  return {
    slot: doc.slot,
    image: selection(doc.image),
    mobileImage: selection(doc.mobileImage),
    modifiedAt: doc.updatedAt,
  }
}

export function topics(doc: Pick<Post, "category" | "subcategory">) {
  const category = populated(doc.category)
  const subcategory = populated(doc.subcategory)
  return {
    category: category && { slug: category.slug, name: category.name, tagline: category.tagline },
    subcategory: subcategory && { slug: subcategory.slug, name: subcategory.name },
  }
}

function countWords(node: unknown): number {
  if (!node || typeof node !== "object") return 0
  if ("text" in node && typeof node.text === "string") return node.text.match(/\S+/g)?.length ?? 0
  return "children" in node && Array.isArray(node.children)
    ? node.children.reduce((sum, n) => sum + countWords(n), 0)
    : 0
}

type Story = Omit<Post, "createdAt">

export function card(doc: Story, assets?: Assets) {
  const author = populated(doc.author)
  return {
    slug: doc.slug,
    title: doc.title,
    excerpt: doc.excerpt,
    ...topics(doc),
    author: author?.name ?? null,
    publishedAt: doc.publishedAt,
    modifiedAt: doc.publicModifiedAt || doc.updatedAt,
    readingMinutes:
      doc.readingMinutes || Math.max(1, Math.ceil(countWords(doc.content?.root) / 220)),
    cover: photographs("journal/" + doc.slug, assets)(doc.coverImage),
  }
}

type Image = ReturnType<ReturnType<typeof photographs>>
type Block = {
  type: string
  text?: string
  format?: number
  tag?: string
  href?: string
  label?: string
  watch?: boolean
  colSpan?: number
  rowSpan?: number
  header?: boolean
  image?: Image
  children?: Block[]
}

// Never forward arbitrary Lexical fields, populated documents, HTML or style strings.
function blocks(nodes: unknown, photo: ReturnType<typeof photographs>): Block[] {
  if (!Array.isArray(nodes)) return []
  const result: Block[] = []
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue
    const { type } = node
    if (type === "text" && typeof node.text === "string") {
      result.push({ type, text: node.text, format: Number(node.format) & 127 })
    } else if (type === "block") {
      const button = action(node.fields)
      if (button) result.push({ type: "action", ...button })
    } else if (type === "upload" && node.relationTo === "media") {
      const image = photo(node.value)
      if (image) result.push({ type: "image", image })
    } else if (type === "linebreak" || type === "horizontalrule") {
      result.push({ type })
    } else {
      const children = blocks(node.children, photo)
      if (type === "link" || type === "autolink") {
        const href = node.fields?.url
        if (
          typeof href === "string" &&
          /^(https?:\/\/|mailto:|tel:|#|\/(?![\/\\]))/i.test(href) &&
          !/[\x00-\x1f\\]/.test(href)
        )
          result.push({ type: "link", href, children })
        else result.push(...children)
      } else if (type === "heading") {
        result.push({ type, tag: /^h[2-6]$/.test(node.tag) ? node.tag : "h2", children })
      } else if (type === "list") {
        result.push({ type, tag: node.listType === "number" ? "ol" : "ul", children })
      } else if (type === "tablecell") {
        const span = (n: unknown) =>
          typeof n === "number" && Number.isInteger(n) && n > 0 && n <= 100 ? n : 1
        result.push({
          type,
          children,
          header: !!node.headerState,
          colSpan: span(node.colSpan),
          rowSpan: span(node.rowSpan),
        })
      } else if (["paragraph", "quote", "listitem", "table", "tablerow"].includes(type)) {
        result.push({ type, children })
      } else result.push(...children)
    }
  }
  return result
}

export function article(doc: Story, assets?: Assets) {
  const photo = photographs("journal/" + doc.slug, assets)
  const socialImage = photo(doc.socialImage || doc.coverImage)
  return {
    ...card(doc, assets),
    content: blocks(doc.content.root.children, photo),
    gallery: (doc.gallery || []).map(photo).filter(Boolean),
    seo: {
      ...resolveCopy(doc),
      noIndex: !!doc.noIndex,
      socialImage: socialImage && { ...socialImage, alt: doc.socialAlt?.trim() || socialImage.alt },
    },
  }
}
