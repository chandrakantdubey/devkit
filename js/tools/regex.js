import {
  h,
  button,
  toolbar,
  toolHeader,
  fieldInput,
  fieldTextarea,
  createStatus,
  copyButton,
  debounce,
  disposeAll,
  markInvalid,
  onSubmitKey,
} from "../ui.js";

export const id = "regex";
export const label = "Regex";
export const title = "Regex";
export const description = "Test a JavaScript regular expression against text.";
export const SAMPLE_PATTERN = "(\\w+)=(\\d+)";
export const SAMPLE_TEXT = "id=4 name=devkit port=4173";

const MAX_PATTERN = 1000;
const MAX_TEXT = 20_000;
const MAX_MATCHES = 500;

export function testRegex(pattern, flags, text) {
  if (typeof pattern !== "string" || typeof flags !== "string" || typeof text !== "string") {
    return { ok: false, error: "Pattern, flags, and text must be text." };
  }
  if (pattern.length > MAX_PATTERN) return { ok: false, error: "The pattern is limited to 1,000 characters." };
  if (text.length > MAX_TEXT) return { ok: false, error: "Test text is limited to 20,000 characters." };
  if (pattern === "") return { ok: false, empty: true, error: "Enter a regular expression." };
  if (flags.includes("y")) {
    return { ok: false, error: "The y flag is not used here, so every match can be listed." };
  }
  if (!/^[gimsu]*$/.test(flags) || new Set(flags).size !== flags.length) {
    return { ok: false, error: "Flags can only be g, i, m, s, or u, with no duplicates." };
  }
  const workingFlags = flags.includes("g") ? flags : `${flags}g`;
  let expression;
  try {
    expression = new RegExp(pattern, workingFlags);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid regular expression.";
    return { ok: false, error: message };
  }

  const matches = [];
  let truncated = false;
  let match = expression.exec(text);
  while (match) {
    if (matches.length === MAX_MATCHES) {
      truncated = true;
      break;
    }
    matches.push({
      index: match.index,
      value: match[0],
      length: match[0].length,
      groups: match.slice(1).map((group) => group ?? null),
      named: copyGroups(match.groups),
    });
    if (match[0].length === 0 && expression.lastIndex <= match.index) {
      const codePoint = text.codePointAt(match.index) ?? 0;
      const step = expression.unicode && codePoint > 0xffff ? 2 : 1;
      expression.lastIndex = match.index + step;
    }
    if (expression.lastIndex > text.length) break;
    match = expression.exec(text);
  }
  return {
    ok: true,
    matches,
    truncated,
    addedGlobal: !flags.includes("g"),
  };
}

function copyGroups(groups) {
  if (!groups) return null;
  const copy = Object.create(null);
  for (const key of Object.getOwnPropertyNames(groups)) {
    const descriptor = Object.getOwnPropertyDescriptor(groups, key);
    if (descriptor && "value" in descriptor) copy[key] = descriptor.value;
  }
  return copy;
}

function formatMatch(match) {
  const groups = match.groups.length
    ? `  groups: ${match.groups.map((group) => (group === null ? "unset" : JSON.stringify(group))).join(", ")}`
    : "";
  const named = match.named ? `  named: ${JSON.stringify(match.named)}` : "";
  return `[${match.index}–${match.index + match.length}] ${JSON.stringify(match.value)}${groups}${named}`;
}

export function mount(container, ctx) {
  const bag = [];
  const status = createStatus("regex-status");
  const pattern = fieldInput({ id: "regex-pattern", label: "Pattern" });
  const text = fieldTextarea({
    id: "regex-text",
    label: "Text",
    placeholder: "Text to test",
    rows: 8,
  });
  pattern.input.setAttribute("aria-describedby", "regex-status");
  const flagNames = ["g", "i", "m", "s", "u"];
  const boxes = {};
  const flags = h("fieldset", { class: "flags" }, [
    h("legend", { text: "Flags" }),
    ...flagNames.map((name) => {
      const input = h("input", { type: "checkbox", id: `regex-flag-${name}`, value: name });
      if (name === "g") input.checked = true;
      boxes[name] = input;
      return h("label", { class: "check", for: `regex-flag-${name}` }, [input, h("span", { text: name })]);
    }),
  ]);
  const highlight = h("div", { class: "highlight", text: "Matches are marked here." });
  const list = h("ol", { class: "match-list" });
  let worker = null;
  let timer = 0;

  function selectedFlags() {
    return flagNames.filter((name) => boxes[name].checked).join("");
  }

  function resetView(message) {
    highlight.textContent = message;
    list.replaceChildren();
  }

  function render(result) {
    if (!result.ok) {
      const textError = typeof result.error === "string" && result.error.includes("Test text");
      markInvalid(pattern.input, !result.empty && !textError, "regex-status");
      markInvalid(text.textarea, textError, "regex-status");
      resetView(result.empty ? "Matches are marked here." : "No highlight while the pattern is invalid.");
      status.set(result.error, result.empty ? "neutral" : "error");
      return;
    }
    markInvalid(pattern.input, false, "regex-status");
    markInvalid(text.textarea, false, "regex-status");
    highlight.replaceChildren();
    let cursor = 0;
    const source = text.textarea.value;
    for (const match of result.matches) {
      if (match.index > cursor) highlight.append(document.createTextNode(source.slice(cursor, match.index)));
      if (match.length > 0) {
        const mark = document.createElement("mark");
        mark.textContent = source.slice(match.index, match.index + match.length);
        highlight.append(mark);
      }
      cursor = Math.max(cursor, match.index + match.length);
    }
    if (cursor < source.length) highlight.append(document.createTextNode(source.slice(cursor)));
    if (result.matches.length === 0) highlight.textContent = "No matches.";
    list.replaceChildren(...result.matches.map((match) => h("li", { text: formatMatch(match) })));
    const count = result.matches.length;
    const noun = count === 1 ? "match" : "matches";
    const extra = [
      result.truncated ? "The list stops at 500." : "",
      result.addedGlobal ? "g was added so every match is listed." : "",
    ].filter(Boolean).join(" ");
    status.set(`${count} ${noun}.${extra ? ` ${extra}` : ""}`, "ok");
  }

  function stopWorker() {
    window.clearTimeout(timer);
    worker?.terminate();
    worker = null;
  }

  function run() {
    schedule.cancel();
    stopWorker();
    const payload = {
      pattern: pattern.input.value,
      flags: selectedFlags(),
      text: text.textarea.value,
    };
    if (payload.pattern === "") {
      render({ ok: false, empty: true, error: "Enter a regular expression." });
      return;
    }
    try {
      worker = new Worker(new URL("./regex-worker.js", import.meta.url), { type: "module" });
    } catch {
      status.set("The regex worker could not be started.", "error");
      return;
    }
    const current = worker;
    timer = window.setTimeout(() => {
      if (worker !== current) return;
      current.terminate();
      worker = null;
      status.set("That pattern took too long and was stopped. Simplify it or shorten the text.", "error");
    }, 800);
    current.onmessage = (event) => {
      if (worker !== current) return;
      window.clearTimeout(timer);
      render(event.data);
    };
    current.onerror = () => {
      if (worker !== current) return;
      window.clearTimeout(timer);
      status.set("The pattern could not be tested.", "error");
    };
    current.postMessage(payload);
  }

  const schedule = debounce(run, 150, bag);
  pattern.input.addEventListener("input", schedule);
  text.textarea.addEventListener("input", schedule);
  for (const input of Object.values(boxes)) input.addEventListener("change", run);
  bag.push(() => {
    pattern.input.removeEventListener("input", schedule);
    text.textarea.removeEventListener("input", schedule);
    for (const input of Object.values(boxes)) input.removeEventListener("change", run);
    stopWorker();
  });

  const view = h("article", { class: "tool", "aria-labelledby": "tool-title" }, [
    toolHeader({ index: ctx.index, id, title, description }),
    toolbar([
      button("Test", {
        variant: "primary",
        onClick: run,
        title: "Ctrl+Enter or Cmd+Enter",
        keyshortcuts: "Control+Enter Meta+Enter",
      }),
      button("Sample", {
        onClick: () => {
          pattern.input.value = SAMPLE_PATTERN;
          text.textarea.value = SAMPLE_TEXT;
          for (const [name, input] of Object.entries(boxes)) input.checked = name === "g";
          run();
        },
      }),
      button("Clear", {
        onClick: () => {
          schedule.cancel();
          stopWorker();
          pattern.input.value = "";
          text.textarea.value = "";
          for (const [name, input] of Object.entries(boxes)) input.checked = name === "g";
          markInvalid(pattern.input, false, "regex-status");
          markInvalid(text.textarea, false, "regex-status");
          resetView("Matches are marked here.");
          status.set("Enter a regular expression.");
          pattern.input.focus();
        },
      }),
    ]),
    h("p", { class: "hint", text: "Uses JavaScript regular expressions. Text is limited to 20,000 characters, and a pattern that runs too long is stopped. The y flag is not offered." }),
    pattern.wrap,
    flags,
    text.wrap,
    h("h3", { text: "Highlight" }),
    highlight,
    h("h3", { text: "Matches" }),
    list,
    h("div", { class: "tool-foot" }, [
      status.el,
      copyButton(() => [...list.querySelectorAll("li")].map((item) => item.textContent).join("\n"), status, "Copy matches"),
    ]),
  ]);

  container.replaceChildren(view);
  onSubmitKey(pattern.input, run);
  onSubmitKey(text.textarea, run);
  status.set("Enter a regular expression.");
  return disposeAll(bag);
}
