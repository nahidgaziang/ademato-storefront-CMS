import type { ConversionName, ConversionParams } from "../../src/lib/analytics/events"

export function trackConversion(name: ConversionName, _params?: ConversionParams) {
  window.dispatchEvent(new CustomEvent("review:conversion", { detail: name }))
}
