namespace Playhub.Shared;

// Eternal Core 3.4.6: written by Source/tools/sign-helper.mjs in the release workflow (CORE_HELPER_SIGNING_KEY): the signature
// of this release's Windows updates helper script and its version (CoreHelperKey.cs, HelperSelfUpdate). Empty in a local
// or test build: the task then keeps the script it carries. Never edit by hand.
internal static class CoreHelperSignature
{
	internal const int Version = 0;
	internal const string Value = "";
}
