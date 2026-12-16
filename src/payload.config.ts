import { postgresAdapter } from "@payloadcms/db-postgres"
import {
  lexicalEditor,
  FixedToolbarFeature,
  HeadingFeature,
  UploadFeature,
  BlocksFeature,
  EXPERIMENTAL_TableFeature,
} from "@payloadcms/richtext-lexical"
import { buildConfig, type CollectionConfig } from "payload"
import sharp from "sharp"
import { media, maxUploadBytes } from "./collections/media"
import { users } from "./collections/users"
import { posts } from "./collections/posts"
import { placements } from "./collections/placements"
import { journalPaths } from "./collections/seo"
import { featured } from "./collections/curation"
import { activity, audited } from "./collections/activity"
import { topicPaths } from "./collections/topicPaths"
import { editorialBlocks } from "./collections/blocks"
import { authors, categories, subcategories } from "./collections/journal"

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
            ...(edit?.beforeDocumentControls ?? []),
          ],
        },
      },
    },
  }
}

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
    components: {
      graphics: { Logo: "/admin/Journal#Wordmark", Icon: "/admin/Journal#Monogram" },
      views: { dashboard: { Component: "/admin/Journal#Dashboard" } },
    },
    importMap: { baseDir: import.meta.dirname },
  },
  graphQL: { disable: true },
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
        (feature) =>
          feature.key !== "heading" && feature.key !== "upload" && feature.key !== "relationship"
      ),
      HeadingFeature({ enabledHeadingSizes: ["h2", "h3", "h4", "h5", "h6"] }),
      UploadFeature({ enabledCollections: ["media"] }),
      EXPERIMENTAL_TableFeature(),
      BlocksFeature({ blocks: editorialBlocks }),
      FixedToolbarFeature(),
    ],
  }),
  typescript: { outputFile: `${import.meta.dirname}/payload-types.ts` },
})
