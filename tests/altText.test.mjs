import assert from "node:assert/strict"
import test from "node:test"
import { descriptionFromCaption } from "../src/seo/altText.ts"

test("Alternative text suggestions never repeat a photo credit", () => {
  const text = "Green Submariner dial in daylight"
  for (const credit of [
    ", Photo: Jane Doe",
    " (Photo: Jane Doe)",
    " | Credit: Jane Doe",
    " / Getty Images",
    ", Jane Doe / Getty Images",
    " PHOTO BY JANE DOE",
    ", photography by Jane Doe",
    " — courtesy of Jane Doe",
    ". Photo courtesy of Jane Doe",
    " © Jane Doe",
    ". Photo by Jane Doe",
    ", Image credit: Jane Doe",
  ])
    assert.equal(descriptionFromCaption(text + credit).replace(/\.$/, ""), text, credit)
  assert.equal(descriptionFromCaption(text + ", Jane Doe", "Jane Doe"), text)
  for (const credit of ["Photo: Jane Doe", "Courtesy of Ademato Watches", "© Ademato 2026"])
    assert.equal(descriptionFromCaption(credit), "", credit)
  // Ordinary descriptions that use the same words stay whole.
  for (const caption of [
    "A mirror image of the Daytona dial",
    "Rolex Daytona beside a photo album and a loupe",
    "Case back signed by the watchmaker",
  ])
    assert.equal(descriptionFromCaption(caption), caption)
  assert.equal(descriptionFromCaption("Photograph of a blue Datejust dial"), "Blue Datejust dial")
})
