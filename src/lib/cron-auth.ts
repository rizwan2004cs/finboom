// Closed when CRON_SECRET is missing: these routes publish or send email, so a
// forgotten setting must not leave them open to anyone with the address.
export function isCronRequest(req: Request, secret = process.env.CRON_SECRET): boolean {
  return Boolean(secret) && req.headers.get("authorization") === `Bearer ${secret}`
}
