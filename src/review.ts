export const reviewLabels = {
  draft: "Draft",
  submitted: "Pending review",
  changes: "Changes requested",
  approved: "Approved",
  rejected: "Rejected",
}

export type ReviewState = keyof typeof reviewLabels
export type Decision = Exclude<ReviewState, "draft">
export type ReviewEntry = {
  id: number
  state: ReviewState
  actor: string
  note: string
  at: string
}
export type Review = {
  history: ReviewEntry[]
  actions: Decision[]
  updatedAt: string
}

export function locked(state?: ReviewState) {
  return state === "submitted" || state === "approved" || state === "rejected"
}
