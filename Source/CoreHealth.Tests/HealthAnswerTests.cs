// The Health answer end to end (Linux-runnable): the agent's routes are unique (two GET /health endpoints made ASP.NET
// answer every GET /health with an empty 500, 3.3.20 and earlier), the report Quick Access reads serialises with every
// row builder fed realistic inputs (Vonn's PC: the orphan "yes" folder, Decky errors, emulators, console guards, batch 2,
// Jarvis), every value in a row is plain JSON, and a row or section that throws is left out instead of taking the
// whole answer down. ARCHITECTURE-NOTES.md, "Core Health: GET /health answered an empty 500".
using System.Collections;
using System.Text.Json;
using System.Text.RegularExpressions;
using GamingMode.Services;
using Playhub.Shared;

static class HealthAnswerTests
{
	internal static void Run(Action<bool, string> Check)
	{
		Routes(Check);
		Answer(Check);
		FailSafe(Check);
	}

	// ---------- the agent's routes ----------

	internal static string SourceRoot()
	{
		for (DirectoryInfo? folder = new(AppContext.BaseDirectory); folder is not null; folder = folder.Parent)
			if (Directory.Exists(Path.Combine(folder.FullName, "GamingModeAgent", "GamingMode.Services"))) return folder.FullName;
		throw new DirectoryNotFoundException("Source/ not found above " + AppContext.BaseDirectory);
	}

	private static readonly Regex MapCall = new(@"\.Map(Get|Post|Put|Delete|Patch)\(\s*""(?<path>[^""]+)""", RegexOptions.CultureInvariant);

	private static void Routes(Action<bool, string> Check)
	{
		string source = SourceRoot();
		var routes = new List<(string Method, string Path, string File)>();
		foreach (string file in Directory.EnumerateFiles(Path.Combine(source, "GamingModeAgent"), "*.cs", SearchOption.AllDirectories))
		{
			if (file.Contains(Path.DirectorySeparatorChar + "obj" + Path.DirectorySeparatorChar) || file.Contains(Path.DirectorySeparatorChar + "bin" + Path.DirectorySeparatorChar)) continue;
			foreach (Match match in MapCall.Matches(File.ReadAllText(file)))
				routes.Add((match.Groups[1].Value.ToUpperInvariant(), match.Groups["path"].Value.TrimEnd('/').ToLowerInvariant(), Path.GetFileName(file)));
		}
		Check(routes.Count > 50, $"routes: the agent's endpoints are found ({routes.Count})");
		var duplicates = routes.GroupBy(route => route.Method + " " + route.Path).Where(group => group.Count() > 1)
			.Select(group => group.Key + " in " + string.Join(", ", group.Select(route => route.File))).ToList();
		Check(duplicates.Count == 0, "routes: every method and path is mapped once (ASP.NET answers a duplicate with an empty 500)" + (duplicates.Count == 0 ? "" : ": " + string.Join("; ", duplicates)));
		Check(routes.Single(route => route.Method == "GET" && route.Path == "/health").File == "AgentHost.cs", "routes: GET /health is the agent's liveness answer");
		Check(routes.Single(route => route.Method == "GET" && route.Path == "/health/report").File == "MarkIIIHost.Health.cs", "routes: Core Health's report is GET /health/report");

		// Every reader of the report asks for /health/report; the liveness readers keep /health.
		string main = File.ReadAllText(Path.Combine(source, "GamingModeDeckyPlugin", "main.py"));
		Check(main == File.ReadAllText(Path.Combine(source, "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "main.py")), "routes: the shipped main.py is the plugin's");
		Check(!main.Contains("\"GET\", \"/health\",", StringComparison.Ordinal) && Regex.Matches(main, "\"GET\", \"/health/report\"").Count == 2, "routes: the plugin reads Health (and the tour's version) from /health/report");
		Match relay = Regex.Match(main, @"def core_health\(self\):\s+return await asyncio\.to_thread\(self\._agent_local, ""GET"", ""/health/report"", timeout=8, maximum=(\d+)\)");
		Check(relay.Success && int.Parse(relay.Groups[1].Value) >= 1048576, "routes: the plugin reads up to 1 MB of Health (a larger answer must not read as 'not answering')");
		Check(File.ReadAllText(Path.Combine(source, "Playhub", "MainWindow.MarkIII.cs")).Contains("AgentAsync(HttpMethod.Get, \"/health/report\"", StringComparison.Ordinal), "routes: the app's Check now reads /health/report");
	}

	// ---------- the answer, from realistic inputs ----------

	internal static HealthReport VonnsPc(string pluginsFolder, DateTimeOffset now)
	{
		var lg = new DisplayProfile(@"\\?\DISPLAY#GSM8142#5&1a2b&0&UID4352#{e6f07b5f}", @"\\.\DISPLAY1", "LG TV SSCR2", 3840, 2160, 120, true, true, true);
		var speaker = new SoundDevice("{0.0.0.00000000}.{lg}", "LG TV SSCR2 (NVIDIA High Definition Audio)");
		var guards = new ConsoleGuardInputs
		{
			BitLockerProtection = "suspended",
			BitLockerCheck = new BitLockerCheck(now.AddDays(-2), true, 1, new[] { 1, 3 }, now.AddDays(-30)),
			BitLockerGuardInstalled = true,
			AutoSignIn = new AutoSignInState(true, "vonn", false, 3, false),
			DisplaySaved = lg, DisplayCurrent = lg with { RefreshHz = 60, Hdr = false }, DisplayRead = true,
			SoundSaved = speaker, SoundCurrent = new SoundDevice("{x}", "Headset"), SoundAvailable = new[] { speaker.Id, "{x}" },
			Controllers = new[] { new ControllerSeen("steam", "Valve controller (Steam Controller or Puck)", "28DE:1302") },
			Steam = new SteamSignIn(true, true, "Vonn", true, true, false),
			PromptsOff = false,
			UpdatePolicy = new UpdatePolicyState("Professional", false, true, true, "24H2", "24H2"),
			LauncherFocusEnabled = true, WakeChecksEnabled = true, EthernetUp = true, EthernetName = "Ethernet",
		};
		DeckyLogState logs = DeckyLogPolicy.Found(new DeckyLogState(), "Bluetooth", new DeckyLogScan(3, "OSError: [WinError 10050] A socket operation encountered a dead network"), now.AddMinutes(-5));
		logs = DeckyLogPolicy.Found(logs, "gaming-mode", new DeckyLogScan(1, "KeyError: 'name'"), now.AddMinutes(-2));
		var emulatorRows = new List<HealthRow>
		{
			GameExitPolicy.Row(new GameExitRecord("Ico", now.AddMinutes(-20), 0, 1, "terminate-failed", new[] { "pcsx2-qtx64.exe" }), null, now),
			BackPaddlePolicy.Row(new[] { ("big-picture", "a-b"), ("desktop", "unbound") }),
			EmulatorUpdatePolicy.Row(new[]
			{
				("pcsx2", "PCSX2", EmulatorUpdatePhase.Soaking, (EmulatorUpdateEntry?)new EmulatorUpdateEntry { Installed = "2.2.0", Pending = new PendingEmulatorUpdate { Version = "2.3.0", Asset = "pcsx2.7z", Url = "https://example.invalid/pcsx2.7z", Size = 1 } }),
				("dolphin", "Dolphin", EmulatorUpdatePhase.NeedsConfirmation, (EmulatorUpdateEntry?)new EmulatorUpdateEntry { Installed = "2412", LastResult = "rolled-back" }),
				("cemu", "Cemu", EmulatorUpdatePhase.NotOffered, (EmulatorUpdateEntry?)null),
			}, 10, now),
		};
		foreach (EmulatorDef def in EmulatorCatalog.All)
			emulatorRows.AddRange(EmulatorHealthPolicy.Rows(new EmulatorObservation { Def = def, Version = "1.0", Running = def.Id == "pcsx2", Files = new Dictionary<string, string?>(), Bios = new Dictionary<string, string>() }));
		var batchTwo = new List<HealthRow>
		{
			HomeAssistantBridgePolicy.Row(new HaBridgeStatus(true, true, false, "serverv3", "timeout", null, true)),
			StreamSleepPolicy.Row(true, 10, now.AddMinutes(4), now.AddDays(-1)),
			WakeOnLanPolicy.Row(new WakeOnLanInputs(new[] { new NetworkAdapterWake("Realtek 2.5GbE", true, true, false, true, true, "A8:23:FE:01:02:03") }, true)),
			JarvisHealth.Row(true, "home-assistant", true, false, "unreachable", true, "http://serverv3:8123"),
		};
		IReadOnlyList<ProtectedPluginFork> forks = PluginForkProtection.Parse(File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory, "ProtectedPluginForks.json")));
		IReadOnlyList<PluginTidyFinding> findings = PluginTidyPolicy.Find(PluginTidyPolicy.Read(pluginsFolder, forks), forks);
		HealthRow tidy = PluginTidyPolicy.Row(findings, folder => PluginTidyPolicy.CachedFolderSize(Path.Combine(pluginsFolder, folder)));
		ServerStatus server = CoreHealthPolicy.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "core-status.sample.json")))! with { WrittenAt = now.AddHours(-3), BackupResult = "partial", ConsecutiveFailures = 2 };
		return CoreHealthPolicy.Evaluate(new CoreHealthInputs
		{
			Now = now, ServerName = "serverv3", ServerRead = ServerStatusRead.Ok, Server = server,
			RestartPending = true, UpdateNightOffer = true,
			TvEnabled = true, TvPaired = true, TvReachable = false,
			PcDrive = "C:\\", PcFreeBytes = 15L * 1000 * 1000 * 1000, PcTotalBytes = 1000L * 1000 * 1000 * 1000,
			CoreVersion = "3.3.20", LatestCoreVersion = "3.3.21", CoreUpdateAvailable = true,
			Microphone = "partial", CallsMicName = "Microphone (Wireless Microphone RX)", CallsMicStatus = "absent",
			StreamActive = false,
			SteamPostponedReason = "rolled-back", SteamFailedCheck = "plugins", SteamPendingVersion = "1795000000", SteamPostponedSince = now.AddDays(-30), SteamPostponedAttention = true,
			Guards = guards,
			SaveBackup = new SaveBackupInputs(true, true, new SaveBackupState { LastRunAt = now.AddHours(-20), LastResult = "failed", LastReason = "Ludusavi exited with 1", Games = 41, Bytes = 1234567 }),
			DeckyPlugins = new DeckyPluginInputs("Healthy", logs),
			PluginTidy = tidy,
			BatchTwoRows = batchTwo,
			EmulatorRows = emulatorRows,
		});
	}

	// Anything System.Text.Json writes as plain JSON; a ValueTuple, TimeSpan, delegate, pointer or record would be written
	// as {} or a surprise shape (or throw), and a NaN or infinite double throws.
	internal static IEnumerable<string> NotPlain(object? value, string path, int depth = 0)
	{
		if (depth > 16) { yield return path + ": nested too deep"; yield break; }
		switch (value)
		{
			case null or string or bool or int or long or short or byte or uint or ulong or decimal or DateTimeOffset or DateTime or Guid or Enum:
				yield break;
			case double number when !double.IsFinite(number):
			case float single when !float.IsFinite(single):
				yield return path + ": not a finite number";
				yield break;
			case double or float:
				yield break;
			case IDictionary dictionary:
				foreach (DictionaryEntry entry in dictionary)
				{
					if (entry.Key is not string key) { yield return path + ": a key that is not text"; continue; }
					foreach (string problem in NotPlain(entry.Value, path + "." + key, depth + 1)) yield return problem;
				}
				yield break;
			case IEnumerable list:
				int index = 0;
				foreach (object? item in list)
					foreach (string problem in NotPlain(item, path + "[" + index++ + "]", depth + 1)) yield return problem;
				yield break;
			default:
				yield return path + ": " + value.GetType().Name;
				yield break;
		}
	}

	private static void Answer(Action<bool, string> Check)
	{
		DateTimeOffset now = new(2026, 12, 3, 4, 29, 0, TimeSpan.FromHours(-5));
		string plugins = Path.Combine(Path.GetTempPath(), "core-health-answer-" + Guid.NewGuid().ToString("N"), "plugins");
		try
		{
			// Vonn's plugins folder: the orphan "yes" (no plugin.json, more than 2000 files), a copy, and plain plugins.
			string yes = Path.Combine(plugins, "yes");
			Directory.CreateDirectory(Path.Combine(yes, "vendor"));
			File.WriteAllText(Path.Combine(yes, "ytmusic_service.py"), "print('hi')\n");
			for (int i = 0; i < 2100; i++) File.WriteAllText(Path.Combine(yes, "vendor", $"m{i}.py"), "x = 1\n");
			foreach (string name in new[] { "Bluetooth", "Bluetooth - Copy" })
			{
				Directory.CreateDirectory(Path.Combine(plugins, name));
				File.WriteAllText(Path.Combine(plugins, name, "plugin.json"), "{\"name\": \"Bluetooth\"}");
			}

			HealthReport report = VonnsPc(plugins, now);
			Check(report.Failed.Count == 0, "answer: every section of Vonn's PC builds" + string.Concat(report.Failed.Select(failure => "; " + failure.Section + ": " + failure.Error.Message)));
			HealthRow tidy = report.Rows.Single(row => row.Id == "plugin-tidy");
			var items = (IEnumerable<Dictionary<string, object?>>)tidy.Data["items"]!;
			Check(tidy.State == "found" && items.Any(item => (string?)item["folder"] == "yes" && (string?)item["kind"] == "orphan" && item["bytes"] is long and > 2100 * 5)
				&& items.Any(item => (string?)item["folder"] == "Bluetooth - Copy" && (string?)item["kind"] == "copy"), "answer: the orphan \"yes\" is flagged with its size, the copy beside it");
			Check(report.Problems.Any(problem => problem.Id == "decky-errors"), "answer: Decky's errors raise the decky-errors notice (as the alert check saw on the PC)");

			var notPlain = report.Rows.SelectMany(row => NotPlain(row.Data, row.Id)).ToList();
			Check(notPlain.Count == 0, "answer: every value in every row is plain JSON" + (notPlain.Count == 0 ? "" : ": " + string.Join("; ", notPlain.Take(8))));

			var failed = new List<HealthFailure>();
			var ledger = HealthAlertPolicy.Track(report.Problems, new Dictionary<string, HealthAlertEntry>());
			ledger = HealthAlertPolicy.Dismiss(ledger, "decky-errors");
			string json = HealthViewJson.Write(report, true, ledger, failed);
			Check(failed.Count == 0, "answer: every row serialises with the web defaults" + string.Concat(failed.Select(failure => "; " + failure.Section + ": " + failure.Error.Message)));
			using JsonDocument document = JsonDocument.Parse(json);
			JsonElement root = document.RootElement;
			Check(root.GetProperty("rows").GetArrayLength() == report.Rows.Count && root.GetProperty("attention").GetInt32() == report.Attention && root.GetProperty("alertsEnabled").GetBoolean(),
				$"answer: all {report.Rows.Count} rows written, attention {report.Attention}");
			JsonElement firstRow = root.GetProperty("rows")[0];
			Check(firstRow.GetProperty("id").GetString() == "server-backup" && firstRow.GetProperty("level").GetString() == "attention" && firstRow.GetProperty("data").GetProperty("consecutiveFailures").GetInt32() == 2,
				"answer: rows keep the shape Quick Access reads (id, level, state, data with its own keys)");
			JsonElement yesItem = root.GetProperty("rows").EnumerateArray().Single(row => row.GetProperty("id").GetString() == "plugin-tidy").GetProperty("data").GetProperty("items").EnumerateArray().Single(item => item.GetProperty("folder").GetString() == "yes");
			Check(yesItem.GetProperty("bytes").GetInt64() > 0 && yesItem.GetProperty("kind").GetString() == "orphan", "answer: the orphan's size reaches Quick Access");
			Check(root.GetProperty("alerts").EnumerateArray().Any(alert => alert.GetProperty("id").GetString() == "decky-errors" && alert.GetProperty("dismissed").GetBoolean()), "answer: alerts carry their dismissed state");
			string core = root.GetProperty("rows").EnumerateArray().Single(row => row.GetProperty("id").GetString() == "core-update").GetProperty("data").GetProperty("current").GetString()!;
			Check(core == "3.3.20", "answer: the tour still finds Core's version in the core-update row");
			int bytes = System.Text.Encoding.UTF8.GetByteCount(json);
			Check(bytes < 131072, $"answer: {bytes} bytes, well within what the plugin reads");
			Console.WriteLine($"     (Vonn's PC answer: {report.Rows.Count} rows, {bytes} bytes)");
		}
		finally { Directory.Delete(Path.GetDirectoryName(plugins)!, true); }
	}

	// ---------- one bad row or section never takes the answer down ----------

	private sealed class Throwing : IReadOnlyList<HealthRow>
	{
		public HealthRow this[int index] => throw new InvalidOperationException("boom");
		public int Count => throw new InvalidOperationException("boom");
		public IEnumerator<HealthRow> GetEnumerator() => throw new InvalidOperationException("boom");
		IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();
	}

	private static void FailSafe(Action<bool, string> Check)
	{
		DateTimeOffset now = new(2026, 12, 3, 4, 29, 0, TimeSpan.FromHours(-5));
		var inputs = new CoreHealthInputs
		{
			Now = now, ServerRead = ServerStatusRead.NotConfigured, TvEnabled = true, TvPaired = true, TvReachable = true,
			PcFreeBytes = 300L * 1000 * 1000 * 1000, PcTotalBytes = 1000L * 1000 * 1000 * 1000, CoreVersion = "3.3.20", CoreUpdateAvailable = false,
		};
		HealthReport good = CoreHealthPolicy.Evaluate(inputs);
		HealthReport bad = CoreHealthPolicy.Evaluate(inputs with { EmulatorRows = new Throwing(), BatchTwoRows = new Throwing(), DeckyPlugins = new DeckyPluginInputs("Healthy", null!) });
		Check(bad.Rows.Select(row => row.Id).SequenceEqual(good.Rows.Select(row => row.Id)) && bad.Failed.Select(failure => failure.Section).OrderBy(name => name).SequenceEqual(new[] { "batch-two", "decky-plugins", "emulators" }),
			"fail-safe: sections that throw are left out and named; every other row still answers");
		Check(good.Failed.Count == 0, "fail-safe: nothing named when nothing failed");

		// Rows the serialiser rejects: a NaN, a cycle. Each is left out and named; the rest is written.
		var cycle = new Dictionary<string, object?>();
		cycle["self"] = cycle;
		var rows = good.Rows.Concat(new[]
		{
			new HealthRow("nan", HealthLevel.Attention, "x", new Dictionary<string, object?> { ["value"] = double.NaN }),
			new HealthRow("cycle", HealthLevel.Attention, "x", cycle),
			new HealthRow("infinite", HealthLevel.Info, "x", new Dictionary<string, object?> { ["nested"] = new[] { new Dictionary<string, object?> { ["v"] = double.PositiveInfinity } } }),
		}).ToList();
		var failed = new List<HealthFailure>();
		string json = HealthViewJson.Write(good with { Rows = rows, Attention = good.Attention + 2 }, false, new Dictionary<string, HealthAlertEntry>(), failed);
		using JsonDocument document = JsonDocument.Parse(json);
		Check(document.RootElement.GetProperty("rows").GetArrayLength() == good.Rows.Count && failed.Select(failure => failure.Section).SequenceEqual(new[] { "row nan", "row cycle", "row infinite" }),
			"fail-safe: a row the serialiser rejects (NaN, a cycle, infinity) is left out and named; the rest is written");
		Check(document.RootElement.GetProperty("attention").GetInt32() == good.Attention, "fail-safe: attention counts only the rows written");
		Check(HealthAnswerTests.NotPlain(rows[^3].Data, "nan").Any() && HealthAnswerTests.NotPlain(new Dictionary<string, object?> { ["t"] = (1, 2) }, "tuple").Single() == "tuple.t: ValueTuple`2",
			"fail-safe: the plain-JSON audit catches a NaN and a ValueTuple");

		using JsonDocument error = JsonDocument.Parse(HealthViewJson.Error(new IOException("disk gone at C:\\Users\\Vonn")));
		JsonElement row = error.RootElement.GetProperty("rows")[0];
		Check(row.GetProperty("id").GetString() == "health-error" && row.GetProperty("data").GetProperty("error").GetString() == "IOException" && !error.RootElement.GetRawText().Contains("Vonn"),
			"fail-safe: when nothing can be built, one health-error row (the type only; the message stays in agent.log)");
	}
}
