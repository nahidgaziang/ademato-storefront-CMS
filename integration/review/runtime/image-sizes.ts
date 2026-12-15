const widths = [320, 480, 640, 768, 960, 1280] as const
const editorialPath =
  /^\/editorial-media\/(?:journal\/[a-z0-9-]{1,120}|placements\/journal-lead)\/[a-f0-9]{32}$/

export function editorialWidth(src: string, query: URLSearchParams) {
  if (!query.size) return null
  if (query.size !== 1 || !editorialPath.test(src)) return undefined
  return widths.find((width) => String(width) === query.get("w"))
}

export function editorialSrcSet(src: string, naturalWidth?: number) {
  if (!editorialPath.test(src) || !naturalWidth || !Number.isSafeInteger(naturalWidth)) return
  const candidates = widths.filter((width) => width < naturalWidth)
  if (!candidates.length) return
  return [
    ...candidates.map((width) => src + "?w=" + width + " " + width + "w"),
    src + " " + naturalWidth + "w",
  ].join(", ")
}
