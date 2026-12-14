// Pure helper (no Node imports) so both the browser and the server can use it.
export const isGroqKey = (key) => /^gsk_[A-Za-z0-9_-]{20,200}$/.test((key || "").trim());
