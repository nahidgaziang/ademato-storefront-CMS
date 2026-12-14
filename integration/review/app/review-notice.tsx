"use client"

import { useEffect, useState } from "react"

export function ReviewNotice() {
  const [last, setLast] = useState("")
  useEffect(() => {
    const record = (e: Event) => setLast(String((e as CustomEvent).detail).replaceAll("_", " "))
    window.addEventListener("review:conversion", record)
    return () => window.removeEventListener("review:conversion", record)
  }, [])
  return (
    <details className="fixed bottom-3 left-3 z-40 max-w-[calc(100vw-1.5rem)] rounded-md border bg-background px-3 py-2 text-xs text-foreground shadow-sm">
      <summary className="cursor-pointer">Local review · Simulated submissions</summary>
      <p className="mt-2 max-w-64">
        Live public inventory. Use test details only. Forms, orders, holds and uploads stay local.
        External links can leave this preview.
      </p>
      <p className="mt-1" aria-live="polite">
        {last ? "Last local event · " + last : "No conversion recorded yet"}
      </p>
    </details>
  )
}
