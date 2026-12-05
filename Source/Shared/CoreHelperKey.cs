using System;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Eternal Core 3.4.6 (docs/eternal/WINDOWS-UPDATES.md, "The helper updates itself"): the SYSTEM helper's script can be
// replaced without the desktop, and only by a script signed in Core's release build. The registered task carries this
// public key (ECDSA P-256, as a Windows ECCPUBLICBLOB, base64) in its fixed bootstrap; Core's agent hands the task the
// signed script of its own release (WindowsUpdateHelper.SignedPayload, signature CoreHelperSignature.Value); the task
// verifies it with ECDsaCng, never accepts a version lower than the highest it has accepted (kept in its protected
// folder), keeps the accepted copy there and runs it. Anything else: the last accepted copy, else the script inside the
// task. Nothing unsigned ever runs as SYSTEM.
//
// The private key exists only as the CORE_HELPER_SIGNING_KEY secret of the release workflow (Source/tools/sign-helper.mjs).
// Source/tools/new-helper-key.mjs makes a key pair and prints this value. Until it is set, every build is unsigned and the task
// keeps its embedded script.
internal static class CoreHelperKey
{
	internal const string PublicKey = "RUNTMSAAAAAnRSpwDP3ft/MDjOLo2T7+/RxbPNyC5y2YuBWeWXvih+Bo2gNrV8/MjTuLrvB38o1HzIrmkJ3qNVbU85YqnUOn";

	internal static bool Configured => IsBlob(PublicKey);

	// BCRYPT_ECCKEY_BLOB for a P-256 public key: magic "ECS1" (0x31534345), key length 32, then X and Y.
	internal static bool IsBlob(string? value)
	{
		try
		{
			byte[] blob = Convert.FromBase64String(value ?? "");
			return blob.Length == 72 && BitConverter.ToUInt32(blob, 0) == 0x31534345 && BitConverter.ToUInt32(blob, 4) == 32;
		}
		catch (FormatException) { return false; }
	}
}

internal static class HelperSelfUpdate
{
	internal const string Header = "core-helper-v1";
	internal const string SignedFileName = "helper-signed.txt";
	internal const string SignatureFileName = "helper-signed.sig";

	// What is signed: the header, the script's version and the script with LF line ends (the same bytes whatever the
	// checkout's line ends; Source/tools/sign-helper.mjs builds it from WindowsUpdateHelper.cs the same way).
	internal static string Payload(int version, string body) => Header + "\n" + version.ToString(System.Globalization.CultureInfo.InvariantCulture) + "\n" + body.Replace("\r\n", "\n");

	internal static (int Version, string Body)? Parse(string? payload)
	{
		Match match = Regex.Match(payload ?? "", @"\A" + Header + @"\n(\d{1,6})\n", RegexOptions.CultureInvariant);
		return match.Success ? (int.Parse(match.Groups[1].Value, System.Globalization.CultureInfo.InvariantCulture), payload![match.Length..]) : null;
	}

	// The task's check, in C# (the task does it with ECDsaCng in Windows PowerShell): an IEEE P1363 signature (r||s) over
	// SHA-256 of the payload's bytes, by the key in the ECCPUBLICBLOB. Null when anything is wrong.
	internal static (int Version, string Body)? Verify(byte[] payload, string? signatureBase64, string publicKeyBlob)
	{
		if (!CoreHelperKey.IsBlob(publicKeyBlob) || payload.Length > 1024 * 1024) return null;
		try
		{
			byte[] blob = Convert.FromBase64String(publicKeyBlob), signature = Convert.FromBase64String((signatureBase64 ?? "").Trim());
			using ECDsa key = ECDsa.Create(new ECParameters { Curve = ECCurve.NamedCurves.nistP256, Q = new ECPoint { X = blob[8..40], Y = blob[40..72] } });
			if (!key.VerifyData(payload, signature, HashAlgorithmName.SHA256)) return null;
			return Parse(new UTF8Encoding(false, true).GetString(payload));
		}
		catch (Exception error) when (error is FormatException or CryptographicException or ArgumentException or DecoderFallbackException) { return null; }
	}

	// Which script the task runs (the loader in WindowsUpdateHelper.Loader does exactly this). `stored`: the highest
	// version it has accepted (its protected folder); `kept`: the version of the accepted copy kept there, when its
	// signature still checks; `offered`: the version Core's agent handed over, when its signature checks. Never lower than
	// the script inside the task or than anything accepted before (a signed older release replayed is refused).
	internal static (string Run, int? Store) Choose(int embedded, int? stored, int? kept, int? offered)
	{
		int floor = Math.Max(embedded, stored ?? 0);
		int? best = kept is int k && k >= floor ? k : null;
		string run = best is null ? "embedded" : "kept";
		int? store = null;
		if (offered is int o && o >= floor && (best is null || o >= best)) { run = "offered"; best = o; store = o; }
		return best is int b && b >= embedded ? (run, store) : ("embedded", store);
	}

	// What Core's agent hands the task: its own release's signed script, or nothing in an unsigned build.
	internal static (byte[] Payload, string Signature)? Offer()
	{
		if (!CoreHelperKey.Configured || CoreHelperSignature.Value.Length == 0 || CoreHelperSignature.Version != WindowsUpdateHelper.Version) return null;
		return (new UTF8Encoding(false).GetBytes(Payload(WindowsUpdateHelper.Version, WindowsUpdateHelper.Body)), CoreHelperSignature.Value);
	}
}
