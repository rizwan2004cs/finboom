// Decides what a link does. Kept apart from Electron so it can be tested on its own.

/** "app": open in the window. "signin": start the browser sign-in. "home": show the dashboard. "browser": open outside. "block": ignore. */
function classify(target, base) {
  let url, home
  try {
    url = new URL(target)
    home = new URL(base)
  } catch {
    return "block"
  }
  if (url.origin === home.origin) {
    if (url.pathname === "/desktop-auth/start") return "signin"
    // The marketing page is for people without the app.
    if (url.pathname === "/") return "home"
    return "app"
  }
  // Google refuses to sign in inside an app window, so any route there becomes the browser sign-in.
  if (url.protocol === "https:" && url.hostname === "accounts.google.com") return "signin"
  if (url.protocol === "https:" && url.hostname.endsWith(`.${home.hostname}`)) return "app" // the login service
  if (home.hostname === "localhost" && url.hostname.endsWith(".clerk.accounts.dev")) return "app" // the same, in development
  if (["https:", "http:", "mailto:"].includes(url.protocol)) return "browser"
  return "block"
}

module.exports = { classify }
