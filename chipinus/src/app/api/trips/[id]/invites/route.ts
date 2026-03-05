import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { sendEmail } from "@/app/lib/sendgrid";
import { requireTripRole } from "@/app/lib/trip-access";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tripId } = await params;
  const auth = await requireTripRole(request, tripId, "captain");
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const { emails = [] } = body ?? {};

  if (!Array.isArray(emails) || emails.length === 0) {
    return NextResponse.json({ error: "Provide emails" }, { status: 400 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase admin client not configured" },
      { status: 500 }
    );
  }

  const rows = emails.map((email: string) => ({
    trip_id: tripId,
    email,
    token: randomUUID(),
    status: "pending",
  }));

  const { data, error } = await supabaseAdmin
    .from("trip_invites")
    .insert(rows)
    .select();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const inviteLinks = data?.map((invite) => ({
    email: invite.email,
    token: invite.token,
    link: `${baseUrl}/trips/${tripId}?invite=${invite.token}`,
  }));

  const fromEmail = process.env.SENDGRID_FROM_EMAIL ?? "";
  if (!fromEmail) {
    return NextResponse.json({
      invites: inviteLinks,
      emailsQueued: false,
      warning: "SENDGRID_FROM_EMAIL not configured",
    });
  }

  try {
    for (const invite of inviteLinks ?? []) {
      const timelineLink = `${baseUrl}/trips/${tripId}/timeline?invite=${invite.token}`;
      await sendEmail({
        to: invite.email,
        from: fromEmail,
        subject: "You are invited to a ChipIn.us golf trip",
        text: `You are invited to join a ChipIn trip. Accept the invite: ${invite.link} Timeline: ${timelineLink}`,
        html: `<p>You are invited to join a ChipIn trip.</p><p><a href="${invite.link}">Accept the invite</a></p><p><a href="${timelineLink}">View timeline</a></p>`,
      });
    }
  } catch (error) {
    return NextResponse.json({
      invites: inviteLinks,
      emailsQueued: false,
      warning: error instanceof Error ? error.message : "SendGrid failed",
    });
  }

  return NextResponse.json({ invites: inviteLinks, emailsQueued: true });
}
