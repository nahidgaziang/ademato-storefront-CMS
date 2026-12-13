"use client"

import { RelationshipInput, useField, useFormFields } from "@payloadcms/ui"
import type { DateFieldClientProps, RelationshipFieldClientProps } from "payload"
import { useEffect, useMemo, useRef } from "react"

export function FirstPublished({ path }: DateFieldClientProps) {
  const { value } = useField<string | null>({ path })
  return (
    <div className="article-detail">
      <span>First published</span>
      {value ? (
        <time dateTime={value}>
          {new Intl.DateTimeFormat("en-GB", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "UTC",
          }).format(new Date(value))}{" "}
          UTC
        </time>
      ) : (
        <strong>Not yet published</strong>
      )}
    </div>
  )
}

const topics = ["subcategories"]

export function Subcategory({ path, field, readOnly }: RelationshipFieldClientProps) {
  const category = useFormFields(([fields]) => fields.category?.value as number | null)
  const previous = useRef(category)
  const { value, setValue, disabled, showError, customComponents } = useField<number | null>({
    path,
    validate: (id) => Boolean(id) || "Choose a subcategory.",
  })
  // The server form's filterOptions can still refer to the previous category.
  // Bind the request to the current selection and discard the old picker and its requests.
  const filter = useMemo(() => ({ subcategories: { category: { equals: category } } }), [category])
  const selected = useMemo(
    () =>
      value && previous.current === category
        ? { relationTo: "subcategories" as const, value }
        : null,
    [category, value]
  )
  useEffect(() => {
    if (previous.current !== category) {
      previous.current = category
      setValue(null)
    }
  }, [category, setValue])
  if (!category) return <p className="article-hint">Choose a category to see its subcategories.</p>
  return (
    <RelationshipInput
      key={category}
      path={path}
      label={field.label}
      required={field.required}
      readOnly={readOnly || disabled}
      showError={showError}
      Error={customComponents?.Error}
      relationTo={topics}
      hasMany={false}
      filterOptions={filter}
      formatDisplayedOptions={(groups) => groups.flatMap((group) => group.options || [])}
      value={selected}
      onChange={(option) => setValue(option?.value ?? null)}
    />
  )
}
