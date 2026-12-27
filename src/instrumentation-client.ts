import * as Sentry from "@sentry/nextjs"

// Browser errors go to Sentry; nothing else (no performance tracing, no session replay). FinBoom shows
// people's money, so no user details or cookies are attached. Off unless the DSN is set.
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: !!process.env.NEXT_PUBLIC_SENTRY_DSN && process.env.NODE_ENV === "production",
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV,
  tracesSampleRate: 0,
  dataCollection: { userInfo: false, cookies: false },
})

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
