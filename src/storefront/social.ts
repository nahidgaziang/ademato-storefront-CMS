import path from "node:path"
import sharp from "sharp"
import type { Media } from "../payload-types"

export const socialSize = { width: 1200, height: 630 }

// Crop the largest 1200 × 630 frame around the photograph's focal point.
export async function socialImage(media: Media) {
  if (!media.filename || !media.width || !media.height) return null
  const scale = Math.min(media.width / socialSize.width, media.height / socialSize.height)
  const width = Math.max(1, Math.round(socialSize.width * scale))
  const height = Math.max(1, Math.round(socialSize.height * scale))
  const offset = (space: number, focus: number | null | undefined) =>
    Math.round((space * Math.min(100, Math.max(0, focus ?? 50))) / 100)
  const file = path.resolve("uploads", path.basename(media.filename))
  return sharp(file, { limitInputPixels: 40_000_000 })
    .extract({
      width,
      height,
      left: offset(media.width - width, media.focalX),
      top: offset(media.height - height, media.focalY),
    })
    .resize(socialSize.width, socialSize.height)
    .toColourspace("srgb")
    .jpeg({ quality: 88 })
    .toBuffer()
}
