import { APIError, type Block, type PayloadRequest } from "payload"
import { action, destination, isWritableLink, linkedArticle } from "../editorialLinks"
import { liveArticles } from "./curation"

function button(watch: boolean): Block {
  const name = watch ? "Watch listing" : "Call to action"
  return {
    slug: watch ? "watchLink" : "callToAction",
    labels: { singular: name, plural: watch ? "Watch listings" : "Calls to action" },
    fields: [
      {
        name: "label",
        label: "Button text",
        type: "text",
        required: true,
        maxLength: 100,
        ...(watch ? { defaultValue: "View this watch" } : {}),
      },
      {
        name: "href",
        label: watch ? "Ademato watch URL" : "Destination",
        type: "text",
        required: true,
        admin: watch
          ? { components: { Field: "/admin/WatchField#WatchField" } }
          : { description: "Enter a storefront path such as /shop or a complete HTTPS link." },
        validate: (value: string | null | undefined) =>
          !!destination(value, watch) ||
          (watch
            ? "Choose an Ademato watch listing."
            : "Enter a storefront path or HTTPS address."),
      },
    ],
  }
}
export const editorialBlocks = [button(false), button(true)]

// Validate API writes and restored snapshots independently of the editor UI.
export function validateActions(node: unknown) {
  if (!node || typeof node !== "object") return
  if ("type" in node && node.type === "block" && !("fields" in node && action(node.fields)))
    throw new APIError(
      "Every button needs text and a valid destination. Watch listings must use an Ademato watch URL.",
      400
    )
  if ("children" in node && Array.isArray(node.children)) node.children.forEach(validateActions)
}

// Payload's error pop-up splits a message into a list at its first colon.
const linkName = (node: unknown) => linkText(node).trim().replaceAll(":", "") || "without text"

function linkText(node: unknown): string {
  if (!node || typeof node !== "object") return ""
  if ("text" in node && typeof node.text === "string") return node.text
  return "children" in node && Array.isArray(node.children) ? node.children.map(linkText).join("") : ""
}

function articleLinks(node: unknown, links = new Map<number, string>()) {
  if (!node || typeof node !== "object") return links
  if ("type" in node && node.type === "link" && "fields" in node) {
    const { fields } = node
    if (
      fields &&
      typeof fields === "object" &&
      "linkType" in fields &&
      fields.linkType === "internal"
    ) {
      const id = linkedArticle(fields)?.id
      if (!id)
        throw new APIError(
          `The link “${linkName(node)}” must point to a Journal article or a web address. Choose a published article or remove the link.`,
          400
        )
      links.set(id, linkName(node))
    }
  }
  if ("children" in node && Array.isArray(node.children))
    node.children.forEach((child) => articleLinks(child, links))
  return links
}

const bodyLinks = (content: unknown) =>
  articleLinks(content && typeof content === "object" && "root" in content ? content.root : null)

// Refuse a link to anything other than an article, even in a draft.
export function validateLinks(content: unknown) {
  bodyLinks(content)
}

// Delivery removes the link from an address it cannot use and leaves plain text.
export function validateAddresses(node: unknown) {
  if (!node || typeof node !== "object") return
  if ("type" in node && (node.type === "link" || node.type === "autolink") && "fields" in node) {
    const { fields } = node
    const custom =
      fields && typeof fields === "object" && !("linkType" in fields && fields.linkType === "internal")
    if (custom && !isWritableLink("url" in fields ? fields.url : null))
      throw new APIError(
        `The link “${linkName(node)}” has an address that will not work. Edit the link to correct it or remove it.`,
        400
      )
  }
  if ("children" in node && Array.isArray(node.children)) node.children.forEach(validateAddresses)
}

// Readers would see plain text where a link points to a draft or withdrawn article.
export async function requireLiveLinks(
  req: PayloadRequest,
  content: unknown,
  self?: number,
  scheduled?: (ids: number[]) => Promise<Set<number>>
) {
  if (content && typeof content === "object" && "root" in content) validateAddresses(content.root)
  const links = bodyLinks(content)
  const ids = [...links.keys()].filter((id) => id !== self)
  if (!ids.length) return
  const { docs } = await req.payload.find({
    collection: "posts",
    req,
    overrideAccess: true,
    draft: false,
    depth: 0,
    pagination: false,
    select: { slug: true },
    where: { and: [liveArticles, { id: { in: ids } }] },
  })
  const live = new Set(docs.map(({ id }) => id))
  const pending = ids.filter((id) => !live.has(id))
  const coming = pending.length && scheduled ? await scheduled(pending) : new Set<number>()
  const missing = pending.find((id) => !coming.has(id))
  if (missing)
    throw new APIError(
      `The link “${links.get(missing)}” points to an article that is not published. Publish that article first or remove the link.`,
      400
    )
}
