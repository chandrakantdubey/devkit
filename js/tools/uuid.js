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

export const id = "uuid";
export const label = "UUID";
export const title = "UUID";
export const description = "Generate random UUID version 4 values with Web Crypto.";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function uuidFromBytes(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== 16) {
    throw new TypeError("Expected 16 bytes.");
  }
  const copy = new Uint8Array(bytes);
  copy[6] = (copy[6] & 0x0f) | 0x40;
  copy[8] = (copy[8] & 0x3f) | 0x80;
  const hex = Array.from(copy, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function isUuidV4(value) {
  return typeof value === "string" && UUID_V4.test(value);
}

export function generateUuid() {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj) throw new Error("Web Crypto is unavailable in this browser.");
  if (typeof cryptoObj.randomUUID === "function") return cryptoObj.randomUUID().toLowerCase();
  if (typeof cryptoObj.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    cryptoObj.getRandomValues(bytes);
    return uuidFromBytes(bytes);
  }
  throw new Error("Web Crypto is unavailable in this browser.");
}

export function generateUuids(count) {
  if (!Number.isInteger(count) || count < 1 || count > 50) {
    return { ok: false, error: "Enter a whole number from 1 to 50." };
  }
  try {
    return { ok: true, uuids: Array.from({ length: count }, () => generateUuid()) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not generate a UUID." };
  }
}

export function mount(container, ctx) {
  const status = createStatus("uuid-status");
  const count = h("input", {
    id: "uuid-count",
    class: "narrow",
    type: "number",
    min: "1",
    max: "50",
    step: "1",
    value: "1",
    inputmode: "numeric",
  });
  count.value = "1";
  count.setAttribute("aria-describedby", "uuid-status");
  const output = fieldTextarea({
    id: "uuid-output",
    label: "Generated",
    placeholder: "UUID v4 values appear here",
    rows: 12,
    readonly: true,
  });

  function parseCount() {
    const value = count.value.trim();
    if (!/^\d+$/.test(value)) return Number.NaN;
    return Number(value);
  }

  function run(amount) {
    const result = generateUuids(amount);
    if (!result.ok) {
      markInvalid(count, true, "uuid-status");
      status.set(result.error, "error");
      return;
    }
    markInvalid(count, false, "uuid-status");
    output.textarea.value = result.uuids.join("\n");
    const noun = result.uuids.length === 1 ? "value" : "values";
    status.set(`Generated ${result.uuids.length} UUID v4 ${noun}. Random, version 4, and not saved.`, "ok");
  }

  const view = h("article", { class: "tool", "aria-labelledby": "tool-title" }, [
    toolHeader({ index: ctx.index, id, title, description }),
    toolbar([
      button("Generate", {
        variant: "primary",
        onClick: () => run(parseCount()),
        title: "Ctrl+Enter or Cmd+Enter",
        keyshortcuts: "Control+Enter Meta+Enter",
      }),
      h("label", { class: "inline-field" }, [h("span", { text: "Count" }), count]),
      button("Sample", { onClick: () => { count.value = "1"; run(1); } }),
      button("Clear", {
        onClick: () => {
          count.value = "1";
          output.textarea.value = "";
          markInvalid(count, false, "uuid-status");
          status.set("Choose a count from 1 to 50, then generate. Values stay in this tab until you clear them.");
          count.focus();
        },
      }),
    ]),
    h("p", { class: "hint", text: "Uses crypto.randomUUID when this browser provides it, and crypto.getRandomValues otherwise." }),
    output.wrap,
    h("div", { class: "tool-foot" }, [status.el, copyButton(() => output.textarea.value, status)]),
  ]);

  container.replaceChildren(view);
  onSubmitKey(count, () => run(parseCount()));
  status.set("Choose a count from 1 to 50, then generate. Values stay in this tab until you clear them.");
}
