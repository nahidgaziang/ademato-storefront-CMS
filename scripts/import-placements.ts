import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { getPayload } from "payload"
import sharp from "sharp"
import config from "../src/payload.config"
import { slots } from "../src/placementCatalog"

const root = process.env.JOURNAL_STOREFRONT
const email = process.env.JOURNAL_ADMIN_EMAIL
const apply = process.env.PLACEMENTS_APPLY === "1"
assert(root && path.isAbsolute(root), "Set JOURNAL_STOREFRONT to the storefront checkout.")
assert(email, "Set JOURNAL_ADMIN_EMAIL to an existing local administrator.")
assert.equal(new Set(slots.map((item) => item.key)).size, slots.length)

// Keep the AVIF original byte-for-byte. The media hook still enforces file limits.
const settings = await config
const upload = settings.collections.find((c) => c.slug === "media")?.upload
assert(upload && typeof upload === "object")
delete upload.constructorOptions
const payload = await getPayload({ config: settings })
try {
  const [user] = (
    await payload.find({
      collection: "users",
      where: { email: { equals: email } },
      limit: 1,
      depth: 0,
    })
  ).docs
  assert(user?.role === "administrator", "An existing administrator is required.")
  const options = { user, overrideAccess: false, depth: 0, context: { journalImport: true } }
  const existing = (await payload.find({ ...options, collection: "placements", pagination: false }))
    .docs
  const plan = []
  for (const slot of slots) {
    // Never reset an editorial choice, a withdrawal or a pending revision on reimport.
    if (existing.some((doc) => doc.slot === slot.key)) continue
    const bytes = await readFile(path.join(root, "public", slot.file))
    const meta = await sharp(bytes, { limitInputPixels: 40_000_000 }).metadata()
    assert(meta.format === "heif" && meta.compression === "av1", slot.file)
    const [media] = (
      await payload.find({
        ...options,
        collection: "media",
        where: { sourcePath: { equals: slot.file } },
        limit: 1,
      })
    ).docs
    if (media) {
      assert(
        media.filename && bytes.equals(await readFile(path.join("uploads", media.filename))),
        "Check existing image " + slot.file
      )
    }
    plan.push({ slot, bytes, media })
  }
  let created = 0
  let uploaded = 0
  if (apply) {
    for (const { slot, bytes, media } of plan) {
      const photo =
        media ??
        (await payload.create({
          ...options,
          collection: "media",
          data: { alt: slot.alt, sourcePath: slot.file },
          file: {
            data: bytes,
            name: path.basename(slot.file),
            size: bytes.length,
            mimetype: "image/avif",
          },
        }))
      if (!media) uploaded++
      assert(
        photo.filename && bytes.equals(await readFile(path.join("uploads", photo.filename))),
        "Original image changed during import " + slot.file
      )
      await payload.create({
        ...options,
        collection: "placements",
        data: { name: slot.name, slot: slot.key, image: photo.id, _status: "published" },
      })
      created++
      console.log("Added", slot.key)
    }
  }
  console.log({
    mode: apply ? "apply" : "dry run",
    planned: plan.length,
    retained: slots.length - plan.length,
    created,
    uploaded,
  })
} finally {
  await payload.destroy()
}
