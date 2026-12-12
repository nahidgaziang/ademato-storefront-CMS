import type { UIFieldServerProps } from "payload"
import { imageUsage } from "../collections/articleImages"

export async function MediaUsage({ id, req }: UIFieldServerProps) {
  if (!id) return null
  const { articles, revisions } = await imageUsage(id, req)
  return (
    <div className="article-detail">
      <span>Image usage</span>
      <strong>
        {articles} article{articles === 1 ? "" : "s"} · {revisions} saved revision
        {revisions === 1 ? "" : "s"}
      </strong>
      {articles || revisions ? (
        <p>
          Replacing this image changes every use. Upload a new image to change just one article.
        </p>
      ) : null}
    </div>
  )
}
