import type { Metadata } from "next";
import Link from "next/link";
import OpportunityCard from "@/components/OpportunityCard";
import { getUser } from "@/lib/supabase/auth";
import { getHrEmailOpportunities } from "@/lib/data/opportunities";
import { getSiteUrl } from "@/lib/site-url";
import { buildLandingBreadcrumbsJsonLd } from "@/lib/seo/job-posting";
import { getNonce } from "@/lib/security/csp";
import { todayShortLabel } from "@/lib/ui-format";

// SEO landing page for "HR email list" searches (HR email IDs, HR contact
// list, HR mail ID for job...). Lists live openings that come with a direct HR
// email; the addresses themselves stay behind the unlock on each listing.
const TITLE = "HR Email List 2026: Verified HR Email IDs of Companies Hiring Freshers";
const DESC =
  "Updated daily: verified HR email IDs of companies hiring freshers and interns in India. Send your resume straight to the HR's inbox, skip the ATS, and get interview calls faster.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  keywords: [
    "HR email list",
    "HR email ID",
    "HR email IDs of companies",
    "HR contact list",
    "HR mail ID for job",
    "HR email list for freshers",
    "company HR email list India",
    "HR email for job application",
    "HR email list 2026",
  ],
  alternates: { canonical: `${getSiteUrl()}/hr-email-list` },
  openGraph: {
    title: `${TITLE} | FirstOffer`,
    description: DESC,
    url: `${getSiteUrl()}/hr-email-list`,
    type: "website",
    images: [{ url: "/images/hero-journey.webp", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image", title: `${TITLE} | FirstOffer`, description: DESC },
};

const SECTIONS: { h: string; p: string[]; list?: string[] }[] = [
  {
    h: "What is an HR email list?",
    p: [
      "An HR email list is a set of email addresses of the recruiters and HR teams who are hiring right now. Instead of applying through a job portal and waiting, you send your resume directly to the person who shortlists candidates.",
      "Most free \"HR email list PDF\" or Excel files you find online are years old, full of bounced addresses and people who no longer hire. The list on FirstOffer is different: every HR email is attached to a live opening, checked by our team, and removed when the opening closes.",
    ],
  },
  {
    h: "Why sending your resume to HR works better than job portals",
    p: [
      "On big portals, a single fresher opening gets hundreds or thousands of applications, and an ATS (applicant tracking system) filters most resumes out before a human sees them. A direct email lands in the HR's inbox, where it is read by a person.",
      "That is why FirstOffer members have landed 226+ interview calls and 64+ offers by applying the direct way.",
    ],
    list: [
      "Your resume skips the ATS filter",
      "Far less competition than a public job post",
      "HRs reply faster to short, specific mails",
      "You can follow up with the same person",
    ],
  },
  {
    h: "How to write an email to HR for a job (sample)",
    p: [
      "Keep it short. HRs read dozens of mails a day, so 5–7 lines with the role in the subject line works best. Attach a one-page PDF resume named with your name.",
      "Subject: Application for Software Engineer Intern — Your Name, 2026 batch.",
      "Body: one line on who you are (degree, college, batch), two lines on the skills or project that match the role, one line asking to be considered, and your phone number and LinkedIn link.",
    ],
  },
  {
    h: "Mistakes to avoid when emailing HR",
    p: ["These are the most common reasons a direct HR mail gets ignored:"],
    list: [
      "Sending the same mail to 50 HRs in one To field (always one mail per HR)",
      "No role name in the subject line",
      "Long cover letters pasted into the mail body",
      "Resume as a Word file or a Google Drive link instead of a PDF",
      "Following up every day (wait 4–5 working days, then follow up once)",
    ],
  },
  {
    h: "How to spot a fake HR email",
    p: [
      "Real companies never ask for money to process your application, book an interview or send an offer letter. Be careful with offers that come from free Gmail or Yahoo addresses while claiming to be a large company, offers without any interview, and requests for your bank details or Aadhaar before you have joined. Every HR email on FirstOffer is checked against a real, live opening.",
    ],
  },
];

const FAQS = [
  {
    q: "Where can I find HR email IDs of companies hiring freshers?",
    a: "FirstOffer publishes live fresher openings every day, and many of them come with the HR's direct email ID. Each email is tied to an active opening, so you know the HR is hiring right now — unlike old HR email list PDFs that are full of dead addresses.",
  },
  {
    q: "Is it okay to send my resume directly to an HR's email?",
    a: "Yes. When a company shares an HR email in a job post, it expects applications there. Send one short, personal mail per HR with the role name in the subject and your resume attached as a PDF.",
  },
  {
    q: "Are free HR email list PDFs and Excel sheets useful?",
    a: "Usually not. Most are copied lists that are years old, so many addresses bounce or belong to people who have moved on, and mass-mailing them can get your email marked as spam. A smaller list of HRs who are hiring right now gives far better results.",
  },
  {
    q: "How many HR emails are added on FirstOffer?",
    a: "New openings are added every day — 50 to 100 on most days — and the ones with a direct HR email are listed on this page. Each listing stays live for 3 days so you only see fresh openings.",
  },
  {
    q: "How do I unlock the HR email for a job?",
    a: "Open any listing on this page and sign in. Members with Full Access (from ₹149) see the direct HR email, application link and contact details for every opening.",
  },
];

export default async function HrEmailListPage() {
  const nonce = await getNonce();
  const user = await getUser();
  const { opportunities, total, sharedTotal } = await getHrEmailOpportunities(24);

  const breadcrumbsJsonLd = buildLandingBreadcrumbsJsonLd("HR Email List", "/hr-email-list");
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  return (
    <main className="page page-wide opportunities-page">
      {/* eslint-disable-next-line react/no-danger -- JSON-LD requires raw script content */}
      <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsJsonLd) }} />
      {/* eslint-disable-next-line react/no-danger -- JSON-LD requires raw script content */}
      <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

      <div className="container">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link prefetch={false} href="/">Home</Link>
          <span className="breadcrumbs-sep" aria-hidden="true">/</span>
          <Link prefetch={false} href="/fresher-jobs">Fresher Jobs</Link>
          <span className="breadcrumbs-sep" aria-hidden="true">/</span>
          <span className="breadcrumbs-current" aria-current="page">HR Email List</span>
        </nav>

        <section className="opportunities-hero">
          <div className="opportunities-hero-text">
            <span className="eyebrow">
              <span className="eyebrow-dot" />
              {total} live openings with HR emails • Updated {todayShortLabel()}
            </span>
            <h1>HR Email List 2026: Verified HR Email IDs of Companies Hiring Freshers</h1>
            <p>
              Stop waiting on job portals. Send your resume straight to the HR&apos;s inbox. Every HR email ID here
              belongs to a company that is hiring <strong>right now</strong>, checked by our team and refreshed every day.
              {sharedTotal > 0 && <> So far we have shared <strong>{sharedTotal.toLocaleString("en-IN")}+ HR emails</strong> with freshers.</>}
            </p>
          </div>

          <div className="type-filters" style={{ marginTop: 16 }}>
            <Link prefetch={false} className="filter-pill active" href="/hr-email-list">HR Email List</Link>
            <Link prefetch={false} className="filter-pill" href="/fresher-jobs">Fresher Jobs</Link>
            <Link prefetch={false} className="filter-pill" href="/off-campus-jobs">Off-Campus Drives</Link>
            <Link prefetch={false} className="filter-pill" href="/jobs/internships-for-students">Internships</Link>
            <Link prefetch={false} className="filter-pill" href="/guides/how-to-write-email-to-hr-for-job">Email to HR: sample</Link>
          </div>
        </section>

        <p className="result-count">Showing {opportunities.length} live openings with a direct HR email</p>

        {opportunities.length === 0 ? (
          <div className="empty-state">
            <h3>New HR emails are added every morning</h3>
            <p>Check back shortly, or browse all live fresher openings.</p>
            <Link prefetch={false} className="btn btn-secondary btn-sm" href="/opportunities">Browse All Opportunities</Link>
          </div>
        ) : (
          <div className="opportunity-grid">
            {opportunities.map((o) => (
              <OpportunityCard key={o.id} opportunity={o} isSignedIn={Boolean(user)} />
            ))}
          </div>
        )}

        <div className="empty-state" style={{ marginTop: 32 }}>
          <h3>Get every HR email, every day</h3>
          <p>
            Full Access unlocks the direct HR email, application link and contact details on 50–100 fresh openings
            daily, plus referral openings and a resume makeover. Plans start at ₹149.
          </p>
          <Link prefetch={false} className="btn btn-primary" href="/unlock">Unlock HR emails &rarr;</Link>
        </div>

        <section className="seo-faq-section">
          <h2>How to use an HR email list to get interview calls</h2>
          {SECTIONS.map((s) => (
            <div key={s.h} style={{ marginBottom: 24 }}>
              <h3>{s.h}</h3>
              {s.p.map((t) => (
                <p key={t.slice(0, 40)}>{t}</p>
              ))}
              {s.list && (
                <ul>
                  {s.list.map((li) => (
                    <li key={li}>{li}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
          <p>
            Read more: <Link prefetch={false} href="/guides/how-to-find-hr-email-for-job">How to find HR email for a job</Link>
            {" · "}
            <Link prefetch={false} href="/guides/how-to-write-email-to-hr-for-job">How to write an email to HR</Link>
            {" · "}
            <Link prefetch={false} href="/guides/how-to-get-interview-calls">How to get interview calls</Link>
          </p>
        </section>

        <section className="seo-faq-section">
          <h2>HR Email List: FAQ</h2>
          <div className="seo-faq-grid">
            {FAQS.map((f) => (
              <div className="seo-faq-item" key={f.q}>
                <h3>{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
