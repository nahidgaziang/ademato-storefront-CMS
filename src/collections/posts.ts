import { APIError, type Access, type CollectionConfig } from "payload"
import { checkPath, editorial, relationshipID, slugField } from "./journal"
import { articleImages } from "./articleImages"

const staffOrOwnDraft: Access = ({ req: { user } }) => {
  if (!user) return false
  if (user.role !== "contributor") return user.role === "administrator" || user.role === "editor"
  return {
    createdBy: { equals: user.id },
    _status: { equals: "draft" },
    publishedAt: { exists: false },
  }
}

export const posts: CollectionConfig = {
  slug: "posts",
  labels: { singular: "Article", plural: "Articles" },
  admin: {
    group: "Journal",
    useAsTitle: "title",
    components: {
      edit: {
        PublishButton: "/admin/PublishingControls#Publish",
        UnpublishButton: "/admin/PublishingControls#Unpublish",
      },
    },
    defaultColumns: ["title", "_status", "author", "category", "updatedAt"],
  },
  access: {
    create: ({ req }) => Boolean(req.user),
    read: staffOrOwnDraft,
    update: staffOrOwnDraft,
    delete: editorial,
    readVersions: editorial,
  },
  versions: { drafts: true, maxPerDoc: 50 },
  hooks: {
    beforeOperation: [
      ({ operation, args, req }) => {
        if (
          (operation === "create" || operation === "update") &&
          req.user?.role === "contributor" &&
          args.data?._status === "published"
        ) {
          throw new APIError("Contributors may only save drafts.", 403)
        }
      },
    ],
    beforeChange: [
      async ({ data, operation, originalDoc, req }) => {
        const { user } = req
        if (!user) throw new APIError("Sign in to edit an article.", 403)
        if (user.role === "contributor") {
          if (
            data._status === "published" ||
            originalDoc?.publishedAt ||
            originalDoc?._status === "published"
          ) {
            throw new APIError(
              "Only an editor or administrator can publish or revise live articles.",
              403
            )
          }
          data._status = "draft"
        }
        await checkPath(req, data.slug, "categories")
        const merged = { ...originalDoc, ...data }
        data.imageReferences = await articleImages(merged, req)
        const category = relationshipID(merged.category)
        const subcategory = relationshipID(merged.subcategory)
        if (subcategory) {
          const topic = await req.payload.findByID({
            collection: "subcategories",
            id: subcategory,
            req,
            overrideAccess: false,
            depth: 0,
            disableErrors: true,
          })
          if (!topic || relationshipID(topic.category) !== category) {
            throw new APIError("Select a subcategory that belongs to the chosen category.", 400)
          }
        }
        data.createdBy = operation === "create" ? user.id : originalDoc.createdBy
        data.publishedAt =
          originalDoc?.publishedAt ||
          (data._status === "published" ? new Date().toISOString() : null)
        return data
      },
    ],
  },
  fields: [
    {
      name: "_status",
      type: "select",
      // Payload merges the built-in draft and published choices into this field.
      options: [],
      access: { create: editorial, update: editorial },
    },
    { name: "title", type: "text", required: true, maxLength: 160 },
    slugField(),
    { name: "excerpt", type: "textarea", required: true, maxLength: 400 },
    {
      name: "coverImage",
      label: "Cover image",
      type: "upload",
      relationTo: "media",
      admin: {
        description: "Choose a landscape photograph. Allow space for both 4:3 and 16:9 crops.",
      },
    },
    { name: "content", type: "richText", required: true },
    {
      name: "gallery",
      type: "upload",
      relationTo: "media",
      hasMany: true,
      admin: { description: "Select and arrange additional photographs in display order." },
    },
    {
      name: "imageReferences",
      type: "relationship",
      relationTo: "media",
      hasMany: true,
      hidden: true,
      maxDepth: 0,
    },
    {
      name: "author",
      label: "Author",
      type: "relationship",
      relationTo: "authors",
      required: true,
      index: true,
      admin: { position: "sidebar", description: "Public byline shown on the article." },
    },
    {
      name: "category",
      type: "relationship",
      relationTo: "categories",
      required: true,
      index: true,
      admin: { position: "sidebar" },
    },
    {
      name: "subcategory",
      type: "relationship",
      relationTo: "subcategories",
      required: true,
      index: true,
      filterOptions: ({ siblingData }) => {
        const category = relationshipID(
          siblingData && typeof siblingData === "object" && "category" in siblingData
            ? siblingData.category
            : null
        )
        return category ? { category: { equals: category } } : false
      },
      admin: { position: "sidebar", components: { Field: "/admin/ArticleFields#Subcategory" } },
    },
    {
      name: "createdBy",
      type: "relationship",
      relationTo: "users",
      index: true,
      admin: {
        readOnly: true,
        position: "sidebar",
        components: { Field: "/admin/ArticleInfo#CreatedBy" },
      },
    },
    {
      name: "publishedAt",
      label: "First published",
      type: "date",
      admin: {
        readOnly: true,
        position: "sidebar",
        components: { Field: "/admin/ArticleFields#FirstPublished" },
      },
    },
  ],
}
