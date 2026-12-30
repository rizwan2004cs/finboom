// A reply can only talk about a change; the app makes it, after the user confirms. So a reply that says the
// change is already made, with no action attached, is a model mistake that would leave nothing saved.
const DONE = /\b(?:i've|i have|i)\s+(?:just\s+|now\s+)?(?:recorded|added|logged|saved|noted|updated|deleted|removed|set|marked|created)\b|^opening\b/i

export function claimsDone(reply: string): boolean {
  return DONE.test(reply.trim().replace(/\u2019/g, "'"))
}
