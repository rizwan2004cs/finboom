import { createClient } from "@supabase/supabase-js"
import webpush from "web-push"
import { sendBlogPostEmailToUsers } from "@/lib/email/send"
import { getSupabaseSecretKey } from "@/utils/supabase/admin"

type PushSubscriptionRow = {
  id: string
  user_id: string
  endpoint: string
  keys_p256dh: string
  keys_auth: string
}

export type NotificationResult = {
  usersNotified: number
  pushesSent: number
  emailsSent?: number
  skipped?: string
}

function configureWebPush() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  if (!publicKey || !privateKey) {
    return false
  }

  webpush.setVapidDetails("mailto:rizwan22cse@gmail.com", publicKey, privateKey)
  return true
}

// Tells subscribers about a new article by email and push.
export async function broadcastBlogNotification(
  title: string,
  excerpt: string,
  slug: string
): Promise<NotificationResult> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseServiceRoleKey = getSupabaseSecretKey()
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    return { usersNotified: 0, pushesSent: 0, skipped: "Missing Supabase service role key." }
  }

  const supabase = createClient(supabaseUrl, supabaseServiceRoleKey)

  const { data: subscriptions } = await supabase
    .from("push_subscriptions")
    .select("*")

  if (!subscriptions?.length) {
    return { usersNotified: 0, pushesSent: 0, emailsSent: 0 }
  }

  const uniqueUserIds = [...new Set(subscriptions.map((subscription) => subscription.user_id).filter(Boolean))]

  // Branded email announcement to the same audience — independent of push, so it
  // still goes out when VAPID keys are absent. No-ops without RESEND_API_KEY.
  const emailsSent = await sendBlogPostEmailToUsers(uniqueUserIds, {
    title,
    excerpt,
    url: `/blog/${slug}`,
  })

  // Web-push to the same audience, only when VAPID keys are configured.
  let pushesSent = 0
  const pushEnabled = configureWebPush()
  for (const subscription of pushEnabled ? (subscriptions as PushSubscriptionRow[]) : []) {
    const payload = JSON.stringify({
      title: `New blog: ${title}`,
      body: excerpt || "A new post has been published on FinBoom.",
      icon: "/icons/icon-192.svg",
      badge: "/icons/icon-192.svg",
      data: { url: `/blog/${slug}` },
    })

    try {
      await webpush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.keys_p256dh,
            auth: subscription.keys_auth,
          },
        },
        payload
      )
      pushesSent += 1
    } catch (err: unknown) {
      if (
        err &&
        typeof err === "object" &&
        "statusCode" in err &&
        (err as { statusCode?: number }).statusCode === 410
      ) {
        await supabase.from("push_subscriptions").delete().eq("id", subscription.id)
      }
    }
  }

  return { usersNotified: uniqueUserIds.length, pushesSent, emailsSent }
}
