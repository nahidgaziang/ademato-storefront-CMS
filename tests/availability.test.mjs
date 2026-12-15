import assert from "node:assert/strict"
import test from "node:test"
import {
  loadInventoryShard,
  reconcileAvailability,
} from "../integration/review/runtime/availability.ts"

const available = { id: "watch-a", sku: "AD-26-5177", status: "AVAILABLE", model: "Daytona" }
const sold = { ...available, status: "SOLD" }

test("A transient inventory failure retries once and a persistent failure is not cacheable", async () => {
  let reads = 0
  const entries = await loadInventoryShard(async () => (++reads === 1 ? null : [sold]))
  assert.equal(reads, 2)
  assert.equal(reconcileAvailability(available, entries).status, "SOLD")
  reads = 0
  await assert.rejects(
    loadInventoryShard(async () => {
      reads++
      return null
    }),
    /Inventory shard unavailable/
  )
  assert.equal(reads, 2)
  reads = 0
  assert.deepEqual(
    await loadInventoryShard(async () => {
      reads++
      return []
    }),
    []
  )
  assert.equal(reads, 1)
})

test("A sold archive entry overrides a stale available detail, in either refresh order", () => {
  for (const [detail, listed] of [
    [available, sold],
    [sold, available],
    [sold, sold],
  ]) {
    assert.deepEqual(reconcileAvailability(detail, [listed]), sold)
  }
  assert.deepEqual(reconcileAvailability(available, [available]), available)
  assert.equal(available.status, "AVAILABLE")
})

test("The correct ID, SKU, visibility and reservation must agree before an invoice", () => {
  const unrelated = { ...available, id: "watch-b" }
  assert.equal(reconcileAvailability(available, [unrelated, sold]).status, "SOLD")
  for (const entries of [
    null,
    [],
    [unrelated],
    [{ ...available, sku: "other" }],
    [{ ...available, stolen: true }],
  ])
    assert.equal(reconcileAvailability(available, entries), null)
  assert.equal(reconcileAvailability({ ...available, stolen: true }, [available]), null)
  const held = { ...available, reserved: true }
  assert.equal(reconcileAvailability(available, [held]).reserved, true)
  assert.equal(reconcileAvailability(held, [available]).reserved, true)
  assert.equal(reconcileAvailability(held, [sold]).status, "SOLD")
})
