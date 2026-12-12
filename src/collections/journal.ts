import {
  APIError,
  type Access,
  type CollectionConfig,
  type PayloadRequest,
  type TextField,
} from "payload"

export const editorial = ({ req: { user } }: { req: PayloadRequest }) =>
  user?.role === "administrator" || user?.role === "editor"

const staff: Access = ({ req }) => Boolean(req.user)
const access = { read: staff, create: editorial, update: editorial, delete: editorial }
const admin = { group: "Journal", useAsTitle: "name" }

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
const retired = new Set([
  "rolex-daytona-investment-guide",
  "patek-philippe-nautilus-history",
  "audemars-piguet-royal-oak-collectors",
  "how-to-authenticate-a-luxury-watch",
  "care-and-maintenance-protecting-your-timepiece",
])

export async function checkPath(req: PayloadRequest, slug: unknown, other: "posts" | "categories") {
  if (typeof slug !== "string" || !slug) return
  if (retired.has(slug)) throw new APIError("This address is reserved for a previous article.", 400)
  const exists = async (draft: boolean) =>
    (
      await req.payload.find({
        collection: other,
        req,
        draft,
        where: { slug: { equals: slug } },
        limit: 1,
        depth: 0,
        select: { slug: true },
        overrideAccess: true,
      })
    ).docs.length > 0
  if ((await exists(false)) || (other === "posts" && (await exists(true)))) {
    throw new APIError("This Journal address is already used by an article or category.", 400)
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
    slugField(),
    { name: "bio", label: "Short biography", type: "textarea", maxLength: 600 },
  ],
  hooks: { beforeDelete: [({ req, id }) => protectReferences(req, "author", id)] },
}

export const categories: CollectionConfig = {
  slug: "categories",
  labels: { singular: "Category", plural: "Categories" },
  access,
  admin: { ...admin, defaultColumns: ["name", "slug", "tagline"] },
  fields: [{ ...name }, slugField(), { name: "tagline", type: "text", maxLength: 200 }],
  hooks: {
    beforeChange: [
      async ({ req, data }) => {
        await checkPath(req, data.slug, "posts")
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
    slugField(),
  ],
  hooks: {
    beforeChange: [
      async ({ operation, data, originalDoc, req }) => {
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
