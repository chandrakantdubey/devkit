import { testRegex } from "./regex.js";

self.onmessage = (event) => {
  const data = event.data;
  if (!data || typeof data.pattern !== "string" || typeof data.flags !== "string" || typeof data.text !== "string") {
    self.postMessage({ ok: false, error: "The regex worker received an unexpected message." });
    return;
  }
  try {
    self.postMessage(testRegex(data.pattern, data.flags, data.text));
  } catch (error) {
    self.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : "The pattern could not be tested.",
    });
  }
};
