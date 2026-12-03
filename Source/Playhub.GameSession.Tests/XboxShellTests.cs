using System.Net;
using GamingMode.Services;
using Playhub.GameSession;

internal static class XboxShellTests
{
    internal static void Run(string fixtureDirectory)
    {
        var directory = Path.Combine(fixtureDirectory, "shell-broker");
        var starts = 0;
        var present = false;
        var clock = 0L;
        var broker = new XboxShellBroker(directory, () => present, () => starts++, () => clock);
        var token = File.ReadAllText(Path.Combine(directory, "xbox-shell-token"));
        Check(!broker.RequestShell(IPAddress.Loopback, "invalid") && starts == 0,
            "Broker denies unauthenticated shell startup");
        Check(!broker.RequestShell(IPAddress.Parse("192.0.2.5"), token) && starts == 0,
            "Broker denies remote shell startup even with the valid token");
        Check(broker.RequestShell(IPAddress.Loopback, token) && starts == 1,
            "Authenticated shell startup executes at the broker instead of the Steam child");
        Check(broker.RequestShell(IPAddress.IPv6Loopback, token) && starts == 1,
            "Concurrent or repeated startup requests cannot spawn another Explorer during initialization");
        present = true;
        clock = 20000;
        Check(broker.RequestShell(IPAddress.Loopback, token) && starts == 1,
            "Existing desktop shell causes no process launch");

        // Mark IV: the helper's Xbox shell bootstrap is gone; only the Win32 return hand-off talks to the broker.
        File.WriteAllText(Path.Combine(directory, "config.json"), "{\"safety\":{\"apiPort\":49234}}");
        using var handler = new Handler();
        using var client = new HttpClient(handler);
        handler.WaitOnce = true;
        int sentBefore = handler.Sent;
        XboxShellBrokerClient.ArmGameReturnAsync(directory, client, 2485417537, 12345, CancellationToken.None).GetAwaiter().GetResult();
        Check(handler.Sent == sentBefore + 2 && handler.Url == "http://127.0.0.1:49234/session/steam/arm-return?appId=2485417537&gamePid=12345"
            && handler.Token == token && handler.Method == HttpMethod.Post, "Game return waits for the exact active game without requiring Decky");
        handler.Code = HttpStatusCode.Unauthorized;
        sentBefore = handler.Sent;
        XboxShellBrokerClient.ArmGameReturnAsync(directory, client, 2485417537, 12345, CancellationToken.None).GetAwaiter().GetResult();
        Check(handler.Sent == sentBefore + 1, "Rejected return arm does not keep retrying");
    }

    private static void Check(bool condition, string name)
    {
        if (!condition) throw new Exception(name);
        Console.WriteLine("PASS " + name);
    }

    private sealed class Handler : HttpMessageHandler
    {
        public HttpStatusCode Code = HttpStatusCode.OK;
        public string Url = "", Token = "";
        public HttpMethod? Method;
        public bool WaitOnce;
        public int Sent;
        protected override HttpResponseMessage Send(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Url = request.RequestUri!.AbsoluteUri;
            Method = request.Method;
            Token = request.Headers.GetValues("X-Playhub-Shell-Token").Single();
            Sent++;
            var armed = WaitOnce ? "{\"ok\":false}" : "{\"ok\":true}";
            WaitOnce = false;
            return new HttpResponseMessage(Code) { Content = new StringContent(armed) };
        }
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(Send(request, cancellationToken));
    }
}
