import type { CSSProperties } from "react"
import { editorialSrcSet } from "../runtime/image-sizes"

type Props = {
  src: string
  alt: string
  sizes: string
  width?: number
  height?: number
  fill?: boolean
  priority?: boolean
  style?: CSSProperties
  className?: string
}

export default function JournalImage({
  src,
  alt,
  sizes,
  width,
  height,
  fill,
  priority,
  style,
  className,
}: Props) {
  const srcSet = editorialSrcSet(src, width)
  return (
    <img
      src={src}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={fill ? "absolute inset-0 h-full w-full " + (className ?? "") : className}
      style={style}
    />
  )
}
