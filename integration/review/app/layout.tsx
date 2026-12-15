import "../../src/app/globals.css"
import "./review.css"
import { Suspense, type ReactNode } from "react"
import { Header } from "../components/header"
import { Footer } from "../components/footer"
import { ConsentBanner } from "@/components/consent-banner"
import { ReviewNotice } from "./review-notice"
import { RouteProgress } from "@/components/ui/route-progress"
import { WebsiteMedia } from "./website-image"
import { directory, menu, placements, withArtwork } from "./content"
import { site } from "./catalog"
import { storefront } from "../runtime/discovery"

export const metadata = {
  metadataBase: new URL(site),
  title: "Journal | Ademato",
  robots: storefront.robots(),
}
export const dynamic = "force-dynamic"
export default async function Layout({ children }: { children: ReactNode }) {
  const [topics, pick, images] = await Promise.all([directory(), menu(), placements()])
  return (
    <html lang="en">
      <body className="bg-background text-foreground font-sans antialiased">
        <a
          href="#main-content"
          className="focus:bg-primary focus:text-primary-foreground sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-md focus:px-4 focus:py-2"
        >
          Skip to main content
        </a>
        <Suspense fallback={null}>
          <RouteProgress />
        </Suspense>
        <WebsiteMedia items={images}>
          <Header
            categories={topics?.items ?? []}
            featured={withArtwork(pick?.menu, images, "editorial-menu") ?? null}
          />
          <div id="main-content" tabIndex={-1} className="outline-none">
            {children}
          </div>
          <Footer />
          <ReviewNotice />
          <ConsentBanner />
        </WebsiteMedia>
      </body>
    </html>
  )
}
