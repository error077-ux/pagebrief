# PageBrief

Paste a URL, get a short AI summary of the page.
Built with **Next.js** (frontend + backend), **cheerio** (scraping) and the free **Groq** API (summaries).

**Live demo:** <https://pagebrief-black.vercel.app>

> **Bring your own key.** The live site has no built-in AI key. Paste your own free Groq key
> (starts with `gsk_`) into the key field. Get one in a minute at <https://console.groq.com/keys>.

## Run locally

**You need:** [Node.js](https://nodejs.org) 18.18+, [pnpm](https://pnpm.io/installation) (`npm install -g pnpm`) and a free Groq key.

**1. Install**

```bash
pnpm install
```

**2. Add your key** (optional, you can also paste it in the app)

Create a file named **`.env.local`** in the project root (next to `package.json`):

```bash
cp .env.example .env.local        # Windows PowerShell: Copy-Item .env.example .env.local
```

Then open `.env.local` and set your key:

```
GROQ_API_KEY=gsk_your_key_here
```

**3. Start**

```bash
pnpm dev
```

Open <http://localhost:3000> (port busy? run `pnpm dev -p 3100`).

Frontend and backend run together in this one command: the page is the frontend,
and `app/api/summarize/route.js` is the backend endpoint.
If you skip step 2, paste the key into the key field instead. A key typed in the app wins over `.env.local`.
`.env.local` is git-ignored, so your key is never committed.

## Deploy to Vercel

1. Push the repo to GitHub, then import it at <https://vercel.com/new>.
2. Click **Deploy**. Do not add any API key, so each visitor uses their own.

## How it works

1. The page sends the URL and your key to `POST /api/summarize`.
2. The backend checks the URL, downloads the page and extracts the main text.
3. The text goes to Groq, and the summary comes back and is shown.

The key is sent over HTTPS, used for that one request and never stored or logged on the server.
It is saved in your browser only if you tick "Remember on this device".

## Good to know

- Works on pages that serve text as plain HTML. Pages built with JavaScript or behind a login
  usually have no readable text, so the app falls back to the page's title and description and says so.
- Blocks `localhost` and private network addresses, so it can't be used to reach internal services.
- Errors say where the problem is: your URL, your API key, Groq, or the website.

## Project layout

```
app/page.js                 page (key field, URL input, result)
app/api/summarize/route.js  backend endpoint
lib/scrape.js               download + text extraction
lib/safeUrl.js              URL checks
lib/providers/groq.js       Groq call and error messages
```
