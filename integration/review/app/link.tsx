import Link from "next/link"
import type { ComponentProps } from "react"
import { destination, reviewPaths } from "./catalog"

export default function StoreLink({
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  return (
    <Link {...props} prefetch={false} href={reviewPaths.has(href) ? href : destination(href)} />
  )
}
