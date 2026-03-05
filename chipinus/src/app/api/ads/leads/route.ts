import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { sendEmail } from "@/app/lib/sendgrid";

export async function POST(request: Request) {
  const body = await request.json();
  const {
    companyName,
    contactName,
    email,
    websiteUrl,
    monthlyBudget,
    notes,
  } = body ?? {};

  if (!companyName || !contactName || !email) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase is not configured" }, { status: 500 });
  }

  const budgetCents = monthlyBudget ? Math.round(Number(monthlyBudget) * 100) : null;

  const { data, error } = await supabaseAdmin
    .from("ad_leads")
    .insert({
      company_name: companyName,
      contact_name: contactName,
      email,
      website_url: websiteUrl ?? null,
      monthly_budget_cents: budgetCents,
      notes: notes ?? null,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const adsInbox = process.env.ADS_INBOX_EMAIL;
  const fromEmail = process.env.SENDGRID_FROM_EMAIL;

  if (adsInbox && fromEmail && process.env.SENDGRID_API_KEY) {
    const html = `
      <h2>New ChipIn Sponsor Lead</h2>
      <p><strong>Company:</strong> ${companyName}</p>
      <p><strong>Contact:</strong> ${contactName}</p>
      <p><strong>Email:</strong> ${email}</p>
      <p><strong>Website:</strong> ${websiteUrl || "-"}</p>
      <p><strong>Monthly Budget:</strong> ${monthlyBudget || "-"}</p>
      <p><strong>Notes:</strong> ${notes || "-"}</p>
      <p><strong>Lead ID:</strong> ${data.id}</p>
    `;

    try {
      await sendEmail({
        to: adsInbox,
        from: fromEmail,
        subject: `New ChipIn Sponsor Lead: ${companyName}`,
        text: `New sponsor lead from ${companyName}. Contact: ${contactName} (${email}).`,
        html,
      });
    } catch (emailError) {
      console.error("Failed to send sponsor lead notification", emailError);
    }
  }

  return NextResponse.json({ lead: data });
}
