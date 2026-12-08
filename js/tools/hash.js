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

export const id = "hash";
export const label = "Hash";
export const title = "Hash";
export const description = "SHA-256 and SHA-512 digests of text, computed with Web Crypto.";
export const SAMPLE_TEXT = "abc";
export const SHA256_ABC = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hashText(text, algorithm) {
  if (typeof text !== "string") return { ok: false, error: "Input must be text." };
  const limited = checkLength(text);
  if (!limited.ok) return limited;
  if (algorithm !== "SHA-256" && algorithm !== "SHA-512") {
    return { ok: false, error: "Choose SHA-256 or SHA-512." };
  }
  if (!globalThis.crypto?.subtle?.digest) {
    return { ok: false, error: "Web Crypto is unavailable. Open DevKit on localhost or HTTPS." };
  }
  if (unpairedSurrogate(text)) {
    return { ok: false, error: "The text contains an unpaired Unicode surrogate, so it cannot be hashed as UTF-8." };
  }
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest(algorithm, bytes);
  return { ok: true, algorithm, hex: toHex(digest), bytes: bytes.length };
}

export async function hashBoth(text) {
  const sha256 = await hashText(text, "SHA-256");
  if (!sha256.ok) return sha256;
  const sha512 = await hashText(text, "SHA-512");
  if (!sha512.ok) return sha512;
  return { ok: true, bytes: sha256.bytes, sha256: sha256.hex, sha512: sha512.hex };
}

export function mount(container, ctx) {
  const bag = [];
  const status = createStatus("hash-status");
  const input = fieldTextarea({
    id: "hash-input",
    label: "Text",
    placeholder: "Text to hash",
    rows: 8,
  });
  input.textarea.setAttribute("aria-describedby", "hash-status");

  function block(name, elementId) {
    const code = h("code", { id: elementId, class: "mono-block", text: "—" });
    return {
      code,
      wrap: h("section", {}, [
        h("h3", { text: name }),
        code,
        copyButton(() => (code.textContent === "—" ? "" : code.textContent), status, `Copy ${name}`),
      ]),
    };
  }

  const sha256 = block("SHA-256", "hash-sha256");
  const sha512 = block("SHA-512", "hash-sha512");
  let ticket = 0;

  function clearDigests() {
    sha256.code.textContent = "—";
    sha512.code.textContent = "—";
  }

  async function compute() {
    schedule.cancel();
    const mine = ++ticket;
    const text = input.textarea.value;
    let result;
    try {
      result = await hashBoth(text);
    } catch (error) {
      if (mine !== ticket) return;
      clearDigests();
      markInvalid(input.textarea, true, "hash-status");
      status.set(error instanceof Error ? error.message : "The digest could not be computed.", "error");
      return;
    }
    if (mine !== ticket) return;
    if (!result.ok) {
      clearDigests();
      markInvalid(input.textarea, true, "hash-status");
      status.set(result.error, "error");
      return;
    }
    markInvalid(input.textarea, false, "hash-status");
    sha256.code.textContent = result.sha256;
    sha512.code.textContent = result.sha512;
    const label = result.bytes === 1 ? "byte" : "bytes";
    if (text === SAMPLE_TEXT && result.sha256 === SHA256_ABC) {
      status.set(`SHA-256 matches the published test vector for “abc”. ${result.bytes} UTF-8 ${label}.`, "ok");
      return;
    }
    const subject = text.length === 0 ? "empty text" : `${result.bytes} UTF-8 ${label}`;
    status.set(`SHA-256 and SHA-512 of ${subject}.`, "ok");
  }

  const schedule = debounce(() => { compute(); }, 80, bag);

  const view = h("article", { class: "tool", "aria-labelledby": "tool-title" }, [
    toolHeader({ index: ctx.index, id, title, description }),
    toolbar([
      button("Sample", { onClick: () => { input.textarea.value = SAMPLE_TEXT; compute(); } }),
      button("Clear", {
        onClick: () => {
          schedule.cancel();
          ticket += 1;
          input.textarea.value = "";
          clearDigests();
          markInvalid(input.textarea, false, "hash-status");
          status.set("Enter text, including empty text. Digests stay in this tab until you clear them.");
          input.textarea.focus();
        },
      }),
    ]),
    h("p", { class: "hint", text: "The digest covers the UTF-8 bytes of the text. Nothing is sent to a server." }),
    input.wrap,
    h("div", { class: "digest two" }, [sha256.wrap, sha512.wrap]),
    status.el,
  ]);

  input.textarea.addEventListener("input", schedule);
  bag.push(() => input.textarea.removeEventListener("input", schedule));
  container.replaceChildren(view);
  status.set("Enter text, including empty text. Digests stay in this tab until you clear them.");
  return disposeAll(bag);
}
