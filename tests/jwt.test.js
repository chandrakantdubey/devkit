import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import { SAMPLE_JWT, decodeJwt } from "../js/tools/jwt.js";

function segment(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

test("decodes the sample token without treating it as verified", () => {
  const result = decodeJwt(SAMPLE_JWT);
  assert.equal(result.ok, true);
  assert.equal(result.verified, false);
  assert.equal(result.algorithm, "HS256");
  assert.equal(result.header.typ, "JWT");
  assert.equal(result.payload.name, "John Doe");
  assert.equal(result.payload.sub, "1234567890");
  assert.equal(result.signaturePresent, true);
  assert.match(result.warning, /not checked/i);
});

test("still decodes a token after its signature changes", () => {
  const tampered = `${SAMPLE_JWT.slice(0, -4)}aaaa`;
  const result = decodeJwt(tampered);
  assert.equal(result.ok, true);
  assert.equal(result.verified, false);
  assert.equal(result.payload.name, "John Doe");

  const forged = `${segment({ alg: "HS256", typ: "JWT" })}.${segment({ admin: true })}.not-a-real-signature`;
  const forgedResult = decodeJwt(forged);
  assert.equal(forgedResult.ok, true);
  assert.equal(forgedResult.verified, false);
  assert.equal(forgedResult.payload.admin, true);
});

test("reports alg none and missing signatures", () => {
  const token = `${segment({ alg: "none", typ: "JWT" })}.${segment({ sub: "devkit" })}.`;
  const result = decodeJwt(`  ${token}  `);
  assert.equal(result.ok, true);
  assert.equal(result.verified, false);
  assert.equal(result.algorithm, "none");
  assert.equal(result.signaturePresent, false);
  assert.equal(result.payload.sub, "devkit");
});

test("rejects ambiguous and non-object JWTs", () => {
  const header = Buffer.from('{"alg":"none","alg":"HS256"}').toString("base64url");
  const payload = segment({ sub: "devkit" });
  const ambiguous = decodeJwt(`${header}.${payload}.sig`);
  assert.equal(ambiguous.ok, false);
  assert.equal(ambiguous.verified, undefined);
  assert.match(ambiguous.error, /repeats "alg"/);

  const escaped = Buffer.from('{"alg":"none","\\u0061lg":"HS256"}').toString("base64url");
  assert.match(decodeJwt(`${escaped}.${payload}.sig`).error, /repeats "alg"/);

  const nested = Buffer.from('{"alg":"HS256","jwk":{"kty":"oct","kty":"RSA"}}').toString("base64url");
  assert.match(decodeJwt(`${nested}.${payload}.sig`).error, /repeats "kty"/);

  const claims = segment({ role: "admin", role2: "user" });
  const repeatedClaim = Buffer.from('{"sub":"a","sub":"b"}').toString("base64url");
  assert.match(decodeJwt(`${segment({ alg: "none" })}.${repeatedClaim}.`).error, /payload repeats "sub"/);
  assert.equal(decodeJwt(`${segment({ alg: "none" })}.${claims}.`).ok, true);

  assert.match(decodeJwt(`${segment({ alg: "none" })}.${segment([1])}.`).error, /payload must be a JSON object/);
  assert.match(decodeJwt(`${segment({ alg: "HS256" })}.${Buffer.from("null").toString("base64url")}.sig`).error, /payload must be a JSON object/);
  assert.match(decodeJwt(`${segment({ alg: "HS256" })}.${Buffer.from('"text"').toString("base64url")}.sig`).error, /payload must be a JSON object/);
  assert.equal(decodeJwt(`${segment({ alg: "none" })}.${segment({ name: "café 🙂" })}.`).payload.name, "café 🙂");
  const proto = decodeJwt(`${segment({ alg: "none" })}.${Buffer.from('{"__proto__":{"admin":true}}').toString("base64url")}.`);
  assert.equal(proto.ok, true);
  assert.equal(proto.verified, false);
  assert.equal(proto.payload.admin, undefined);
  assert.equal(Object.prototype.admin, undefined);
});

test("rejects tokens that are not JWTs", () => {
  assert.equal(decodeJwt("").empty, true);
  assert.equal(decodeJwt("not-a-token").ok, false);
  assert.equal(decodeJwt("a.b").ok, false);
  assert.equal(decodeJwt("a.b.c.d").ok, false);
  assert.equal(decodeJwt(null).ok, false);
});
