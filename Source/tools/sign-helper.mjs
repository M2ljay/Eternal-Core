#!/usr/bin/env node
// Eternal Core 3.4.6: signs this release's SYSTEM Windows updates helper script in the release workflow.
//
//   CORE_HELPER_SIGNING_KEY=<PKCS#8 PEM> [CORE_HELPER_REQUIRE=1] node Source/tools/sign-helper.mjs [--payload-out <file>]
//
// Builds the signed bytes from Source/Shared/WindowsUpdateHelper.cs (version and script, as HelperSelfUpdate.Payload),
// checks the key matches CoreHelperKey.PublicKey, signs (ECDSA P-256, SHA-256, IEEE P1363 r||s) and writes the signature
// and version into Source/Shared/CoreHelperSignature.cs before the agent is built. Without the secret: a plain build stays
// unsigned (the task keeps its own script); with CORE_HELPER_REQUIRE=1 (a release run) it fails.
import { createPrivateKey, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { configuredPublicKey, eccPublicBlob, helperPayload } from "./helper-signing.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const helper = `${root}Source/Shared/WindowsUpdateHelper.cs`, keyFile = `${root}Source/Shared/CoreHelperKey.cs`, signatureFile = `${root}Source/Shared/CoreHelperSignature.cs`;
const require = process.env.CORE_HELPER_REQUIRE === "1" || process.argv.includes("--require");
const fail = message => { console.log(`::error::${message}`); console.error(message); process.exit(1); };

const { version, payload } = helperPayload(helper);
const at = process.argv.indexOf("--payload-out");
if (at > 0 && process.argv[at + 1]) writeFileSync(process.argv[at + 1], payload);

const pem = (process.env.CORE_HELPER_SIGNING_KEY || "").trim();
const configured = configuredPublicKey(keyFile);
if (!pem) {
  if (require) fail("CORE_HELPER_SIGNING_KEY is not set: a release must carry a signed Windows updates helper (docs/eternal/WINDOWS-UPDATES.md, \"The helper updates itself\").");
  console.log(`Windows updates helper ${version}: no signing key, unsigned build (the task keeps the script it carries).`);
  process.exit(0);
}
if (configured.startsWith("REPLACE")) fail("Source/Shared/CoreHelperKey.cs still holds REPLACE_WITH_PUBLIC_KEY: put the public key from Source/tools/new-helper-key.mjs there.");
let key;
// A secret pasted from a phone can lose its line breaks or gain spaces: rebuild a clean PKCS#8 PEM from the base64
// between the markers (or from bare base64) before reading it.
function normalizePem(text) {
  const raw = String(text ?? "").replace(/\r/g, "").trim();
  const body = raw.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "").replace(/-----END [A-Z ]*PRIVATE KEY-----/, "").replace(/[^A-Za-z0-9+/=]/g, "");
  const label = /-----BEGIN EC PRIVATE KEY-----/.test(raw) ? "EC PRIVATE KEY" : "PRIVATE KEY";
  return `-----BEGIN ${label}-----\n${(body.match(/.{1,64}/g) ?? []).join("\n")}\n-----END ${label}-----\n`;
}
try { key = createPrivateKey(pem); } catch {
  try { key = createPrivateKey(normalizePem(pem)); } catch { fail("CORE_HELPER_SIGNING_KEY is not a readable PEM private key."); }
}
if (eccPublicBlob(key) !== configured) fail("CORE_HELPER_SIGNING_KEY does not match the public key in Source/Shared/CoreHelperKey.cs.");
const signature = sign("sha256", payload, { key, dsaEncoding: "ieee-p1363" }).toString("base64");

const crlf = readFileSync(signatureFile, "utf8").includes("\r\n");
let text = readFileSync(signatureFile, "utf8").replace(/\r\n/g, "\n");
const before = text;
text = text.replace(/internal const int Version = \d+;/, `internal const int Version = ${version};`)
  .replace(/internal const string Value = "[^"]*";/, `internal const string Value = "${signature}";`);
if (text === before && !before.includes(signature)) fail(`Could not write ${signatureFile}.`);
writeFileSync(signatureFile, crlf ? text.replace(/\n/g, "\r\n") : text);
console.log(`Windows updates helper ${version} signed (${payload.length} bytes).`);
