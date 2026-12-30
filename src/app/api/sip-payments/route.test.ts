import { beforeEach, describe, expect, it, vi } from "vitest"

type Row = Record<string, unknown>
const db: Record<string, Row[]> = {}

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: "u1" }) }))
vi.mock("@/utils/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const filters: [string, unknown][] = []
      let remove = false
      const match = (r: Row) => filters.every(([k, v]) => r[k] === v)
      const q = {
        select: () => q,
        delete: () => ((remove = true), q),
        eq: (k: string, v: unknown) => (filters.push([k, v]), q),
        maybeSingle: async () => ({ data: db[table].find(match) ?? null, error: null }),
        then: (done: (r: { error: null }) => void) => {
          if (remove) db[table] = db[table].filter((r) => !match(r))
          done({ error: null })
        },
      }
      return q
    },
  }),
}))

const { DELETE } = await import("./route")
const undo = () => DELETE(new Request("http://test/api/sip-payments", { method: "DELETE", body: JSON.stringify({ paymentId: "p1" }) }))

beforeEach(() => {
  db.transactions = [{ id: "t1", user_id: "u1", created_at: "2026-12-05T10:00:00Z" }]
  db.party_transactions = [{ id: "pt1", user_id: "u1", linked_transaction_id: "t1" }]
  db.sip_payments = [{ id: "p1", user_id: "u1", transaction_id: "t1", created_at: "2026-12-05T10:00:01Z" }]
})

describe("undoing a SIP payment", () => {
  it("removes the expense Mark paid created", async () => {
    expect((await undo()).status).toBe(200)
    expect([db.transactions, db.party_transactions, db.sip_payments]).toEqual([[], [], []])
  })

  it("deletes nothing when the expense was the user's own", async () => {
    db.sip_payments[0].created_at = "2026-12-09T10:00:00Z"
    const res = await undo()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toMatch(/expense you added yourself/)
    expect([db.transactions.length, db.party_transactions.length, db.sip_payments.length]).toEqual([1, 1, 1])
  })

  it("still undoes a skip", async () => {
    db.sip_payments[0].transaction_id = null
    expect((await undo()).status).toBe(200)
    expect(db.sip_payments).toEqual([])
    expect(db.transactions.length).toBe(1)
  })
})
