<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Server calls cost money: never loop them

In December 2026 one effect re-ran on every render and called `/api/notifications/check` 1.6 million times. The host paused every site on the account.

- An effect that calls the server depends on plain values (`user?.id`), never on objects, arrays or functions made during render.
- Repeated checks need a throttle (`src/lib/notifications/check-throttle.ts`). Don't poll our own API more often than every 15 minutes.
- Use `@/components/hover-link` for links, not `next/link`: preloading every visible link is a server call each.
- After changing a hook, provider, poll or auth, leave the page idle and count its requests. If they keep coming, don't ship.
- Stay within the normal free limits (1M function calls and 4 h of CPU per 30 days), even when a higher limit is active.
