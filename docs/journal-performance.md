# Journal performance and SEO comparison

**Decision** — Investigate mobile blocking time and article rendering before performance sign-off. The CMS Journal index displayed its main content 1.81 seconds sooner on mobile. The article’s main content took 0.24 seconds longer despite transferring 158 KiB less. All three mobile index runs improved. The article was slower in two of three rounds, with considerable variation.

## Measurements

The table gives the median of three Lighthouse runs per row. Scores are out of 100. First Contentful Paint (FCP), Largest Contentful Paint (LCP) and Total Blocking Time (TBT) are in milliseconds. Cumulative Layout Shift (CLS) is unitless. Transfer sizes are in KiB.

| Device | Page | Build | Performance | SEO | FCP | LCP | TBT | CLS | Total | Images | Scripts |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mobile | Journal | Reference | 73 | 66 | 1091 | 4766 | 400 | 0 | 1360 | 1007 | 178 |
| Mobile | Journal | CMS | 78 | 69 | 808 | 2960 | 670 | 0 | 996 | 651 | 186 |
| Mobile | Article | Reference | 88 | 66 | 1075 | 3118 | 255 | 0 | 774 | 427 | 178 |
| Mobile | Article | CMS | 84 | 69 | 1229 | 3354 | 367 | 0 | 616 | 269 | 187 |
| Desktop | Journal | Reference | 99 | 66 | 309 | 929 | 24 | 0.007 | 1966 | 1612 | 178 |
| Desktop | Journal | CMS | 100 | 69 | 338 | 697 | 40 | 0.007 | 1505 | 1160 | 186 |
| Desktop | Article | Reference | 100 | 66 | 272 | 652 | 24 | 0.0014 | 774 | 427 | 178 |
| Desktop | Article | CMS | 99 | 69 | 353 | 859 | 24 | 0.0014 | 616 | 269 | 187 |

## Findings and follow-up

1. **Mobile responsiveness.** Median blocking time increased by 270 ms on the index and 112 ms on the article. On a representative phone, profile hydration, script evaluation, style calculation and layout before changing the shared header or media components. The measured script transfers increased by 8–9 KiB. The traces do not establish a single cause.
2. **Article rendering.** The mobile article’s median time to first byte in the LCP breakdown increased from 20 to 77 ms. Its median element render delay increased from 486 to 605 ms. Check the published revision, metadata and image requests together on staging. Keep withdrawal checks in place. Trace breakdowns and simulated LCP use different timing models.
3. **Images.** The CMS transferred fewer image bytes, but it also loaded one fewer image on the mobile index and article. The remaining image-sizing opportunity warrants testing smaller responsive sources for cards and the lead image. Verify focal points, image sharpness and replacement behavior at phone and desktop widths.
4. **Search visibility.** Both builds deliberately prevented indexing. Crawlability was the only failed scored SEO audit. Lighthouse evaluated canonical URLs on the CMS pages and marked the reference’s canonical audit inapplicable. Keep the review private. Recheck production robots rules, canonical URLs and social assets with Engineering before launch.

All 24 completed reports showed only loopback HTTP requests and no failed requests. Nine reported a slower host CPU than Lighthouse expected. The CMS mobile article scored 76–89 across the three rounds. Repeat the comparison on a stable staging host before attributing small changes to the integration.

Use these results as lab evidence. The CMS mobile LCP medians exceeded the [2.5-second field target](https://web.dev/articles/vitals). Lighthouse [Total Blocking Time](https://developer.chrome.com/docs/lighthouse/performance/lighthouse-total-blocking-time/) helps diagnose slow interactions. Validate actual Interaction to Next Paint, LCP and CLS from real visits at the 75th percentile for each device class before drawing conclusions about Core Web Vitals.

## What was measured

On 16 December 2026, Lighthouse 13.8.0 ran against two loopback production builds with Next.js 16.5.1 and Chrome 159. The reference used the original Journal pages and hardcoded data from storefront commit `3e641c4`. File hashes matched for the three Journal routes, posts, categories and featured selection. The CMS reader used Stage 6.12 with the storefront favicon restored. Both builds served the same local fonts, simulated US location and privacy rules.

Each of three rounds covered the Journal index and [Creating Icons](http://127.0.0.1:3100/journal/creating-icons) on both builds and devices. The runner alternated the order of the builds. Each visit used a fresh browser with warm servers. The mobile profile emulated 412 × 823 pixels with a 4× CPU slowdown. The desktop profile used 1350 × 940 pixels with no CPU slowdown. Both used simulated network throttling.

The reference was a Journal-only fixture with header and footer prefetching disabled. It served prerendered pages. The reader rendered the current published pages on request. Editorial selections and related articles could differ. The comparison includes those differences, the image pipeline and page rendering. It does not isolate CMS query time. Neither build included production analytics or a live CDN.

See the [reproduction instructions](../README.md#journal-performance-comparison). Raw Lighthouse JSON, screenshots and local configuration stay outside source control.
