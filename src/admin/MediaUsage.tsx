import type { UIFieldServerProps, Where } from "payload"
import { imageUsage } from "../collections/articleImages"
import { placementUsage } from "../collections/placements"
import { editorial } from "../collections/journal"
import Link from "next/link"

export async function MediaUsage({ id, req }: UIFieldServerProps) {
  if (!id) return null
  const { articles, revisions } = await imageUsage(id, req)
  // The count covers every article. Contributors see the names of their own drafts only.
  // Payload refuses the hidden index in a staff query, so apply the read rule here.
  const uses: Where = { imageReferences: { equals: id } }
  const readable = (await req.payload.collections.posts.config.access.read({ req })) || {
    id: { exists: false },
  }
  const { docs: named } = await req.payload.find({
    collection: "posts",
    req,
    depth: 0,
    limit: 20,
    overrideAccess: true,
    select: { title: true },
    sort: "title",
    where: readable === true ? uses : { and: [uses, readable] },
  })
  const website = editorial({ req }) ? await placementUsage(id, req) : null
  return (
    <div className="article-detail">
      <span>Image usage</span>
      <strong>
        {articles} article{articles === 1 ? "" : "s"} · {revisions} saved revision
        {revisions === 1 ? "" : "s"}
      </strong>
      {named.map((article) => (
        <Link key={article.id} href={"/admin/collections/posts/" + article.id}>
          {article.title}
        </Link>
      ))}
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
