"use client"

import { useField, useFormFields } from "@payloadcms/ui"
import { useEffect, useMemo, useState } from "react"
import { analyze } from "../seo/analyze"
import { descriptionFromCaption } from "../seo/altText"
import { resolveCopy, site, slugFromTitle, validCanonical } from "../seo/defaults"
import type { Media } from "../payload-types"
import { useSlugCheck } from "./SlugCheck"
import "./seo.css"

function useValue<T>(key: string) {
  return useFormFields(([fields]) => fields[key]?.value as T)
}
function useText(key: string) {
  return useValue<string>(key)?.trim() || ""
}
function count(value: number, noun: string) {
  return value + " " + noun + (value === 1 ? "" : "s")
}

const resources: [RegExp, string][] = [
  [/wholesale|dealer|trade/i, "/wholesale"],
  [/sell|resale|valuation/i, "/sell"],
  [/authentic|genuine|counterfeit|certifi/i, "/authenticity"],
  [/ship|delivery/i, "/shipping"],
  [/concierge|sourcing/i, "/concierge"],
]

function usePhotos(ids: string) {
  const [state, setState] = useState<{ ids: string; docs: Media[] | null }>()
  useEffect(() => {
    if (!ids) return
    const controller = new AbortController()
    async function read() {
      const list = ids.split(",")
      const docs: Media[] = []
      for (let i = 0; i < list.length; i += 50) {
        const url =
          "/api/media?depth=0&limit=50&select[alt]=true&select[caption]=true&select[credit]=true&select[updatedAt]=true&where[id][in]=" +
          list.slice(i, i + 50).join(",")
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) throw Error()
        docs.push(...(await response.json()).docs)
      }
      if (!controller.signal.aborted) setState({ ids, docs })
    }
    read().catch(() => {
      if (!controller.signal.aborted) setState({ ids, docs: null })
    })
    return () => controller.abort()
  }, [ids])
  return !ids ? [] : state?.ids === ids ? state.docs : undefined
}

export function SeoReview() {
  const title = useText("title")
  const availability = useSlugCheck()
  const { value: slug, setValue: setSlug } = useField<string>({ path: "slug" })
  const { value: focus, setValue: setFocus } = useField<string>({ path: "focusKeyword" })
  const { setValue: setAlt } = useField<string>({ path: "socialAlt" })
  const secondary = useText("secondaryKeywords")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
  const copy = resolveCopy({
    title,
    slug,
    excerpt: useText("excerpt"),
    seoTitle: useText("seoTitle"),
    canonicalURL: useText("canonicalURL"),
    metaDescription: useText("metaDescription"),
    socialTitle: useText("socialTitle"),
    socialDescription: useText("socialDescription"),
  })
  const noIndex = useValue<boolean>("noIndex")
  const content = useValue<unknown>("content")
  const metrics = useMemo(() => analyze(content, title), [content, title])
  const cover = useValue<number>("coverImage")
  const override = useValue<number>("socialImage")
  const gallery = useValue<number[]>("gallery")
  const ids = [
    ...new Set(
      [cover, override, ...(gallery || []), ...metrics.images].filter(Boolean).map(Number)
    ),
  ]
  const photos = usePhotos(ids.join(","))
  const photo = photos?.find((p) => p.id === Number(override || cover))
  const socialAlt = useText("socialAlt")
  const alt = socialAlt || photo?.alt
  const suggestedAlt = descriptionFromCaption(photo?.caption, photo?.credit)
  const missing = ids.filter((id) => !photos?.find((p) => p.id === id)?.alt?.trim()).length
  const suggestion = slugFromTitle(title)
  const focusCount = metrics.uses(focus || "")
  const keywords = [...new Set([focus?.trim(), ...secondary].filter(Boolean))]
  const checks: [boolean, string][] = [
    [!!copy.title && copy.title.length <= 60, "Search title up to 60 characters"],
    [
      copy.description.length >= 70 && copy.description.length <= 160,
      "Description between 70 and 160 characters",
    ],
    [
      availability === "available" && validCanonical(copy.canonical),
      "Available slug and valid canonical address",
    ],
    [!!focus?.trim() && focusCount > 0, "Focus phrase present in the article"],
    [
      metrics.hierarchy && (metrics.words < 300 || metrics.headings > 0),
      "Heading levels follow the article title",
    ],
    [!!photo && !!alt, "Social photograph and alternative text"],
    // Without photographs there is nothing to describe, so leave this check out.
    ...(ids.length
      ? [[!missing, "All photographs have library descriptions"] as [boolean, string]]
      : []),
    [metrics.links.length > 0, "At least one internal link"],
  ]
  const met = checks.filter(([ok]) => ok).length
  const subject = [title, ...keywords].join(" ")
  const related = resources.filter(([pattern]) => pattern.test(subject)).map(([, url]) => url)
  const links = [...new Set([...related, "/journal", "/shop", "/authenticity"])]
    .filter((url) => !metrics.links.includes(url) && !metrics.links.includes(site + url))
    .slice(0, 3)
  return (
    <section className="seo-review">
      <header>
        <h3>SEO review</h3>
        <strong className="seo-score">
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="16" pathLength="1" />
            <circle
              cx="20"
              cy="20"
              r="16"
              pathLength="1"
              style={{ strokeDashoffset: 1 - met / checks.length }}
            />
          </svg>
          {met} of {checks.length} checks met
        </strong>
      </header>
      <p>
        Editorial guidance only. These checks do not predict search rankings or block publication.
      </p>
      <div className="seo-cards">
        <div>
          <h4>Search preview</h4>
          <div className="seo-result">
            <small>{copy.canonical}</small>
            <strong>{copy.title || "Add a title"}</strong>
            <span>{copy.description || "Add an excerpt or a meta description."}</span>
          </div>
          <p>
            {copy.title.length} title characters · {copy.description.length} description characters
          </p>
          <strong>
            {availability !== "available"
              ? {
                  checking: "Checking address…",
                  empty: "Choose a slug to check availability",
                  invalid: "Fix the slug format before publishing",
                  unknown: "Availability unconfirmed. Save to check.",
                  taken: "Address in use or reserved. Choose another slug.",
                }[availability]
              : noIndex
                ? "Noindex · excluded from sitemap"
                : copy.canonical !== copy.url
                  ? "Alternate canonical · excluded from sitemap"
                  : "Eligible for indexing when published"}
          </strong>
          {suggestion && suggestion !== slug && (
            <p>
              <button type="button" onClick={() => setSlug(suggestion)}>
                Use suggested slug · {suggestion}
              </button>
            </p>
          )}
        </div>
        <div>
          <h4>Social preview</h4>
          <div className="seo-share">
            {photo ? (
              <img
                src={"/preview/social/" + photo.id + "?v=" + encodeURIComponent(photo.updatedAt)}
                alt={alt || ""}
              />
            ) : (
              <div>
                {photos === undefined ? "Loading image…" : "Choose a cover or social image"}
              </div>
            )}
            <strong>{copy.socialTitle || "Add a title"}</strong>
            <span>{copy.socialDescription}</span>
          </div>
          {photo && <p>Alternative text · {alt || "Missing"}</p>}
          {suggestedAlt && suggestedAlt !== alt && (
            <button type="button" onClick={() => setAlt(suggestedAlt)}>
              Use caption suggestion · {suggestedAlt}
            </button>
          )}
          {photo && !socialAlt && photo.alt && (
            <button type="button" onClick={() => setAlt(photo.alt)}>
              Use library description as a starting point
            </button>
          )}
        </div>
      </div>
      <ul>
        {checks.map(([ok, label]) => (
          <li key={label} data-met={ok}>
            <b role="img" aria-label={ok ? "Met" : "Needs review"}>
              {ok ? "✓" : "○"}
            </b>{" "}
            {label}
          </li>
        ))}
      </ul>
      {photos === null ? (
        <p role="alert">Could not check photograph descriptions.</p>
      ) : (
        photos &&
        missing > 0 && (
          <p>{missing} missing or unavailable image descriptions. Review the media library.</p>
        )
      )}
      <h4>Readability and keywords</h4>
      <p>
        {count(metrics.words, "word")} · about {count(metrics.average, "word")} per sentence ·{" "}
        {count(metrics.longParagraphs, "paragraph")} over 100 words ·{" "}
        {count(metrics.headings, "heading")}
      </p>
      {!metrics.hierarchy && (
        <p>Start with H2 after the title and avoid skipping heading levels.</p>
      )}
      {keywords.length > 0 && (
        <p>Body mentions · {keywords.map((k) => k + " (" + metrics.uses(k) + ")").join(" · ")}</p>
      )}
      {metrics.suggestions.length > 0 && (
        <div className="seo-terms">
          Suggested focus
          {metrics.suggestions.map((s) => (
            <button type="button" key={s} onClick={() => setFocus(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      <p>Use natural phrasing. Add links only where they help readers.</p>
      <p>
        Internal links · {metrics.links.length} found.{" "}
        {links.length > 0 && (
          <>
            Consider <code>{links.join(" · ")}</code>
          </>
        )}
      </p>
    </section>
  )
}
