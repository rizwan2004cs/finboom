import { Download, Fingerprint, MessageCircle, Smartphone, Wifi } from "lucide-react"
import { APP_DOWNLOAD_URL, APP_REPO, DESKTOP_DOWNLOADS, DESKTOP_RELEASE_URL } from "@/lib/site"

const POINTS = [
  { icon: Wifi, title: "Works offline", desc: "Add and check entries without internet. It syncs when you're back." },
  { icon: Fingerprint, title: "Fingerprint lock", desc: "Keep your numbers private, even on an unlocked phone." },
  { icon: MessageCircle, title: "Ask FinBoom", desc: "Say what you spent. It asks before it changes anything." },
]

export function AppDownloadBanner() {
  return (
    <section id="app" className="py-20 bg-ink scroll-mt-14">
      <div className="max-w-[980px] mx-auto px-6 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-primary-foreground/20 mb-6">
          <Smartphone className="w-4 h-4 text-primary-foreground/70" />
          <span className="text-[13px] font-medium text-primary-foreground/70">Android app</span>
        </div>
        <h2 className="text-[40px] leading-[1.1] font-semibold tracking-[-0.3px] text-primary-foreground mb-4">
          FinBoom on your phone.
        </h2>
        <p className="text-[17px] text-primary-foreground/70 max-w-[500px] mx-auto mb-10">
          A real Android app with the same account and data as the website.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 max-w-[760px] mx-auto mb-10">
          {POINTS.map((item) => (
            <div key={item.title} className="rounded-2xl p-5 border border-primary-foreground/15">
              <item.icon className="w-6 h-6 text-primary-foreground/80 mx-auto mb-3" strokeWidth={1.5} />
              <h3 className="text-[14px] font-semibold text-primary-foreground mb-1">{item.title}</h3>
              <p className="text-[13px] text-primary-foreground/70">{item.desc}</p>
            </div>
          ))}
        </div>

        <a
          href={APP_DOWNLOAD_URL}
          className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-primary-foreground text-ink text-[17px] font-semibold hover:opacity-90 transition"
        >
          <Download className="w-5 h-5" /> Download for Android
        </a>
        <p className="mt-5 text-[13px] text-primary-foreground/70 max-w-[520px] mx-auto">
          About 68 MB, Android 7 or newer. It isn&apos;t on the Play Store yet, so Android will ask you to allow the install.{" "}
          <a href={`${APP_REPO}/releases/latest`} className="underline underline-offset-4 hover:text-primary-foreground">
            Release notes
          </a>
        </p>

        <div className="mt-12 border-t border-primary-foreground/15 max-w-[760px] mx-auto">
          <h3 className="mt-10 text-[21px] font-semibold text-primary-foreground mb-2">And on your computer.</h3>
          <p className="text-[14px] text-primary-foreground/70 mb-6">FinBoom in its own window, with the same account.</p>
          <ul className="flex flex-wrap justify-center gap-3">
            {DESKTOP_DOWNLOADS.map((d) => (
              <li key={d.label}>
                <a
                  href={d.url}
                  className="inline-block px-5 py-2.5 rounded-full border border-primary-foreground/25 text-[14px] font-medium text-primary-foreground hover:bg-primary-foreground/10 transition"
                >
                  {d.label}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-[13px] text-primary-foreground/70">
            Your computer will warn you the first time you open it.{" "}
            <a href={DESKTOP_RELEASE_URL} className="underline underline-offset-4 hover:text-primary-foreground">
              What to press
            </a>
          </p>
        </div>
      </div>
    </section>
  )
}
