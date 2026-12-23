import { postgresAdapter } from "@payloadcms/db-postgres"
import {
  lexicalEditor,
  FixedToolbarFeature,
  HeadingFeature,
  IndentFeature,
  LinkFeature,
  UploadFeature,
  BlocksFeature,
  EXPERIMENTAL_TableFeature,
} from "@payloadcms/richtext-lexical"
import {
  buildConfig,
  type AfterErrorHook,
  type CollectionConfig,
  type PayloadRequest,
} from "payload"
import sharp from "sharp"
import { media, maxUploadBytes } from "./collections/media"
import { users } from "./collections/users"
import { posts } from "./collections/posts"
import { placements } from "./collections/placements"
import { journalPaths } from "./collections/seo"
import { featured, liveArticles } from "./collections/curation"
import { activity, audited } from "./collections/activity"
import { topicPaths } from "./collections/topicPaths"
import { editorialBlocks } from "./collections/blocks"
import { protectLocks } from "./collections/locks"
import { authors, categories, subcategories } from "./collections/journal"
import { isWritableLink, linkMessage } from "./editorialLinks"

const secret = process.env.PAYLOAD_SECRET
const database = process.env.DATABASE_URL
if (!secret || secret.trim().length < 32)
  throw new Error("Set PAYLOAD_SECRET to at least 32 random characters")
if (!database) throw new Error("Set DATABASE_URL to the editorial PostgreSQL database")
// Payload can issue concurrent reads inside a transaction. Use pg's supported
// pipeline for that single connection while keeping the transaction intact.
const pool = { connectionString: database, pipeline: true }
const origin = new URL(process.env.CMS_ORIGIN || "http://localhost:3001")
if (
  origin.protocol !== "https:" &&
  !(origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname))
) {
  throw new Error("Use HTTPS for non-local CMS_ORIGIN")
}

function editorialAdmin(collection: CollectionConfig): CollectionConfig {
  const { admin } = collection
  const components = admin?.components
  const edit = components?.edit
  return {
    ...collection,
    admin: {
      ...admin,
      hideAPIURL: true,
      components: {
        ...components,
        beforeListTable: [
          ...(components?.beforeListTable ?? []),
          "/admin/EditorialControls#MobileList",
        ],
        edit: {
          ...edit,
          beforeDocumentControls: [
            "/admin/EditorialControls#CreationHeading",
            "/admin/PublishingControls#SavedTime",
            ...(edit?.beforeDocumentControls ?? []),
          ],
        },
      },
    },
  }
}

// Production routes share one Payload instance but bundle its error classes separately.
// Its own class check then misses, and forms lose the message beside each field.
const fieldErrors: AfterErrorHook = ({ error }) => {
  const data: unknown = "data" in error ? error.data : null
  if (error.name !== "ValidationError" || !data || typeof data !== "object") return
  if (!("errors" in data) || !Array.isArray(data.errors)) return
  const errors = data.errors.map(({ path, message }) => ({ path, message }))
  return {
    response: { errors: [{ name: error.name, message: error.message, data: { errors } }] },
  }
}

type LinkOptions = { req: PayloadRequest; siblingData: { linkType?: unknown } }

// The storefront sets paragraphs flush left and has no checklist style. Offer only
// what readers will see, and leave indentation to nested lists.
const replaced = new Set([
  "heading",
  "upload",
  "relationship",
  "link",
  "align",
  "indent",
  "checklist",
])

export default buildConfig({
  secret,
  serverURL: origin.origin,
  csrf: [origin.origin],
  cors: [origin.origin],
  cookiePrefix: "ademato-cms",
  admin: {
    avatar: "default",
    user: "users",
    meta: { titleSuffix: " | Ademato Editorial", defaultOGImageType: "off" },
    // Scheduling is entered in head office time, whatever the staff computer uses.
    timezones: { defaultTimezone: "America/New_York" },
    components: {
      graphics: { Logo: "/admin/Journal#Wordmark", Icon: "/admin/Journal#Monogram" },
      providers: ["/admin/Motion#Shell"],
      beforeNavLinks: ["/admin/Journal#NavBrand"],
      beforeLogin: ["/admin/Journal#SignInScene"],
      views: { dashboard: { Component: "/admin/Journal#Dashboard" } },
    },
    importMap: { baseDir: import.meta.dirname },
  },
  graphQL: { disable: true },
  telemetry: false,
  hooks: { afterError: [fieldErrors] },
  jobs: {
    // The admin scheduling drawer uses server functions. Keep the generic job API private.
    access: { queue: () => false, run: () => false, cancel: () => false },
    autoRun: [{ cron: "*/15 * * * * *", limit: 10 }],
  },
  db: postgresAdapter({ pool, push: false }),
  sharp,
  upload: { limits: { fileSize: maxUploadBytes, files: 1 }, abortOnLimit: true },
  globals: [{ ...featured, admin: { ...featured.admin, hideAPIURL: true } }],
  collections: [
    activity,
    topicPaths,
    audited(users(origin.protocol === "https:")),
    audited(posts),
    journalPaths,
    audited(media),
    audited(placements),
    audited(authors),
    audited(categories),
    audited(subcategories),
  ].map(editorialAdmin),
  editor: lexicalEditor({
    features: ({ defaultFeatures }) => [
      ...defaultFeatures.filter(
        (feature) => !replaced.has(feature.key)
      ),
      IndentFeature({ disabledNodes: ["paragraph", "heading", "quote"], disableTabNode: true }),
      // Without this list the picker offers every collection, including staff accounts.
      LinkFeature({
        enabledCollections: ["posts"],
        fields: ({ defaultFields }) =>
          defaultFields.map((field) =>
            "name" in field && field.name === "url" && field.type === "text"
              ? {
                  ...field,
                  // Payload's own hook encodes valid addresses such as /shop?q=a+b beyond use.
                  hooks: {},
                  validate: (value: unknown, { req, siblingData }: LinkOptions) =>
                    req.context.withdrawing === true ||
                    siblingData.linkType === "internal" ||
                    isWritableLink(value) ||
                    linkMessage,
                }
              : "name" in field && field.name === "doc" && field.type === "relationship"
              ? {
                  ...field,
                  label: "Choose a published article",
                  filterOptions: liveArticles,
                  // Payload would also apply the filter when an article is unpublished, and a
                  // withdrawn target would keep it live. The posts hooks check each link instead.
                  validate: (value: unknown) => !!value || "Choose a published article.",
                }
              : field
          ),
      }),
      HeadingFeature({ enabledHeadingSizes: ["h2", "h3", "h4", "h5", "h6"] }),
      UploadFeature({ enabledCollections: ["media"] }),
      EXPERIMENTAL_TableFeature(),
      BlocksFeature({ blocks: editorialBlocks }),
      FixedToolbarFeature(),
    ],
  }),
  typescript: { outputFile: `${import.meta.dirname}/payload-types.ts` },
}).then(protectLocks)
