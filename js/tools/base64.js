import { checkLength } from "../limits.js";
import { unpairedSurrogate } from "../unicode.js";
import {
  h,
  button,
  toolbar,
  toolHeader,
  fieldTextarea,
  createStatus,
  copyButton,
  markInvalid,
  onSubmitKey,
} from "../ui.js";

export const id = "base64";
export const label = "Base64";
export const title = "Base64";
export const description = "Encode and decode UTF-8 text. Decode accepts standard and URL-safe Base64.";
export const SAMPLE_TEXT = "DevKit — café 🙂";
export const SAMPLE_BASE64 = "RGV2S2l0IOKAlCBjYWbDqSDwn5mC";

function bytesToBinary(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return binary;
}

export function encodeBase64(text, options = {}) {
  if (typeof text !== "string") return { ok: false, error: "Input must be text." };
  const limited = checkLength(text);
  if (!limited.ok) return limited;
  if (unpairedSurrogate(text)) {
    return { ok: false, error: "The text contains an unpaired Unicode surrogate, so it cannot be encoded as UTF-8." };
  }
  const bytes = new TextEncoder().encode(text);
  let output = btoa(bytesToBinary(bytes));
  if (options.urlSafe) output = output.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
  return { ok: true, output, bytes: bytes.length };
}

export function decodeBase64(input) {
  if (typeof input !== "string") return { ok: false, error: "Input must be text." };
  const limited = checkLength(input);
  if (!limited.ok) return limited;
  const cleaned = input.replace(/\s+/g, "");
  if (cleaned === "") {
    return { ok: false, empty: true, error: "Paste text and encode it, or paste Base64 and decode it." };
  }
  let encoded = cleaned.replaceAll("-", "+").replaceAll("_", "/");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
    return { ok: false, error: "Invalid Base64. Use A–Z, a–z, 0–9, +, /, or the URL-safe characters - and _." };
  }
  const remainder = encoded.length % 4;
  if (remainder === 1) {
    return { ok: false, error: "Invalid Base64 length. The text is missing characters or was cut off." };
  }
  if (remainder > 0) encoded += "=".repeat(4 - remainder);

  let binary;
  try {
    binary = atob(encoded);
  } catch {
    return { ok: false, error: "Invalid Base64. Check the alphabet and padding." };
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  try {
    const output = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { ok: true, output, bytes: bytes.length };
  } catch {
    return { ok: false, error: "Those bytes are not valid UTF-8 text. This tool decodes text, not arbitrary binary." };
  }
}

export function mount(container, ctx) {
  const status = createStatus("base64-status");
  const input = fieldTextarea({
    id: "base64-input",
    label: "Input",
    placeholder: "Paste text or Base64 here",
    rows: 12,
  });
  const output = fieldTextarea({
    id: "base64-output",
    label: "Output",
    placeholder: "Encoded or decoded text appears here",
    rows: 12,
    readonly: true,
  });
  input.textarea.setAttribute("aria-describedby", "base64-status");
  const urlSafe = h("input", { id: "base64-url", type: "checkbox" });

  function showError(result) {
    output.textarea.value = "";
    markInvalid(input.textarea, !result.empty, "base64-status");
    status.set(result.error, result.empty ? "neutral" : "error");
  }

  function runEncode() {
    const result = encodeBase64(input.textarea.value, { urlSafe: urlSafe.checked });
    if (!result.ok) {
      showError(result);
      return;
    }
    output.textarea.value = result.output;
    markInvalid(input.textarea, false, "base64-status");
    const label = result.bytes === 1 ? "byte" : "bytes";
    status.set(`Encoded ${result.bytes} UTF-8 ${label}${urlSafe.checked ? " with the URL-safe alphabet" : ""}.`, "ok");
  }

  function runDecode() {
    const result = decodeBase64(input.textarea.value);
    if (!result.ok) {
      showError(result);
      return;
    }
    output.textarea.value = result.output;
    markInvalid(input.textarea, false, "base64-status");
    const label = result.bytes === 1 ? "byte" : "bytes";
    status.set(`Decoded ${result.bytes} ${label} of UTF-8 text.`, "ok");
  }

  const view = h("article", { class: "tool", "aria-labelledby": "tool-title" }, [
    toolHeader({ index: ctx.index, id, title, description }),
    toolbar([
      button("Encode", {
        variant: "primary",
        onClick: runEncode,
        title: "Ctrl+Enter or Cmd+Enter",
        keyshortcuts: "Control+Enter Meta+Enter",
      }),
      button("Decode", { onClick: runDecode }),
      h("label", { class: "check", for: "base64-url" }, [urlSafe, h("span", { text: "URL-safe output" })]),
      button("Sample text", {
        onClick: () => {
          input.textarea.value = SAMPLE_TEXT;
          output.textarea.value = "";
          markInvalid(input.textarea, false, "base64-status");
          status.set("Sample text loaded. Encode it to see the UTF-8 Base64.");
        },
      }),
      button("Sample Base64", {
        onClick: () => {
          input.textarea.value = SAMPLE_BASE64;
          output.textarea.value = "";
          markInvalid(input.textarea, false, "base64-status");
          status.set("Sample Base64 loaded. Decode it to recover the original text.");
        },
      }),
      button("Clear", {
        onClick: () => {
          input.textarea.value = "";
          output.textarea.value = "";
          urlSafe.checked = false;
          markInvalid(input.textarea, false, "base64-status");
          status.set("Paste text and encode it, or paste Base64 and decode it.");
          input.textarea.focus();
        },
      }),
    ]),
    h("p", { class: "hint", text: "URL-safe output swaps + and / for - and _ and drops padding. Decode accepts both forms, including line breaks." }),
    h("div", { class: "split" }, [input.wrap, output.wrap]),
    h("div", { class: "tool-foot" }, [status.el, copyButton(() => output.textarea.value, status)]),
  ]);

  container.replaceChildren(view);
  onSubmitKey(input.textarea, runEncode);
  status.set("Paste text and encode it, or paste Base64 and decode it.");
}
