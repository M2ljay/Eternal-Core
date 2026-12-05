#!/usr/bin/env node
// Eternal Core 3.4.6: makes the key pair that signs the SYSTEM Windows updates helper's script.
//
//   node Source/tools/new-helper-key.mjs <path for the private key .pem>
//
// Writes the private key (PKCS#8 PEM, file mode 600) to the path given, never to the console, and prints the public key:
// the ECCPUBLICBLOB value for Source/Shared/CoreHelperKey.cs (PublicKey, replacing REPLACE_WITH_PUBLIC_KEY), plus SPKI
// for reference. Then: put the PEM's whole content in the repository secret CORE_HELPER_SIGNING_KEY, commit the public
// key, and keep or destroy the file (it is never needed by Core itself). A new key needs Quiet Windows' Apply again on
// each PC (the task carries the public key), so make it once.
import { generateKeyPairSync } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { eccPublicBlob } from "./helper-signing.mjs";

const out = process.argv[2];
if (!out) { console.error("Usage: node Source/tools/new-helper-key.mjs <path for the private key .pem>"); process.exit(2); }
if (existsSync(out)) { console.error(`${out} already exists; refusing to overwrite a key.`); process.exit(2); }
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
writeFileSync(out, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600, flag: "wx" });
console.log(`Private key written to ${out} (PKCS#8 PEM). Put its whole content in the secret CORE_HELPER_SIGNING_KEY.`);
console.log("");
console.log("Source/Shared/CoreHelperKey.cs, PublicKey (Windows ECCPUBLICBLOB, base64):");
console.log(eccPublicBlob(publicKey));
console.log("");
console.log("SPKI (DER, base64), for reference:");
console.log(publicKey.export({ type: "spki", format: "der" }).toString("base64"));
