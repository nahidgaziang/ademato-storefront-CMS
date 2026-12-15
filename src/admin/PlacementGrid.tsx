"use client"

import Link from "next/link"
import { useState } from "react"
import "./website.css"

type Card = {
  id: number
  name: string
  section: string
  thumbnail?: string
  status: string
  mobile: boolean
}

export function PlacementGrid({ cards }: { cards: Card[] }) {
  const [section, setSection] = useState("")
  const [query, setQuery] = useState("")
  const shown = cards.filter(
    (card) =>
      (!section || card.section === section) &&
      (card.section + " " + card.name).toLowerCase().includes(query.trim().toLowerCase())
  )
  return (
    <main className="website-gallery">
      <header>
        <div>
          <span className="website-label">Ademato · Website</span>
          <h1>Website images</h1>
        </div>
        <Link href="/admin/collections/media">Media library ↗</Link>
      </header>
      <p>
        Choose a location to preview or replace its photograph. Publishing updates the local
        storefront. Refresh the page there to see the change.
      </p>
      <div className="website-search">
        <input
          type="search"
          placeholder="Search locations"
          aria-label="Search locations"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Filter by section"
          value={section}
          onChange={(e) => setSection(e.target.value)}
        >
          <option value="">All sections</option>
          {Array.from(new Set(cards.map((card) => card.section))).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <span aria-live="polite">
          {shown.length} of {cards.length}
        </span>
      </div>
      {!cards.length ? (
        <p>Website images have not been imported yet.</p>
      ) : !shown.length ? (
        <p>No matching locations. Try another name or section.</p>
      ) : (
        <div className="website-cards">
          {shown.map((card) => (
            <Link key={card.id} href={"/admin/collections/placements/" + card.id}>
              <div>{card.thumbnail && <img src={card.thumbnail} alt="" loading="lazy" />}</div>
              <span className="website-label">{card.section}</span>
              <strong>{card.name}</strong>
              <span className={card.status === "Published" ? "" : "website-pending"}>
                {card.status}
                {card.mobile ? " · Mobile override" : ""}
              </span>
            </Link>
          ))}
        </div>
      )}
    </main>
  )
}
