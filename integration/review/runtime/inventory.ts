import "server-only"
import {
  getWatchFromR2,
  getWatchBySlugFromR2,
  listAllWatchItemsFromR2,
  listShopWatchesPaginatedFromR2,
  listSoldWatchesPaginatedFromR2,
} from "./r2"
import { tokenizeQuery } from "@/lib/inventory/search-match"
import { applyListFilters, rankSearchResults } from "./ranking"
export { createLead } from "./local"

// The review build deliberately has no Airtable fallback or synchronization worker.
async function load<T>(result: Promise<T | null>) {
  const value = await result
  if (!value) throw Error("Public inventory is unavailable")
  return value
}
export const listShopWatchesPaginated = (
  options: Parameters<typeof listShopWatchesPaginatedFromR2>[0]
) => load(listShopWatchesPaginatedFromR2(options))
export const listSoldWatchesPaginated = (
  options: Parameters<typeof listSoldWatchesPaginatedFromR2>[0]
) => load(listSoldWatchesPaginatedFromR2(options))
export async function listWatchItems(options?: Parameters<typeof applyListFilters>[1]) {
  return applyListFilters(await load(listAllWatchItemsFromR2()), options)
}
export async function searchWatches(query: string, limit = 10) {
  const terms = tokenizeQuery(query)
  return terms.length ? rankSearchResults(await load(listAllWatchItemsFromR2()), terms, limit) : []
}
export const getWatch = (id: string) => (/^[a-zA-Z0-9_-]+$/.test(id) ? getWatchFromR2(id) : null)
export const getWatchBySlug = (slug: string) =>
  /^[a-zA-Z0-9_-]+$/.test(slug) ? getWatchBySlugFromR2(slug) : null
