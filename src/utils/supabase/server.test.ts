import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ getToken: async () => "t" }) }))
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }))

const cookieStore = { getAll: () => [], set: () => {} } as never

describe("server Supabase client", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })

  it.each(["true", "false"])("can be created with Clerk auth = %s", async (flag) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co")
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "key")
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_CLERK_AUTH", flag)
    const { createClient } = await import("./server")
    expect(() => createClient(cookieStore).from("notifications")).not.toThrow()
  })
})
