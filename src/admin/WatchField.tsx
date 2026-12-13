"use client"

import { useField } from "@payloadcms/ui"
import type { TextFieldClientProps } from "payload"
import { useEffect, useState } from "react"
import { destination } from "../editorialLinks"

export function WatchField({ path, readOnly }: TextFieldClientProps) {
  const { value, setValue, disabled, showError, errorMessage } = useField<string>({
    path,
    validate: (v) => !!destination(v, true) || "Choose an Ademato watch listing.",
  })
  const [query, setQuery] = useState("")
  const [matches, setMatches] = useState<string[]>([])
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setMatches([])
    if (query.trim().length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/watch-links?q=" + encodeURIComponent(query.trim()), {
          signal: controller.signal,
        })
        if (!response.ok) throw Error()
        const result = await response.json()
        if (!controller.signal.aborted) {
          setFailed(false)
          setMatches(result.items)
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])
  return (
    <div className="field-type text">
      <label className="field-label">
        Find a watch
        <input
          type="search"
          value={query}
          disabled={readOnly || disabled}
          placeholder="Search by model, reference or SKU"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {matches.map((href) => (
        <button
          type="button"
          key={href}
          style={{
            display: "block",
            width: "100%",
            padding: "0.5rem",
            textAlign: "left",
            cursor: "pointer",
            color: "var(--theme-text)",
            background: "var(--theme-elevation-50)",
            border: "1px solid var(--theme-elevation-150)",
          }}
          onClick={() => {
            setValue(href)
            setQuery("")
          }}
        >
          {href.slice(9).replaceAll("-", " ")}
        </button>
      ))}
      {failed && <p>Search unavailable. Paste a listing link below.</p>}
      <label className="field-label">
        Ademato watch URL *
        <input
          type="text"
          disabled={readOnly || disabled}
          value={value || ""}
          onChange={(e) => setValue(e.target.value)}
          placeholder="/watches/…"
        />
      </label>
      <small>
        Links come from the latest local sitemap snapshot. Confirm availability before publishing.
      </small>
      {showError && <p role="alert">{errorMessage}</p>}
    </div>
  )
}
