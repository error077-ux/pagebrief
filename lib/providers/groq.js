import { AppError } from "../errors";
import { systemPrompt, userPrompt } from "../prompts";

const BASE = "https://api.groq.com/openai/v1";
const TIMEOUT_MS = 30_000;
// Groq retires models from time to time, so keep fallbacks and verify against its model list.
const PREFERRED_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"];

let cachedModel = null;

function authHeaders(apiKey) {
  return { "content-type": "application/json", authorization: `Bearer ${apiKey}` };
}

async function pickAvailableModel(apiKey) {
  const res = await fetch(`${BASE}/models`, {
    headers: authHeaders(apiKey),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const ids = ((await res.json()).data || []).map((m) => m.id);
  return PREFERRED_MODELS.find((m) => ids.includes(m)) || null;
}

function callGroq(apiKey, model, args) {
  return fetch(`${BASE}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: authHeaders(apiKey),
    body: JSON.stringify({
      model,
      temperature: 0.3,
      // Reasoning models spend tokens "thinking", so leave headroom and keep it short.
      max_completion_tokens: 1000,
      ...(model.startsWith("openai/gpt-oss") && { reasoning_effort: "low" }),
      messages: [
        { role: "system", content: systemPrompt(args.limited) },
        { role: "user", content: userPrompt(args) },
      ],
    }),
  });
}

function groqDetail(body) {
  try {
    const msg = JSON.parse(body)?.error?.message;
    if (typeof msg === "string" && msg) return msg.slice(0, 200);
  } catch {}
  return "no further details";
}

export async function summarizeWithGroq(apiKey, args) {
  let model = process.env.GROQ_MODEL || cachedModel || PREFERRED_MODELS[0];
  let res;
  try {
    res = await callGroq(apiKey, model, args);
    if (res.status === 404 && !process.env.GROQ_MODEL) {
      const alt = await pickAvailableModel(apiKey);
      if (alt && alt !== model) {
        model = alt;
        res = await callGroq(apiKey, model, args);
      }
    }
  } catch (err) {
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      throw new AppError(
        "Groq took too long to respond. This is a problem on Groq's side, not with your key or this app. Please try again.",
        504,
        "groq"
      );
    }
    throw new AppError(
      "Couldn't connect to Groq. Check your internet connection, or Groq may be down. Please try again.",
      502,
      "groq"
    );
  }

  if (!res.ok) {
    const body = (await res.text()).slice(0, 500);
    console.error(`Groq error ${res.status} (model ${model}):`, body);
    const s = res.status;

    if (s === 401 || s === 403) {
      throw new AppError(
        "Groq rejected your API key. It may be invalid, expired or revoked. Check it, or create a new free key at console.groq.com/keys.",
        401,
        "key"
      );
    }
    if (s === 429) {
      throw new AppError(
        "You've hit Groq's free-tier rate limit for this key. Wait a minute and try again, or use a different key.",
        429,
        "groq"
      );
    }
    if (s >= 500) {
      throw new AppError(
        `Groq is having problems right now (HTTP ${s}). This is an issue on Groq's side, not with your key or this app. Please try again shortly.`,
        502,
        "groq"
      );
    }
    throw new AppError(`Groq returned an error (HTTP ${s}): ${groqDetail(body)}.`, 502, "groq");
  }

  cachedModel = model;
  const data = await res.json();
  const summary = data?.choices?.[0]?.message?.content?.trim();
  if (!summary) {
    throw new AppError(
      "Groq returned an empty summary. This is a problem on Groq's side. Please try again.",
      502,
      "groq"
    );
  }
  return { summary, model };
}
