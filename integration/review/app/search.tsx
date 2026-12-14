"use client"
import { Search, X } from "lucide-react"
import { useEffect, useRef } from "react"
import { site } from "./catalog"

// Leave inventory queries to the storefront. Typing never sends a request.
export function SearchOverlay({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (isOpen) input.current?.focus()
  }, [isOpen])
  if (!isOpen) return null
  return (
    <div
      className="fixed inset-x-0 top-full border-b bg-background shadow-lg"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose()
      }}
    >
      <form
        role="search"
        action={site + "/shop"}
        method="get"
        className="mx-auto flex max-w-4xl items-center gap-4 px-4 py-6"
      >
        <input
          ref={input}
          name="q"
          required
          minLength={2}
          aria-label="Search watches"
          className="min-w-0 grow border-b p-2"
          placeholder="Search watches by model or reference"
        />
        <button type="submit" aria-label="Search the public collection">
          <Search />
        </button>
        <button type="button" onClick={onClose} aria-label="Close search">
          <X />
        </button>
      </form>
    </div>
  )
}
