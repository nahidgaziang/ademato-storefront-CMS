import "../../src/app/globals.css"
import "./review.css"
import Link from "next/link"
import type { ReactNode } from "react"

export const metadata = {
  title: "Journal | Ademato · Local review",
  robots: { index: false, follow: false },
}
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav className="review-nav">
          <Link href="/journal">ADEMATO</Link>
          <span>Local preview</span>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  )
}
