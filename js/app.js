import { tools } from "./tools/registry.js";
import { applyTheme, readStoredTheme, storeTheme } from "./theme.js";
import { h } from "./ui.js";

const nav = document.querySelector("#tool-nav");
const workspace = document.querySelector("#workspace");
const themeInputs = document.querySelectorAll('input[name="theme"]');

let cleanup = () => {};
let focusHeading = false;

function currentTool() {
  const id = location.hash.replace(/^#/, "").split("?")[0];
  return tools.find((tool) => tool.id === id) ?? tools[0];
}

function shortcutFor(index) {
  return index === 9 ? "0" : String(index + 1);
}

function renderNav(activeId) {
  if (nav.childElementCount !== tools.length) {
    nav.replaceChildren(...tools.map((tool, index) => {
      const link = h("a", {
        class: "nav-link",
        href: `#${tool.id}`,
        "aria-keyshortcuts": shortcutFor(index),
      }, [
        h("span", { class: "nav-num", text: String(index + 1).padStart(2, "0") }),
        h("span", { text: tool.label }),
      ]);
      link.dataset.tool = tool.id;
      return link;
    }));
  }
  for (const link of nav.querySelectorAll("a")) {
    const current = link.dataset.tool === activeId;
    if (current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
    link.tabIndex = current ? 0 : -1;
    if (current) link.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

function activate(tool) {
  cleanup();
  cleanup = () => {};
  if (location.hash !== `#${tool.id}`) history.replaceState(null, "", `#${tool.id}`);
  renderNav(tool.id);
  document.title = `${tool.label} — DevKit`;
  try {
    const dispose = tool.mount(workspace, { index: tools.indexOf(tool) + 1 });
    if (typeof dispose === "function") cleanup = dispose;
  } catch (error) {
    console.error(error);
    workspace.replaceChildren(h("p", {
      class: "status",
      role: "alert",
      dataset: { tone: "error" },
      text: "This tool could not be opened.",
    }));
  }
  if (focusHeading) {
    focusHeading = false;
    const heading = workspace.querySelector("#tool-title");
    heading?.focus({ focusVisible: true });
  }
}

const storedTheme = readStoredTheme();
applyTheme(storedTheme);
for (const input of themeInputs) {
  input.checked = input.value === storedTheme;
  input.addEventListener("change", () => {
    if (!input.checked) return;
    applyTheme(storeTheme(input.value));
  });
}

const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
colorScheme.addEventListener("change", () => {
  if (readStoredTheme() === "system") applyTheme("system");
});

window.addEventListener("hashchange", () => activate(currentTool()));

document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
  const active = document.activeElement;
  const typing = active && (
    active.tagName === "INPUT"
    || active.tagName === "TEXTAREA"
    || active.tagName === "SELECT"
    || active.isContentEditable
  );
  if (typing) return;
  const index = event.key === "0" ? 9 : (event.key >= "1" && event.key <= "9" ? Number(event.key) - 1 : -1);
  if (index < 0 || !tools[index]) return;
  event.preventDefault();
  focusHeading = true;
  const nextHash = `#${tools[index].id}`;
  if (location.hash === nextHash) {
    workspace.querySelector("#tool-title")?.focus({ focusVisible: true });
    focusHeading = false;
    return;
  }
  location.hash = nextHash;
});

function moveNav(next, links) {
  links.forEach((link, index) => {
    link.tabIndex = index === next ? 0 : -1;
  });
  links[next].focus();
  links[next].scrollIntoView({ block: "nearest", inline: "nearest" });
}

nav.addEventListener("keydown", (event) => {
  const keys = ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"];
  if (!keys.includes(event.key)) return;
  const links = [...nav.querySelectorAll("a")];
  const current = links.indexOf(document.activeElement);
  if (current === -1) return;
  const horizontal = nav.getAttribute("aria-orientation") === "horizontal";
  if (horizontal && (event.key === "ArrowUp" || event.key === "ArrowDown")) return;
  if (!horizontal && (event.key === "ArrowLeft" || event.key === "ArrowRight")) return;
  event.preventDefault();
  let next = current;
  if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (current + 1) % links.length;
  if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (current - 1 + links.length) % links.length;
  if (event.key === "Home") next = 0;
  if (event.key === "End") next = links.length - 1;
  moveNav(next, links);
});

const compactNav = window.matchMedia("(max-width: 760px)");
function syncNavOrientation() {
  nav.setAttribute("aria-orientation", compactNav.matches ? "horizontal" : "vertical");
}
syncNavOrientation();
compactNav.addEventListener("change", syncNavOrientation);

activate(currentTool());
