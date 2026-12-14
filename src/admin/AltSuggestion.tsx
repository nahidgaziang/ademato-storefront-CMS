"use client"

import { useField, useFormFields } from "@payloadcms/ui"

// Only suggest text grounded in the editor's description of the photograph.
export function descriptionFromCaption(caption?: string | null) {
  const text = caption
    ?.replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:an? |the )?(?:image|photo(?:graph)?|picture) of (?:an? |the )?/i, "")
    .split(/(?<=[.!?])\s+|\s+(?:©|[Pp]hoto(?:graph)? by\b)/)[0]
    .trim()
  if (!text || text.length > 250 || text.length < 8 || /https?:\/\//i.test(text)) return ""
  return text[0].toUpperCase() + text.slice(1)
}

export function AltSuggestion() {
  const caption = useFormFields(([fields]) => fields.caption?.value as string | undefined)
  const { value, setValue } = useField<string>({ path: "alt" })
  const suggestion = descriptionFromCaption(caption)
  if (!suggestion || suggestion === value) return null
  return (
    <div className="article-detail">
      <span>Suggested alternative text from the caption</span>
      <strong>{suggestion}</strong>
      <button type="button" onClick={() => setValue(suggestion)}>
        Use and edit suggestion
      </button>
      <p>Check that the wording describes what is visible in the photograph.</p>
    </div>
  )
}
