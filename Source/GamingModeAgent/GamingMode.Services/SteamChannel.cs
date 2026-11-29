using System;
using System.IO;

namespace GamingMode.Services;

// Eternal Core 3.3.13 (item 13): Steam's client beta choice in Quick Access > Core > Power, beside Core's Steam update card.
//
// Steam keeps the client's channel in Steam\package\beta: no file is the stable channel, "publicbeta" Steam's public
// beta, anything else another branch. Steam's own picker in Settings is hidden while Core UI is on (it switches straight
// through Steam's updater, past Core's gate). Core's switch goes through the same job as "Update Steam now"
// (SteamUpdateJob): Steam closed, the client backed up (the backup includes package\beta, so a rollback restores the
// old channel too), the channel file written, Steam started and updated, the smoke test, a rollback on failure.
//
// Recommendation: Stable, unless Core has evidence a beta is safe. Core has no such evidence today (it checks
// Decky's compatibility only for the stable client's pending version), so a beta is "Not recommended: Core has not
// checked it with Decky". Switching always takes one confirmation; to a channel that is not recommended, two. Pure.
internal enum SteamChannel { Stable, Beta, Other }

internal enum SteamChannelAnswer { AlreadyThere, Go, Confirm, ConfirmNotRecommended, ConfirmNotRecommendedAgain, Unknown }

internal readonly record struct SteamChannelOption(string Id, bool Current, bool Recommended, string Reason);

internal static class SteamChannelPolicy
{
	internal const string PublicBeta = "publicbeta";
	internal const string BetaFile = "beta";

	internal static SteamChannel Channel(string? betaName)
	{
		string name = (betaName ?? "").Trim();
		if (name.Length == 0) return SteamChannel.Stable;
		return string.Equals(name, PublicBeta, StringComparison.OrdinalIgnoreCase) ? SteamChannel.Beta : SteamChannel.Other;
	}

	internal static string Id(SteamChannel channel) => channel switch { SteamChannel.Stable => "stable", SteamChannel.Beta => "beta", _ => "other" };

	internal static SteamChannel? Parse(string? id) => (id ?? "").Trim().ToLowerInvariant() switch
	{
		"stable" => SteamChannel.Stable,
		"beta" => SteamChannel.Beta,
		_ => null,
	};

	// betaChecked: Core has positive evidence that the beta works with the installed Decky (not available yet: false).
	internal static SteamChannelOption[] Options(SteamChannel current, bool betaChecked = false) => new[]
	{
		new SteamChannelOption("stable", current == SteamChannel.Stable, true, "stable-default"),
		new SteamChannelOption("beta", current == SteamChannel.Beta, betaChecked, betaChecked ? "beta-checked" : "beta-unchecked"),
	};

	internal static SteamChannelAnswer Decide(SteamChannel current, SteamChannel? target, int confirmations, bool betaChecked = false)
	{
		if (target is null) return SteamChannelAnswer.Unknown;
		if (target == current) return SteamChannelAnswer.AlreadyThere;
		bool recommended = target == SteamChannel.Stable || betaChecked;
		if (recommended) return confirmations >= 1 ? SteamChannelAnswer.Go : SteamChannelAnswer.Confirm;
		return confirmations >= 2 ? SteamChannelAnswer.Go : confirmations == 1 ? SteamChannelAnswer.ConfirmNotRecommendedAgain : SteamChannelAnswer.ConfirmNotRecommended;
	}

	internal static string Code(SteamChannelAnswer answer) => answer switch
	{
		SteamChannelAnswer.Confirm => "confirm",
		SteamChannelAnswer.ConfirmNotRecommended => "not-recommended",
		SteamChannelAnswer.ConfirmNotRecommendedAgain => "not-recommended-again",
		SteamChannelAnswer.AlreadyThere => "already",
		SteamChannelAnswer.Unknown => "unknown-channel",
		_ => "go",
	};

	// The channel file's content for a target: "publicbeta", or null (the file removed: stable).
	internal static string? FileContent(SteamChannel target) => target == SteamChannel.Beta ? PublicBeta : null;

	// Writes the channel inside the update job (after the backup). Answers false when it could not.
	internal static bool Write(string? steamRoot, SteamChannel target)
	{
		try
		{
			if (string.IsNullOrWhiteSpace(steamRoot) || target == SteamChannel.Other) return false;
			string folder = Path.Combine(steamRoot, "package");
			string path = Path.Combine(folder, BetaFile);
			string? content = FileContent(target);
			if (content is null) { if (File.Exists(path)) File.Delete(path); return true; }
			Directory.CreateDirectory(folder);
			File.WriteAllText(path, content);
			return true;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return false; }
	}
}
