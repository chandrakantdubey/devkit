export const MAX_INPUT = 500_000;

export function checkLength(text, limit = MAX_INPUT) {
  if (typeof text !== "string") return { ok: false, error: "Input must be text." };
  if (text.length > limit) {
    return {
      ok: false,
      error: `Input is ${text.length.toLocaleString("en-US")} characters. The limit is ${limit.toLocaleString("en-US")}.`,
    };
  }
  return { ok: true };
}
