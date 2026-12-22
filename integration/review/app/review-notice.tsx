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
    <details className="bg-[#0b2a1e] px-4 text-center text-xs leading-relaxed text-[#f7f4ef] open:pb-3">
      <summary className="mx-auto w-fit cursor-pointer py-2 font-medium focus-visible:outline">
        Local review · Simulated submissions
      </summary>
      <p className="mx-auto max-w-lg">
        Live public inventory. Use test details only. Forms, orders, holds and uploads stay local.
        External links can leave this preview.
      </p>
      <p className="mt-1" aria-live="polite">
        {last ? "Last local event · " + last : "No conversion recorded yet"}
      </p>
    </details>
  )
}
