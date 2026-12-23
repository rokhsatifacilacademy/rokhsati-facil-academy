// @ts-nocheck — Deno Edge Function runtime
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeLanguage(lang: string | null | undefined): string | null {
  if (!lang) return null;
  const lower = lang.trim().toLowerCase();
  if (lower.startsWith("fr") || lower === "french") return "fr";
  if (lower.startsWith("ar") || lower === "arabic") return "ar";
  if (lower.startsWith("en") || lower === "english") return "en";
  if (lower.startsWith("es") || lower === "spanish") return "es";
  return lower.slice(0, 2);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const webhookSecret = Deno.env.get("TRANSCRIBE_WEBHOOK_SECRET") ?? "";

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Server configuration missing" }, 500);
  }

  let body: { messageId?: string } = {};
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  const messageId = body.messageId?.trim();
  if (!messageId) {
    return jsonResponse({ error: "messageId is required" }, 400);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  // Authorize via webhook secret OR caller's Supabase JWT
  const providedWebhookSecret = req.headers.get("x-webhook-secret");
  const isWebhook = Boolean(webhookSecret && providedWebhookSecret === webhookSecret);

  if (!isWebhook) {
    const authHeader = req.headers.get("authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    // Verify RLS read access for this user
    const { data: accessible, error: accessError } = await userClient
      .from("voice_messages")
      .select("id")
      .eq("id", messageId)
      .maybeSingle();

    if (accessError || !accessible) {
      return jsonResponse({ error: "Forbidden or not found" }, 403);
    }
  }

  const { data: row, error: fetchError } = await adminClient
    .from("voice_messages")
    .select("*")
    .eq("id", messageId)
    .maybeSingle();

  if (fetchError || !row) {
    return jsonResponse({ error: "Voice message not found" }, 404);
  }

  // Return cached transcript immediately if already completed
  if (row.transcript_status === "completed" && row.transcript_text) {
    return jsonResponse({
      status: "completed",
      transcript_text: row.transcript_text,
      transcript_language: row.transcript_language,
      duration_seconds: row.duration_seconds,
      transcript_segments: row.transcript_segments,
      cached: true,
    });
  }

  // Mark as processing
  await adminClient
    .from("voice_messages")
    .update({ transcript_status: "processing", transcript_error: null })
    .eq("id", messageId);

  try {
    // Free, no-AI-model mode: return stored transcript if present, otherwise mark completed
    // without calling any external paid STT API.
    const transcriptText = String(row.transcript_text ?? "").trim();
    const transcriptLanguage = normalizeLanguage(row.transcript_language) ?? "fr";
    const durationSeconds: number | null = row.duration_seconds ?? null;
    const transcriptSegments: Array<{ start: number; end: number; text: string }> | null =
      Array.isArray(row.transcript_segments) ? row.transcript_segments : null;

    const { error: updateError } = await adminClient
      .from("voice_messages")
      .update({
        transcript_text: transcriptText,
        transcript_language: transcriptLanguage,
        duration_seconds: durationSeconds,
        transcript_segments: transcriptSegments,
        transcript_status: "completed",
        transcript_error: null,
      })
      .eq("id", messageId);

    if (updateError) {
      throw new Error(`Database update failed: ${updateError.message}`);
    }

    return jsonResponse({
      status: "completed",
      transcript_text: transcriptText,
      transcript_language: transcriptLanguage,
      duration_seconds: durationSeconds,
      transcript_segments: transcriptSegments,
    });
  } catch (err) {
    const safeMessage = err instanceof Error ? err.message.slice(0, 300) : "Transcription failed";
    await adminClient
      .from("voice_messages")
      .update({
        transcript_status: "failed",
        transcript_error: safeMessage,
      })
      .eq("id", messageId);

    return jsonResponse({ status: "failed", error: safeMessage }, 500);
  }
});
