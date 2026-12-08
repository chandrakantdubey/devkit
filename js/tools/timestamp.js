import { checkLength } from "../limits.js";
import {
  h,
  button,
  toolbar,
  toolHeader,
  fieldInput,
  createStatus,
  copyButton,
  debounce,
  disposeAll,
  markInvalid,
} from "../ui.js";

export const id = "time";
export const label = "Time";
export const title = "Unix time";
export const description = "Convert Unix timestamps to calendar dates and back.";
export const SAMPLE_SECONDS = "1700000000";

const ISO_PATTERN = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

export function describeDate(date) {
  const unixMilliseconds = date.getTime();
  return {
    isoUtc: date.toISOString(),
    unixMilliseconds,
    unixSeconds: Math.floor(unixMilliseconds / 1000),
    local: new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeStyle: "long" }).format(date),
  };
}

export function fromUnix(raw, unit) {
  if (typeof raw !== "string") return { ok: false, error: "Input must be text." };
  const limited = checkLength(raw);
  if (!limited.ok) return limited;
  if (unit !== "s" && unit !== "ms") return { ok: false, error: "Choose seconds or milliseconds." };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, empty: true, error: "Enter a Unix timestamp or an ISO 8601 date." };
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
    return { ok: false, error: "Use a numeric Unix timestamp. For a calendar time, use the ISO field." };
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return { ok: false, error: "That timestamp is not a finite number." };
  const unixMilliseconds = unit === "ms" ? value : value * 1000;
  if (Math.abs(unixMilliseconds) > 8.64e15) {
    return { ok: false, error: "That timestamp is outside the range JavaScript can represent." };
  }
  const date = new Date(unixMilliseconds);
  if (Number.isNaN(date.getTime())) return { ok: false, error: "That timestamp is not a valid date." };
  const fractional = /[.eE]/.test(trimmed);
  const precisionDropped = fractional && date.getTime() !== unixMilliseconds;
  return { ok: true, precisionDropped, ...describeDate(date) };
}

export function fromIso(raw) {
  if (typeof raw !== "string") return { ok: false, error: "Input must be text." };
  const limited = checkLength(raw);
  if (!limited.ok) return limited;
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, empty: true, error: "Enter a Unix timestamp or an ISO 8601 date." };
  if (!ISO_PATTERN.test(trimmed)) {
    return { ok: false, error: "Use an ISO date such as 2026-12-08T12:00:00Z or 2026-12-08T17:30." };
  }
  const normalized = trimmed.replace(" ", "T");
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return { ok: false, error: "That date is not valid." };
  const hasZone = /(?:Z|[+-]\d{2}:\d{2})$/.test(normalized);
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(normalized);
  let assumption = "A time with no zone is read as local time.";
  if (hasZone) assumption = "The zone written in the input was used.";
  if (dateOnly) assumption = "A date with no time is read as midnight UTC.";
  const fraction = normalized.match(/\.(\d+)/);
  if (fraction && /[^0]/.test(fraction[1].slice(3))) {
    assumption += " Digits after milliseconds were dropped.";
  }
  if (/T24:00(?::00(?:\.0+)?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(normalized)) {
    assumption += " 24:00 was normalized to midnight on the next day.";
  }
  return { ok: true, assumption, ...describeDate(date) };
}

export function nowParts() {
  return describeDate(new Date());
}

export function mount(container, ctx) {
  const bag = [];
  const status = createStatus("time-status");
  const unix = fieldInput({ id: "time-unix", label: "Unix timestamp" });
  const iso = fieldInput({ id: "time-iso", label: "ISO 8601" });
  const unit = h("select", { id: "time-unit" }, [
    h("option", { value: "s", text: "Seconds", selected: true }),
    h("option", { value: "ms", text: "Milliseconds" }),
  ]);
  unix.input.setAttribute("inputmode", "decimal");
  unix.input.setAttribute("aria-describedby", "time-status");
  iso.input.setAttribute("aria-describedby", "time-status");

  function stat(label) {
    const value = h("dd", { text: "—" });
    return { value, wrap: h("div", {}, [h("dt", { text: label }), value]) };
  }
  const utc = stat("UTC");
  const local = stat("Local");
  const seconds = stat("Seconds");
  const millis = stat("Milliseconds");
  let lock = false;

  function resetResults() {
    for (const item of [utc, local, seconds, millis]) item.value.textContent = "—";
  }

  function show(result, note) {
    utc.value.textContent = result.isoUtc;
    local.value.textContent = result.local;
    seconds.value.textContent = String(result.unixSeconds);
    millis.value.textContent = String(result.unixMilliseconds);
    status.set(note, "ok");
  }

  function applyUnix() {
    onIso.cancel();
    if (lock) return;
    const result = fromUnix(unix.input.value, unit.value);
    if (!result.ok) {
      resetResults();
      markInvalid(unix.input, !result.empty, "time-status");
      markInvalid(iso.input, false, "time-status");
      status.set(result.error, result.empty ? "neutral" : "error");
      return;
    }
    markInvalid(unix.input, false, "time-status");
    markInvalid(iso.input, false, "time-status");
    lock = true;
    iso.input.value = result.isoUtc;
    lock = false;
    const base = unit.value === "ms" ? "Read as milliseconds." : "Read as seconds.";
    show(result, result.precisionDropped ? `${base} Sub-millisecond precision was dropped.` : base);
  }

  function applyIso() {
    onUnix.cancel();
    if (lock) return;
    const result = fromIso(iso.input.value);
    if (!result.ok) {
      resetResults();
      markInvalid(iso.input, !result.empty, "time-status");
      markInvalid(unix.input, false, "time-status");
      status.set(result.error, result.empty ? "neutral" : "error");
      return;
    }
    markInvalid(iso.input, false, "time-status");
    markInvalid(unix.input, false, "time-status");
    lock = true;
    if (result.unixMilliseconds % 1000 === 0) {
      unix.input.value = String(result.unixSeconds);
      unit.value = "s";
    } else {
      unix.input.value = String(result.unixMilliseconds);
      unit.value = "ms";
    }
    lock = false;
    show(result, result.assumption);
  }

  function showNow() {
    onUnix.cancel();
    onIso.cancel();
    markInvalid(unix.input, false, "time-status");
    markInvalid(iso.input, false, "time-status");
    const result = nowParts();
    lock = true;
    unix.input.value = String(result.unixMilliseconds);
    unit.value = "ms";
    iso.input.value = result.isoUtc;
    lock = false;
    show(result, "Current time on this device.");
  }

  const onUnix = debounce(applyUnix, 120, bag);
  const onIso = debounce(applyIso, 120, bag);
  unix.input.addEventListener("input", onUnix);
  iso.input.addEventListener("input", onIso);
  unit.addEventListener("change", applyUnix);
  bag.push(() => {
    unix.input.removeEventListener("input", onUnix);
    iso.input.removeEventListener("input", onIso);
    unit.removeEventListener("change", applyUnix);
  });

  const view = h("article", { class: "tool", "aria-labelledby": "tool-title" }, [
    toolHeader({ index: ctx.index, id, title, description }),
    toolbar([
      button("Now", { variant: "primary", onClick: showNow }),
      button("Sample", {
        onClick: () => {
          onUnix.cancel();
          onIso.cancel();
          lock = true;
          unix.input.value = SAMPLE_SECONDS;
          unit.value = "s";
          lock = false;
          applyUnix();
        },
      }),
      button("Clear", {
        onClick: () => {
          onUnix.cancel();
          onIso.cancel();
          lock = true;
          unix.input.value = "";
          iso.input.value = "";
          unit.value = "s";
          lock = false;
          resetResults();
          markInvalid(unix.input, false, "time-status");
          markInvalid(iso.input, false, "time-status");
          status.set("Enter a Unix timestamp or an ISO 8601 date. Nothing is saved.");
          unix.input.focus();
        },
      }),
    ]),
    h("div", { class: "row" }, [
      unix.wrap,
      h("label", { class: "inline-field" }, [h("span", { text: "Unit" }), unit]),
      iso.wrap,
    ]),
    h("dl", { class: "stats prose" }, [utc.wrap, local.wrap, seconds.wrap, millis.wrap]),
    h("div", { class: "tool-foot" }, [
      status.el,
      copyButton(() => (
        utc.value.textContent === "—"
          ? ""
          : `UTC: ${utc.value.textContent}\nLocal: ${local.value.textContent}\nSeconds: ${seconds.value.textContent}\nMilliseconds: ${millis.value.textContent}`
      ), status, "Copy result"),
    ]),
  ]);

  container.replaceChildren(view);
  status.set("Enter a Unix timestamp or an ISO 8601 date. Nothing is saved.");
  return disposeAll(bag);
}
