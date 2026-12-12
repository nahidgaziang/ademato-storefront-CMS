import type { ReactNode } from "react"
import "@fontsource-variable/cormorant-garamond"
import "@fontsource-variable/cormorant-garamond/wght-italic.css"
import "@fontsource-variable/inter"
import "./journal.css"

export const metadata = {
  title: "Private preview | Ademato Editorial",
  robots: { index: false, follow: false },
}

export default function PreviewLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
