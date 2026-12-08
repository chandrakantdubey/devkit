export function h(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = String(value);
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) node.setAttribute(key, "");
    else node.setAttribute(key, String(value));
  }
  for (const child of children) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function button(label, options = {}) {
  const { variant = "ghost", onClick, title, keyshortcuts } = options;
  return h("button", {
    type: "button",
    class: variant === "primary" ? "btn primary" : "btn",
    text: label,
    title,
    "aria-keyshortcuts": keyshortcuts,
    onclick: onClick,
  });
}

export function toolbar(children) {
  return h("div", { class: "toolbar" }, children);
}

export function toolHeader({ index, id, title, description }) {
  return h("header", {}, [
    h("p", { class: "kicker", text: `${String(index).padStart(2, "0")}  /  ${id}` }),
    h("h2", { id: "tool-title", tabindex: "-1", text: title }),
    h("p", { class: "tool-desc", text: description }),
  ]);
}

export function fieldTextarea({
  id,
  label,
  placeholder,
  readonly = false,
  rows = 14,
  value = "",
}) {
  const textarea = h("textarea", {
    id,
    class: "code",
    rows: String(rows),
    spellcheck: "false",
    autocapitalize: "off",
    autocomplete: "off",
    autocorrect: "off",
    placeholder,
    readonly: readonly || null,
  });
  textarea.value = value;
  const wrap = h("div", { class: "field" }, [
    h("label", { for: id, text: label }),
    textarea,
  ]);
  return { wrap, textarea };
}

export function fieldInput({ id, label, value = "", type = "text", extra = {} }) {
  const input = h("input", { id, type, value, autocomplete: "off", spellcheck: "false", ...extra });
  input.value = value;
  const wrap = h("div", { class: "field" }, [
    h("label", { for: id, text: label }),
    input,
  ]);
  return { wrap, input };
}

export function createStatus(id) {
  const el = h("p", { id, class: "status", role: "status", "aria-live": "polite" });
  return {
    el,
    set(message, tone = "neutral", force = false) {
      const next = message || "";
      const same = el.textContent === next && el.dataset.tone === tone;
      if (same && !force) return;
      el.dataset.tone = tone;
      if (same) {
        el.textContent = "";
        window.requestAnimationFrame(() => {
          el.textContent = next;
        });
        return;
      }
      el.textContent = next;
    },
  };
}

export function markInvalid(field, invalid, messageId) {
  if (!field) return;
  if (messageId) field.setAttribute("aria-errormessage", messageId);
  if (invalid) field.setAttribute("aria-invalid", "true");
  else field.removeAttribute("aria-invalid");
}

const COPY_ERROR = "Clipboard access is unavailable. Select the output and copy it manually.";

function copyWithSelection(text) {
  const area = document.createElement("textarea");
  area.value = text;
  area.className = "copy-sink";
  area.readOnly = true;
  area.tabIndex = -1;
  area.setAttribute("aria-hidden", "true");
  document.body.append(area);
  area.focus({ preventScroll: true });
  area.select();
  area.setSelectionRange(0, text.length);
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  area.remove();
  return copied;
}

export async function copyText(text) {
  if (!text) return { ok: false, error: "Nothing to copy." };
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    } catch {
      // The selection fallback still runs inside this click.
    }
  }
  if (copyWithSelection(text)) return { ok: true };
  return { ok: false, error: COPY_ERROR };
}

export function copyButton(getText, status, label = "Copy output") {
  const labelNode = h("span", { text: label });
  const live = h("span", { class: "visually-hidden", "aria-live": "polite" });
  let timer = 0;
  const control = h("button", {
    type: "button",
    class: "btn",
    onclick: async () => {
      window.clearTimeout(timer);
      const result = await copyText(getText());
      if (result.ok) {
        labelNode.textContent = "Copied";
        live.textContent = "";
        window.requestAnimationFrame(() => {
          live.textContent = "Copied.";
        });
        timer = window.setTimeout(() => {
          labelNode.textContent = label;
        }, 1600);
        return;
      }
      labelNode.textContent = label;
      live.textContent = "";
      status.set(result.error, "error", true);
    },
  }, [labelNode]);
  return h("span", { class: "copy-slot" }, [control, live]);
}

export function onSubmitKey(target, action) {
  target.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      action();
    }
  });
}

export function listen(target, type, handler, bag) {
  target.addEventListener(type, handler);
  bag.push(() => target.removeEventListener(type, handler));
}

export function disposeAll(bag) {
  return () => {
    for (const fn of bag) fn();
  };
}

export function debounce(fn, wait, bag) {
  let timer = 0;
  const cancel = () => window.clearTimeout(timer);
  bag?.push(cancel);
  const wrapped = (...args) => {
    cancel();
    timer = window.setTimeout(() => fn(...args), wait);
  };
  wrapped.cancel = cancel;
  return wrapped;
}
