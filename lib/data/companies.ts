import { createClient, createPublicClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Company } from "@/types/supabase";

export type CompanyWithOpportunityCount = Company & {
  publishedOpportunityCount: number;
};

/**
 * Companies that currently have published, non-expired opportunities, with
 * that count. Every caller (homepage, /companies) only ever showed companies
 * with a count above zero, so only those are fetched now — and only the
 * columns the pages use — instead of every company row with select("*"),
 * which was a big share of the site's Supabase egress.
 */
export async function getCompaniesWithPublishedCounts(): Promise<CompanyWithOpportunityCount[]> {
  const supabase = await createPublicClient();

  const { data: opportunities, error: opportunitiesError } = await supabase
    .from("opportunities")
    .select("company_id")
    .eq("status", "published")
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .not("company_id", "is", null);

  if (opportunitiesError) {
    console.error("getCompaniesWithPublishedCounts failed:", opportunitiesError.message);
  }

  const counts = new Map<string, number>();
  for (const row of (opportunities ?? []) as { company_id: string | null }[]) {
    if (!row.company_id) continue;
    counts.set(row.company_id, (counts.get(row.company_id) ?? 0) + 1);
  }

  const ids = [...counts.keys()];
  if (ids.length === 0) return [];

  const companies: Company[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase
      .from("companies")
      .select("id, name, slug, logo_url, website")
      .in("id", ids.slice(i, i + 200))
      .order("name", { ascending: true });
    if (error) {
      console.error("getCompaniesWithPublishedCounts failed:", error.message);
      return [];
    }
    companies.push(...((data ?? []) as Company[]));
  }
  companies.sort((a, b) => a.name.localeCompare(b.name));

  return companies.map((company) => ({
    ...company,
    publishedOpportunityCount: counts.get(company.id) ?? 0,
  }));
}

export type CompanyOption = { id: string; name: string };

/**
 * All companies (id + name only), for the admin "select existing company"
 * dropdown. Uses the service-role client for consistency with the rest of
 * the admin data layer, though the public `companies` RLS policy would
 * allow this read either way.
 */
export async function getAllCompanyOptions(): Promise<CompanyOption[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("companies")
    .select("id, name")
    .order("name", { ascending: true });

  if (error) {
    console.error("getAllCompanyOptions failed:", error.message);
    return [];
  }

  return (data ?? []) as CompanyOption[];
}

export type CompanyForAdmin = Pick<Company, "id" | "name" | "slug" | "logo_url">;

/** All companies with their logo URL — for the /admin/companies logo-editing page. */
export async function getAllCompaniesForAdmin(): Promise<CompanyForAdmin[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("companies")
    .select("id, name, slug, logo_url")
    .order("name", { ascending: true });

  if (error) {
    console.error("getAllCompaniesForAdmin failed:", error.message);
    return [];
  }

  return (data ?? []) as CompanyForAdmin[];
}

function slugify(name: string) {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "company";
}

/**
 * Finds a company by case-insensitive exact name match, or creates one.
 * Used when the admin opportunity form's "create new company" text input is
 * filled in (see resolveCompanyId in lib/data/admin-opportunities.ts) — so
 * typing "Vedantu" twice across two opportunities never creates duplicate
 * company rows.
 *
 * `logoUrl` is only used when a NEW company is created (e.g. from the "New
 * Company Logo URL" field on the opportunity form) — an existing company's
 * logo is left untouched here; edit it from /admin/companies instead.
 *
 * Uses the service-role client: RLS only grants public SELECT, and
 * creating a company here happens as an admin action.
 */
export async function findOrCreateCompanyId(rawName: string, logoUrl?: string): Promise<string> {
  const name = rawName.trim();
  if (!name) throw new Error("Company name is required.");

  const admin = createAdminClient();

  const { data: existing, error: findError } = await admin
    .from("companies")
    .select("id")
    .ilike("name", name)
    .limit(1)
    .maybeSingle();

  if (findError) throw new Error(`Company lookup failed: ${findError.message}`);
  if (existing) return existing.id;

  const baseSlug = slugify(name);
  let slug = baseSlug;
  let attempt = 1;
  const trimmedLogoUrl = logoUrl?.trim() || null;

  // Slugs are unique; retry with a numeric suffix on collision (e.g. two
  // differently-named companies that slugify to the same string).
  while (attempt < 20) {
    const { data: created, error: insertError } = await admin
      .from("companies")
      .insert({ name, slug, logo_url: trimmedLogoUrl })
      .select("id")
      .single();

    if (!insertError) return created.id;

    if (insertError.code === "23505") {
      attempt += 1;
      slug = `${baseSlug}-${attempt}`;
      continue;
    }

    throw new Error(`Company creation failed: ${insertError.message}`);
  }

  throw new Error("Company creation failed: could not generate a unique slug.");
}
