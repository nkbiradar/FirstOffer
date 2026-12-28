import Link from "next/link";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-trust" role="list" aria-label="Trust and security">
          <span className="footer-trust-item" role="listitem" title="Registered with the Ministry of MSME, Govt. of India">
            <svg
              className="footer-trust-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6" />
            </svg>
            Govt. Registered MSME (Udyam)
          </span>
          <span className="footer-trust-item" role="listitem">
            <svg
              className="footer-trust-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
            SSL Encrypted
          </span>
          <span className="footer-trust-item" role="listitem">
            <svg
              className="footer-trust-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M9 12l2 2 4-4" />
            </svg>
            Verified Listings
          </span>
          <span className="footer-trust-item" role="listitem" data-app-hide>
            <svg
              className="footer-trust-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="6" width="18" height="12" rx="2" />
              <path d="M3 10h18" />
            </svg>
            Secure Payments &middot; Razorpay
          </span>
          <a
            className="footer-trust-item"
            href="mailto:support@firstoffer.online"
            role="listitem"
          >
            <svg
              className="footer-trust-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="M3 7l9 6 9-6" />
            </svg>
            Email Support
          </a>
        </div>
        <div className="footer-inner">
          <span>
            &copy; {new Date().getFullYear()} FirstOffer &mdash; Fresher opportunities across India. · Udyam Reg. No.
            UDYAM-KR-03-0776630
          </span>
          <nav className="footer-links" aria-label="Footer">
            <Link prefetch={false} href="/fresher-jobs">Fresher Jobs</Link>
            <Link prefetch={false} href="/tech-jobs">Tech Jobs</Link>
            <Link prefetch={false} href="/off-campus-jobs">Off-Campus</Link>
            <Link prefetch={false} href="/hr-email-list">HR Email List</Link>
            <Link prefetch={false} href="/opportunities">All Openings</Link>
            <Link prefetch={false} href="/companies">Companies</Link>
            <Link prefetch={false} href="/resume-match">Resume Matcher</Link>
            <Link prefetch={false} href="/guides">Career Guides</Link>
            <Link prefetch={false} href="/about">About</Link>
            <Link prefetch={false} href="/terms">Terms</Link>
            <Link prefetch={false} href="/privacy">Privacy</Link>
            <Link prefetch={false} href="/refund-policy">Refunds</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
