import { Webhook } from "svix";
import { headers } from "next/headers";
import { WebhookEvent } from "@clerk/nextjs/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { provisionMemberAccount } from "@/backend/auth/provisioning";

const traceId = () => Math.random().toString(36).substring(7)

// Simple in-memory idempotency cache (in production, use Redis)
const processedWebhooks = new Set<string>()
const MAX_CACHE_SIZE = 1000

export async function POST(req: Request) {
  const requestTrace = traceId()
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;

  if (!WEBHOOK_SECRET) {
    return new Response(
      JSON.stringify({ error: "Webhook secret not configured", trace: requestTrace }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  const headerPayload = await headers();
  const svix_id = headerPayload.get("svix-id");
  const svix_timestamp = headerPayload.get("svix-timestamp");
  const svix_signature = headerPayload.get("svix-signature");

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return new Response(
      JSON.stringify({ error: "Missing svix headers", trace: requestTrace }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // Check idempotency
  if (processedWebhooks.has(svix_id)) {
    return new Response(
      JSON.stringify({ message: "Webhook already processed", trace: requestTrace }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }

  const payload = await req.json();
  const body = JSON.stringify(payload);
  const wh = new Webhook(WEBHOOK_SECRET);

  let evt: WebhookEvent;

  try {
    evt = wh.verify(body, {
      "svix-id": svix_id,
      "svix-timestamp": svix_timestamp,
      "svix-signature": svix_signature,
    }) as WebhookEvent;
  } catch (error) {
    return new Response(
      JSON.stringify({ error: "Invalid webhook signature", trace: requestTrace }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    if (evt.type === "user.created" || evt.type === "user.updated") {
      await provisionMemberAccount({ userId: evt.data.id });
    }

    if (evt.type === "user.deleted" && evt.data.id) {
      const supabase = createSupabaseAdmin();
      const { error } = await supabase.from("profiles").delete().eq("id", evt.data.id);

      if (error) {
        return new Response(
          JSON.stringify({ error: "Failed to delete profile", trace: requestTrace }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        );
      }
    }

    // Mark as processed for idempotency
    processedWebhooks.add(svix_id);
    if (processedWebhooks.size > MAX_CACHE_SIZE) {
      const first = processedWebhooks.values().next().value;
      if (first) processedWebhooks.delete(first);
    }

    return new Response(
      JSON.stringify({ message: "Webhook processed successfully", trace: requestTrace }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: "Failed to process webhook", trace: requestTrace }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
