import "server-only"
import { notFound, permanentRedirect } from "next/navigation"

export async function read(path: string) {
  const token = process.env.STOREFRONT_READ_TOKEN
  const origin = process.env.CMS_API_ORIGIN || "http://127.0.0.1:3001"
  if (!token || !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin))
    throw Error("Invalid review configuration.")
  return fetch(origin + "/api/storefront/" + path, {
    headers: { Authorization: "Bearer " + token },
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  })
}

export async function data<T>(path: string): Promise<T | null> {
  const response = await read(path).catch(() => null)
  if (response?.status === 404) notFound()
  if (response?.status === 308) {
    const url = response.headers.get("location")
    if (url && /^\/journal(\/[a-z0-9-]+)?$/.test(url)) permanentRedirect(url)
  }
  return response?.ok ? response.json() : null
}

export type ImageData = {
  src: string
  alt: string
  caption?: string
  credit?: string
  focalX: number
  focalY: number
}
export type Card = {
  title: string
  slug: string
  excerpt: string
  author: string
  category: { name: string }
  cover: ImageData | null
  readingMinutes: number
  publishedAt: string
}
export type Block = {
  type: string
  tag?: string
  href?: string
  label?: string
  watch?: boolean
  colSpan?: number
  rowSpan?: number
  header?: boolean
  format?: number
  text?: string
  image?: ImageData
  children?: Block[]
}
export type Story = Card & { content: Block[]; gallery: ImageData[]; related: Card[] }
export function date(value: string) {
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  })
}
