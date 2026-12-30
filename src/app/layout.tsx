import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Source_Serif_4 } from "next/font/google";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { ClerkProvider } from "@clerk/nextjs";
import { AppDownloadPopup } from "@/components/app-download-popup";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

// Type system — see DESIGN.md §3. Three faces, one job each.
// Geist for display and UI, Geist Mono for every numeral,
// Source Serif 4 for /blog long-form reading only.
const geist = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

// Every rupee amount, percentage, date and ticker is set in this face.
const geistMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

const sourceSerif = Source_Serif_4({
  variable: "--font-serif",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "FinBoom - Know Your True Wealth | Net Worth Tracker for India",
    template: "%s | FinBoom",
  },
  description: "Free net worth tracker for Indian investors. Track stocks, mutual funds, real estate, gold, PPF, NPS, crypto and 22+ asset classes. Set financial goals, monitor expenses, and grow your wealth.",
  keywords: [
    "net worth tracker",
    "personal finance India",
    "wealth tracker",
    "portfolio tracker India",
    "mutual fund tracker",
    "stock portfolio tracker",
    "financial goal planner",
    "expense tracker India",
    "asset tracker",
    "PPF NPS EPF tracker",
    "Indian investor tools",
    "finboom",
  ],
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "FinBoom",
  },
  openGraph: {
    title: "FinBoom - Know Your True Wealth | Free Net Worth Tracker",
    description: "Track stocks, mutual funds, real estate, gold, and 22+ asset classes. Free forever. Built for Indian investors.",
    url: SITE_URL,
    siteName: "FinBoom",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "FinBoom - Know Your True Wealth",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "FinBoom - Know Your True Wealth",
    description: "Track stocks, mutual funds, real estate, gold, and 22+ asset classes. Free forever. Built for Indian investors.",
    images: ["/opengraph-image"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e8eaf0" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${geistMono.variable} ${sourceSerif.variable} h-full antialiased`}
      style={{ ["--font-display" as string]: "var(--font-sans)" }}
      suppressHydrationWarning
    >
      <head>

      </head>
      <body className="min-h-full flex flex-col">
        <Script id="theme-init" strategy="beforeInteractive">{`
          (function() {
            var t = localStorage.getItem('theme');
            if (t === 'dark') document.documentElement.classList.add('dark');
            else if (t === 'system') {
              if (window.matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.classList.add('dark');
            }
            function updateTheme() {
              var isDark = document.documentElement.classList.contains('dark');
              var href = isDark ? '/icons/favicon-dark.svg' : '/icons/favicon-light.svg';
              var link = document.querySelector('link[data-favicon]');
              if (!link) { link = document.createElement('link'); link.rel = 'icon'; link.type = 'image/svg+xml'; link.setAttribute('data-favicon',''); document.head.appendChild(link); }
              link.href = href;
              var metas = document.querySelectorAll('meta[name="theme-color"]');
              var color = isDark ? '#121214' : '#f2f1f4';
              if (metas.length) { metas.forEach(function(m) { m.setAttribute('content', color); }); }
              else { var m = document.createElement('meta'); m.name = 'theme-color'; m.content = color; document.head.appendChild(m); }
            }
            updateTheme();
            new MutationObserver(function() { updateTheme(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
          })();
        `}</Script>
        <Script id="no-scroll-number" strategy="afterInteractive">{`
          document.addEventListener('wheel', function(e) {
            if (document.activeElement && document.activeElement.type === 'number') {
              document.activeElement.blur();
            }
          }, { passive: true });
        `}</Script>
        <ClerkProvider>
          {children}
          {/* Cookieless page views and real-visitor loading times, read in the Vercel
              dashboard. Their scripts are served only on Vercel, so local and CI
              servers skip them instead of logging 404s. */}
          {process.env.VERCEL && (
            <>
              <Analytics />
              <SpeedInsights />
            </>
          )}
          <AppDownloadPopup />
        </ClerkProvider>
      </body>
    </html>
  );
}
