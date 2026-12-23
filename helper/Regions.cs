namespace AlbionHelper;

/// <summary>
/// Albion runs three separate worlds with their own markets. Prices, bank, orders and journal of one must never mix
/// with another, so each has its own API host, order feed port and data folder.
/// </summary>
internal static class Regions
{
    public const string Default = "europe";

    // AODP: feed port per world; game server addresses as in albiondata-client (client/albion_state.go)
    private static readonly Dictionary<string, (int FeedPort, string ServerPrefix)> All = new()
    {
        ["europe"] = (34222, "193.169.238."),
        ["west"] = (4222, "5.188.125."),
        ["east"] = (24222, "5.45.187.")
    };

    public static bool IsKnown(string? code) => code is not null && All.ContainsKey(code);

    public static int FeedPort(string code) => All[code].FeedPort;

    /// <summary>World a game server address belongs to; null = unknown address.</summary>
    public static string? OfServer(ReadOnlySpan<byte> ipv4)
    {
        foreach (var (code, (_, prefix)) in All)
        {
            var parts = prefix.Split('.');
            if (ipv4[0] == byte.Parse(parts[0]) && ipv4[1] == byte.Parse(parts[1]) && ipv4[2] == byte.Parse(parts[2]))
            {
                return code;
            }
        }
        return null;
    }
}
