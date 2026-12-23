import {
  APIError,
  ValidationError,
  type Access,
  type CollectionConfig,
  type Field,
  type PayloadRequest,
  type TextField,
} from "payload"
import { sql, type PostgresAdapter } from "@payloadcms/db-postgres"
import { childPath, lockTopics, renameCategory, reserveTopic } from "./topicPaths"

export const editorial = ({ req: { user } }: { req: PayloadRequest }) =>
  user?.role === "administrator" || user?.role === "editor"

const staff: Access = ({ req }) => Boolean(req.user)
const access = { read: staff, create: editorial, update: editorial, delete: editorial }
const admin = { group: "Journal", useAsTitle: "name" }

export function importing(req: PayloadRequest) {
  return (
    req.payloadAPI === "local" &&
    req.user?.role === "administrator" &&
    req.context.journalImport === true
  )
}

// The original URL remains stable even if staff change a slug or replace a photo.
export function importKey(): TextField {
  return {
    name: "sourcePath",
    type: "text",
    unique: true,
    admin: { hidden: true },
    access: { create: ({ req }) => importing(req), update: () => false },
  }
}

export const minExcerptLength = 20

// Category and subcategory pages are public, so they need their own search copy.
const searchFields: Field[] = [
  {
    name: "seoTitle",
    label: "Search title",
    type: "text",
    maxLength: 100,
    admin: { description: "Aim for up to 60 characters. Leave blank to use the name." },
  },
  {
    name: "metaDescription",
    label: "Meta description",
    type: "textarea",
    maxLength: 300,
    admin: {
      description: "Aim for 70 to 160 characters. Leave blank to use the tagline or a standard line.",
    },
  },
]

export function slugField(): TextField {
  return {
    name: "slug",
    type: "text",
    required: true,
    unique: true,
    maxLength: 120,
    admin: { description: "Use lowercase words separated by hyphens." },
    validate: (value: string | null | undefined) =>
      (typeof value === "string" &&
        value.length <= 120 &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) ||
      "Use up to 120 lowercase letters or digits separated by single hyphens.",
  }
}

// Top-level categories and articles share the same /journal/<slug> route.
export const retired = new Set([
  "rolex-daytona-investment-guide",
  "patek-philippe-nautilus-history",
  "audemars-piguet-royal-oak-collectors",
  "how-to-authenticate-a-luxury-watch",
  "care-and-maintenance-protecting-your-timepiece",
])

export async function checkPath(
  req: PayloadRequest,
  slug: unknown,
  collection: "posts" | "categories",
  articleID?: number
) {
  if (typeof slug !== "string" || !slug) return
  function invalid(message: string): never {
    const error = new ValidationError({ req, collection, errors: [{ path: "slug", message }] })
    // Production REST responses can omit the nested field errors.
    error.message = message
    throw error
  }
  if (retired.has(slug)) invalid("This address is reserved for a previous article.")
  // Draft edits live in the versions table. Serialize simultaneous claims across
  // both tables and categories until Payload commits the current transaction.
  const db = req.payload.db as Pick<PostgresAdapter, "sessions">
  const tx = req.transactionID && db.sessions[await req.transactionID]?.db
  if (tx && "execute" in tx) {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(2421, hashtext(${slug}))`)
  }
  if (collection === "posts") await reserveTopic(req, slug)
  const history = await req.payload.count({
    collection: "journal-paths",
    req,
    overrideAccess: true,
    where: { slug: { equals: slug }, ...(articleID ? { article: { not_equals: articleID } } : {}) },
  })
  if (history.totalDocs) invalid("This slug is already in use by a published article or redirect.")
  const exists = async (target: "categories" | "posts", draft = false) =>
    (
      await req.payload.find({
        collection: target,
        req,
        draft,
        where: {
          slug: { equals: slug },
          ...(target === "posts" && articleID ? { id: { not_equals: articleID } } : {}),
        },
        limit: 1,
        depth: 0,
        select: { slug: true },
        overrideAccess: true,
      })
    ).docs.length > 0
  if (
    (collection === "posts" && (await exists("categories"))) ||
    (await exists("posts")) ||
    (await exists("posts", true))
  ) {
    invalid(
      "This slug is already in use by another article, draft or category. Choose a different slug."
    )
  }
}

export function relationshipID(value: unknown): number | undefined {
  const id = value && typeof value === "object" && "id" in value ? value.id : value
  if (typeof id !== "number" && typeof id !== "string") return undefined
  const n = Number(id)
  return Number.isSafeInteger(n) && n > 0 ? n : undefined
}

type Assignment = "author" | "category" | "subcategory"

async function protectReferences(req: PayloadRequest, field: Assignment, id: number | string) {
  // A live article can outlast its original revision as new drafts accumulate.
  const current = await req.payload.count({
    collection: "posts",
    req,
    overrideAccess: true,
    where: { [field]: { equals: id } },
  })
  if (current.totalDocs) {
    throw new APIError("An article still uses this record.", 409)
  }
  // Include retained revisions so restoring an older version preserves its classification.
  const history = await req.payload.findVersions({
    collection: "posts",
    req,
    overrideAccess: true,
    where: { [`version.${field}`]: { equals: id } },
    limit: 1,
    depth: 0,
  })
  if (history.docs.length) {
    throw new APIError("An article or saved revision still uses this record.", 409)
  }
}

const name: TextField = { name: "name", type: "text", required: true, maxLength: 100 }
const nameSlug: TextField = {
  ...slugField(),
  admin: { components: { Description: "/admin/SlugCheck#NameSlugHint" } },
}
export const authors: CollectionConfig = {
  slug: "authors",
  access,
  admin: {
    ...admin,
    description: "Public bylines are independent of staff logins.",
    defaultColumns: ["name", "slug", "updatedAt"],
  },
  fields: [
    { ...name, label: "Display name" },
    nameSlug,
    { name: "bio", label: "Short biography", type: "textarea", maxLength: 600 },
  ],
  hooks: { beforeDelete: [({ req, id }) => protectReferences(req, "author", id)] },
}

export const categories: CollectionConfig = {
  slug: "categories",
  labels: { singular: "Category", plural: "Categories" },
  access,
  admin: { ...admin, defaultColumns: ["name", "slug", "tagline"] },
  fields: [
    { ...name },
    nameSlug,
    { name: "tagline", type: "text", maxLength: 200 },
    ...searchFields,
  ],
  hooks: {
    beforeChange: [
      async ({ req, data, originalDoc }) => {
        await lockTopics(req)
        const slug = data.slug ?? originalDoc?.slug
        await checkPath(req, slug, "categories")
        await reserveTopic(req, slug, originalDoc?.id)
        if (originalDoc?.id) await renameCategory(req, originalDoc.id, originalDoc.slug, slug)
        return data
      },
    ],
    beforeDelete: [
      async ({ req, id }) => {
        const children = await req.payload.count({
          req,
          collection: "subcategories",
          where: { category: { equals: id } },
        })
        if (children.totalDocs)
          throw new APIError("Move or remove this category’s subcategories first.", 409)
        await protectReferences(req, "category", id)
      },
    ],
  },
}

export const subcategories: CollectionConfig = {
  slug: "subcategories",
  labels: { singular: "Subcategory", plural: "Subcategories" },
  access,
  admin: { ...admin, defaultColumns: ["name", "category", "slug"] },
  fields: [
    {
      name: "category",
      type: "relationship",
      relationTo: "categories",
      required: true,
      index: true,
    },
    { ...name },
    nameSlug,
    ...searchFields,
  ],
  hooks: {
    beforeChange: [
      async ({ operation, data, originalDoc, req }) => {
        await lockTopics(req)
        const parent = relationshipID(data.category ?? originalDoc?.category)
        const previous = relationshipID(originalDoc?.category)
        if (parent) {
          const next = await childPath(req, parent, data.slug ?? originalDoc?.slug)
          await reserveTopic(req, next, originalDoc?.id)
          if (previous && originalDoc?.id) {
            const old = await childPath(req, previous, originalDoc.slug)
            if (old !== next) await reserveTopic(req, old, originalDoc.id, true)
          }
        }
        if (
          operation === "update" &&
          data.category !== undefined &&
          relationshipID(data.category) !== relationshipID(originalDoc.category)
        ) {
          await protectReferences(req, "subcategory", originalDoc.id)
        }
        return data
      },
    ],
    beforeDelete: [({ req, id }) => protectReferences(req, "subcategory", id)],
  },
}
