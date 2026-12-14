import Link from "next/link"
export function Unavailable() {
  return (
    <main className="mx-auto min-h-[60vh] max-w-xl px-5 py-24 text-center" role="alert">
      <h1 className="font-serif text-4xl font-light">Journal temporarily unavailable</h1>
      <p className="mt-5">Please refresh this page in a moment.</p>
    </main>
  )
}

export function Pages({ page, total }: { page: number; total: number }) {
  if (total < 2) return null
  return (
    <nav
      aria-label="Journal pages"
      className="mt-14 flex items-center justify-center gap-6 border-t pt-8 text-sm"
    >
      {page > 1 && (
        <Link prefetch={false} href={"?page=" + (page - 1)}>
          ← Previous
        </Link>
      )}
      <span>
        {page} / {total}
      </span>
      {page < total && (
        <Link prefetch={false} href={"?page=" + (page + 1)}>
          Next →
        </Link>
      )}
    </nav>
  )
}
