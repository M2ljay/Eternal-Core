using System.Text.Json;
using System.Text.Json.Nodes;
using GamingMode.Services;

// Eternal Core Mark IV (docs/eternal/STEAM-ONLY.md): the Steam shortcuts Core made for store games, read from the retired
// store library's ownership file, a token for what the user confirmed, the backup before anything changes, and the
// forget step that drops only the shortcuts Big Picture removed. A real file in a temporary folder, shaped as the
// retired Playhub.StoreHost wrote it (StoreSteamShortcutRegistry, camelCase).
static class StoreShortcutCleanupTests
{
	internal static void Run(Action<bool, string> Check)
	{
		string folder = Path.Combine(Path.GetTempPath(), "core-store-shortcuts-" + Guid.NewGuid().ToString("N"));
		Directory.CreateDirectory(folder);
		try
		{
			string path = Path.Combine(folder, StoreShortcutCleanupPolicy.FileName);
			Check(StoreShortcutCleanupPolicy.Read(path).Count == 0 && StoreShortcutCleanupPolicy.Row(StoreShortcutCleanupPolicy.Read(path)) is null,
				"store shortcuts: no ownership file, no row");

			const string session = "C:\\Users\\vonn\\AppData\\Local\\Programs\\Playhub\\Playhub.GameSession.exe";
			string file = JsonSerializer.Serialize(new
			{
				version = 1,
				owned = new object[]
				{
					new { appId = 3000000001u, key = new { store = "epic", id = "fn" }, accountRevision = 4, title = "Fortnite", executable = session,
						arguments = "--store-library epic fn", startDirectory = "C:\\Users\\vonn\\AppData\\Local\\Programs\\Playhub", epicNamespace = "fn" },
					new { appId = 3000000002u, key = new { store = "gog", id = "1207658924" }, accountRevision = 2, title = "Witcher 3", executable = "\"" + session + "\"",
						arguments = "--store-library gog 1207658924", startDirectory = "C:\\Users\\vonn\\AppData\\Local\\Programs\\Playhub" },
					new { appId = 3000000003u, key = new { store = "xbox", id = "9NBLGGH4R315" }, accountRevision = 1, title = "Not ours", executable = "C:\\Games\\other.exe",
						arguments = "", startDirectory = "C:\\Games" },
					new { appId = 3000000001u, key = new { store = "amazon", id = "dup" }, accountRevision = 1, title = "Duplicate id", executable = session,
						arguments = "", startDirectory = "" },
				},
				requests = new object[] { new { id = Guid.NewGuid(), store = "xbox", accountRevision = 1, created = DateTimeOffset.UnixEpoch, claims = Array.Empty<object>() } },
				createdRuntimeExecutable = session,
			}, new JsonSerializerOptions { WriteIndented = true });
			File.WriteAllText(path, file);

			var shortcuts = StoreShortcutCleanupPolicy.Read(path);
			Check(shortcuts.Count == 2 && shortcuts[0].Store == "epic" && shortcuts[1].Title == "Witcher 3",
				"store shortcuts: only Core's session shortcuts, once per app id: " + string.Join(", ", shortcuts.Select(item => item.Title)));
			HealthRow? row = StoreShortcutCleanupPolicy.Row(shortcuts);
			Check(row is { Id: "store-shortcuts", Level: HealthLevel.Attention, State: "found" } && (int)row.Data["count"]! == 2,
				"store shortcuts: a row that needs attention, with the count");
			string id = (string)row!.Data["fix"]!;
			Check(StoreShortcutCleanupPolicy.IsAction(id) && !StoreShortcutCleanupPolicy.IsAction("store-shortcuts-zz") && !StoreShortcutCleanupPolicy.IsAction("plugins-tidy-12345678"),
				"store shortcuts: the action id is the prefix and an 8-digit token");

			var stale = StoreShortcutCleanupPolicy.Begin(path, "store-shortcuts-00000000", DateTimeOffset.UnixEpoch);
			Check(!stale.Ok && stale.Result == "changed" && stale.Backup is null && Directory.GetFiles(folder).Length == 1,
				"store shortcuts: a token for another list changes nothing and backs up nothing");

			var now = new DateTimeOffset(2026, 12, 3, 21, 5, 9, TimeSpan.Zero);
			var begin = StoreShortcutCleanupPolicy.Begin(path, id, now);
			Check(begin.Ok && begin.Shortcuts.Count == 2 && begin.Backup == path + ".before-cleanup-20261203-210509" && File.ReadAllText(begin.Backup!) == file,
				"store shortcuts: begin copies the file aside unchanged first");
			var again = StoreShortcutCleanupPolicy.Begin(path, id, now);
			Check(again.Ok && again.Backup == path + ".before-cleanup-20261203-210509-2", "store shortcuts: a second backup never overwrites the first");

			var forgotten = StoreShortcutCleanupPolicy.Forget(path, id, new uint[] { 3000000002u, 3000000003u, 42u });
			Check(forgotten is { Ok: true, Result: "partial", Forgotten: 1, Left: 1 }, "store shortcuts: only a listed Core shortcut is forgotten (not the foreign one, not an unknown id)");
			JsonNode after = JsonNode.Parse(File.ReadAllText(path))!;
			Check(after["owned"]!.AsArray().Count == 3 && after["requests"]!.AsArray().Count == 1 && (string?)after["createdRuntimeExecutable"] == session
				&& (string?)after["owned"]![0]!["epicNamespace"] == "fn",
				"store shortcuts: the rest of the file stays as it was");
			Check(!File.Exists(path + ".writing"), "store shortcuts: the file is replaced, no temporary left");

			var old = StoreShortcutCleanupPolicy.Forget(path, id, new uint[] { 3000000001u });
			Check(!old.Ok && old.Result == "changed", "store shortcuts: after a change the old token forgets nothing");
			string current = (string)StoreShortcutCleanupPolicy.Row(StoreShortcutCleanupPolicy.Read(path))!.Data["fix"]!;
			var none = StoreShortcutCleanupPolicy.Forget(path, current, Array.Empty<uint>());
			Check(none is { Ok: true, Result: "none-removed", Left: 1 }, "store shortcuts: shortcuts left in Steam stay listed");
			var last = StoreShortcutCleanupPolicy.Forget(path, current, new uint[] { 3000000001u });
			Check(last is { Ok: true, Result: "removed", Left: 0 } && StoreShortcutCleanupPolicy.Row(StoreShortcutCleanupPolicy.Read(path)) is null && File.Exists(path),
				"store shortcuts: once all are gone the row goes; the file itself stays");

			File.WriteAllText(path, "{ not json");
			bool threw = false;
			try { StoreShortcutCleanupPolicy.Read(path); } catch (JsonException) { threw = true; }
			Check(threw, "store shortcuts: an unreadable file is an error (the agent leaves the row out), never an empty list");
		}
		finally { Directory.Delete(folder, recursive: true); }
	}
}
