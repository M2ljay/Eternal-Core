namespace Playhub.GameSession;

// The helper's log, %LOCALAPPDATA%\Playhub\logs\game-session.log. Until Mark IV this was UwpSessionLog in UwpSession.cs.
internal static class GameSessionLog
{
#if PLAYHUB_TEST_FIXTURE
    internal static string? FixtureDirectory;
#endif
    internal static void Write(string message)
    {
        try
        {
#if PLAYHUB_TEST_FIXTURE
            string? directory = FixtureDirectory;
            if (directory is null) return;
#else
            var directory = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Playhub", "logs");
#endif
            Directory.CreateDirectory(directory);
            File.AppendAllText(Path.Combine(directory, "game-session.log"), $"{DateTimeOffset.Now:O} {message}\n");
        }
        catch { }
    }
}
