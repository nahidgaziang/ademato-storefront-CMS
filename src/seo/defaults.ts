export const site = "https://www.adematowatches.com"
export const journal = site + "/journal"

export const publisher = {
  "@type": "Organization",
  name: "Ademato",
  url: site,
  logo: {
    "@type": "ImageObject",
    url: site + "/optimized/logo-light.avif",
    width: 1020,
    height: 332,
  },
}

export function slugFromTitle(title: string) {
  return title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 120)
    .replace(/^-+|-+$/g, "")
}

export function validCanonical(value: string) {
  return (
    !value ||
    (value.startsWith(journal + "/") &&
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.slice(journal.length + 1)))
  )
}

type Copy = {
  title?: string | null
  slug?: string | null
  excerpt?: string | null
  seoTitle?: string | null
  metaDescription?: string | null
  canonicalURL?: string | null
  socialTitle?: string | null
  socialDescription?: string | null
}

export function resolveCopy(article: Copy) {
  const slug = article.slug || slugFromTitle(article.title || "")
  const url = journal + "/" + slug
  const title =
    article.seoTitle?.trim() || (article.title ? article.title + " | Ademato Journal" : "")
  const description = article.metaDescription?.trim() || article.excerpt?.trim() || ""
  return {
    title,
    description,
    url,
    canonical: article.canonicalURL?.trim() || url,
    socialTitle: article.socialTitle?.trim() || article.seoTitle?.trim() || article.title || "",
    socialDescription: article.socialDescription?.trim() || description,
  }
}
