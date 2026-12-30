import { ASSET_CLASSES, EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/constants"

const key = (s: string) => s.trim().toLowerCase()

function toId(value: unknown, lists: readonly (readonly { id: string; label: string }[])[]): unknown {
  if (typeof value !== "string") return value
  const all = lists.flat()
  const wanted = key(value)
  return (all.find((o) => o.id === wanted) ?? all.find((o) => key(o.label) === wanted))?.id ?? value
}

/**
 * Fast models sometimes answer with a category's label ("Food & Dining") where its id ("food") is needed.
 * That is unambiguous, so translate it. Anything unknown is left as is for validateAction to reject.
 */
export function normalizeAction(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw
  const action = { ...(raw as Record<string, unknown>) }
  if ("category" in action) {
    const lists = action.type === "income" ? [INCOME_CATEGORIES, EXPENSE_CATEGORIES] : [EXPENSE_CATEGORIES, INCOME_CATEGORIES]
    action.category = toId(action.category, lists)
  }
  if ("asset_class" in action) action.asset_class = toId(action.asset_class, [ASSET_CLASSES])
  return action
}
