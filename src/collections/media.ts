import { randomUUID } from "node:crypto"
import path from "node:path"
import { APIError, type CollectionConfig, type PayloadRequest, type UploadConfig } from "payload"
import sharp from "sharp"
import { imageUsage } from "./articleImages"
import { placementUsage } from "./placements"
import { editorial, importing, importKey, relationshipID } from "./journal"

export const maxUploadBytes = 12 * 1024 * 1024
const limitInputPixels = 40_000_000
const formats = ["image/jpeg", "image/png", "image/webp"]

async function validateImage(req: PayloadRequest) {
  const file = req.file
  if (!file) return
  if (!editorial({ req }))
    throw new APIError("Only editors and administrators can upload images.", 403)
  if (file.size > maxUploadBytes || file.data.length > maxUploadBytes) {
    throw new APIError("Choose an image up to 12 MB.", 413)
  }
  try {
    const image = sharp(file.data, { limitInputPixels, failOn: "warning" })
    const { format, compression, pages, width, height } = await image.metadata()
    const original =
      importing(req) && file.mimetype === "image/avif" && format === "heif" && compression === "av1"
    if (
      (!original && (!formats.includes(file.mimetype) || file.mimetype !== "image/" + format)) ||
      (pages ?? 1) !== 1 ||
      width > 12000 ||
      height > 12000
    )
      throw new Error()
    // Decode pixels as well as checking the headers, before creating any files.
    await image.resize({ width: 32, height: 32, fit: "inside" }).raw().toBuffer()
    const name =
      path
        .parse(file.name)
        .name.replace(/[^a-zA-Z0-9_-]+/g, "-")
        .slice(0, 70) || "image"
    const extension = original ? "avif" : format === "jpeg" ? "jpg" : format
    file.name = name + "-" + randomUUID().slice(0, 12) + "." + extension
  } catch {
    throw new APIError(
      "Choose a valid, still JPEG, PNG or WebP up to 40 megapixels and 12,000 pixels per side.",
      400
    )
  }
}

type Size = NonNullable<UploadConfig["imageSizes"]>[number]
const variantName: NonNullable<Size["generateImageName"]> = ({
  originalName,
  sizeName,
  extension,
}) => originalName + "-" + sizeName + "." + extension

function webp(name: string, width: number, height: number): Size {
  return {
    name,
    width,
    height,
    fit: "cover",
    position: "centre",
    generateImageName: variantName,
    formatOptions: { format: "webp", options: { quality: 86 } },
  }
}

export const media: CollectionConfig = {
  slug: "media",
  labels: { singular: "Image", plural: "Media library" },
  admin: {
    group: "Journal",
    useAsTitle: "filename",
    listSearchableFields: ["filename", "alt", "credit", "caption"],
    defaultColumns: ["filename", "alt", "width", "height", "filesize", "updatedAt"],
    description:
      "JPEG, PNG or WebP up to 12 MB and 40 megapixels. Use high-resolution originals for the best crops.",
  },
  access: {
    read: ({ req }) => Boolean(req.user),
    create: editorial,
    update: editorial,
    delete: editorial,
  },
  upload: {
    staticDir: path.resolve("uploads"),
    // Payload validates generated sizes against this list too. validateImage limits originals.
    mimeTypes: [...formats, "image/avif"],
    displayPreview: true,
    pasteURL: false,
    crop: true,
    focalPoint: true,
    bulkUpload: true,
    adminThumbnail: "preview",
    constructorOptions: { limitInputPixels },
    imageSizes: [
      { ...webp("preview", 320, 240), withoutEnlargement: true },
      webp("thumbnail", 1200, 900),
      webp("cover", 1600, 1200),
      webp("editorial", 1600, 1067),
      webp("desktopHero", 1920, 1080),
      webp("mobileHero", 1080, 1440),
      {
        name: "inline",
        width: 1600,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
        generateImageName: variantName,
        formatOptions: { format: "avif", options: { quality: 68, effort: 3 } },
      },
    ],
  },
  hooks: {
    beforeOperation: [
      async ({ operation, req, args }) => {
        const edits = req.query?.uploadEdits
        const resize =
          edits &&
          typeof edits === "object" &&
          ("crop" in edits || "widthInPixels" in edits || "heightInPixels" in edits)
        if (operation === "update" && (req.file || resize)) {
          const id = "id" in args && relationshipID(args.id)
          if (!id) throw new APIError("Replace one image at a time.", 400)
          const usage = await placementUsage(id, req)
          if (usage.current.length || usage.versions) {
            throw new APIError(
              "Upload a new file in Website images to preserve saved versions.",
              409
            )
          }
        }
        if (operation === "create" || operation === "update") await validateImage(req)
      },
    ],
    beforeDelete: [
      async ({ req, id }) => {
        const usage = await placementUsage(id, req)
        if (usage.current.length || usage.versions)
          throw new APIError("A website placement or saved version uses this image.", 409)
        const { articles, revisions } = await imageUsage(id, req)
        if (articles || revisions)
          throw new APIError("An article or saved revision still uses this image.", 409)
      },
    ],
  },
  fields: [
    importKey(),
    {
      name: "alt",
      type: "text",
      label: "Alternative text",
      required: true,
      maxLength: 250,
      admin: {
        description: "Describe the watch and the important details visible in this photograph.",
      },
      validate: (value: string | null | undefined) =>
        Boolean(value?.trim()) || "Add a description for screen readers.",
    },
    { name: "caption", type: "textarea", maxLength: 500 },
    {
      name: "altSuggestion",
      type: "ui",
      admin: { components: { Field: "/admin/AltSuggestion#AltSuggestion" } },
    },
    { name: "credit", label: "Photo credit", type: "text", maxLength: 150 },
    {
      name: "usage",
      type: "ui",
      admin: { position: "sidebar", components: { Field: "/admin/MediaUsage#MediaUsage" } },
    },
  ],
}
