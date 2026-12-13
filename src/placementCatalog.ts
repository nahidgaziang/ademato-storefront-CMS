import type { Media } from "./payload-types"

// Frame sizes represent the storefront at a desktop and a phone breakpoint.
// Fluid banners change with the viewport. Recommendations are source pixels.
type Size = [number, number]
export type Slot = {
  key: string
  section: string
  name: string
  file: string
  alt: string
  desktop: Size
  mobile?: Size
  recommended: Size
}

function slot(
  key: string,
  section: string,
  name: string,
  file: string,
  alt: string,
  desktop: Size,
  mobile: Size | undefined,
  recommended: Size
): Slot {
  return {
    key,
    section,
    name,
    file: "/" + (file.includes("/") ? file : "optimized/" + file) + ".avif",
    alt,
    desktop,
    mobile,
    recommended,
  }
}

const journey = [
  "Green-bezel Rolex Submariners with hang tags on a dealer’s table",
  "A gloved hand presenting a rose-gold Rolex Daytona in its box",
  "A yellow-gold Rolex Daytona in an open Rolex box with its seal tag",
  "A specialist inspecting a rainbow-bezel Rolex Daytona with a loupe",
]
const team = [
  ["alex", "Alex", "co-founder"],
  ["nathan", "Nathan", "co-founder"],
  ["ariel", "Ariel", "co-founder"],
  ["menachem", "Menachem", "wholesale client relations"],
  ["mark", "Marc", "wholesale client relations"],
  ["gabe", "Gabriel", "inventory and operations"],
]

export const slots: Slot[] = [
  slot(
    "home-hero",
    "Homepage",
    "Main banner",
    "landing-hero-daytona",
    "Rolex Daytona on the Ademato homepage",
    [1440, 765],
    [390, 717],
    [2400, 1600]
  ),
  slot(
    "home-network",
    "Homepage",
    "Dealer network",
    "network-tray",
    "A tray of green-bezel Rolex Submariners laid out for trade",
    [720, 480],
    [390, 320],
    [1800, 1200]
  ),
  slot(
    "home-standard",
    "Homepage",
    "The Ademato Standard",
    "ademato-standard",
    "A specialist inspecting a Rolex Daytona beside its box and warranty card",
    [800, 500],
    [360, 270],
    [1800, 1200]
  ),
  slot(
    "journal-lead",
    "Journal",
    "Lead feature",
    "journal-market-updates-q4-2026",
    "The Rolex Market: Q4 2026",
    [720, 540],
    [360, 270],
    [1600, 1200]
  ),
  slot(
    "editorial-menu",
    "Journal",
    "Editorial menu",
    "journal-understanding",
    "Reference Guides: Understanding Rolex References",
    [280, 210],
    undefined,
    [1200, 900]
  ),
  slot(
    "about-difference",
    "About",
    "What sets us apart",
    "we-are-different",
    "A yellow-gold Rolex Yacht-Master II on a green presentation box",
    [560, 560],
    [360, 270],
    [1400, 1200]
  ),
  ...journey.map((alt, i) =>
    slot(
      "journey-" + (i + 1),
      "About",
      "Our journey · " + (i + 1),
      "journey-" + (i + 1),
      alt,
      [300, 300],
      [175, 175],
      [900, 900]
    )
  ),
  ...team.map(([key, name, role]) =>
    slot(
      "team-" + key,
      "Team",
      name,
      "team-" + key,
      name + ", " + role + " at Ademato",
      [380, 380],
      [175, 175],
      [1200, 1200]
    )
  ),
  slot(
    "wholesale-hero",
    "Wholesale",
    "Showcase",
    "wholesale/showcase",
    "A dealer’s case of two-tone Rolex Submariners on a showroom table",
    [1440, 540],
    [390, 300],
    [2400, 1600]
  ),
  slot(
    "wholesale-portal",
    "Wholesale",
    "Trade portal and Lens",
    "wholesale-lens-portal",
    "Wholesale inventory and the Ademato Lens market tracker on a laptop",
    [768, 512],
    [360, 240],
    [1536, 1024]
  ),
  slot(
    "shop-hero",
    "Banners",
    "Shop",
    "shop-inventory-hero",
    "Ademato watch inventory",
    [1440, 380],
    [390, 350],
    [2400, 1600]
  ),
  slot(
    "archive-hero",
    "Banners",
    "Archive",
    "archive-hero-submariners",
    "Green-bezel Rolex Submariners with seal tags",
    [1440, 414],
    [390, 388],
    [2000, 1333]
  ),
  slot(
    "contact-hero",
    "Banners",
    "Contact",
    "contact-hero-submariners",
    "Eight green-bezel Rolex Submariners on a dealer’s table",
    [1440, 420],
    [390, 320],
    [2000, 1333]
  ),
  slot(
    "authenticity",
    "Editorial pages",
    "Authenticity",
    "editorial/gen/authenticity",
    "A gloved specialist holding a rose-gold Rolex Daytona and loupe",
    [1060, 596],
    [352, 198],
    [2160, 1215]
  ),
  slot(
    "careers",
    "Editorial pages",
    "Careers",
    "editorial/gen/careers",
    "Ademato watch atelier interior",
    [1060, 596],
    [352, 198],
    [2160, 1215]
  ),
  slot(
    "press",
    "Editorial pages",
    "Press",
    "editorial/gen/press",
    "An Ademato boutique with an illuminated watch display",
    [1060, 596],
    [352, 198],
    [2160, 1215]
  ),
]

export function imageURL(image: Media, thumbnail = false) {
  const file = (thumbnail && image.sizes?.preview?.filename) || image.filename
  if (!file) return undefined
  return "/api/media/file/" + encodeURIComponent(file) + "?v=" + encodeURIComponent(image.updatedAt)
}

export function position(image: Media, slot: Slot, mobile: boolean) {
  if (slot.key === "wholesale-hero" && image.sourcePath === slot.file) {
    return mobile ? "78% 75%" : "50% 43%"
  }
  return (image.focalX ?? 50) + "% " + (image.focalY ?? 50) + "%"
}
