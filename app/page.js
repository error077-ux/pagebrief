"use client";

import { useEffect, useState } from "react";
import { isGroqKey } from "@/lib/groqKey";

const STORAGE_KEY = "pagebrief.apiKey";

const ERROR_LABELS = {
  input: "CHECK YOUR URL",
  key: "API KEY PROBLEM",
  groq: "GROQ SERVICE ISSUE",
  website: "WEBSITE ISSUE",
  app: "APP ERROR",
};

const EXAMPLES = [
  { label: "Wikipedia", sub: "Web scraping", url: "https://en.wikipedia.org/wiki/Web_scraping" },
  { label: "MDN", sub: "What is JavaScript?", url: "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting/What_is_JavaScript" },
  { label: "Paul Graham", sub: "How to do great work", url: "https://paulgraham.com/greatwork.html" },
];

function Summary({ text }) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const blocks = [];
  for (const line of lines) {
    const bullet = line.match(/^[-*•]\s+(.*)/);
    if (bullet) {
      const last = blocks[blocks.length - 1];
      if (last?.type === "ul") last.items.push(bullet[1]);
      else blocks.push({ type: "ul", items: [bullet[1]] });
    } else {
      blocks.push({ type: "p", text: line });
    }
  }
  return (
    <div className="summary">
      {blocks.map((b, i) =>
        b.type === "p" ? (
          <p key={i}>{b.text}</p>
        ) : (
          <ul key={i}>
            {b.items.map((it, j) => (
              <li key={j}>{it}</li>
            ))}
          </ul>
        )
      )}
    </div>
  );
}

export default function Home() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [errorSource, setErrorSource] = useState("app");
  const [result, setResult] = useState(null);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [remember, setRemember] = useState(false);

  // Restore a key the visitor chose to remember on this device.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setApiKey(saved);
        setRemember(true);
      }
    } catch {}
  }, []);

  // Keep storage in sync with the "remember" choice.
  useEffect(() => {
    try {
      if (remember && apiKey.trim()) localStorage.setItem(STORAGE_KEY, apiKey.trim());
      else localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }, [remember, apiKey]);

  const validKey = isGroqKey(apiKey);
  const keyEntered = apiKey.trim().length > 0;

  function clearKey() {
    setApiKey("");
    setRemember(false);
  }

  async function summarize(target) {
    const value = (target ?? url).trim();
    if (!value || loading) return;
    setLoading(true);
    setError("");
    setErrorSource("app");
    setResult(null);
    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(apiKey.trim() && { "x-api-key": apiKey.trim() }),
        },
        body: JSON.stringify({ url: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const e = new Error(data.error || "Something went wrong. Please try again.");
        e.source = data.source || "app";
        throw e;
      }
      setResult(data);
    } catch (err) {
      setErrorSource(err.source || "app");
      setError(err.message || "Couldn't reach this app's server. Check your internet connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e) {
    e.preventDefault();
    summarize();
  }

  function tryExample(exampleUrl) {
    setUrl(exampleUrl);
    summarize(exampleUrl);
  }

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden="true">P</span>
          <span className="brand-name">PAGEBRIEF</span>
        </div>
      </header>

      <main className="container">
        <section className="hero">
          <span className="chip"><i className="dot" /> BRING YOUR OWN FREE GROQ KEY</span>
          <h1>
            SUMMARIZE ANY PAGE.<br />
            <mark>INSTANTLY.</mark>
          </h1>
          <p className="lede">Paste a link and get the gist in seconds. No signup, no clutter.</p>
        </section>

        <form className="drop" onSubmit={onSubmit}>
          <span className="tag">PASTE A LINK</span>
          <label htmlFor="url" className="drop-title">WHAT SHOULD WE READ?</label>
          <div className="row">
            <input
              id="url"
              type="url"
              inputMode="url"
              placeholder="https://example.com/article"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={loading}
              autoComplete="off"
              required
            />
            <button type="submit" className="btn btn-dark" disabled={loading || !url.trim()}>
              {loading ? (<><span className="spinner" /> SUMMARIZING...</>) : "SUMMARIZE →"}
            </button>
          </div>

          <div className="keybox">
            <label htmlFor="apikey" className="keylabel">YOUR FREE GROQ API KEY</label>
            <div className="keyrow">
              <input
                id="apikey"
                type={showKey ? "text" : "password"}
                placeholder="gsk_..."
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                disabled={loading}
                autoComplete="off"
                spellCheck={false}
              />
              <button type="button" className="btn btn-light" onClick={() => setShowKey((v) => !v)}>
                {showKey ? "HIDE" : "SHOW"}
              </button>
              {keyEntered && (
                <button type="button" className="btn btn-light" onClick={clearKey}>CLEAR</button>
              )}
            </div>
            <div className="keymeta">
              {keyEntered && validKey && <span className="badge ok">GROQ KEY DETECTED</span>}
              {keyEntered && !validKey && (
                <span className="badge bad">NOT A GROQ KEY · IT SHOULD START WITH gsk_</span>
              )}
              <label className="remember">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                Remember on this device
              </label>
            </div>
            <p className="keyhelp">
              Get a free key at{" "}
              <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer">console.groq.com/keys</a>.
              It is sent only to Groq through this app and never stored on the server.
            </p>
          </div>
        </form>

        <div aria-live="polite">
          {error && (
            <div className="card error" role="alert">
              <span className="label">{ERROR_LABELS[errorSource] || "ERROR"}</span>
              <p>{error}</p>
            </div>
          )}

          {loading && (
            <div className="card skeleton" aria-busy="true">
              <span className="label">LOADING...</span>
              <div className="bar w60" />
              <div className="bar" />
              <div className="bar" />
              <div className="bar w80" />
              <p className="hint">Reading the page and writing your summary...</p>
            </div>
          )}

          {result && !loading && (
            <>
              <div className="stats">
                <div><span className="label">WORDS READ</span><strong>{result.wordsRead.toLocaleString()}</strong></div>
                <div><span className="label">SUMMARY WORDS</span><strong>{result.summaryWords}</strong></div>
                <div><span className="label">TIME</span><strong>{(result.ms / 1000).toFixed(1)}s</strong></div>
              </div>
              {result.limited && (
                <div className="card notice" role="note">
                  <span className="label">LIMITED INFO</span>
                  <p>
                    This page loads its content with JavaScript (or needs a login), so this summary is
                    based only on its title and description.
                  </p>
                </div>
              )}
              <article className="card result">
                <span className="label">{result.hostname.toUpperCase()} · VIA GROQ</span>
                <h2>{result.title || result.hostname}</h2>
                <Summary text={result.summary} />
              </article>
            </>
          )}
        </div>

        <section className="examples">
          <h3>TRY AN EXAMPLE</h3>
          <div className="grid">
            {EXAMPLES.map((ex) => (
              <button key={ex.url} type="button" className="card example" onClick={() => tryExample(ex.url)} disabled={loading}>
                <strong>{ex.label}</strong>
                <span>{ex.sub}</span>
              </button>
            ))}
          </div>
        </section>
      </main>

      <footer className="footer">
        <span>PAGEBRIEF · NEXT.JS + GROQ</span>
        <span>Works best on text-based pages (no JavaScript-rendered sites).</span>
      </footer>
    </>
  );
}
