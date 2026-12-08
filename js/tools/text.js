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
  debounce,
  disposeAll,
  markInvalid,
} from "../ui.js";

export const id = "text";
export const label = "Text";
export const title = "Text";
export const description = "Count characters, words, lines, and UTF-8 bytes.";
export const SAMPLE_TEXT = "DevKit — café 🙂\nsecond line";

export function inspectText(text) {
  if (typeof text !== "string") return { ok: false, error: "Input must be text." };
  const limited = checkLength(text);
  if (!limited.ok) return limited;
  const characters = [...text].length;
  const words = text.trim() === "" ? 0 : text.trim().split(/\s+/).length;
  const lines = text.length === 0 ? 0 : text.split("\n").length;
  const bytes = new TextEncoder().encode(text).length;
  return {
    ok: true,
    characters,
    words,
    lines,
    bytes,
    codeUnits: text.length,
    unpairedSurrogate: unpairedSurrogate(text),
  };
}

export function mount(container, ctx) {
  const bag = [];
  const status = createStatus("text-status");
  const input = fieldTextarea({
    id: "text-input",
    label: "Text",
    placeholder: "Paste or type text",
    rows: 10,
  });
  input.textarea.setAttribute("aria-describedby", "text-status");

  function stat(label) {
    const value = h("dd", { text: "0" });
    return { value, wrap: h("div", {}, [h("dt", { text: label }), value]) };
  }
  const characters = stat("Characters");
  const words = stat("Words");
  const lines = stat("Lines");
  const bytes = stat("Bytes");

  function show(text) {
    const result = inspectText(text);
    if (!result.ok) {
      markInvalid(input.textarea, true, "text-status");
      status.set(result.error, "error");
      return;
    }
    markInvalid(input.textarea, false, "text-status");
    characters.value.textContent = String(result.characters);
    words.value.textContent = String(result.words);
    lines.value.textContent = String(result.lines);
    bytes.value.textContent = String(result.bytes);
    if (result.unpairedSurrogate) {
      status.set("This text contains an unpaired Unicode surrogate. The byte count replaces it, so those bytes are not that code unit.", "error");
      return;
    }
    if (result.codeUnits === result.characters) {
      status.set(text.length === 0 ? "Empty text." : "Counts are for the text in this box.", "ok");
      return;
    }
    status.set(`UTF-16 code units: ${result.codeUnits}. Characters above count Unicode code points.`, "ok");
  }

  const schedule = debounce(() => show(input.textarea.value), 80, bag);
  input.textarea.addEventListener("input", schedule);
  bag.push(() => input.textarea.removeEventListener("input", schedule));

  const view = h("article", { class: "tool", "aria-labelledby": "tool-title" }, [
    toolHeader({ index: ctx.index, id, title, description }),
    toolbar([
      button("Sample", {
        onClick: () => {
          schedule.cancel();
          input.textarea.value = SAMPLE_TEXT;
          show(SAMPLE_TEXT);
        },
      }),
      button("Clear", {
        onClick: () => {
          schedule.cancel();
          input.textarea.value = "";
          show("");
          input.textarea.focus();
        },
      }),
    ]),
    h("p", { class: "hint", text: "Characters are Unicode code points, so a combined emoji can count as more than one. Bytes are UTF-8. A trailing newline counts as an extra empty line." }),
    input.wrap,
    h("dl", { class: "stats" }, [characters.wrap, words.wrap, lines.wrap, bytes.wrap]),
    h("div", { class: "tool-foot" }, [
      status.el,
      copyButton(() => `Characters: ${characters.value.textContent}\nWords: ${words.value.textContent}\nLines: ${lines.value.textContent}\nBytes: ${bytes.value.textContent}`, status, "Copy counts"),
    ]),
  ]);

  container.replaceChildren(view);
  show("");
  return disposeAll(bag);
}
