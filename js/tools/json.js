import { checkLength } from "../limits.js";
import {
  h,
  button,
  toolbar,
  toolHeader,
  fieldTextarea,
  createStatus,
  copyButton,
  listen,
  disposeAll,
  markInvalid,
  onSubmitKey,
} from "../ui.js";

export const id = "json";
export const label = "JSON";
export const title = "JSON";
export const description = "Format, minify, and validate JSON on this machine.";
export const SAMPLE_JSON = '{"tool":"devkit","offline":true,"items":["json","base64","uuid"],"note":"café"}';

const MAX_DEPTH = 1000;

export function summarizeJson(value) {
  if (Array.isArray(value)) {
    const count = value.length;
    return `array · ${count} ${count === 1 ? "item" : "items"}`;
  }
  if (value === null) return "null";
  if (typeof value === "object") {
    const count = Object.keys(value).length;
    return `object · ${count} ${count === 1 ? "key" : "keys"}`;
  }
  return typeof value;
}

export function normalizeIndent(space) {
  if (space === "\t" || space === "tab") return "\t";
  if (space === 4 || space === "4") return 4;
  return 2;
}

function prepare(input) {
  if (typeof input !== "string") return { ok: false, error: "Input must be text." };
  const limited = checkLength(input);
  if (!limited.ok) return limited;
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  if (text.trim() === "") {
    return { ok: false, empty: true, error: "Paste JSON to format, minify, or validate." };
  }
  return { ok: true, text };
}

function positionAt(text, index) {
  const safe = Math.max(0, Math.min(index, text.length));
  const line = text.slice(0, safe).split("\n").length;
  const lineStart = text.lastIndexOf("\n", safe - 1) + 1;
  return { line, column: safe - lineStart + 1 };
}

function failAt(text, index, reason) {
  const { line, column } = positionAt(text, index);
  return { ok: false, line, column, reason };
}

function locateJsonProblem(text) {
  let index = 0;
  let depth = 0;

  function skipWhitespace() {
    while (index < text.length && " \t\n\r".includes(text[index])) index += 1;
  }

  function parseValue() {
    skipWhitespace();
    if (index >= text.length) return failAt(text, index, "Unexpected end of JSON.");
    const char = text[index];
    if (char === "{") return parseObject();
    if (char === "[") return parseArray();
    if (char === '"') return parseString();
    if (char === "t") return parseLiteral("true");
    if (char === "f") return parseLiteral("false");
    if (char === "n") return parseLiteral("null");
    if (char === "-" || (char >= "0" && char <= "9")) return parseNumber();
    return failAt(text, index, `Unexpected character ${JSON.stringify(char)}.`);
  }

  function enter() {
    depth += 1;
    if (depth > MAX_DEPTH) return failAt(text, index, "JSON is nested too deeply.");
    return null;
  }

  function leave() {
    depth -= 1;
  }

  function parseLiteral(word) {
    if (text.slice(index, index + word.length) !== word) {
      return failAt(text, index, `Expected ${word}.`);
    }
    index += word.length;
    return { ok: true };
  }

  function parseNumber() {
    if (text[index] === "-") {
      if (!(text[index + 1] >= "0" && text[index + 1] <= "9")) {
        return failAt(text, index, "Invalid number.");
      }
      index += 1;
    }
    if (text[index] === "0") index += 1;
    else if (text[index] >= "1" && text[index] <= "9") {
      while (text[index] >= "0" && text[index] <= "9") index += 1;
    } else return failAt(text, index, "Invalid number.");

    if (text[index] === ".") {
      if (!(text[index + 1] >= "0" && text[index + 1] <= "9")) {
        return failAt(text, index, "A digit must follow the decimal point.");
      }
      index += 2;
      while (text[index] >= "0" && text[index] <= "9") index += 1;
    }
    if (text[index] === "e" || text[index] === "E") {
      let next = index + 1;
      if (text[next] === "+" || text[next] === "-") next += 1;
      if (!(text[next] >= "0" && text[next] <= "9")) {
        return failAt(text, index, "A digit must follow the exponent.");
      }
      index = next + 1;
      while (text[index] >= "0" && text[index] <= "9") index += 1;
    }
    return { ok: true };
  }

  function parseString() {
    index += 1;
    while (index < text.length) {
      const char = text[index];
      if (char === '"') {
        index += 1;
        return { ok: true };
      }
      if (char === "\\") {
        const escape = text[index + 1];
        if (escape == null) return failAt(text, index, "Unfinished escape in string.");
        if ('"\\/bfnrt'.includes(escape)) {
          index += 2;
          continue;
        }
        if (escape === "u") {
          const hex = text.slice(index + 2, index + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) return failAt(text, index, "Invalid Unicode escape.");
          index += 6;
          continue;
        }
        return failAt(text, index, "Invalid escape sequence.");
      }
      if (char < "\u0020") return failAt(text, index, "Unescaped control character in string.");
      index += 1;
    }
    return failAt(text, index, "Unterminated string.");
  }

  function parseObject() {
    const tooDeep = enter();
    if (tooDeep) return tooDeep;
    index += 1;
    skipWhitespace();
    if (text[index] === "}") {
      index += 1;
      leave();
      return { ok: true };
    }
    while (index < text.length) {
      skipWhitespace();
      if (text[index] !== '"') {
        leave();
        return failAt(text, index, "Expected a property name in double quotes.");
      }
      const key = parseString();
      if (!key.ok) {
        leave();
        return key;
      }
      skipWhitespace();
      if (text[index] !== ":") {
        leave();
        return failAt(text, index, "Expected a colon after the property name.");
      }
      index += 1;
      const value = parseValue();
      if (!value.ok) {
        leave();
        return value;
      }
      skipWhitespace();
      if (text[index] === ",") {
        index += 1;
        continue;
      }
      if (text[index] === "}") {
        index += 1;
        leave();
        return { ok: true };
      }
      leave();
      return failAt(text, index, "Expected a comma or a closing brace.");
    }
    leave();
    return failAt(text, index, "Unterminated object.");
  }

  function parseArray() {
    const tooDeep = enter();
    if (tooDeep) return tooDeep;
    index += 1;
    skipWhitespace();
    if (text[index] === "]") {
      index += 1;
      leave();
      return { ok: true };
    }
    while (index < text.length) {
      const value = parseValue();
      if (!value.ok) {
        leave();
        return value;
      }
      skipWhitespace();
      if (text[index] === ",") {
        index += 1;
        continue;
      }
      if (text[index] === "]") {
        index += 1;
        leave();
        return { ok: true };
      }
      leave();
      return failAt(text, index, "Expected a comma or a closing bracket.");
    }
    leave();
    return failAt(text, index, "Unterminated array.");
  }

  const value = parseValue();
  if (!value.ok) return value;
  skipWhitespace();
  if (index < text.length) return failAt(text, index, "Unexpected extra characters after the JSON value.");
  return { ok: true };
}

const SIMPLE_ESCAPES = {
  '"': '"',
  "\\": "\\",
  "/": "/",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
};

function scanJsonKeys(text) {
  let index = 0;
  let depth = 0;
  let duplicate = null;

  function skipWhitespace() {
    while (index < text.length && " \t\n\r".includes(text[index])) index += 1;
  }

  function readString() {
    if (text[index] !== '"') return null;
    index += 1;
    let value = "";
    while (index < text.length) {
      const char = text[index];
      if (char === '"') {
        index += 1;
        return value;
      }
      if (char === "\\") {
        const escape = text[index + 1];
        if (escape == null) return null;
        if (escape === "u") {
          const hex = text.slice(index + 2, index + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) return null;
          value += String.fromCharCode(Number.parseInt(hex, 16));
          index += 6;
          continue;
        }
        if (!Object.hasOwn(SIMPLE_ESCAPES, escape)) return null;
        value += SIMPLE_ESCAPES[escape];
        index += 2;
        continue;
      }
      if (char < "\u0020") return null;
      value += char;
      index += 1;
    }
    return null;
  }

  function skipNumber() {
    const start = index;
    if (text[index] === "-") index += 1;
    if (text[index] === "0") index += 1;
    else if (text[index] >= "1" && text[index] <= "9") {
      while (text[index] >= "0" && text[index] <= "9") index += 1;
    } else return false;
    if (text[index] === ".") {
      index += 1;
      if (!(text[index] >= "0" && text[index] <= "9")) return false;
      while (text[index] >= "0" && text[index] <= "9") index += 1;
    }
    if (text[index] === "e" || text[index] === "E") {
      index += 1;
      if (text[index] === "+" || text[index] === "-") index += 1;
      if (!(text[index] >= "0" && text[index] <= "9")) return false;
      while (text[index] >= "0" && text[index] <= "9") index += 1;
    }
    return index > start;
  }

  function skipLiteral(word) {
    if (text.slice(index, index + word.length) !== word) return false;
    index += word.length;
    return true;
  }

  function walkValue() {
    if (depth > MAX_DEPTH) return false;
    skipWhitespace();
    const char = text[index];
    if (char === "{") return walkObject();
    if (char === "[") return walkArray();
    if (char === '"') return readString() !== null;
    if (char === "t") return skipLiteral("true");
    if (char === "f") return skipLiteral("false");
    if (char === "n") return skipLiteral("null");
    if (char === "-" || (char >= "0" && char <= "9")) return skipNumber();
    return false;
  }

  function walkObject() {
    depth += 1;
    if (depth > MAX_DEPTH) return false;
    index += 1;
    skipWhitespace();
    if (text[index] === "}") {
      index += 1;
      depth -= 1;
      return true;
    }
    const seen = new Set();
    while (index < text.length) {
      skipWhitespace();
      const key = readString();
      if (key === null) return false;
      if (seen.has(key)) duplicate ??= key;
      else seen.add(key);
      skipWhitespace();
      if (text[index] !== ":") return false;
      index += 1;
      if (!walkValue()) return false;
      skipWhitespace();
      if (text[index] === ",") {
        index += 1;
        continue;
      }
      if (text[index] === "}") {
        index += 1;
        depth -= 1;
        return true;
      }
      return false;
    }
    return false;
  }

  function walkArray() {
    depth += 1;
    if (depth > MAX_DEPTH) return false;
    index += 1;
    skipWhitespace();
    if (text[index] === "]") {
      index += 1;
      depth -= 1;
      return true;
    }
    while (index < text.length) {
      if (!walkValue()) return false;
      skipWhitespace();
      if (text[index] === ",") {
        index += 1;
        continue;
      }
      if (text[index] === "]") {
        index += 1;
        depth -= 1;
        return true;
      }
      return false;
    }
    return false;
  }

  const walked = walkValue();
  skipWhitespace();
  return { complete: walked && index === text.length, duplicate };
}

export function duplicateJsonKey(text) {
  if (typeof text !== "string") return { complete: false, duplicate: null };
  try {
    return scanJsonKeys(text);
  } catch {
    return { complete: false, duplicate: null };
  }
}

function containsNonFinite(value) {
  const stack = [value];
  const seen = new WeakSet();
  while (stack.length > 0) {
    const current = stack.pop();
    if (typeof current === "number") {
      if (!Number.isFinite(current)) return true;
      continue;
    }
    if (current === null || typeof current !== "object") continue;
    if (seen.has(current)) continue;
    seen.add(current);
    if (Array.isArray(current)) {
      for (const item of current) stack.push(item);
    } else {
      for (const key of Object.keys(current)) stack.push(current[key]);
    }
  }
  return false;
}

function duplicateWarning(text) {
  const scanned = duplicateJsonKey(text);
  if (!scanned.complete || scanned.duplicate === null) return null;
  const shown = scanned.duplicate.length > 80 ? `${scanned.duplicate.slice(0, 79)}…` : scanned.duplicate;
  return `Duplicate key ${JSON.stringify(shown)} was overwritten`;
}

function invalidJson(text, error) {
  try {
    const located = locateJsonProblem(text);
    if (located && located.ok === false) {
      return {
        ok: false,
        error: `Invalid JSON at line ${located.line}, column ${located.column}. ${located.reason}`,
      };
    }
  } catch {
    // The engine message below still explains the failure.
  }
  const message = error instanceof Error ? error.message : "Could not parse JSON.";
  const compact = message.replace(/\s+/g, " ").trim();
  const clipped = compact.length > 280 ? `${compact.slice(0, 279)}…` : compact;
  return { ok: false, error: `Invalid JSON. ${clipped}` };
}

function parseJson(input) {
  const ready = prepare(input);
  if (!ready.ok) return ready;
  try {
    const value = JSON.parse(ready.text);
    if (containsNonFinite(value)) {
      return { ok: false, error: "A number is too large to be a finite JSON value." };
    }
    let summary = summarizeJson(value);
    const warning = duplicateWarning(ready.text);
    if (warning) summary = `${summary}. ${warning}`;
    return { ok: true, value, summary, warning: warning !== null };
  } catch (error) {
    return invalidJson(ready.text, error);
  }
}

export function validateJson(input) {
  const result = parseJson(input);
  if (!result.ok) return result;
  return { ok: true, summary: result.summary, warning: result.warning };
}

function serializeJson(value, space) {
  try {
    const output = JSON.stringify(value, null, space);
    if (typeof output !== "string") {
      return { ok: false, error: "A number is too large to be a finite JSON value." };
    }
    return { ok: true, output };
  } catch {
    return { ok: false, error: "This JSON is too deeply nested to format." };
  }
}

export function formatJson(input, space = 2) {
  const result = parseJson(input);
  if (!result.ok) return result;
  const serialized = serializeJson(result.value, normalizeIndent(space));
  if (!serialized.ok) return serialized;
  return { ok: true, output: `${serialized.output}\n`, summary: result.summary, warning: result.warning };
}

export function minifyJson(input) {
  const result = parseJson(input);
  if (!result.ok) return result;
  const serialized = serializeJson(result.value);
  if (!serialized.ok) return serialized;
  return { ok: true, output: serialized.output, summary: result.summary, warning: result.warning };
}

export function mount(container, ctx) {
  const bag = [];
  const status = createStatus("json-status");
  const input = fieldTextarea({
    id: "json-input",
    label: "Input",
    placeholder: "Paste JSON here",
    rows: 16,
  });
  const output = fieldTextarea({
    id: "json-output",
    label: "Output",
    placeholder: "Formatted or minified JSON appears here",
    rows: 16,
    readonly: true,
  });
  input.textarea.setAttribute("aria-describedby", "json-status");

  const indent = h("select", { id: "json-indent" }, [
    h("option", { value: "2", text: "2 spaces", selected: true }),
    h("option", { value: "4", text: "4 spaces" }),
    h("option", { value: "tab", text: "Tabs" }),
  ]);

  function show(result) {
    if (result.empty) {
      markInvalid(input.textarea, false, "json-status");
      status.set("Paste JSON to format, minify, or validate.");
      return;
    }
    if (!result.ok) {
      markInvalid(input.textarea, true, "json-status");
      status.set(result.error, "error");
      return;
    }
    markInvalid(input.textarea, false, "json-status");
    status.set(`Valid JSON · ${result.summary}`, result.warning ? "error" : "ok");
  }

  function runFormat() {
    cancelPending();
    const result = formatJson(input.textarea.value, indent.value);
    if (!result.ok) {
      show(result);
      output.textarea.value = "";
      return;
    }
    output.textarea.value = result.output;
    markInvalid(input.textarea, false, "json-status");
    status.set(`Formatted · ${result.summary}`, result.warning ? "error" : "ok");
  }

  function runMinify() {
    cancelPending();
    const result = minifyJson(input.textarea.value);
    if (!result.ok) {
      show(result);
      output.textarea.value = "";
      return;
    }
    output.textarea.value = result.output;
    markInvalid(input.textarea, false, "json-status");
    status.set(`Minified · ${result.summary}`, result.warning ? "error" : "ok");
  }

  let timer = 0;
  function cancelPending() {
    window.clearTimeout(timer);
  }
  bag.push(cancelPending);
  listen(input.textarea, "input", () => {
    output.textarea.value = "";
    cancelPending();
    timer = window.setTimeout(() => show(validateJson(input.textarea.value)), 200);
  }, bag);
  onSubmitKey(input.textarea, runFormat);

  const view = h("article", { class: "tool", "aria-labelledby": "tool-title" }, [
    toolHeader({ index: ctx.index, id, title, description }),
    toolbar([
      button("Format", {
        variant: "primary",
        onClick: runFormat,
        title: "Ctrl+Enter or Cmd+Enter",
        keyshortcuts: "Control+Enter Meta+Enter",
      }),
      button("Minify", { onClick: runMinify }),
      button("Validate", { onClick: () => { cancelPending(); show(validateJson(input.textarea.value)); } }),
      h("label", { class: "inline-field" }, [h("span", { text: "Indent" }), indent]),
      button("Sample", {
        onClick: () => {
          cancelPending();
          input.textarea.value = SAMPLE_JSON;
          output.textarea.value = "";
          show(validateJson(SAMPLE_JSON));
        },
      }),
      button("Clear", {
        onClick: () => {
          cancelPending();
          input.textarea.value = "";
          output.textarea.value = "";
          markInvalid(input.textarea, false, "json-status");
          status.set("Paste JSON to format, minify, or validate.");
          input.textarea.focus();
        },
      }),
    ]),
    h("div", { class: "split" }, [input.wrap, output.wrap]),
    h("div", { class: "tool-foot" }, [status.el, copyButton(() => output.textarea.value, status)]),
  ]);

  container.replaceChildren(view);
  status.set("Paste JSON to format, minify, or validate.");
  return disposeAll(bag);
}
