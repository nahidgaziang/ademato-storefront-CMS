import { ValidationError, type CollectionConfig, type Field, type PayloadRequest } from "payload"
import { editorial } from "./journal"
import { journal, validCanonical } from "../seo/defaults"

export const seoFields: Field[] = [
  {
    type: "collapsible",
    label: "Search and social sharing (SEO)",
    admin: { initCollapsed: true },
    fields: [
      { name: "focusKeyword", label: "Focus keyword", type: "text", maxLength: 100 },
      {
        name: "secondaryKeywords",
        label: "Secondary keywords",
        type: "text",
        maxLength: 300,
        admin: { description: "Separate phrases with commas. Used for editorial checks only." },
      },
      {
        name: "seoReview",
        type: "ui",
        admin: { components: { Field: "/admin/SeoReview#SeoReview" } },
      },
      {
        name: "seoTitle",
        label: "SEO title",
        type: "text",
        maxLength: 200,
        admin: { description: "Defaults to the article title followed by | Ademato Journal." },
      },
      {
        name: "metaDescription",
        label: "Meta description",
        type: "textarea",
        maxLength: 400,
        admin: { description: "Leave blank to use the excerpt." },
      },
      {
        name: "canonicalURL",
        label: "Canonical URL",
        type: "text",
        admin: {
          description:
            "Leave blank to follow the slug automatically. Overrides must use " +
            journal +
            "/article-slug.",
        },
      },
      {
        name: "noIndex",
        label: "Exclude from search results and the sitemap",
        type: "checkbox",
        admin: { description: "The published article can still be opened by URL." },
      },
      {
        name: "socialTitle",
        label: "Social title",
        type: "text",
        maxLength: 200,
        admin: { description: "Uses the SEO title override or the article title." },
      },
      {
        name: "socialDescription",
        label: "Social description",
        type: "textarea",
        maxLength: 400,
        admin: { description: "Defaults to the meta description." },
      },
      {
        name: "socialImage",
        label: "Social image",
        type: "upload",
        relationTo: "media",
        admin: { description: "Defaults to the cover. Preview size is 1200 × 630 px." },
      },
      {
        name: "socialAlt",
        label: "Social image alternative text",
        type: "text",
        maxLength: 250,
        admin: { description: "Leave blank to use the photograph’s library description." },
      },
    ],
  },
  {
    name: "publicModifiedAt",
    type: "date",
    admin: { hidden: true, readOnly: true },
    access: { create: () => false, update: () => false },
  },
]

export function checkCanonical(value: unknown, req: PayloadRequest) {
  if (value == null || (typeof value === "string" && validCanonical(value))) return
  const message = "Use a complete Ademato Journal article URL or leave the canonical URL blank."
  const error = new ValidationError({
    req,
    collection: "posts",
    errors: [{ path: "canonicalURL", message }],
  })
  error.message = message
  throw error
}

// Keep one record per published address. All former addresses resolve directly
// to the current published slug, even after multiple renames or a rollback.
export const journalPaths: CollectionConfig = {
  slug: "journal-paths",
  labels: { singular: "Published address", plural: "Published addresses" },
  admin: {
    group: "Journal",
    useAsTitle: "slug",
    defaultColumns: ["slug", "article", "createdAt"],
    description:
      "Current and previous article addresses. Old addresses redirect to the latest published slug.",
    hidden: ({ user }) => user?.role === "contributor",
  },
  access: { read: editorial, create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: "slug", type: "text", unique: true, required: true },
    { name: "article", type: "relationship", relationTo: "posts", required: true, index: true },
  ],
}
