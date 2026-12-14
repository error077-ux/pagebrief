import { AppError } from "./errors";
import { isGroqKey } from "./groqKey";
import { summarizeWithGroq } from "./providers/groq";

/**
 * Picks the API key for this request: the one the visitor supplied (header),
 * otherwise a server-side key from .env.local (for local development).
 */
export function resolveApiKey(headerKey) {
  const key = (headerKey || "").trim() || process.env.GROQ_API_KEY?.trim() || "";

  if (!key) {
    throw new AppError("Add your free Groq API key above to continue.", 401, "key");
  }
  if (!isGroqKey(key)) {
    throw new AppError(
      "That doesn't look like a Groq API key. Groq keys start with gsk_ — get a free one at console.groq.com/keys.",
      400,
      "key"
    );
  }
  return key;
}

export async function summarizeText({ title, text, limited = false, apiKey }) {
  const { summary } = await summarizeWithGroq(apiKey, { title, text, limited });
  return { summary };
}
