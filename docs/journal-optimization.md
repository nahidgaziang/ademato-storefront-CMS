# Stage 6.14 Journal image delivery

The isolated storefront now serves responsive AVIF images for the Journal lead, article covers, story cards, related stories and article body images. The browser selects from six widths using `srcset` and `sizes`. Article covers keep eager loading and high fetch priority. Cards and inline images load lazily. Existing focal points, crops, captions and original social sharing images remain available. [Responsive image selection](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Responsive_images)

The reader resizes published assets with Sharp and reuses encoded variants in a cache limited to 128 entries and 12 MiB per process. Four resize operations may run concurrently. During higher demand or if conversion fails, the reader serves the published original. Each request checks the CMS publication state, including cache hits. The variants keep the owner’s cache tag and private response headers. Confirm withdrawal and edge cache behavior when adapting the reader to staging. [Sharp resize documentation](https://sharp.pixelplumbing.com/api-resize/)

## Direct file measurements

| Image | Original width | Original bytes | 768 px bytes | Reduction |
| --- | ---: | ---: | ---: | ---: |
| Journal lead | 1600 | 158,974 | 29,736 | 81% |
| Creating Icons cover | 1600 | 82,796 | 23,900 | 71% |

## Lighthouse comparison

On mobile, the Journal’s main content appeared 2.45 seconds sooner and the article’s appeared 0.61 seconds sooner. Mobile image transfer fell 76% on the index and 68% on the article. The article’s median total blocking time increased by 23 ms.

Median of three sequential runs per route, build and device profile. The Stage 6.13 and 6.14 readers used the same CMS database, local browser version and Next.js runtime. Each run used a fresh Chrome profile. The readers use noindex headers, and the median SEO score was 69 across the tested pages. The stage-to-stage comparison used the `--previous` option in the [benchmark runner](../integration/measure-journal.mjs) with an isolated Stage 6.13 build on port 3115.

| Profile | Page | Performance score | Largest Contentful Paint | Total Blocking Time | Image transfer |
| --- | --- | --- | --- | --- | --- |
| Mobile | Journal | 87 → 99 | 3.962 → 1.515 s | 84 → 78 ms | 651 → 155 KiB |
| Mobile | Creating Icons | 94 → 96 | 3.057 → 2.444 s | 88 → 111 ms | 269 → 85 KiB |
| Desktop | Journal | 99 → 100 | 0.901 → 0.607 s | 0 → 0 ms | 1160 → 158 KiB |
| Desktop | Creating Icons | 100 → 100 | 0.662 → 0.599 s | 0 → 0 ms | 269 → 101 KiB |

All 24 measurements completed without failed requests. Each optimized run requested resized images. Layout shift matched between builds for each tested page and device. The first round included new encodes for some variants, and subsequent rounds could reuse them. The image measurements include browser selection and lazy loading.

The benchmark covers lab loading behavior. Use representative staging content and actual visitor measurements before making a production performance sign-off.
