import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { scrapePage } from "@/lib/scrape";
import { resolveApiKey, summarizeText } from "@/lib/summarize";

export const runtime = "nodejs";
export const maxDuration = 30; // seconds (scrape + AI call)

const MAX_URL_LENGTH = 2048;

export async function POST(request) {
  const started = Date.now();
  try {
    let body;
    try {
      body = await request.json();
    } catch {
      throw new AppError("Invalid request body.", 400);
    }

    const url = typeof body?.url === "string" ? body.url.trim() : "";
    if (!url) throw new AppError("Please enter a URL.", 400, "input");
    if (url.length > MAX_URL_LENGTH) throw new AppError("That URL is too long.", 400, "input");

    // Validate the key before doing any scraping work.
    const apiKey = resolveApiKey(request.headers.get("x-api-key"));

    const page = await scrapePage(url);
    const { summary } = await summarizeText({ ...page, apiKey });

    return NextResponse.json({
      title: page.title,
      hostname: page.hostname,
      limited: page.limited,
      summary,
      wordsRead: page.wordsRead,
      summaryWords: summary.split(/\s+/).length,
      ms: Date.now() - started,
    });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message, source: err.source }, { status: err.status });
    }
    console.error("Unexpected error in /api/summarize:", err);
    return NextResponse.json(
      { error: "Something went wrong inside this app. Please try again.", source: "app" },
      { status: 500 }
    );
  }
}
