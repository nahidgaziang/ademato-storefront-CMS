import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { slots } from "../src/placementCatalog.ts"

// Copy only presentation components into the review app. Keep inventory
// services, lead submission handlers, tracking and embeds outside its build.
export function prepareTemplates(snapshot, review) {
  const read = (file) =>
    readFileSync(join(snapshot, "src", file + ".tsx"), "utf8").replaceAll("\r\n", "\n")
  const save = (name, source) => {
    const file = join(review, name + ".tsx")
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(
      file,
      source
        .replaceAll('from "next/image"', 'from "@review/app/website-image"')
        .replaceAll('from "next/link"', 'from "@review/app/link"')
        .replaceAll(
          'from "@/components/editorial/page-shell"',
          'from "@review/components/editorial/page-shell"'
        )
    )
  }
  const originals = slots.map(({ key, file, alt }) => {
    const output = join(review, "public", file)
    mkdirSync(dirname(output), { recursive: true })
    copyFileSync(join(snapshot, "public", file), output)
    return { key, file, alt }
  })
  writeFileSync(join(review, "media.json"), JSON.stringify(originals))

  for (const name of ["about", "wholesale", "authenticity", "press", "careers"]) {
    const page = "app/" + name + "/page"
    save(page, read(page))
  }
  const shell = "components/editorial/page-shell"
  save(shell, read(shell))
  const panels = [
    "hero-carousel",
    "collectors-circle-hero",
    "editorial-feature",
    "testimonial-slider",
  ]
  let home = read("app/page")
  for (const name of panels) {
    const file = "components/" + name
    let source = read(file)
    // Keep both actions inside short phone banners when the buttons wrap.
    if (name === "hero-carousel")
      source = source.replace(
        'className="absolute"',
        'className="home-banner-copy absolute max-sm:inset-x-5 max-sm:bottom-10"'
      )
    if (name === "editorial-feature")
      source = source
        .replace("import Link", 'import Image from "@review/app/website-image"\nimport Link')
        .replace("<img", "<Image")
    save(file, source)
    home = home.replace('from "@/' + file + '"', 'from "@review/' + file + '"')
  }

  // Match the reviewed storefront revision explicitly to avoid silently
  // reconnecting a live service if a template changes.
  function section(source, start, end) {
    const first = source.indexOf(start)
    const last = source.indexOf(end, first + start.length)
    if (first < 0 || last < 0) throw Error("Review the storefront template around " + start)
    return source.slice(first, last)
  }
  save(
    "app/page",
    'import { Metadata } from "next"\n' +
      section(home, "import { HeroCarousel }", "// Loading placeholder").replace(
        /import .*NewArrivalsServer.*\n/,
        ""
      ) +
      section(home, "export const metadata", "      <Suspense") +
      home.slice(home.indexOf("      <EditorialFeature />"))
  )
  const banners = [
    ["shop", "SHOP_INVENTORY_HERO_BLUR", "{/* Top bar:", "View live inventory"],
    [
      "archive",
      "ARCHIVE_HERO_BLUR",
      '<div className="mx-auto max-w-7xl px-4">',
      "Browse the sold archive",
    ],
    ["contact", "CONTACT_HERO_BLUR", '<section className="pt-12 pb-14', "Open the contact form"],
  ]
  for (const [route, blur, end, label] of banners) {
    const file = "app/" + route + "/page"
    const body = section(read(file), "<main className=", end)
    save(
      file,
      [
        'import Image from "next/image"',
        "import { " + blur + ' } from "@/lib/hero-blur"',
        'import { site } from "../catalog"',
        'export const metadata = {title:"' +
          route[0].toUpperCase() +
          route.slice(1) +
          ' | Ademato"}',
        "export default function Banner(){ return (",
        body,
        '<div className="mx-auto max-w-xl px-6 py-12 text-center">',
        '<a href={site+"/' +
          route +
          '"} className="inline-flex rounded-xl bg-primary px-6 py-3 text-sm font-medium text-primary-foreground">' +
          label +
          " ↗</a>",
        "</div></main>)}",
      ].join("\n")
    )
  }
}
