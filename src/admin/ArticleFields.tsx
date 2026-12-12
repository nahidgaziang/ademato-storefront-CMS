"use client"

import { RelationshipField, useField, useFormFields } from "@payloadcms/ui"
import type { DateFieldClientProps, RelationshipFieldClientProps } from "payload"
import { useEffect, useRef } from "react"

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

export function Subcategory(props: RelationshipFieldClientProps) {
  const category = useFormFields(([fields]) => fields.category?.value)
  const previous = useRef(category)
  const { setValue } = useField({ path: props.path })
  useEffect(() => {
    if (previous.current !== category) {
      previous.current = category
      setValue(null)
    }
  }, [category, setValue])
  if (!category) return <p className="article-hint">Choose a category to see its subcategories.</p>
  return <RelationshipField {...props} />
}
