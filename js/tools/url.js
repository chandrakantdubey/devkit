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

export const id = "url";
export const label = "URL";
export const title = "URL";
export const description = "Percent-encode and decode URI text.";
export const SAMPLE_URL = "https://example.com/search?q=café dev";

export function encodeUrl(value, mode) {
  if (typeof value !== "string") return { ok: false, error: "Input must be text." };
  const limited = checkLength(value);
  if (!limited.ok) return limited;
  if (mode !== "component" && mode !== "full") {
    return { ok: false, error: "Choose component or full URI encoding." };
  }
  if (unpairedSurrogate(value)) {
    return { ok: false, error: "The text contains an unpaired Unicode surrogate, so it cannot be encoded." };
  }
  try {
    return { ok: true, output: mode === "full" ? encodeURI(value) : encodeURIComponent(value) };
  } catch {
    return { ok: false, error: "The text could not be encoded." };
  }
}

function percentIsMalformed(value) {
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] !== "%") continue;
    if (!/^[0-9A-Fa-f]{2}$/.test(value.slice(index + 1, index + 3))) return true;
    index += 2;
  }
  return false;
}

export function decodeUrl(value, options = {}) {
  if (typeof value !== "string") return { ok: false, error: "Input must be text." };
  const limited = checkLength(value);
  if (!limited.ok) return limited;
  const mode = options.mode === "full" ? "full" : options.mode === "component" ? "component" : null;
  if (!mode) return { ok: false, error: "Choose component or full URI decoding." };
  const source = options.plusAsSpace && mode === "component" ? value.replaceAll("+", " ") : value;
  if (percentIsMalformed(source)) {
    return { ok: false, error: "Malformed percent-encoding. Every % must be followed by two hex digits." };
  }
  try {
    const output = mode === "full" ? decodeURI(source) : decodeURIComponent(source);
    const note = mode === "full" && /%[0-9A-Fa-f]{2}/.test(output)
      ? "Reserved characters such as : / ? # stayed encoded. Component mode decodes them."
      : "";
    return note ? { ok: true, output, note } : { ok: true, output };
  } catch {
    return { ok: false, error: "The percent-encoding is not valid UTF-8." };
  }
}

export function mount(container, ctx) {
  const status = createStatus("url-status");
  const input = fieldTextarea({
    id: "url-input",
    label: "Input",
    placeholder: "Paste a URL or encoded text",
    rows: 8,
  });
  const output = fieldTextarea({
    id: "url-output",
    label: "Output",
    placeholder: "Encoded or decoded text appears here",
    rows: 8,
    readonly: true,
  });
  input.textarea.setAttribute("aria-describedby", "url-status");
  const mode = h("select", { id: "url-mode" }, [
    h("option", { value: "component", text: "Component", selected: true }),
    h("option", { value: "full", text: "Full URI" }),
  ]);
  const plus = h("input", { id: "url-plus", type: "checkbox" });

  function run(direction) {
    const selected = mode.value === "full" ? "full" : "component";
    const result = direction === "encode"
      ? encodeUrl(input.textarea.value, selected)
      : decodeUrl(input.textarea.value, { mode: selected, plusAsSpace: plus.checked });
    if (!result.ok) {
      output.textarea.value = "";
      markInvalid(input.textarea, true, "url-status");
      status.set(result.error, "error");
      return;
    }
    markInvalid(input.textarea, false, "url-status");
    output.textarea.value = result.output;
    const kind = selected === "full" ? "full URI" : "component";
    const note = result.note ? ` ${result.note}` : "";
    status.set(direction === "encode" ? `Encoded as a ${kind}.${note}` : `Decoded as a ${kind}.${note}`, "ok");
  }

  const view = h("article", { class: "tool", "aria-labelledby": "tool-title" }, [
    toolHeader({ index: ctx.index, id, title, description }),
    toolbar([
      button("Encode", {
        variant: "primary",
        onClick: () => run("encode"),
        title: "Ctrl+Enter or Cmd+Enter",
        keyshortcuts: "Control+Enter Meta+Enter",
      }),
      button("Decode", { onClick: () => run("decode") }),
      h("label", { class: "inline-field" }, [h("span", { text: "Mode" }), mode]),
      h("label", { class: "check", for: "url-plus" }, [plus, h("span", { text: "Treat + as space" })]),
      button("Sample", {
        onClick: () => {
          input.textarea.value = SAMPLE_URL;
          output.textarea.value = "";
          markInvalid(input.textarea, false, "url-status");
          mode.value = "component";
          plus.checked = false;
          status.set("Sample loaded. Component encoding escapes the colon, slashes, and space. Full URI encoding keeps the URL structure.");
        },
      }),
      button("Clear", {
        onClick: () => {
          input.textarea.value = "";
          output.textarea.value = "";
          markInvalid(input.textarea, false, "url-status");
          mode.value = "component";
          plus.checked = false;
          status.set("Paste text to encode, or percent-encoded text to decode.");
          input.textarea.focus();
        },
      }),
    ]),
    h("p", { class: "hint", text: "Component mode is for one value, such as a query parameter. Full URI mode keeps : / ? # and similar characters. Treating + as space applies only when decoding a component." }),
    h("div", { class: "split" }, [input.wrap, output.wrap]),
    h("div", { class: "tool-foot" }, [status.el, copyButton(() => output.textarea.value, status)]),
  ]);

  container.replaceChildren(view);
  onSubmitKey(input.textarea, () => run("encode"));
  status.set("Paste text to encode, or percent-encoded text to decode.");
}
