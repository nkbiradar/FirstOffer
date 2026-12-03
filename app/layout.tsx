import type { ReactNode } from "react";
import { Inter, Manrope } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { isAppRequest } from "@/lib/nativeAppServer";
import PushNotificationPrompt from "@/components/PushNotificationPrompt";
import SuccessPopup from "@/components/SuccessPopup";
import VisitTracker from "@/components/VisitTracker";
import StreakCelebration from "@/components/StreakCelebration";
import { getStreakSummary } from "@/lib/data/streak";
import { getUser, isAdminEmail } from "@/lib/supabase/auth";
import { getPublishedTestimonialsCached } from "@/lib/data/cached";
import { getSiteUrl } from "@/lib/site-url";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

// Display face for headings/hero/stat numbers only — see --font-display in
// globals.css. Body copy and UI chrome (buttons, nav, forms) stay on Inter;
// this just gives headlines their own character. Self-hosted by Next at
// build time like Inter already is, so no extra runtime request.
const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata = {
  // metadataBase resolves every relative openGraph/icon path (and any page
  // that doesn't set its own absolute url) against the real domain instead
  // of localhost — without it, social previews silently break in
  // production. Individual pages (homepage, /opportunities, opportunity
  // detail) override title/description/openGraph with keyword-led copy;
  // this is the fallback for every other page (About, Companies, etc).
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "FirstOffer — Fresher Jobs, IT Openings & Internships",
    template: "%s | FirstOffer",
  },
  description:
    "FirstOffer helps freshers discover fresher jobs, IT openings, internships and off-campus opportunities, collected and organized in one place.",
  robots: { index: true, follow: true },
  openGraph: {
    siteName: "FirstOffer",
    type: "website",
    locale: "en_IN",
    images: [{ url: "/images/hero-journey.webp", width: 1672, height: 941 }],
  },
  twitter: {
    card: "summary_large_image",
  },
  verification: {
    google: "AQXt6ABFULn1M3O6AaFeT1bG0d4qMKZEP7spbzPd3lE",
  },
  other: {
    "google-adsense-account": "ca-pub-7440962924069463",
  },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Fetched once here (a Server Component) and passed down, rather than
  // Navbar fetching it client-side — every page already goes through this
  // layout, so this is the one place the whole site's auth state is known.
  // testimonials is fetched alongside it for the same reason: SuccessPopup
  // below needs the published list on every page, not just the homepage.
  const [user, testimonials] = await Promise.all([getUser(), getPublishedTestimonialsCached()]);
  // Daily apply streak for the navbar chip + milestone celebration.
  const streak = user ? await getStreakSummary(user.id, user.user_metadata?.weekly_goal) : null;
  const navUser = user ? { email: user.email ?? null, streak: streak?.current ?? 0 } : null;
  // Same reasoning as Step 8: the public site shouldn't advertise the admin
  // area to regular visitors. But the actual admin, once signed in, needs a
  // way back into /admin that isn't "remember the URL" — so the nav link is
  // gated on this instead of removed outright. isAdminEmail() reuses the
  // `user` already fetched above rather than a second Supabase round-trip.
  const isAdmin = isAdminEmail(user?.email);
  // Inside the Android app: hide every price / purchase CTA (data-app-hide,
  // see globals.css and lib/nativeAppServer.ts).
  const isApp = await isAppRequest();

  return (
    <html lang="en" className={`${inter.variable} ${manrope.variable}${isApp ? " fo-app" : ""}`}>
      <head>
        {/* Google AdSense — site ownership verification & future ad
            monetisation. Rendered as a standard HTML script tag so Google's
            verification crawler detects it directly in the initial server HTML
            (Next.js <Script> defers to hydration which verification bots do not execute).
            Skipped inside the Android app's WebView: AdSense is for websites,
            and serving it in an app WebView risks the publisher account. */}
        {!isApp && (
          <script
            async
            src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7440962924069463"
            crossOrigin="anonymous"
          />
        )}
      </head>
      <body>
        <div className="site-shell">
          <Navbar user={navUser} isAdmin={isAdmin} />
          {children}
          <Footer />
        </div>
        {/* Vercel Analytics only works on Vercel; skipped on the Oracle server. */}
        {process.env.VERCEL ? <Analytics /> : null}
        <PushNotificationPrompt />
        <SuccessPopup testimonials={testimonials} />
        {streak && (
          <StreakCelebration
            initial={{ current: streak.current, best: streak.best, appliedToday: streak.appliedToday }}
          />
        )}
        <VisitTracker isAdmin={isAdmin} />
        {/* Offer popup removed (Oct 2026) — components/OfferPopup.tsx kept for later use. */}
      </body>
    </html>
  );
}
