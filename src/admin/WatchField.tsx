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
  const [status, setStatus] = useState("")
  useEffect(() => {
    setMatches([])
    setStatus("")
    if (query.trim().length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setStatus("Searching…")
      try {
        const response = await fetch("/api/watch-links?q=" + encodeURIComponent(query.trim()), {
          signal: controller.signal,
        })
        if (!response.ok) throw Error()
        const result = await response.json()
        if (!controller.signal.aborted) {
          setMatches(result.items)
          setStatus(
            result.items.length ? "" : "No watch matches. Try fewer words or paste a listing link below."
          )
        }
      } catch {
        if (!controller.signal.aborted)
          setStatus("Search unavailable. Paste a listing link below.")
      }
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])
  return (
    <div className="field-type text watch-field">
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
      {matches.length > 0 && (
        <div className="watch-matches">
          {matches.map((href) => (
            <button
              type="button"
              key={href}
              onClick={() => {
                setValue(href)
                setQuery("")
              }}
            >
              {href.slice(9).replaceAll("-", " ")}
            </button>
          ))}
        </div>
      )}
      <p role="status">{status}</p>
      <label className="field-label">
        <span>
          Ademato watch URL <span className="required">*</span>
        </span>
        <input
          type="text"
          disabled={readOnly || disabled}
          value={value || ""}
          onChange={(e) => setValue(e.target.value)}
          placeholder="/watches/…"
        />
      </label>
      <p className="field-description">
        The list follows the public shop and renews every hour. Confirm availability before
        publishing.
      </p>
      {showError && <p role="alert">{errorMessage}</p>}
    </div>
  )
}
