import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { tools } from "../js/tools/registry.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...walk(path));
    else files.push(path);
  }
  return files;
}

test("registers every utility with a mountable view", () => {
  assert.deepEqual(
    tools.map((tool) => tool.id),
    ["json", "base64", "uuid", "hash", "time", "url", "jwt", "regex", "text", "color"],
  );
  for (const tool of tools) {
    assert.equal(typeof tool.mount, "function");
    assert.equal(typeof tool.label, "string");
    assert.equal(typeof tool.description, "string");
  }
});

test("ships a static page with local assets only", () => {
  const html = readFileSync(join(root, "index.html"), "utf8");
  assert.match(html, /DevKit — Everyday Developer Utilities/);
  assert.match(html, /href="css\/styles\.css"/);
  assert.match(html, /src="js\/app\.js"/);
  assert.match(html, /src="js\/theme-init\.js"/);
  assert.match(html, /type="module"/);
  assert.match(html, /Content-Security-Policy/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  const license = readFileSync(join(root, "LICENSE"), "utf8");
  assert.match(license, /MIT License/);
  assert.match(license, /Permission is hereby granted/);
  const readme = readFileSync(join(root, "README.md"), "utf8");
  assert.match(readme, /Grok Build/);
  assert.match(readme, /MLH Global Hack Week/);
  assert.match(readme, /Privacy/);
  assert.match(readme, /docs\/screenshots\/json-dark\.png/);
  for (const name of ["json-dark.png", "jwt-dark.png", "color-light.png", "mobile.png"]) {
    assert.ok(statSync(join(root, "docs/screenshots", name)).size > 1000);
  }
});

test("keeps tool code free of eval, HTML injection, and network calls", () => {
  const files = walk(join(root, "js"));
  const patterns = [
    ["eval", /\beval\s*\(/],
    ["Function", /\bnew\s+Function\s*\(/],
    ["innerHTML", /\.innerHTML\b/],
    ["outerHTML", /\.outerHTML\b/],
    ["insertAdjacentHTML", /insertAdjacentHTML/],
    ["document.write", /document\.write/],
    ["fetch", /\bfetch\s*\(/],
    ["XMLHttpRequest", /\bXMLHttpRequest\b/],
    ["sendBeacon", /sendBeacon/],
  ];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const [name, pattern] of patterns) {
      assert.equal(pattern.test(text), false, `${file} contains ${name}`);
    }
    const storesData = text.includes("localStorage");
    const themeFile = file.endsWith(`${join("js", "theme.js")}`) || file.endsWith("theme-init.js");
    if (storesData) assert.equal(themeFile, true, `${file} uses localStorage`);
  }
  const uuid = readFileSync(join(root, "js/tools/uuid.js"), "utf8");
  assert.match(uuid, /randomUUID/);
  assert.match(uuid, /getRandomValues/);
  const hash = readFileSync(join(root, "js/tools/hash.js"), "utf8");
  assert.match(hash, /subtle\.digest/);
  const jwt = readFileSync(join(root, "js/tools/jwt.js"), "utf8");
  assert.match(jwt, /verified: false/);
  assert.match(jwt, /not checked/);
});
