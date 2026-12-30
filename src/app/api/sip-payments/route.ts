import { NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { createAdminClient } from "@/utils/supabase/admin"
import { expenseMadeByMarkPaid } from "@/lib/finance/sip-undo"
import { sipExpenseDescription } from "@/lib/finance/monthly-cashflow"

/** Mark a SIP paid (creates investment expense + sip_payment row) or skipped (sip_payment row only) for a month. */
export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await request.json()
  const sipId = body.sipId as string | undefined
  const monthKey = body.monthKey as string | undefined
  const skip = body.skip === true

  if (!sipId || !monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) {
    return NextResponse.json({ error: "Invalid sipId or monthKey" }, { status: 400 })
  }

  const supabase = createAdminClient()

  const { data: sip, error: sipError } = await supabase
    .from("sips")
    .select("*")
    .eq("id", sipId)
    .eq("user_id", userId)
    .maybeSingle()

  if (sipError) {
    return NextResponse.json({ error: sipError.message }, { status: 500 })
  }
  if (!sip) {
    return NextResponse.json({ error: "SIP not found" }, { status: 404 })
  }

  // The payment date must fall inside the month being marked — otherwise the
  // expense lands in the wrong month's cashflow. Anything else (a missing
  // date, or today's date when marking a past month) clamps to the SIP's
  // debit day within that month, so every caller — checklist, assistant,
  // mark-all — dates the expense the same way. Built from local date parts:
  // toISOString() is UTC and can drop a month's last day on UTC+ servers.
  const [y, m] = monthKey.split("-").map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  const sipDay = Number(sip.sip_day)
  const clampedDay = Number.isFinite(sipDay) && sipDay >= 1 ? Math.min(sipDay, lastDay) : 1
  let paidDate = (body.paidDate as string | undefined) ?? new Date().toISOString().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidDate) || !paidDate.startsWith(monthKey)) {
    paidDate = `${monthKey}-${String(clampedDay).padStart(2, "0")}`
  }

  const { data: existing } = await supabase
    .from("sip_payments")
    .select("*")
    .eq("sip_id", sipId)
    .eq("month", monthKey)
    .maybeSingle()

  if (existing) {
    const existingSkipped = existing.status === "skipped"
    if (skip || !existingSkipped) {
      return NextResponse.json(
        {
          error: existingSkipped ? "Already skipped for this month" : "Already marked paid for this month",
          payment: existing,
        },
        { status: 409 },
      )
    }
    // Marking paid on top of a skip: the skip row is replaced by the payment.
    await supabase.from("sip_payments").delete().eq("id", existing.id).eq("user_id", userId)
  }

  if (skip) {
    const { data: payment, error: skipError } = await supabase
      .from("sip_payments")
      .insert({
        user_id: userId,
        sip_id: sipId,
        month: monthKey,
        paid_date: `${monthKey}-01`,
        amount: 0,
        status: "skipped",
      })
      .select()
      .single()
    if (skipError || !payment) {
      return NextResponse.json({ error: skipError?.message ?? "Could not skip SIP" }, { status: 500 })
    }
    return NextResponse.json({ payment, skipped: true })
  }

  const description = sipExpenseDescription(sip)
  const monthStart = `${monthKey}-01`
  const monthEnd = `${monthKey}-${String(lastDay).padStart(2, "0")}`

  const { data: existingTx } = await supabase
    .from("transactions")
    .select("*")
    .eq("user_id", userId)
    .eq("profile_id", sip.profile_id)
    .eq("type", "expense")
    .eq("category", "investment")
    .eq("description", description)
    .gte("date", monthStart)
    .lte("date", monthEnd)
    .order("date", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (existingTx) {
    const { data: payment, error: linkError } = await supabase
      .from("sip_payments")
      .insert({
        user_id: userId,
        sip_id: sipId,
        month: monthKey,
        paid_date: existingTx.date,
        amount: Number(existingTx.amount),
        transaction_id: existingTx.id,
      })
      .select()
      .single()

    if (linkError || !payment) {
      return NextResponse.json({ error: linkError?.message ?? "Could not link existing expense" }, { status: 500 })
    }
    return NextResponse.json({ transaction: existingTx, payment, reconciled: true })
  }

  const amount = Number(sip.amount)

  const { data: tx, error: txError } = await supabase
    .from("transactions")
    .insert({
      user_id: userId,
      profile_id: sip.profile_id,
      type: "expense",
      category: "investment",
      amount,
      description: sipExpenseDescription(sip),
      date: paidDate,
      currency: sip.currency || "INR",
    })
    .select()
    .single()

  if (txError || !tx) {
    return NextResponse.json({ error: txError?.message ?? "Could not create expense" }, { status: 500 })
  }

  const { data: payment, error: payError } = await supabase
    .from("sip_payments")
    .insert({
      user_id: userId,
      sip_id: sipId,
      month: monthKey,
      paid_date: paidDate,
      amount,
      transaction_id: tx.id,
    })
    .select()
    .single()

  if (payError || !payment) {
    await supabase.from("transactions").delete().eq("id", tx.id).eq("user_id", userId)
    return NextResponse.json({ error: payError?.message ?? "Could not save SIP payment" }, { status: 500 })
  }

  return NextResponse.json({ transaction: tx, payment })
}

/** List SIP payments for the signed-in user (bypasses client RLS). */
export async function GET(request: Request) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const month = new URL(request.url).searchParams.get("month")
  const sipId = new URL(request.url).searchParams.get("sipId")

  const supabase = createAdminClient()
  let query = supabase.from("sip_payments").select("*").eq("user_id", userId)
  if (month) query = query.eq("month", month)
  if (sipId) query = query.eq("sip_id", sipId)

  const { data, error } = await query.order("paid_date", { ascending: false })
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ payments: data ?? [] })
}

/** Unmark a SIP payment or skip — removes the expense too when "Mark paid" created it. */
export async function DELETE(request: Request) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await request.json()
  const paymentId = body.paymentId as string | undefined
  if (!paymentId) {
    return NextResponse.json({ error: "Missing paymentId" }, { status: 400 })
  }

  const supabase = createAdminClient()

  const { data: payment, error: loadError } = await supabase
    .from("sip_payments")
    .select("*")
    .eq("id", paymentId)
    .eq("user_id", userId)
    .maybeSingle()

  if (loadError) {
    return NextResponse.json({ error: loadError.message }, { status: 500 })
  }
  if (!payment) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 })
  }

  if (payment.transaction_id) {
    const { data: expense, error: expenseError } = await supabase
      .from("transactions")
      .select("created_at")
      .eq("id", payment.transaction_id)
      .eq("user_id", userId)
      .maybeSingle()
    if (expenseError) {
      return NextResponse.json({ error: expenseError.message }, { status: 500 })
    }
    // Unlinking alone wouldn't undo anything: the matching expense still marks the SIP as done.
    if (expense && !expenseMadeByMarkPaid(payment.created_at, expense.created_at)) {
      return NextResponse.json(
        { error: "This SIP matches an expense you added yourself. To undo it, delete that expense in Transactions." },
        { status: 409 },
      )
    }
    // Cascade any party link first — a reconciled SIP expense can be a
    // "spent for" transaction backing a receivable; deleting only the
    // transaction would leave the party balance overstated (the Transactions
    // page delete cascades the same way).
    await supabase
      .from("party_transactions")
      .delete()
      .eq("linked_transaction_id", payment.transaction_id)
      .eq("user_id", userId)
    await supabase
      .from("transactions")
      .delete()
      .eq("id", payment.transaction_id)
      .eq("user_id", userId)
  }

  const { error: delError } = await supabase
    .from("sip_payments")
    .delete()
    .eq("id", paymentId)
    .eq("user_id", userId)

  if (delError) {
    return NextResponse.json({ error: delError.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
