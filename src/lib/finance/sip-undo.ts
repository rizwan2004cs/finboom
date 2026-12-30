/** How soon after its expense a payment row is written when "Mark paid" created both, in one request. */
const SAME_REQUEST_MS = 15_000

/**
 * Whether undoing a SIP payment may delete its expense. Only the expense "Mark paid" itself created is
 * ours to remove; one that already existed and was matched belongs to the user. Unknown times count as
 * the user's, because keeping a row is recoverable and deleting it is not.
 */
export function expenseMadeByMarkPaid(paymentCreatedAt?: string | null, expenseCreatedAt?: string | null): boolean {
  const gap = Date.parse(paymentCreatedAt ?? "") - Date.parse(expenseCreatedAt ?? "")
  return gap >= 0 && gap <= SAME_REQUEST_MS
}
