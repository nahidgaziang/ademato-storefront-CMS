"use client"

import { useDocumentInfo, useFormFields } from "@payloadcms/ui"
import { useEffect, useState } from "react"

type Availability = "empty" | "invalid" | "checking" | "available" | "taken" | "unknown"

const messages: Record<Availability, string> = {
  empty: "Use lowercase words separated by hyphens.",
  invalid: "Use up to 120 lowercase letters or digits separated by single hyphens.",
  checking: "Checking address…",
  available: "Address available for this article.",
  taken: "Address already in use or reserved. Choose another slug.",
  unknown: "Could not check availability. Saving will check this address again.",
}

// The field and its SEO summary can mount independently. Never reuse a completed check.
const pending = new Map<string, Promise<Availability>>()

export function useSlugCheck(): Availability {
  const { id } = useDocumentInfo()
  const slug = useFormFields(([fields]) => fields.slug?.value as string | undefined)
  const [result, setResult] = useState<{ key: string; status: Availability }>()
  const valid = slug && slug.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  const key = JSON.stringify({ id, slug })
  useEffect(() => {
    if (!valid) return
    let active = true
    const timer = window.setTimeout(async () => {
      let request = pending.get(key)
      if (!request) {
        request = fetch("/api/posts/check-slug", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: key,
        })
          .then(async (response): Promise<Availability> => {
            if (!response.ok) return "unknown"
            return (await response.json()).available ? "available" : "taken"
          })
          .catch((): Availability => "unknown")
          .finally(() => pending.delete(key))
        pending.set(key, request)
      }
      const status = await request
      if (active) setResult({ key, status })
    }, 350)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [key, valid])
  if (!slug) return "empty"
  if (!valid) return "invalid"
  return result?.key === key ? result.status : "checking"
}

export function SlugHint() {
  const status = useSlugCheck()
  return (
    <p className="slug-hint" data-check={status} role="status">
      {messages[status]}
    </p>
  )
}
