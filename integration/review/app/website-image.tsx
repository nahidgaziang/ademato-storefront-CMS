"use client"

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react"
import type { ImageProps } from "next/image"
import type { ImageData } from "./content"
import defaults from "../media.json"
import { editorialSrcSet } from "../runtime/image-sizes"

type Photo = ImageData & { original?: boolean }
export type Placement = { slot: string; image: Photo | null; mobileImage: Photo | null }
const Selections = createContext<Record<string, Placement>>({})
export function WebsiteMedia({ items, children }: { items: Placement[]; children: ReactNode }) {
  return (
    <Selections.Provider value={Object.fromEntries(items.map((p) => [p.slot, p]))}>
      {children}
    </Selections.Provider>
  )
}
const mobileQuery = "(max-width: 767px)"
function subscribe(change: () => void) {
  const query = window.matchMedia(mobileQuery)
  query.addEventListener("change", change)
  return () => query.removeEventListener("change", change)
}
const phone = () => window.matchMedia(mobileQuery).matches
const desktop = () => false

type Props = Omit<ImageProps, "src"> & {
  src: string
  placement?: "journal-lead" | "editorial-menu"
  intrinsicWidth?: number
}

// The original Journal assignments follow editorial changes. A replacement
// deliberately published for this slot takes precedence over the story cover.
function promotionCover(cover: ImageData | null, selection?: Placement) {
  const chosen = selection?.image
  if (!chosen || (chosen.original && chosen.src.split("/").pop() !== cover?.src.split("/").pop()))
    return cover
  return chosen
}

export default function WebsiteImage(props: Props) {
  const { placement, src, alt, style } = props
  const fallback = defaults.find((d) => (placement ? d.key === placement : d.file === src))
  const items = useContext(Selections)
  if (!fallback) throw Error("Unknown website image placement")
  const current = items[fallback.key]
  const story =
    placement && src.startsWith("/editorial-media/journal/")
      ? {
          src,
          alt,
          width: props.intrinsicWidth,
          focalX: 50,
          focalY: 50,
        }
      : null
  const main = placement ? promotionCover(story, current) : current?.image
  const mobile = placement === "editorial-menu" ? null : current?.mobileImage
  const original = { src: fallback.file, alt: fallback.alt, focalX: 50, focalY: 50, original: true }
  const choices = [main, main === story ? null : story, original].filter(
    (photo): photo is Photo => !!photo
  )
  return (
    <Picture
      key={[mobile?.src, ...choices.map((p) => p.src)].join("|")}
      props={props}
      slot={fallback.key}
      choices={choices}
      mobile={mobile}
      storyStyle={story ? style : undefined}
    />
  )
}

function Picture({
  props,
  slot,
  choices,
  mobile,
  storyStyle,
}: {
  props: Props
  slot: string
  choices: Photo[]
  mobile?: Photo | null
  storyStyle?: CSSProperties
}) {
  const imageRef = useRef<HTMLImageElement>(null)
  const [failed, setFailed] = useState<string[]>([])
  const isPhone = useSyncExternalStore(subscribe, phone, desktop)
  const primary = choices.find((p) => !failed.includes(p.src)) ?? choices[choices.length - 1]
  const override = mobile && !failed.includes(mobile.src) ? mobile : null
  const visible = isPhone && override ? override : primary
  function retry(img: HTMLImageElement) {
    const url = img.currentSrc || img.src
    if (!url) return
    const path = new URL(url).pathname
    setFailed((prev) => (prev.includes(path) ? prev : [...prev, path]))
  }
  // An eager image may have failed before hydration attached the handler.
  useEffect(() => {
    const img = imageRef.current
    if (img?.complete && !img.naturalWidth) retry(img)
  }, [])
  const { className, fill, priority, loading, width, height, decoding, sizes } = props
  const srcSet = slot === "journal-lead" ? editorialSrcSet(primary.src, primary.width) : undefined
  const mobileSet =
    slot === "journal-lead" && override ? editorialSrcSet(override.src, override.width) : undefined
  const showcase = slot === "wholesale-hero" && visible.original
  const style: CSSProperties = {
    ...(fill ? { position: "absolute", inset: 0, width: "100%", height: "100%" } : {}),
    ...(slot === "wholesale-portal" ? { aspectRatio: "3/2" } : {}),
    objectPosition: showcase
      ? undefined
      : visible.src.startsWith("/editorial-media/journal/")
        ? storyStyle?.objectPosition
        : visible.focalX + "% " + visible.focalY + "%",
  }
  return (
    <picture className="contents">
      {override && (
        <source
          media={mobileQuery}
          srcSet={mobileSet ?? override.src}
          sizes={mobileSet ? sizes : undefined}
        />
      )}
      <img
        ref={imageRef}
        data-placement={slot}
        className={className}
        src={primary.src}
        srcSet={srcSet}
        sizes={srcSet ? sizes : undefined}
        alt={props["aria-hidden"] ? "" : visible.alt}
        aria-hidden={props["aria-hidden"]}
        width={width}
        height={height}
        style={style}
        loading={priority ? "eager" : (loading ?? "lazy")}
        fetchPriority={priority ? "high" : undefined}
        decoding={decoding ?? "async"}
        onError={(e) => retry(e.currentTarget)}
      />
    </picture>
  )
}
