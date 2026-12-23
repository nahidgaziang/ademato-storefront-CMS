import { randomUUID } from "node:crypto"
import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { APIError, type CollectionConfig, type PayloadRequest, type UploadConfig } from "payload"
import sharp from "sharp"
import { imageUsage } from "./articleImages"
import { placementUsage } from "./placements"
import { editorial, importing, importKey, relationshipID } from "./journal"

export const maxUploadBytes = 12 * 1024 * 1024
const folder = path.resolve("uploads")
const limitInputPixels = 40_000_000
const formats = ["image/jpeg", "image/png", "image/webp"]
const extensions: Record<string, string> = { jpeg: "jpg", png: "png", webp: "webp" }
const labels: Record<string, string> = { jpeg: "JPEG", png: "PNG", webp: "WebP" }
const unreadable = "This image is damaged or incomplete. Export it again and retry."
const unsupported = "Choose a JPEG, PNG or WebP image. Other file types are not supported."

async function validateImage(req: PayloadRequest) {
  const file = req.file
  if (!file) return
  if (!editorial({ req }))
    throw new APIError("Only editors and administrators can upload images.", 403)
  if (file.size > maxUploadBytes || file.data.length > maxUploadBytes) {
    throw new APIError("Choose an image up to 12 MB.", 413)
  }
  const image = sharp(file.data, { limitInputPixels, failOn: "warning" })
  const info = await image.metadata().catch(() => null)
  if (!info) throw new APIError(formats.includes(file.mimetype) ? unreadable : unsupported, 400)
  const { format, compression, pages, width, height, orientation } = info
  const original =
    importing(req) && file.mimetype === "image/avif" && format === "heif" && compression === "av1"
  if (!original && !formats.includes("image/" + format))
    throw new APIError(unsupported, 400)
  if (!original && file.mimetype !== "image/" + format) {
    const actual = labels[format] ?? format
    throw new APIError(
      `This file is a ${actual} but its name or type says otherwise. Rename it to end in .${extensions[format] ?? format} and upload it again.`,
      400
    )
  }
  if ((pages ?? 1) !== 1)
    throw new APIError("Animated images are not supported. Choose a still photograph.", 400)
  if (width > 12000 || height > 12000 || width * height > limitInputPixels)
    throw new APIError(
      `This image is ${width} × ${height} pixels. Choose one up to 40 megapixels and 12,000 pixels per side.`,
      400
    )
  try {
    // Decode pixels as well as checking the headers, before creating any files.
    await image.clone().resize({ width: 32, height: 32, fit: "inside" }).raw().toBuffer()
    // Keep the photographer's file untouched. A sideways camera file is the exception:
    // its pixels must be turned for the crop tools, so save it at near-original quality.
    if (!original && orientation && orientation > 1) {
      const upright = image.clone().autoOrient().keepIccProfile()
      file.data = await (
        format === "jpeg"
          ? upright.jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
          : format === "webp"
            ? upright.webp({ quality: 95 })
            : upright.png()
      ).toBuffer()
      file.size = file.data.length
    }
  } catch {
    throw new APIError(unreadable, 400)
  }
  const name =
    path
      .parse(file.name)
      .name.replace(/[^a-zA-Z0-9_-]+/g, "-")
      .slice(0, 70) || "image"
  const extension = original ? "avif" : (extensions[format] ?? format)
  file.name = name + "-" + randomUUID().slice(0, 12) + "." + extension
}

// Payload saves every WebP again in case it is animated, even when only the focal point moves.
// Animated files are refused above, so the hooks below put the photographer's file back.
async function webpSource(req: PayloadRequest, source: unknown) {
  if (req.file) return req.file.mimetype === "image/webp" ? req.file.data : undefined
  const id = relationshipID(source)
  if (!id) return
  const stored = await req.payload.findByID({
    collection: "media",
    id,
    req,
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
    select: { filename: true, mimeType: true },
  })
  if (stored?.mimeType !== "image/webp" || !stored.filename) return
  return readFile(path.join(folder, stored.filename))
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
    staticDir: folder,
    // Payload validates generated sizes against this list too. validateImage limits originals.
    mimeTypes: [...formats, "image/avif"],
    displayPreview: true,
    pasteURL: false,
    crop: true,
    focalPoint: true,
    bulkUpload: true,
    adminThumbnail: "preview",
    // Setting constructorOptions, resizeOptions or formatOptions here makes Payload
    // recompress every original. validateImage applies the pixel limit instead.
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
        if (operation !== "create" && operation !== "update") return
        await validateImage(req)
        const moved = edits && typeof edits === "object" && "focalPoint" in edits
        const copied = "duplicateFromID" in args ? args.duplicateFromID : null
        if (operation === "update" && moved && !("id" in args))
          throw new APIError("Move the focal point of one image at a time.", 400)
        // A crop makes a new file from the original, so there is nothing to put back.
        const source =
          !resize && (req.file || moved || copied)
            ? await webpSource(req, copied ?? ("id" in args ? args.id : null))
            : undefined
        // Payload replaces the context during that lookup, so set this afterwards.
        req.context.webpSource = source
        if (operation !== "update" || !("data" in args) || !args.data) return
        const { focalX, focalY } = args.data
        const { x, y }: { x?: unknown; y?: unknown } =
          edits && typeof edits === "object" && "focalPoint" in edits ? (edits.focalPoint ?? {}) : {}
        // Payload stores these unchecked, and one that is not a number breaks sharing images.
        if ([focalX, focalY, x, y].some((value) => Number.isNaN(Number(value ?? 50))))
          throw new APIError("Choose a focal point inside the photograph.", 400)
        // These describe the stored file. Payload measures a new one after this step.
        for (const key of ["width", "height", "filesize", "mimeType"]) delete args.data[key]
      },
    ],
    beforeChange: [
      ({ req, data }) => {
        const source = req.context.webpSource
        return Buffer.isBuffer(source) ? { ...data, filesize: source.length } : data
      },
    ],
    afterChange: [
      async ({ req, doc }) => {
        const source = req.context.webpSource
        req.context.webpSource = undefined
        if (Buffer.isBuffer(source)) await writeFile(path.join(folder, doc.filename), source)
        return doc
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
      name: "filesize",
      type: "number",
      label: "File size",
      admin: { hidden: true, readOnly: true, components: { Cell: "/admin/EditorialControls#FileSizeCell" } },
    },
    {
      name: "usage",
      type: "ui",
      admin: { position: "sidebar", components: { Field: "/admin/MediaUsage#MediaUsage" } },
    },
  ],
}
