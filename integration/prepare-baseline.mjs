import {
  copyFileSync,
  cpSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs"
import { join } from "node:path"

// Build the unmodified Journal routes from the same isolated snapshot as review.
// No CMS credentials, customer endpoints or analytics scripts are copied.
if (!process.argv[2]) throw Error("Supply the integration snapshot directory")
const root = realpathSync(process.argv[2])
const revision = readFileSync(join(root, ".storefront-source"), "utf8").trim()
if (!/^[0-9a-f]{40}$/.test(revision)) throw Error("Missing storefront revision")
const baseline = join(root, "journal-reference")
mkdirSync(baseline)
function copy(file, target = file) {
  cpSync(join(root, file), join(baseline, target), { recursive: true })
}
copy("src/app/journal", "app/journal")
copy("src/app/favicon.ico", "public/favicon.ico")
// Suppress navigation prefetches outside the Journal-only fixture, matching
// the review header. Keep the original Journal templates and their links.
mkdirSync(join(baseline, "components"))
for (const name of ["header", "footer"]) {
  const file = "components/" + name + ".tsx"
  const original = readFileSync(join(root, "src", file), "utf8")
  const adapted = original.replace('import Link from "next/link"', 'import Link from "./link"')
  if (original === adapted) throw Error("Check snapshot navigation imports")
  writeFileSync(join(baseline, file), adapted)
}
writeFileSync(
  join(baseline, "components/link.tsx"),
  `
import Link from "next/link"
import type { ComponentProps } from "react"
export default function Navigation(props: ComponentProps<typeof Link>) {
  return <Link {...props} prefetch={false} />
}`
)
writeFileSync(
  join(baseline, "app/robots.ts"),
  'export default function robots(){return {rules:{userAgent:"*",disallow:"/"}}}'
)
copy("review/public/fonts", "public/fonts")
copy("review/app/cdn-cgi/trace", "app/cdn-cgi/trace")
copy("review/runtime/events.ts", "runtime/events.ts")
copy("review/app/review-notice.tsx", "app/review-notice.tsx")
copy("review/app/review.css", "app/review.css")
copy("postcss.config.mjs")
mkdirSync(join(baseline, "public/optimized"))
for (const name of readdirSync(join(root, "public/optimized"))) {
  if (/^(?:journal-|logo-).*\.avif$/.test(name))
    copyFileSync(join(root, "public/optimized", name), join(baseline, "public/optimized", name))
}
const config = JSON.parse(readFileSync(join(root, "review/tsconfig.json"), "utf8"))
config.compilerOptions.paths = {
  "@/lib/analytics/events": ["./runtime/events.ts"],
  "@/*": ["../src/*"],
}
writeFileSync(join(baseline, "tsconfig.json"), JSON.stringify(config, null, 2))
writeFileSync(
  join(baseline, "next.config.mjs"),
  `
import path from "node:path"
export default {
  outputFileTracingRoot:path.resolve(import.meta.dirname,".."),
  poweredByHeader:false,
  images:{unoptimized:true},
  async headers() {
    return [{source:"/:path*",headers:[
      {key:"X-Robots-Tag",value:"noindex, nofollow, noarchive"},
      {key:"Cache-Control",value:"private, no-store"},
      {key:"X-Storefront-Mode",value:"journal-baseline"},
      {key:"Content-Security-Policy",value:"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; form-action 'none'"}
    ]}]
  }
}`
)
writeFileSync(
  join(baseline, "app/layout.tsx"),
  `
import "../../src/app/globals.css"
import "./review.css"
import { Suspense, type ReactNode } from "react"
import { Header } from "../components/header"
import { Footer } from "../components/footer"
import { ConsentBanner } from "@/components/consent-banner"
import { RouteProgress } from "@/components/ui/route-progress"
import { ReviewNotice } from "./review-notice"

export const metadata={metadataBase:new URL("https://www.adematowatches.com"),robots:{index:false,follow:false}}
export default function Layout({children}:{children:ReactNode}) {
  return <html lang="en"><body className="bg-background text-foreground font-sans antialiased">
    <a href="#main-content" className="sr-only focus:not-sr-only">Skip to main content</a>
    <Suspense fallback={null}><RouteProgress /></Suspense>
    <Header />
    <div id="main-content" tabIndex={-1} className="outline-none">{children}</div>
    <Footer />
    <ReviewNotice />
    <ConsentBanner />
  </body></html>
}`
)
console.log("Prepared Journal baseline", revision, baseline)
