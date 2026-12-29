import { NextResponse, type NextRequest } from "next/server";
import { refreshPublicData } from "@/lib/data/cached";
import { getAdminUser } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/admin";

type RouteContext = { params: Promise<{ id: string }> };

// Plain HTML form target for the publish/unpublish toggle on
// /admin/testimonials — matches app/api/admin/companies/[id]/route.ts.
export async function POST(request: NextRequest, context: RouteContext) {
  const adminUser = await getAdminUser();
  if (!adminUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const formData = await request.formData();
  const admin = createAdminClient();

  // The "Edit" form on /admin/testimonials sends mode=edit with every field;
  // the Publish/Unpublish button only sends is_published.
  let update: Record<string, unknown>;
  if (formData.get("mode") === "edit") {
    const str = (k: string) => String(formData.get(k) ?? "").trim();
    const studentName = str("student_name");
    const companyName = str("company_name");
    if (!studentName || !companyName) {
      return NextResponse.redirect(
        new URL(
          `/admin/testimonials?edit=${id}&error=${encodeURIComponent("Student name and company are required.")}`,
          request.url,
        ),
        303,
      );
    }
    const ratingNum = Number(str("rating"));
    update = {
      student_name: studentName,
      company_name: companyName,
      role: str("role") || null,
      outcome: str("outcome") === "selected" ? "selected" : "interview",
      quote: str("quote") || null,
      college: str("college") || null,
      graduation_batch: str("graduation_batch") || null,
      rating: Number.isInteger(ratingNum) && ratingNum >= 1 && ratingNum <= 5 ? ratingNum : null,
    };
  } else {
    update = { is_published: formData.get("is_published") === "true" };
  }

  const { error } = await admin.from("testimonials").update(update).eq("id", id);

  if (error) {
    return NextResponse.redirect(
      new URL(`/admin/testimonials?error=${encodeURIComponent(error.message)}`, request.url),
      303,
    );
  }

  refreshPublicData();
  return NextResponse.redirect(new URL("/admin/testimonials?updated=1", request.url), 303);
}

// DELETE, for DeleteTestimonialButton.tsx — HTML forms can't send DELETE
// directly, and a delete needs a confirmation prompt anyway (same reasoning
// as components/admin/DeleteOpportunityButton.tsx).
export async function DELETE(request: NextRequest, context: RouteContext) {
  const adminUser = await getAdminUser();
  if (!adminUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const admin = createAdminClient();
  const { error } = await admin.from("testimonials").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  refreshPublicData();
  return NextResponse.json({ ok: true });
}
