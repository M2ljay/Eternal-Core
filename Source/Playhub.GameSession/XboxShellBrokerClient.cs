using System.Net.Http;
using System.Text.Json;

namespace Playhub.GameSession;

internal static class XboxShellBrokerClient
{
    // Mark IV (docs/eternal/STEAM-ONLY.md): only the Win32 return hand-off is left here. The Xbox shell bootstrap
    // (ensure, direct-activation readiness and its bootstrap ticket) went with the Xbox launch modes.
    internal static async Task ArmGameReturnAsync(string directory, HttpClient client, uint appId, uint gamePid,
        CancellationToken stop)
    {
        try
        {
            var token = (await File.ReadAllTextAsync(Path.Combine(directory, "xbox-shell-token"), stop)).Trim();
            int port = Port(directory);
            long started = Environment.TickCount64;
            // A launch curtain or a slow title may delay the first eligible
            // game window. Back off after the initial focus handoff.
            while (Environment.TickCount64 - started < 45000)
            {
                using var request = new HttpRequestMessage(HttpMethod.Post,
                    $"http://127.0.0.1:{port}/session/steam/arm-return?appId={appId}&gamePid={gamePid}");
                request.Headers.Add("X-Playhub-Shell-Token", token);
                try
                {
                    using var response = await client.SendAsync(request, stop);
                    if (!response.IsSuccessStatusCode) return;
                    using var result = JsonDocument.Parse(await response.Content.ReadAsStringAsync(stop));
                    if(result.RootElement.ValueKind!=JsonValueKind.Object||!result.RootElement.TryGetProperty("ok",out var ok))return;
                    if(ok.ValueKind!=JsonValueKind.False)return;
                }
                catch (OperationCanceledException) when (!stop.IsCancellationRequested) { }
                catch (HttpRequestException) when (!stop.IsCancellationRequested) { }
                await Task.Delay(Environment.TickCount64 - started < 3000 ? 250 : 750, stop);
            }
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or HttpRequestException
            or OperationCanceledException or JsonException or ArgumentException) { }
    }

    private static int Port(string directory)
    {
        var path = Path.Combine(directory, "config.json");
        if (!File.Exists(path)) return 47991;
        using var config = JsonDocument.Parse(File.ReadAllText(path));
        return config.RootElement.TryGetProperty("safety", out var safety) && safety.TryGetProperty("apiPort", out var value) &&
            value.TryGetInt32(out var port) && port is > 0 and < 65536 ? port : 47991;
    }
}
