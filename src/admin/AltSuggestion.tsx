"use client"

import { useField, useFormFields } from "@payloadcms/ui"
import { descriptionFromCaption } from "../seo/altText"

export function AltSuggestion() {
  const caption = useFormFields(([fields]) => fields.caption?.value as string | undefined)
  const credit = useFormFields(([fields]) => fields.credit?.value as string | undefined)
  const { value, setValue } = useField<string>({ path: "alt" })
  const suggestion = descriptionFromCaption(caption, credit)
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
