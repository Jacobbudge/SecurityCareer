import { createClient } from "npm:@supabase/supabase-js@2";
import { decide, runChat, TOOLS, WEB_FETCH_TOOL } from "./core.ts";
import type { CallModel } from "./core.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Set in Supabase: Edge Functions > Secrets. Never in the browser or the repo.
const MODEL = Deno.env.get("ASSISTANT_MODEL") ?? "claude-sonnet-5-5";

function makeCallModel(apiKey: string): CallModel {
  const post = (system: string, messages: unknown[], tools: unknown[]) =>
    fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 1500, system, messages, tools }),
      signal: AbortSignal.timeout(60_000),
    });
  return async (system, messages, opts) => {
    let res = await post(system, messages, opts?.web ? [...TOOLS, WEB_FETCH_TOOL] : TOOLS);
    if (!res.ok && opts?.web && [400, 404, 422].includes(res.status)) {
      // The page reader was refused (for example not offered for this model): carry on without it and say so.
      console.error("web fetch tool refused with HTTP", res.status);
      res = await post(system, messages, TOOLS);
      if (res.ok) return { ...(await res.json()), web_unavailable: true };
    }
    if (!res.ok) {
      // Do not pass the provider's response body on: it can echo request details.
      console.error("assistant model call failed with HTTP", res.status);
      throw new Error(res.status === 429 ? "The assistant is busy. Try again shortly." : "The assistant is unavailable right now.");
    }
    return await res.json();
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Not signed in" }, 401);

  // Everything runs as the signed-in user, so row-level security applies to every read and write.
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: userData, error: userErr } = await sb.auth.getUser();
  if (userErr || !userData.user) return json({ error: "Not signed in" }, 401);
  const userId = userData.user.id;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }

  try {
    if (body.action === "decide") {
      const r = await decide({ sb, userId }, { id: body.id, decision: body.decision, confirm_delete: body.confirm_delete });
      return json(r.body, r.status);
    }
    if (body.action === "chat") {
      const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
      if (!apiKey) return json({ error: "Assistant is not configured yet (missing ANTHROPIC_API_KEY secret)." }, 503);
      const r = await runChat({ sb, userId, callModel: makeCallModel(apiKey) }, body.message);
      return json(r.body, r.status);
    }
    return json({ error: "action must be chat or decide" }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Request failed";
    console.error("assistant failed:", message);
    return json({ error: message }, 500);
  }
});
