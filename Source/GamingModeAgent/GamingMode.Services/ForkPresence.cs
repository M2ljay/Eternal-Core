using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.4.8 (QUEUE-3.4.8 item 63, docs/eternal/CORE-HEALTH.md "Your plugins are loaded"): one of the user's own
// forks (Source/Shared/ProtectedPluginForks.json) that Decky is not running. Assemble went missing from Quick Access after
// 3.4.6; this row says so on the TV and offers the fix. Per fork with a release channel:
// - "missing": its folder (plugins\eternal-assemble) is gone, no other folder holds the fork, and a whole copy of it waits
//   in homebrew\plugins-removed (put away by Core's Health buttons: <name>-<stamp>\plugin\<folder>, or the plugin tidy's
//   <folder>-<stamp>). Fix: one press moves the newest copy back (a rename on the same drive, nothing deleted) and
//   restarts Core's plugins. A fork with no folder and no copy is simply not installed: no row.
// - "broken": its folder is there but not a whole plugin (no plugin.json naming the fork, or no frontend bundle
//   dist\index.js): Decky cannot load it. Never moved; the step is to install it again.
// - "failed": Eternal-Gauntlet recorded a scan, load, start or frontend failure for it (GauntletFailures.cs). Fix:
//   restart Core's plugins (a failure that repeats stays in the plugin failures row with its error line).
// Pure apart from the folder reads (Linux-tested in CoreHealth.Tests) and Restore's rename.
internal sealed record ForkPresence(string ForkId, string Name, string Folder, string State, string? Copy, string? Stage);

internal static class ForkPresencePolicy
{
	internal const string ActionPrefix = "forks-restore-";
	internal const string RestartAction = "plugins-restart";
	private static readonly Regex Action = new("^forks-restore-[0-9a-f]{8}$", RegexOptions.CultureInvariant);
	private static readonly string[] LoadStages = { "scan", "load", "start", "frontend" };

	internal static bool IsAction(string id) => Action.IsMatch(id);

	// A whole plugin: plugin.json names the fork's plugin and the frontend bundle Decky loads is there.
	internal static bool Whole(string folder, ProtectedPluginFork fork) =>
		Directory.Exists(folder) && !PluginRetirement.IsLink(folder)
		&& string.Equals(PluginRetirement.ManifestName(Path.Combine(folder, "plugin.json")), fork.PluginName, StringComparison.Ordinal)
		&& File.Exists(Path.Combine(folder, "dist", "index.js"));

	internal static IReadOnlyList<ForkPresence> Plan(string homebrew, IReadOnlyList<ProtectedPluginFork> forks, IReadOnlyList<GauntletFailure> failures)
	{
		string plugins = Path.Combine(homebrew, "plugins");
		var result = new List<ForkPresence>();
		if (!Directory.Exists(plugins)) return result;
		var installs = PluginForkProtection.FindInstalled(plugins, forks);
		foreach (ProtectedPluginFork fork in forks.Where(fork => fork.HasReleaseChannel && fork.Folder.Length > 0))
		{
			string current = Path.Combine(plugins, fork.Folder);
			if (Directory.Exists(current))
			{
				if (!Whole(current, fork)) { result.Add(new(fork.Id, fork.DisplayName, fork.Folder, "broken", null, null)); continue; }
				GauntletFailure? failure = failures.FirstOrDefault(item => LoadStages.Contains(item.Stage)
					&& (string.Equals(item.Plugin, fork.PluginName, StringComparison.OrdinalIgnoreCase) || string.Equals(item.Folder, fork.Folder, StringComparison.OrdinalIgnoreCase)));
				result.Add(new(fork.Id, fork.DisplayName, fork.Folder, failure is null ? "ok" : "failed", null, failure?.Stage));
				continue;
			}
			// Another folder holds the fork (an older install under its old name): it is installed, just not renamed yet.
			if (installs.Any(install => install.Fork.Id == fork.Id)) continue;
			if (NewestCopy(homebrew, fork) is { } copy) result.Add(new(fork.Id, fork.DisplayName, fork.Folder, "missing", copy, null));
		}
		return result;
	}

	// The newest whole copy of the fork's folder in homebrew\plugins-removed, relative to it; null when there is none.
	internal static string? NewestCopy(string homebrew, ProtectedPluginFork fork)
	{
		string removed = Path.Combine(homebrew, PluginTidyPolicy.RemovedFolderName);
		if (!Directory.Exists(removed) || PluginRetirement.IsLink(removed)) return null;
		var stamp = new Regex(@"-(\d{8}-\d{6})(?:-(\d{1,3}))?$", RegexOptions.CultureInvariant);
		var tidyName = new Regex("^" + Regex.Escape(fork.Folder) + @"-\d{8}-\d{6}(?:-\d{1,3})?$", RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);
		var found = new List<(string Key, string Relative)>();
		foreach (string entry in Directory.EnumerateDirectories(removed).Take(500))
		{
			string name = Path.GetFileName(entry);
			Match when = stamp.Match(name);
			if (!when.Success || PluginRetirement.IsLink(entry)) continue;
			string key = when.Groups[1].Value + "-" + (when.Groups[2].Success ? int.Parse(when.Groups[2].Value, CultureInfo.InvariantCulture) : 1).ToString("D3", CultureInfo.InvariantCulture);
			string retired = Path.Combine(entry, "plugin", fork.Folder);
			if (Whole(retired, fork)) found.Add((key, Path.Combine(name, "plugin", fork.Folder)));
			else if (tidyName.IsMatch(name) && Whole(entry, fork)) found.Add((key, name));
		}
		return found.OrderByDescending(item => item.Key, StringComparer.Ordinal).Select(item => item.Relative).FirstOrDefault();
	}

	internal static string Token(IEnumerable<ForkPresence> items) =>
		PluginRetirement.Token(items.Where(item => item.State == "missing" && item.Copy is not null).Select(item => (item.ForkId, item.Copy!)));

	// Ok "ok" while every installed fork loads; Attention otherwise, the fix on the row (restore, else restart).
	// Null: no fork installed and nothing to bring back.
	internal static HealthRow? Row(IReadOnlyList<ForkPresence> items)
	{
		if (items.Count == 0) return null;
		var data = new Dictionary<string, object?>(StringComparer.Ordinal)
		{
			["items"] = items.Select(item => new Dictionary<string, object?>
			{
				["fork"] = item.ForkId, ["name"] = item.Name, ["folder"] = item.Folder, ["state"] = item.State, ["copy"] = item.Copy, ["stage"] = item.Stage,
			}).ToList(),
		};
		List<ForkPresence> wrong = items.Where(item => item.State != "ok").ToList();
		if (wrong.Count == 0) return new HealthRow("plugin-forks", HealthLevel.Ok, "ok", data);
		data["names"] = wrong.Select(item => item.Name).ToList();
		string state = wrong.Any(item => item.State == "missing") ? "missing" : wrong.Any(item => item.State == "failed") ? "failed" : "broken";
		if (state == "missing") data["fix"] = ActionPrefix + Token(items);
		else if (state == "failed") data["fix"] = RestartAction;
		return new HealthRow("plugin-forks", HealthLevel.Attention, state, data);
	}

	// Moves each missing fork's newest copy back into plugins\<folder>, only when the token still matches the disk and the
	// folder is still free. Never overwrites, never deletes.
	internal static RetireRun Restore(string homebrew, string actionId, IReadOnlyList<ProtectedPluginFork> forks, IReadOnlyList<GauntletFailure> failures)
	{
		var none = Array.Empty<string>();
		if (!IsAction(actionId)) return new("unknown-action", none, none, none, none);
		IReadOnlyList<ForkPresence> plan = Plan(homebrew, forks, failures);
		if (!plan.Any(item => item.State == "missing")) return new("nothing-to-move", none, none, none, none);
		if (ActionPrefix + Token(plan) != actionId) return new("changed", none, none, none, none);
		var moved = new List<string>();
		var failed = new List<string>();
		foreach (ForkPresence item in plan.Where(item => item.State == "missing" && item.Copy is not null))
		{
			string source = Path.Combine(homebrew, PluginTidyPolicy.RemovedFolderName, item.Copy!);
			string target = Path.Combine(homebrew, "plugins", item.Folder);
			try
			{
				if (Directory.Exists(target) || File.Exists(target)) { failed.Add(item.Folder); continue; }
				Directory.Move(source, target);
				moved.Add(item.Folder);
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { failed.Add(item.Folder); }
		}
		return new(PluginRetirement.Result(moved, none, failed), moved, none, failed, none);
	}
}
