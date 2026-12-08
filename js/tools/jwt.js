import { checkLength } from "../limits.js";
import { duplicateJsonKey } from "./json.js";
import {
  h,
  button,
  toolbar,
  toolHeader,
  fieldTextarea,
  createStatus,
  copyButton,
  debounce,
  disposeAll,
  markInvalid,
  onSubmitKey,
} from "../ui.js";

export const id = "jwt";
export const label = "JWT";
export const title = "JWT";
export const description = "Decode a JWT header and payload. The signature is not verified.";
export const JWT_WARNING = "Decoded only. The signature was not checked, so this token may have been forged or altered.";
export const SAMPLE_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";

function decodeSegment(segment) {
  let encoded = segment.replaceAll("-", "+").replaceAll("_", "/");
  const remainder = encoded.length % 4;
  if (remainder === 1) return { ok: false, error: "A JWT segment has an invalid Base64url length." };
  if (remainder > 0) encoded += "=".repeat(4 - remainder);
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
    return { ok: false, error: "A JWT segment is not valid Base64url." };
  }
  let binary;
  try {
    binary = atob(encoded);
  } catch {
    return { ok: false, error: "A JWT segment could not be decoded." };
  }
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  try {
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, error: "A JWT segment is not UTF-8 text." };
  }
}

export function decodeJwt(token) {
  if (typeof token !== "string") return { ok: false, error: "Input must be text." };
  const limited = checkLength(token);
  if (!limited.ok) return limited;
  const compact = token.trim().replace(/\s+/g, "");
  if (!compact) return { ok: false, empty: true, error: "Paste a JWT to decode its header and payload." };
  const parts = compact.split(".");
  if (parts.length < 2 || parts.length > 3) {
    return { ok: false, error: "A JWT has two or three Base64url segments separated by dots." };
  }
  if (parts[0] === "" || parts[1] === "") {
    return { ok: false, error: "The header and payload segments cannot be empty." };
  }
  const headerText = decodeSegment(parts[0]);
  if (!headerText.ok) return headerText;
  const payloadText = decodeSegment(parts[1]);
  if (!payloadText.ok) return payloadText;
  let header;
  let payload;
  try {
    header = JSON.parse(headerText.text);
  } catch {
    return { ok: false, error: "The header is not valid JSON." };
  }
  try {
    payload = JSON.parse(payloadText.text);
  } catch {
    return { ok: false, error: "The payload is not valid JSON." };
  }
  if (header === null || typeof header !== "object" || Array.isArray(header)) {
    return { ok: false, error: "The JWT header must be a JSON object." };
  }
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, error: "The JWT payload must be a JSON object." };
  }
  const headerKeys = duplicateJsonKey(headerText.text);
  const payloadKeys = duplicateJsonKey(payloadText.text);
  if (!headerKeys.complete || !payloadKeys.complete) {
    return { ok: false, error: "The JWT could not be checked for duplicate keys." };
  }
  const repeated = headerKeys.duplicate ?? payloadKeys.duplicate;
  if (repeated !== null) {
    const shown = repeated.length > 80 ? `${repeated.slice(0, 79)}…` : repeated;
    const part = headerKeys.duplicate !== null ? "header" : "payload";
    return { ok: false, error: `The JWT ${part} repeats ${JSON.stringify(shown)}, so it is ambiguous.` };
  }
  const algorithm = typeof header.alg === "string" && header.alg ? header.alg : "missing";
  return {
    ok: true,
    verified: false,
    header,
    payload,
    algorithm,
    signaturePresent: parts.length === 3 && parts[2].length > 0,
    warning: JWT_WARNING,
  };
}

export function mount(container, ctx) {
  const bag = [];
  const status = createStatus("jwt-status");
  const input = fieldTextarea({
    id: "jwt-input",
    label: "Token",
    placeholder: "Paste a JWT",
    rows: 6,
  });
  input.textarea.setAttribute("aria-describedby", "jwt-status");
  const meta = h("p", { class: "hint", text: "Algorithm and signature presence appear here." });
  const headerPre = h("pre", { id: "jwt-header", class: "mono-block", text: "Header appears here." });
  const payloadPre = h("pre", { id: "jwt-payload", class: "mono-block", text: "Payload appears here." });

  function resetOutput() {
    meta.textContent = "Algorithm and signature presence appear here.";
    headerPre.textContent = "Header appears here.";
    payloadPre.textContent = "Payload appears here.";
  }

  function run() {
    const result = decodeJwt(input.textarea.value);
    if (!result.ok) {
      resetOutput();
      markInvalid(input.textarea, !result.empty, "jwt-status");
      status.set(result.error, result.empty ? "neutral" : "error");
      return;
    }
    markInvalid(input.textarea, false, "jwt-status");
    headerPre.textContent = JSON.stringify(result.header, null, 2);
    payloadPre.textContent = JSON.stringify(result.payload, null, 2);
    const presence = result.signaturePresent ? "present" : "absent";
    const none = result.algorithm.toLowerCase() === "none" ? " The header algorithm is none." : "";
    meta.textContent = `Algorithm: ${result.algorithm}. Signature segment: ${presence}. Not verified.${none}`;
    status.set(result.warning, "error");
  }

  const schedule = debounce(run, 120, bag);
  input.textarea.addEventListener("input", schedule);
  bag.push(() => input.textarea.removeEventListener("input", schedule));

  const view = h("article", { class: "tool", "aria-labelledby": "tool-title" }, [
    toolHeader({ index: ctx.index, id, title, description }),
    h("p", { class: "callout", text: JWT_WARNING }),
    toolbar([
      button("Decode", {
        variant: "primary",
        onClick: () => { schedule.cancel(); run(); },
        title: "Ctrl+Enter or Cmd+Enter",
        keyshortcuts: "Control+Enter Meta+Enter",
      }),
      button("Sample", {
        onClick: () => {
          schedule.cancel();
          input.textarea.value = SAMPLE_JWT;
          run();
        },
      }),
      button("Clear", {
        onClick: () => {
          schedule.cancel();
          input.textarea.value = "";
          resetOutput();
          markInvalid(input.textarea, false, "jwt-status");
          status.set("Paste a JWT to decode its header and payload.");
          input.textarea.focus();
        },
      }),
    ]),
    input.wrap,
    meta,
    h("div", { class: "digest two" }, [
      h("section", {}, [h("h3", { text: "Header" }), headerPre]),
      h("section", {}, [h("h3", { text: "Payload" }), payloadPre]),
    ]),
    h("div", { class: "tool-foot" }, [
      status.el,
      copyButton(() => {
        if (headerPre.textContent === "Header appears here.") return "";
        return `Header\n${headerPre.textContent}\n\nPayload\n${payloadPre.textContent}\n\n${JWT_WARNING}`;
      }, status),
    ]),
  ]);

  container.replaceChildren(view);
  onSubmitKey(input.textarea, () => { schedule.cancel(); run(); });
  status.set("Paste a JWT to decode its header and payload.");
  return disposeAll(bag);
}
