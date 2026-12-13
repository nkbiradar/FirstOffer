"use client";

import { useEffect, useRef, useState } from "react";

// Company logo for referral cards. The image comes straight from Google's
// public favicon service in the visitor's browser, so it costs nothing and
// adds no Supabase reads or egress. Known companies are mapped to their real
// website; anything else is guessed as "<name>.com". If no proper logo comes
// back (error, or only the tiny default globe), it falls back to initials.
const KNOWN_DOMAINS: Record<string, string> = {
  amazon: "amazon.com",
  "american express": "americanexpress.com",
  amex: "americanexpress.com",
  optiver: "optiver.com",
  google: "google.com",
  microsoft: "microsoft.com",
  walmart: "walmart.com",
  "walmart global tech": "walmart.com",
  salesforce: "salesforce.com",
  mphasis: "mphasis.com",
  epam: "epam.com",
  "epam systems": "epam.com",
  adobe: "adobe.com",
  oracle: "oracle.com",
  atlassian: "atlassian.com",
  uber: "uber.com",
  flipkart: "flipkart.com",
  meesho: "meesho.com",
  swiggy: "swiggy.com",
  zomato: "zomato.com",
  paytm: "paytm.com",
  phonepe: "phonepe.com",
  razorpay: "razorpay.com",
  cred: "cred.club",
  zepto: "zeptonow.com",
  goldman: "goldmansachs.com",
  "goldman sachs": "goldmansachs.com",
  "jp morgan": "jpmorgan.com",
  jpmorgan: "jpmorgan.com",
  "jpmorgan chase": "jpmorgan.com",
  "morgan stanley": "morganstanley.com",
  deloitte: "deloitte.com",
  accenture: "accenture.com",
  infosys: "infosys.com",
  tcs: "tcs.com",
  wipro: "wipro.com",
  cognizant: "cognizant.com",
  capgemini: "capgemini.com",
  "hcl": "hcltech.com",
  "hcltech": "hcltech.com",
  ibm: "ibm.com",
  intel: "intel.com",
  nvidia: "nvidia.com",
  cisco: "cisco.com",
  qualcomm: "qualcomm.com",
  samsung: "samsung.com",
  "de shaw": "deshaw.com",
  "d. e. shaw": "deshaw.com",
  "tower research": "tower-research.com",
  "media.net": "media.net",
  "tata 1mg": "1mg.com",
  "fractal": "fractal.ai",
  "fractal analytics": "fractal.ai",
  "nat habit": "nathabit.in",
  "vaani": "vaani.ai",
  linkedin: "linkedin.com",
  meta: "meta.com",
  apple: "apple.com",
  netflix: "netflix.com",
  visa: "visa.com",
  mastercard: "mastercard.com",
  paypal: "paypal.com",
  "zs associates": "zs.com",
  zs: "zs.com",
  "ey": "ey.com",
  kpmg: "kpmg.com",
  pwc: "pwc.com",
};

function domainFor(company: string): string | null {
  const key = company.toLowerCase().replace(/\s+/g, " ").trim();
  if (KNOWN_DOMAINS[key]) return KNOWN_DOMAINS[key];
  // Drop common suffixes ("Pvt Ltd", "India", "Technologies"...) and retry.
  const short = key
    .replace(/\b(pvt|private|ltd|limited|inc|llc|india|technologies|technology|solutions|services|labs|global)\b\.?/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (KNOWN_DOMAINS[short]) return KNOWN_DOMAINS[short];
  const slug = short.replace(/[^a-z0-9]/g, "");
  return slug.length >= 2 ? `${slug}.com` : null;
}

function initials(company: string): string {
  const words = company.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export default function CompanyLogo({ company, size = 44 }: { company: string; size?: number }) {
  const domain = domainFor(company);
  const [failed, setFailed] = useState(!domain);
  const imgRef = useRef<HTMLImageElement>(null);

  // The image can finish loading before React hydrates (so onLoad/onError
  // never fire): check it once after mount too.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth < 32) setFailed(true);
  }, []);

  return (
    <span className="company-logo" style={{ width: size, height: size }} aria-hidden="true">
      {failed ? (
        <span className="company-logo-initials">{initials(company)}</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imgRef}
          src={`https://www.google.com/s2/favicons?domain=${domain}&sz=128`}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          onLoad={(e) => {
            // Google answers unknown domains with a 16px globe: treat as missing.
            if (e.currentTarget.naturalWidth < 32) setFailed(true);
          }}
        />
      )}
    </span>
  );
}
