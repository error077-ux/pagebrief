// An error whose message is safe to show to the end user.
// `source` says whose problem it is so the UI can label it clearly:
//   "input" (the URL typed), "key" (the user's API key), "groq" (the AI service),
//   "website" (the page being summarized), or "app" (this app).
export class AppError extends Error {
  constructor(message, status = 400, source = "app") {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.source = source;
  }
}
