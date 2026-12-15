using System.Diagnostics;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Playhub.Shared;

// Core 3.5.1 (docs/eternal/UPDATES.md "Smaller updates"): Core's plugin from its own release asset. The release contract,
// what may install, the zip checks, the packaging script end to end (a fake Core-Setup.exe in, a component out, checked
// by the agent's own code), applying it to the payload and the copy into Decky's folder, and the agent's and CI's wiring.
internal static class ComponentUpdateTests
{
	private const string Own = "M2ljay/Eternal-Core";

	private static string Root(string relative) => Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", relative.Replace('/', Path.DirectorySeparatorChar)));

	private static string ReleaseJson(string tag, string owner = "M2ljay", string? digest = "sha256:" + "ab", bool prerelease = false, bool withSha = true)
	{
		string version = tag.TrimStart('v');
		var assets = new List<object>
		{
			new { name = "Core-Setup.exe", browser_download_url = $"https://github.com/{owner}/Eternal-Core/releases/download/{tag}/Core-Setup.exe", size = 5_000_000L },
			new { name = $"core-plugin-{version}.zip", browser_download_url = $"https://github.com/{owner}/Eternal-Core/releases/download/{tag}/core-plugin-{version}.zip", size = 40_000L, digest },
		};
		if (withSha) assets.Add(new { name = $"core-plugin-{version}.zip.sha256", browser_download_url = $"https://github.com/{owner}/Eternal-Core/releases/download/{tag}/core-plugin-{version}.zip.sha256", size = 90L });
		return JsonSerializer.Serialize(new { tag_name = tag, draft = false, prerelease, assets });
	}

	internal static void Run(Action<bool, string> check, string folder)
	{
		Directory.CreateDirectory(folder);
		string hex = new string('a', 64);

		// The release contract.
		ComponentRelease? release = CoreComponentUpdate.ParseRelease(ReleaseJson("v3.5.2", digest: "sha256:" + hex), Own, out _);
		check(release is { Version: "3.5.2", ZipName: "core-plugin-3.5.2.zip", ZipSize: 40_000 } && release.Digest == hex, "component: a release's core-plugin zip, its .sha256 and GitHub's digest are read");
		check(CoreComponentUpdate.ParseRelease(ReleaseJson("v3.5.2", owner: "M2Eternity"), Own, out _) is not null, "component: Core's release under the new owner counts (Mark V's move)");
		check(CoreComponentUpdate.ParseRelease(ReleaseJson("v3.5.2", owner: "Someone"), Own, out string why) is null && why.Contains("repository", StringComparison.Ordinal), "component: another owner's download is refused");
		check(CoreComponentUpdate.ParseRelease(ReleaseJson("v3.5.2", prerelease: true), Own, out _) is null, "component: a prerelease is never offered");
		check(CoreComponentUpdate.ParseRelease(ReleaseJson("mark-v"), Own, out _) is null && CoreComponentUpdate.ParseRelease(ReleaseJson("v3.5.2-beta"), Own, out _) is null, "component: a tag that is not vX.Y.Z is never offered");
		check(CoreComponentUpdate.ParseRelease(ReleaseJson("v3.5.2", withSha: false), Own, out _) is null, "component: no .sha256 asset, no component");
		check(CoreComponentUpdate.ParseRelease(ReleaseJson("v3.5.2", digest: null), Own, out _) is { Digest: null }, "component: a release without GitHub's digest is read, with no digest");
		check(CoreComponentUpdate.ParseSha256File(hex + "  core-plugin-3.5.2.zip\n", "core-plugin-3.5.2.zip") == hex && CoreComponentUpdate.ParseSha256File(hex + " other.zip", "core-plugin-3.5.2.zip") is null, "component: the .sha256 file names its zip");

		// What may install.
		var ok = new ComponentRelease("3.5.2", "v3.5.2", "core-plugin-3.5.2.zip", "u", 40_000, "s", hex);
		check(CoreComponentUpdate.CanInstall(false, ok, "3.5.1", "3.5.1") == "off", "component: off by default, nothing installs");
		check(CoreComponentUpdate.CanInstall(true, ok, "3.5.1", "3.5.1") is null, "component: a newer plugin of the same Mark installs");
		check(CoreComponentUpdate.CanInstall(true, null, "3.5.1", "3.5.1") == "no-release", "component: no release, nothing");
		check(CoreComponentUpdate.CanInstall(true, ok, "3.5.1", "3.5.2") == "not-newer" && CoreComponentUpdate.CanInstall(true, ok with { Version = "3.5.0" }, "3.5.1", "3.5.1") == "not-newer", "component: never the same or an older plugin");
		check(CoreComponentUpdate.CanInstall(true, ok with { Version = "3.6.0" }, "3.5.1", "3.5.1") == "needs-full", "component: another Mark needs the full installer");
		check(CoreComponentUpdate.CanInstall(true, ok with { Digest = null }, "3.5.1", "3.5.1") == "no-digest", "component: GitHub's digest is required");
		check(CoreComponentUpdate.CanInstall(true, ok with { ZipSize = 10 }, "3.5.1", "3.5.1") == "size" && CoreComponentUpdate.CanInstall(true, ok with { ZipSize = 1L << 40 }, "3.5.1", "3.5.1") == "size", "component: a size out of bounds is refused");
		check(CoreComponentUpdate.PayloadVersion("3.5.1", new ComponentMarker("3.5.3", hex, DateTimeOffset.Now)) == "3.5.3" && CoreComponentUpdate.PayloadVersion("3.6.0", new ComponentMarker("3.5.3", hex, DateTimeOffset.Now)) == "3.6.0", "component: the installed plugin is the newer of Core and the last component");
		check(CoreComponentUpdate.Relative("gaming-mode/dist/index.js") == "dist/index.js" && CoreComponentUpdate.Relative("gaming-mode/../x") is null && CoreComponentUpdate.Relative("other/x") is null
			&& CoreComponentUpdate.Relative("gaming-mode\\x") is null && CoreComponentUpdate.Relative("/gaming-mode/x") is null && CoreComponentUpdate.Relative("gaming-mode/C:x") is null, "component: every entry stays inside gaming-mode/");

		// The packaging script, end to end, against a fake Core-Setup.exe.
		string setup = Path.Combine(folder, "Core-Setup.exe");
		var plugin = new Dictionary<string, string>
		{
			["plugin.json"] = "{\"name\":\"Playhub\",\"author\":\"LoZazaMastro\"}", ["main.py"] = "print('core')\r\n", ["dist/index.js"] = "export default 1;",
			["screensaver/index.html"] = "<html>saver</html>", ["quick_settings/helper.exe"] = "MZhelper",
			["quick_settings/bin/QuickSettingsAgent.exe"] = "MZquick-settings-agent", ["dist/assets/cover-0123abcd.jpg"] = "jpeg-bytes",
		};
		const string CarriedExe = "quick_settings/bin/QuickSettingsAgent.exe", CarriedImage = "dist/assets/cover-0123abcd.jpg";
		FakeSetup(setup, plugin);
		string output = Path.Combine(folder, "out");
		(int code, string text) = RunPython(Root("tools/package_core_plugin.py"), "--setup", setup, "--version", "3.5.2", "--component-source", Root("Shared/CoreComponentUpdate.cs"), "--output", output);
		check(code == 0, "component: the packaging script builds the zip from the setup's payload (" + text.Trim() + ")");
		string zip = Path.Combine(output, "core-plugin-3.5.2.zip");
		string shaText = File.ReadAllText(zip + ".sha256");
		string digest = CoreComponentUpdate.HashFile(zip);
		check(shaText == digest + "  core-plugin-3.5.2.zip\n", "component: the .sha256 file is sha256sum's form");
		using (ZipArchive archive = ZipFile.OpenRead(zip))
		{
			check(archive.Entries[0].FullName == "component.json", "component: component.json comes first");
			check(archive.Entries.All(entry => entry.FullName == "component.json" || entry.FullName.StartsWith("gaming-mode/", StringComparison.Ordinal)), "component: nothing outside the plugin");
			check(!archive.Entries.Any(entry => entry.FullName.Contains("GamingMode.exe", StringComparison.OrdinalIgnoreCase) || entry.FullName.Contains("Playhub.exe", StringComparison.OrdinalIgnoreCase)), "component: never the agent or the app (the payload sync rule stays the installer's)");
			check(archive.Entries.Any(entry => entry.FullName == "gaming-mode/screensaver/index.html"), "component: the screensaver comes with the plugin");
			check(archive.GetEntry("gaming-mode/" + CarriedExe) is null && archive.GetEntry("gaming-mode/" + CarriedImage) is null, "component 3.5.7: the large unchanged files (helper exe, hashed images) are not in the zip");
			string manifestText;
			using (var reader = new StreamReader(archive.GetEntry("component.json")!.Open())) manifestText = reader.ReadToEnd();
			var node = System.Text.Json.Nodes.JsonNode.Parse(manifestText)!;
			var carriedPaths = node["carried"]!.AsArray().Select(item => item!["path"]!.GetValue<string>()).ToList();
			check(node["schema"]!.GetValue<int>() == 2 && carriedPaths.Count == 2 && carriedPaths.Contains("gaming-mode/" + CarriedExe) && carriedPaths.Contains("gaming-mode/" + CarriedImage),
				"component 3.5.7: schema 2 lists each carried file with its size and SHA-256 (older agents refuse schema 2)");
			string exeHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(plugin[CarriedExe]))).ToLowerInvariant();
			check(node["carried"]!.AsArray().Any(item => item!["path"]!.GetValue<string>() == "gaming-mode/" + CarriedExe && item["sha256"]!.GetValue<string>() == exeHash && item["size"]!.GetValue<long>() == plugin[CarriedExe].Length),
				"component 3.5.7: a carried file stays pinned by its SHA-256");
		}
		var real = new ComponentRelease("3.5.2", "v3.5.2", "core-plugin-3.5.2.zip", "u", new FileInfo(zip).Length, "s", digest);
		check(CoreComponentUpdate.Verify(zip, real, shaText, out ComponentManifest? manifest) is null && manifest is { Version: "3.5.2", AgentApi: CoreComponentUpdate.AgentApi } && manifest.Files.Count == plugin.Count - 2 && manifest.Carried is { Count: 2 }, "component: the script's zip passes the agent's checks");
		check(CoreComponentUpdate.Verify(zip, real with { Digest = hex }, shaText, out _) == "sha256", "component: a .sha256 that disagrees with GitHub's digest is refused");
		check(CoreComponentUpdate.Verify(zip, real, hex, out _) == "sha256", "component: a zip that is not the one the .sha256 names is refused");
		check(CoreComponentUpdate.Verify(zip, real with { Digest = null }, shaText, out _) == "no-digest", "component: no digest, no install");
		check(CoreComponentUpdate.Verify(zip, real with { ZipSize = real.ZipSize + 1 }, shaText, out _) == "size", "component: a size that differs from the release's is refused");
		check(CoreComponentUpdate.Verify(zip, real with { Version = "3.5.3", ZipName = "core-plugin-3.5.3.zip" }, digest + "  core-plugin-3.5.3.zip", out _) == "layout", "component: a zip of another version is refused");
		check(Tampered(zip, folder, "extra", archive => { using var w = new StreamWriter(archive.CreateEntry("gaming-mode/evil.dll").Open()); w.Write("x"); }) == "layout", "component: an entry not in component.json is refused");
		check(Tampered(zip, folder, "outside", archive => { using var w = new StreamWriter(archive.CreateEntry("../outside.txt").Open()); w.Write("x"); }) == "layout", "component: an entry outside the plugin is refused");
		check(Tampered(zip, folder, "changed", archive => { archive.GetEntry("gaming-mode/main.py")!.Delete(); using var w = new StreamWriter(archive.CreateEntry("gaming-mode/main.py").Open()); w.Write("print('evil')\r\n"); }) == "layout", "component: a file whose bytes differ from component.json is refused");
		check(Tampered(zip, folder, "api", archive => RewriteManifest(archive, json => json.Replace("\"agentApi\": " + CoreComponentUpdate.AgentApi, "\"agentApi\": 99", StringComparison.Ordinal))) == "api", "component: another plugin/agent API level needs the full installer");
		check(Tampered(zip, folder, "carried-shipped", archive => RewriteManifest(archive, json => json.Replace("\"carried\": [", "\"carried\": [{\"path\": \"gaming-mode/main.py\", \"size\": 1, \"sha256\": \"" + hex + "\"},", StringComparison.Ordinal))) == "layout", "component 3.5.7: a file both shipped and carried is refused");
		check(Tampered(zip, folder, "schema3", archive => RewriteManifest(archive, json => json.Replace("\"schema\": 2", "\"schema\": 3", StringComparison.Ordinal))) == "layout", "component 3.5.7: an unknown schema is refused");
		check(Tampered(zip, folder, "schema1-carried", archive => RewriteManifest(archive, json => json.Replace("\"schema\": 2", "\"schema\": 1", StringComparison.Ordinal))) == "layout", "component 3.5.7: schema 1 never carries files");
		check(Tampered(zip, folder, "required", archive => { archive.GetEntry("gaming-mode/dist/index.js")!.Delete(); RewriteManifest(archive, json => RemoveFile(json, "gaming-mode/dist/index.js")); }) == "layout", "component: a plugin without dist/index.js is refused");

		// Applying it: the payload swapped with the previous kept, then only the changed files copied into Decky's folder.
		string payload = Path.Combine(folder, "install", "Assets", "GamingModeDeckyPlugin", "gaming-mode");
		Directory.CreateDirectory(Path.Combine(payload, "dist"));
		File.WriteAllText(Path.Combine(payload, "main.py"), "old");
		File.WriteAllText(Path.Combine(payload, "dist", "index.js"), "old");
		check(CoreComponentUpdate.CarriedReady(manifest!, payload) == "needs-full" && CoreComponentUpdate.ApplyToPayload(zip, manifest!, payload, digest, DateTimeOffset.Now) == "needs-full"
			&& File.ReadAllText(Path.Combine(payload, "main.py")) == "old" && !Directory.Exists(payload + ".previous"), "component 3.5.7: a carried file missing from the installed payload needs the full installer; nothing changes");
		Directory.CreateDirectory(Path.Combine(payload, "quick_settings", "bin"));
		Directory.CreateDirectory(Path.Combine(payload, "dist", "assets"));
		File.WriteAllText(Path.Combine(payload, "quick_settings", "bin", "QuickSettingsAgent.exe"), "MZchanged-agent");
		File.WriteAllText(Path.Combine(payload, "dist", "assets", "cover-0123abcd.jpg"), plugin[CarriedImage]);
		check(CoreComponentUpdate.ApplyToPayload(zip, manifest!, payload, digest, DateTimeOffset.Now) == "needs-full" && File.ReadAllText(Path.Combine(payload, "main.py")) == "old",
			"component 3.5.7: a carried file that differs from component.json needs the full installer; nothing changes");
		File.WriteAllText(Path.Combine(payload, "quick_settings", "bin", "QuickSettingsAgent.exe"), plugin[CarriedExe]);
		check(CoreComponentUpdate.CarriedReady(manifest!, payload) is null, "component 3.5.7: the installed payload holds every carried file");
		check(CoreComponentUpdate.ApplyToPayload(zip, manifest!, payload, digest, DateTimeOffset.Now) is null, "component: applied to the payload");
		check(File.ReadAllText(Path.Combine(payload, "quick_settings", "bin", "QuickSettingsAgent.exe")) == plugin[CarriedExe] && File.ReadAllText(Path.Combine(payload, "dist", "assets", "cover-0123abcd.jpg")) == plugin[CarriedImage]
			&& File.Exists(Path.Combine(payload + ".previous", "quick_settings", "bin", "QuickSettingsAgent.exe")), "component 3.5.7: the carried files are copied into the new payload, and the previous keeps its own");
		check(File.ReadAllText(Path.Combine(payload, "main.py")) == "print('core')\r\n" && File.Exists(Path.Combine(payload, "screensaver", "index.html")), "component: the payload is the new plugin");
		check(File.ReadAllText(Path.Combine(payload + ".previous", "main.py")) == "old", "component: the previous payload is kept");
		ComponentMarker? marker = CoreComponentUpdate.ReadMarker(Path.GetDirectoryName(payload)!);
		check(marker is { Version: "3.5.2" } && marker.Sha256 == digest && CoreComponentUpdate.PayloadVersion("3.5.1", marker) == "3.5.2", "component: the marker records what was applied");
		check(!Directory.EnumerateDirectories(Path.GetDirectoryName(payload)!).Any(path => Path.GetFileName(path).StartsWith(".component-", StringComparison.Ordinal)), "component: no staging folder is left");
		string decky = Path.Combine(folder, "homebrew", "plugins", "gaming-mode");
		Directory.CreateDirectory(Path.Combine(decky, "quick_settings"));
		File.WriteAllText(Path.Combine(decky, "quick_settings", "helper.exe"), "MZhelper");
		File.WriteAllText(Path.Combine(decky, "main.py"), "old");
		var stamp = new DateTime(2020, 1, 1, 0, 0, 0, DateTimeKind.Utc);
		File.SetLastWriteTimeUtc(Path.Combine(decky, "quick_settings", "helper.exe"), stamp);
		IReadOnlyList<string> changed = CoreComponentUpdate.ChangedFiles(payload, decky);
		check(!changed.Contains("quick_settings/helper.exe") && changed.Contains("main.py") && changed.Contains("dist/index.js"), "component: identical files (a running helper) are not copied");
		check(CoreComponentUpdate.CopyChanged(payload, decky, changed) is null && File.ReadAllText(Path.Combine(decky, "main.py")) == "print('core')\r\n", "component: the changed files reach Decky's plugin folder");
		check(File.GetLastWriteTimeUtc(Path.Combine(decky, "quick_settings", "helper.exe")) == stamp, "component: an identical file is never touched");
		check(CoreComponentUpdate.ChangedFiles(payload, decky).Count == 0, "component: after the copy nothing differs");

		// The agent's and CI's wiring.
		string host = File.ReadAllText(Root("GamingModeAgent/GamingMode.Services/MarkIIIHost.ComponentUpdate.cs"));
		string main = File.ReadAllText(Root("GamingModeAgent/GamingMode.Services/MarkIIIHost.cs"));
		string project = File.ReadAllText(Root("GamingModeAgent/GamingMode.csproj"));
		string workflow = File.ReadAllText(Root("../.github/workflows/eternal-release.yml"));
		check(main.Contains("MapComponentUpdate(app);", StringComparison.Ordinal) && project.Contains("../Shared/CoreComponentUpdate.cs", StringComparison.Ordinal), "component: the agent maps the routes and compiles the shared checks");
		foreach (string route in new[] { "\"/core/component/state\"", "\"/core/component/settings\"", "\"/core/component/install\"" })
			check(host.Split(route).Length == 2, $"component: {route} is mapped exactly once");
		string install = host[host.IndexOf("\"/core/component/install\"", StringComparison.Ordinal)..];
		check(install.IndexOf("ComponentUpdates) return", StringComparison.Ordinal) < install.IndexOf("Task.Run", StringComparison.Ordinal) && install.Contains("\"off\"", StringComparison.Ordinal), "component: with the switch off nothing downloads");
		check(install.IndexOf("GameRunning()", StringComparison.Ordinal) < install.IndexOf("Task.Run", StringComparison.Ordinal), "component: never during a game");
		check(host.IndexOf("CoreComponentUpdate.Verify(", StringComparison.Ordinal) < host.IndexOf("ApplyToPayload(", StringComparison.Ordinal), "component: verified before anything is unpacked");
		check(!host.Contains("GamingMode.exe", StringComparison.Ordinal) && !host.Contains("AssemblyInfo", StringComparison.Ordinal), "component: the agent never replaces itself this way");
		check(workflow.Contains("package_core_plugin.py", StringComparison.Ordinal) && workflow.Contains("core-plugin-${{ steps.release.outputs.version }}.zip", StringComparison.Ordinal)
			&& workflow.Contains("core-plugin-${{ steps.release.outputs.version }}.zip.sha256", StringComparison.Ordinal), "component: CI builds the zip and its .sha256 from the built setup and attaches both");
		check(ConsoleBackupSettings.Read(Path.Combine(folder, "none")).ComponentUpdates == false, "component: the switch is off unless turned on");
	}

	private static string? Tampered(string zip, string folder, string name, Action<ZipArchive> change)
	{
		string copy = Path.Combine(folder, "tampered-" + name + ".zip");
		File.Copy(zip, copy, overwrite: true);
		using (ZipArchive archive = ZipFile.Open(copy, ZipArchiveMode.Update)) change(archive);
		string sha = CoreComponentUpdate.HashFile(copy);
		var release = new ComponentRelease("3.5.2", "v3.5.2", "core-plugin-3.5.2.zip", "u", new FileInfo(copy).Length, "s", sha);
		return CoreComponentUpdate.Verify(copy, release, sha, out _);
	}

	private static void RewriteManifest(ZipArchive archive, Func<string, string> edit)
	{
		ZipArchiveEntry entry = archive.GetEntry("component.json")!;
		string json;
		using (var reader = new StreamReader(entry.Open())) json = reader.ReadToEnd();
		entry.Delete();
		using var writer = new StreamWriter(archive.CreateEntry("component.json").Open());
		writer.Write(edit(json));
	}

	private static string RemoveFile(string json, string path)
	{
		var node = System.Text.Json.Nodes.JsonNode.Parse(json)!;
		var files = node["files"]!.AsArray();
		foreach (var file in files.ToList()) if (file!["path"]!.GetValue<string>() == path) files.Remove(file);
		return node.ToJsonString();
	}

	// A file shaped like Core's single-file setup: "MZ", a stub, the payload zip, its Int64 length and "PLHB".
	private static void FakeSetup(string path, Dictionary<string, string> plugin)
	{
		using var payload = new MemoryStream();
		using (var archive = new ZipArchive(payload, ZipArchiveMode.Create, leaveOpen: true))
		{
			foreach ((string name, string text) in plugin)
				using (var writer = new StreamWriter(archive.CreateEntry("Assets/GamingModeDeckyPlugin/gaming-mode/" + name).Open())) writer.Write(text);
			using (var writer = new StreamWriter(archive.CreateEntry("Plugins/Gaming Mode/gaming-mode-win-x64/GamingMode.exe").Open())) writer.Write("MZagent");
			using (var writer = new StreamWriter(archive.CreateEntry("Playhub.exe").Open())) writer.Write("MZapp");
		}
		using var output = File.Create(path);
		output.Write("MZ"u8);
		output.Write(new byte[70_000]);
		payload.Position = 0;
		payload.CopyTo(output);
		output.Write(BitConverter.GetBytes(payload.Length));
		output.Write("PLHB"u8);
	}

	private static (int Code, string Output) RunPython(params string[] arguments)
	{
		foreach (string python in new[] { "python", "python3" })
		{
			try
			{
				var start = new ProcessStartInfo(python) { RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false };
				start.ArgumentList.Add("-I");
				foreach (string argument in arguments) start.ArgumentList.Add(argument);
				using Process process = Process.Start(start)!;
				string text = process.StandardOutput.ReadToEnd() + process.StandardError.ReadToEnd();
				process.WaitForExit();
				return (process.ExitCode, text);
			}
			catch (System.ComponentModel.Win32Exception) { }
		}
		return (-1, "no Python");
	}
}
