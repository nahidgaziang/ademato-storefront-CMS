import type { UIFieldServerProps } from "payload"
import { imageUsage } from "../collections/articleImages"
import { placementUsage } from "../collections/placements"
import { editorial } from "../collections/journal"
import Link from "next/link"

export async function MediaUsage({ id, req }: UIFieldServerProps) {
  if (!id) return null
  const { articles, revisions } = await imageUsage(id, req)
  const website = editorial({ req }) ? await placementUsage(id, req) : null
  return (
    <div className="article-detail">
      <span>Image usage</span>
      <strong>
        {articles} article{articles === 1 ? "" : "s"} · {revisions} saved revision
        {revisions === 1 ? "" : "s"}
      </strong>
      {website && (website.current.length || website.versions) ? (
        <>
          <strong>Website images · {website.versions} saved versions</strong>
          {website.current.map((item) => (
            <Link key={item.id} href={"/admin/collections/placements/" + item.id}>
              {item.name}
            </Link>
          ))}
          <p>
            To preserve saved versions, choose a new file in Website images. This file cannot be
            replaced or deleted.
          </p>
        </>
      ) : articles || revisions ? (
        <p>
          Replacing this image changes every use. Upload a new image to change just one article.
        </p>
      ) : null}
    </div>
  )
}
