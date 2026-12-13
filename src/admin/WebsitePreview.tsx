"use client"

import { useDocumentInfo, useFormFields } from "@payloadcms/ui"
import { useEffect, useState } from "react"
import { imageURL, position, slots, type Slot } from "../placementCatalog"
import type { Media, Placement } from "../payload-types"
import "./website.css"

function useRecord<T>(path: string | null) {
  const [result, setResult] = useState<{ path: string; doc: T | null }>()
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    fetch(path, { signal: controller.signal, cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((doc) => {
        if (!controller.signal.aborted) setResult({ path, doc })
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ path, doc: null })
      })
    return () => controller.abort()
  }, [path])
  return !path ? null : result?.path === path ? result.doc : undefined
}

function imagePath(value: unknown) {
  const id = value && typeof value === "object" && "id" in value ? value.id : value
  return id && Number.isInteger(Number(id)) ? "/api/media/" + Number(id) + "?depth=0" : null
}

function Frame({
  slot,
  photo,
  mobile = false,
}: {
  slot: Slot
  photo?: Media | null
  mobile?: boolean
}) {
  const [width, height] = (mobile && slot.mobile) || slot.desktop
  const tooSmall = photo && ((photo.width || 0) < width || (photo.height || 0) < height)
  return (
    <figure>
      <figcaption>
        {mobile ? "Mobile" : "Desktop"} · {width} × {height}
      </figcaption>
      <div style={{ aspectRatio: width + " / " + height }}>
        {photo ? (
          <img
            src={imageURL(photo)}
            alt={photo.alt}
            style={{ objectPosition: position(photo, slot, mobile) }}
          />
        ) : (
          <span>{photo === undefined ? "Loading…" : "No image"}</span>
        )}
      </div>
      {photo && (
        <small>
          {photo.width} × {photo.height} px{tooSmall ? " · May appear soft at this size" : ""}
        </small>
      )}
    </figure>
  )
}

export function WebsitePreview() {
  const { id, initialData, lastUpdateTime } = useDocumentInfo()
  const slot = slots.find((s) => s.key === initialData?.slot)
  const primary = useRecord<Media>(imagePath(useFormFields(([fields]) => fields.image?.value)))
  const mobilePath = imagePath(useFormFields(([fields]) => fields.mobileImage?.value))
  const mobile = useRecord<Media>(mobilePath)
  const live = useRecord<Placement>(
    id ? "/api/placements/" + id + "?depth=1&draft=false&v=" + lastUpdateTime : null
  )
  const [compare, setCompare] = useState(false)
  if (!slot) return null
  const published = live?._status === "published" ? live : null
  const showPublished = compare && published
  const current = typeof published?.image === "object" ? published.image : null
  const phone = typeof published?.mobileImage === "object" ? published.mobileImage : null
  return (
    <section className="website-preview">
      <span className="website-label">{slot.section}</span>
      <h2>{slot.name}</h2>
      <p>
        Recommended source · {slot.recommended.join(" × ")} px. Frames show representative screen
        sizes.
      </p>
      <div className="website-compare" aria-label="Preview version">
        <button type="button" aria-pressed={!showPublished} onClick={() => setCompare(false)}>
          Selection
        </button>
        <button
          type="button"
          aria-pressed={Boolean(showPublished)}
          disabled={!current}
          onClick={() => setCompare(true)}
        >
          Published
        </button>
      </div>
      <div className="website-frames">
        <Frame slot={slot} photo={showPublished ? current : primary} />
        {slot.mobile && (
          <Frame
            slot={slot}
            mobile
            photo={showPublished ? phone || current : mobilePath ? mobile : primary}
          />
        )}
      </div>
      <p>
        {!slot.mobile
          ? "The editorial menu photograph appears on desktop only."
          : (showPublished ? phone : mobilePath)
            ? "Mobile uses a separate photograph."
            : "Mobile uses the primary photograph."}
      </p>
      {live === null && (
        <p role="alert">Could not load the published version. Refresh to try again.</p>
      )}
      {live && !published && <p>No published version.</p>}
    </section>
  )
}
