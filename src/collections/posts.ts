import {
  APIError,
  ValidationError,
  type Access,
  type CollectionConfig,
  type PayloadRequest,
} from "payload"
import {
  checkPath,
  editorial,
  importing,
  importKey,
  minExcerptLength,
  relationshipID,
  slugField,
} from "./journal"
import { articleImages } from "./articleImages"
import { articleActions, checkWorkflow, pendingJobs } from "./workflow"
import { guardReview, reviews } from "./reviews"
import { reviewFilter, reviewQueue, startReview } from "./reviewStore"
import { slugCheck } from "./slugCheck"
import { checkCanonical, seoFields } from "./seo"
import { slugFromTitle } from "../seo/defaults"
import { validateActions, validateLinks } from "./blocks"
import { liveArticles, requirePublished } from "./curation"

const staffOrOwnDraft: Access = ({ req: { user } }) => {
  if (!user) return false
  if (user.role !== "contributor") return user.role === "administrator" || user.role === "editor"
  return {
    createdBy: { equals: user.id },
    _status: { equals: "draft" },
    publishedAt: { exists: false },
    archivedAt: { exists: false },
  }
}

const validMinutes = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 180) ||
  "Enter whole minutes from 1 to 180, or leave blank for an estimate."

// The saved draft may differ from the live article, so read the public rows separately.
async function liveIDs(req: PayloadRequest, ids: number[]) {
  const { docs } = await req.payload.find({
    collection: "posts",
    req,
    overrideAccess: true,
    draft: false,
    depth: 0,
    pagination: false,
    select: { _status: true },
    where: { and: [liveArticles, { id: { in: ids } }] },
  })
  return new Set(docs.map(({ id }) => id))
}

export const posts: CollectionConfig = {
  slug: "posts",
  labels: { singular: "Article", plural: "Articles" },
  disableDuplicate: true,
  endpoints: [slugCheck, ...articleActions, ...reviews],
  admin: {
    group: "Journal",
    useAsTitle: "title",
    baseFilter: ({ req }) => reviewFilter(req),
    components: {
      beforeListTable: ["/admin/EditorialControls#ReviewFilter"],
      edit: {
        beforeDocumentControls: ["/admin/EditorialControls#ReviewShortcut"],
        PublishButton: "/admin/PublishingControls#Publish",
        SaveDraftButton: "/admin/PublishingControls#SaveDraft",
        UnpublishButton: "/admin/PublishingControls#Unpublish",
      },
    },
    defaultColumns: ["title", "_status", "workflow", "author", "category", "updatedAt"],
  },
  access: {
    create: ({ req }) => Boolean(req.user),
    read: staffOrOwnDraft,
    update: (args) =>
      args.data?._status === "published" ? editorial(args) : staffOrOwnDraft(args),
    delete: editorial,
    readVersions: editorial,
  },
  versions: {
    drafts: { schedulePublish: { timeFormat: "HH:mm", timeIntervals: 5 } },
    maxPerDoc: 50,
  },
  hooks: {
    afterOperation: [
      async ({ operation, args, result, req }) => {
        // Only enrich the authorized admin list page, never public reads or stored versions.
        if (operation !== "find" || !args.includeLockStatus || !req.user || !result.docs.length)
          return result
        const rows = await reviewQueue(
          req,
          result.docs.map((doc) => Number(doc.id)),
          "list"
        )
        const states = new Map(rows.map(({ id, state }) => [id, state]))
        const live = await liveIDs(
          req,
          result.docs.map((doc) => Number(doc.id))
        )
        for (const doc of result.docs) {
          doc.workflow = states.get(Number(doc.id))
          doc.live = live.has(Number(doc.id))
        }
        return result
      },
    ],
    beforeValidate: [
      ({ data, originalDoc, req }) => {
        // Payload skips field validation for drafts, and previews would show the bad value.
        const minutes = validMinutes(data?.readingMinutes)
        if (minutes !== true) {
          const error = new ValidationError({
            req,
            collection: "posts",
            errors: [{ path: "readingMinutes", message: minutes }],
          })
          error.message = minutes
          throw error
        }
        if (data?._status === "published" && !data.slug && !originalDoc?.slug) {
          const title = data.title || originalDoc?.title
          if (typeof title === "string") data.slug = slugFromTitle(title)
        }
        return data
      },
    ],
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
        await checkWorkflow(req, data, originalDoc)
        if (operation === "update" && !req.context.archiveAction)
          await guardReview(req, data, originalDoc)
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
        const merged = { ...originalDoc, ...data }
        if (data._status === "published") validateActions(merged.content?.root)
        await validateLinks(req, merged.content, data._status === "published")
        if (merged.related?.length && (data._status === "published" || data.related)) {
          if (!Array.isArray(merged.related) || merged.related.length > 2)
            throw new APIError("Choose up to two related articles.", 400)
          await requirePublished(req, merged.related, originalDoc?.id)
        }
        checkCanonical(merged.canonicalURL, req)
        await checkPath(req, merged.slug, "posts", originalDoc?.id)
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
        const originalDate = operation === "create" && importing(req) && data.publishedAt
        const assigned = merged.publicationDate
        if (
          assigned &&
          (!Number.isFinite(Date.parse(assigned)) || Date.parse(assigned) > Date.now())
        )
          throw new APIError(
            "Choose a past publication date. Use Schedule publish for future releases.",
            400
          )
        data.publishedAt =
          data._status === "published"
            ? assigned || originalDoc?.publishedAt || originalDate || new Date().toISOString()
            : originalDoc?.publishedAt || null
        data.publicModifiedAt =
          data._status === "published"
            ? originalDate || new Date().toISOString()
            : originalDoc?.publicModifiedAt || null
        return data
      },
    ],
    afterChange: [
      async ({ doc, req, operation }) => {
        if (operation === "create") await startReview(req, doc.id)
        if (doc._status !== "published" || !doc.slug) return
        const where = { slug: { equals: doc.slug } }
        const exists = await req.payload.count({
          collection: "journal-paths",
          req,
          where,
          overrideAccess: true,
        })
        if (!exists.totalDocs) {
          await req.payload.create({
            collection: "journal-paths",
            req,
            overrideAccess: true,
            data: { slug: doc.slug, article: doc.id },
            depth: 0,
          })
        }
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        await req.payload.db.deleteMany({
          collection: "payload-jobs",
          req,
          where: pendingJobs(Number(id)),
        })
        await req.payload.delete({
          collection: "journal-paths",
          req,
          overrideAccess: true,
          where: { article: { equals: id } },
          depth: 0,
        })
      },
    ],
  },
  fields: [
    importKey(),
    {
      name: "workflow",
      type: "ui",
      label: "Review",
      admin: {
        position: "sidebar",
        disableListColumn: false,
        components: {
          Field: "/admin/ArticleActions#ArticleActions",
          Cell: "/admin/EditorialControls#ReviewCell",
        },
      },
    },
    {
      name: "archivedAt",
      label: "Archived",
      type: "date",
      index: true,
      admin: { hidden: true, readOnly: true },
      access: { create: () => false, update: () => false },
    },
    {
      name: "_status",
      label: "Status",
      type: "select",
      // Payload merges the built-in draft and published choices into this field.
      options: [],
      admin: { components: { Cell: "/admin/EditorialControls#StatusCell" } },
      access: { create: editorial, update: editorial },
    },
    { name: "title", type: "text", required: true, maxLength: 160 },
    { ...slugField(), admin: { components: { Description: "/admin/SlugCheck#SlugHint" } } },
    {
      name: "excerpt",
      type: "textarea",
      required: true,
      minLength: minExcerptLength,
      maxLength: 400,
      admin: {
        description: "One or two sentences for Journal cards and search results, 20 to 400 characters.",
      },
    },
    {
      name: "coverImage",
      label: "Cover image",
      type: "upload",
      relationTo: "media",
      admin: {
        description:
          "Without a cover, the Journal card shows text only. Choose a landscape photograph with room for 4:3 and 16:9 crops.",
      },
    },
    { name: "content", type: "richText", required: true },
    {
      name: "related",
      label: "Related articles",
      type: "relationship",
      relationTo: "posts",
      hasMany: true,
      maxRows: 2,
      maxDepth: 1,
      access: { create: editorial, update: editorial, read: editorial },
      filterOptions: ({ id }) =>
        id ? { and: [liveArticles, { id: { not_equals: id } }] } : liveArticles,
      admin: {
        allowCreate: false,
        description:
          "Choose up to two published stories in display order. Leave empty for the latest two other stories.",
      },
    },
    ...seoFields,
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
      name: "readingMinutes",
      type: "number",
      label: "Reading time (minutes)",
      min: 1,
      max: 180,
      validate: validMinutes,
      admin: { position: "sidebar", description: "Leave blank to estimate from article length." },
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
      name: "publicationDate",
      label: "Publication date override",
      type: "date",
      access: { create: editorial, update: editorial, read: editorial },
      admin: {
        position: "sidebar",
        date: { pickerAppearance: "dayAndTime" },
        description:
          "Optional past date for the byline. Applies on publication. Use Schedule publish for a future release.",
      },
    },
    {
      name: "publishedAt",
      label: "Published date",
      type: "date",
      admin: {
        readOnly: true,
        position: "sidebar",
        components: { Field: "/admin/ArticleFields#FirstPublished" },
      },
    },
  ],
}
