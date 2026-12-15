import assert from "node:assert/strict"
import test from "node:test"
import { reconcileAvailability } from "../integration/review/runtime/availability.ts"

const available = { id: "watch-a", sku: "AD-26-5177", status: "AVAILABLE", model: "Daytona" }
const sold = { ...available, status: "SOLD" }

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
