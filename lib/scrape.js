import * as cheerio from "cheerio";
import { AppError } from "./errors";
import { assertPublicUrl } from "./safeUrl";

const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 5;
const MAX_BYTES = 2 * 1024 * 1024; // 2 MB of HTML is plenty
const MIN_TEXT_CHARS = 200;
const MIN_FALLBACK_CHARS = 40; // title + description needed for the limited-info fallback
export const MAX_TEXT_CHARS = 12_000; // keep the AI prompt small and fast

const NOISE_SELECTORS =
  "script, style, noscript, svg, iframe, form, nav, footer, header, aside, " +
  "[role='navigation'], [role='banner'], [role='contentinfo'], [aria-hidden='true'], " +
  ".ambox, .navbox, .mw-editsection, .reference, .noprint, .toc, .cookie, [class*='cookie-banner']";

async function readCapped(res) {
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_BYTES) {
      await reader.cancel();
      break; // use what we have; the main content is usually near the top
    }
    chunks.push(value);
  }
  return new TextDecoder("utf-8").decode(Buffer.concat(chunks));
}

async function fetchHtml(startUrl) {
  let url = await assertPublicUrl(startUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res;
    try {
      res = await fetch(url, {
        redirect: "manual", // re-validate every hop so redirects can't reach private hosts
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; PageBriefBot/1.0)",
          accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
        },
      });
    } catch (err) {
      if (err?.name === "TimeoutError" || err?.name === "AbortError") {
        throw new AppError("That website took too long to respond (10 second limit). The problem is with the site, not this app.", 504, "website");
      }
      throw new AppError("Couldn't connect to that website. It may be down, or it may block automated requests.", 502, "website");
    }

    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = await assertPublicUrl(new URL(res.headers.get("location"), url).href);
      continue;
    }
    if (!res.ok) {
      const s = res.status;
      const msg =
        s === 404 || s === 410
          ? `That page wasn't found (HTTP ${s}). Check the URL.`
          : s === 401 || s === 403 || s === 429
            ? `The website refused our request (HTTP ${s}). Some sites block automated access or require a login.`
            : s >= 500
              ? `The website's server is having problems (HTTP ${s}). Try again later.`
              : `The website responded with an error (HTTP ${s}).`;
      throw new AppError(msg, 502, "website");
    }

    const type = res.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml|text\/plain/i.test(type)) {
      throw new AppError("That link doesn't point to a readable web page (it isn't HTML).", 415, "website");
    }
    return { html: await readCapped(res), finalUrl: url };
  }
  throw new AppError("That website redirected too many times.", 502, "website");
}

function collectText($root, $) {
  const parts = [];
  let last = "";
  $root.find("h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,td,dd,dt,figcaption").each((_, el) => {
    const t = $(el).text().replace(/\s+/g, " ").trim();
    if (t.length > 1 && t !== last) {
      parts.push(t);
      last = t;
    }
  });
  return parts.join("\n");
}

export function extractMainText(html) {
  const $ = cheerio.load(html);

  const title =
    $('meta[property="og:title"]').attr("content")?.trim() ||
    $("title").first().text().replace(/\s+/g, " ").trim() ||
    $("h1").first().text().replace(/\s+/g, " ").trim() ||
    "";

  const description = (
    $('meta[name="description"]').attr("content") ||
    $('meta[property="og:description"]').attr("content") ||
    ""
  )
    .replace(/\s+/g, " ")
    .trim();

  $(NOISE_SELECTORS).remove();

  // Prefer the semantic main-content container; fall back to the whole body.
  let text = "";
  for (const sel of ["article", "main", "[role='main']"]) {
    const el = $(sel).first();
    if (el.length) {
      text = collectText(el, $);
      if (text.length >= MIN_TEXT_CHARS) break;
    }
  }
  if (text.length < MIN_TEXT_CHARS) text = collectText($("body"), $);
  if (text.length < MIN_TEXT_CHARS) text = $("body").text().replace(/\s+/g, " ").trim();

  return { title, description, text };
}

export async function scrapePage(inputUrl) {
  const { html, finalUrl } = await fetchHtml(inputUrl);
  const { title, description, text } = extractMainText(html);
  const hostname = finalUrl.hostname.replace(/^www\./, "");

  if (text.length >= MIN_TEXT_CHARS) {
    return {
      title,
      hostname,
      text: text.slice(0, MAX_TEXT_CHARS),
      wordsRead: text.split(/\s+/).length,
      limited: false,
    };
  }

  // Fallback: pages that build their content with JavaScript (or sit behind a login)
  // still usually expose a title and description in the HTML head.
  const fallback = [title, description].filter(Boolean).join(". ");
  if (description && fallback.length >= MIN_FALLBACK_CHARS) {
    return {
      title,
      hostname,
      text: fallback,
      wordsRead: fallback.split(/\s+/).length,
      limited: true,
    };
  }

  throw new AppError(
    "Couldn't find enough readable text on that page. It may be empty, blocked, or built with JavaScript.",
    422,
    "website"
  );
}
