// Eternal Core 3.4.6: shared by new-helper-key.mjs and sign-helper.mjs (docs/eternal/WINDOWS-UPDATES.md, "The helper
// updates itself"). Node's own crypto only.
import { createPublicKey } from "node:crypto";
import { readFileSync } from "node:fs";

// The Windows ECCPUBLICBLOB (BCRYPT_ECCKEY_BLOB, magic "ECS1", key length 32, X, Y) of a P-256 key, base64: what the
// task's ECDsaCng imports and what Source/Shared/CoreHelperKey.cs holds.
export function eccPublicBlob(key) {
  const jwk = (key?.type === "public" ? key : createPublicKey(key)).export({ format: "jwk" });
  if (jwk.kty !== "EC" || jwk.crv !== "P-256") throw new Error("Not an ECDSA P-256 key.");
  const x = Buffer.from(jwk.x, "base64url"), y = Buffer.from(jwk.y, "base64url");
  if (x.length !== 32 || y.length !== 32) throw new Error("Unexpected P-256 point size.");
  const header = Buffer.alloc(8);
  header.writeUInt32LE(0x31534345, 0);
  header.writeUInt32LE(32, 4);
  return Buffer.concat([header, x, y]).toString("base64");
}

// The signed bytes, exactly as HelperSelfUpdate.Payload builds them in C#: "core-helper-v1\n<version>\n<body, LF>". The
// body is WindowsUpdateHelper.Body: the raw string between `internal const string Body = """"` and `"""";`.
export function helperPayload(sourcePath) {
  const source = readFileSync(sourcePath, "utf8").replace(/\r\n/g, "\n");
  const version = /internal const int Version = (\d+);/.exec(source);
  const open = 'internal const string Body = """"\n', start = source.indexOf(open);
  const end = start < 0 ? -1 : source.indexOf('\n"""";', start + open.length);
  if (!version || start < 0 || end < 0) throw new Error(`Could not read the helper script from ${sourcePath}.`);
  return { version: Number(version[1]), payload: Buffer.from(`core-helper-v1\n${version[1]}\n${source.slice(start + open.length, end)}`, "utf8") };
}

export function configuredPublicKey(keyFile) {
  const match = /internal const string PublicKey = "([^"]*)";/.exec(readFileSync(keyFile, "utf8"));
  if (!match) throw new Error(`No PublicKey constant in ${keyFile}.`);
  return match[1];
}
