using System.Text.Json;

namespace AlbionHelper;

/// <summary>Reads a few public addresses that do not answer web pages directly (no CORS): kill feed, Steam player count, item icons.</summary>
internal static class PublicData
{
    private const int MaxBytes = 4 * 1024 * 1024;
    private static readonly HttpClient Http = new(new HttpClientHandler { AutomaticDecompression = System.Net.DecompressionMethods.All, AllowAutoRedirect = false })
    {
        Timeout = TimeSpan.FromSeconds(20),
        MaxResponseContentBufferSize = MaxBytes
    };
    private static readonly string[] Allowed =
    [
        "https://gameinfo.albiononline.com/api/gameinfo/events?",
        "https://gameinfo-ams.albiononline.com/api/gameinfo/events?",
        "https://gameinfo-sgp.albiononline.com/api/gameinfo/events?",
        "https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=761890",
        "https://render.albiononline.com/v1/item/"
    ];

    /// <summary>request: {"id":1,"url":"..."}; the answer repeats the id: {"id":1,"ok":true,"body":"base64"}.</summary>
    public static async Task<string> AnswerAsync(string request)
    {
        var id = 0;
        try
        {
            using var doc = JsonDocument.Parse(request);
            id = doc.RootElement.GetProperty("id").GetInt32();
            var url = doc.RootElement.GetProperty("url").GetString() ?? "";
            if (Allowed.Any(a => url.StartsWith(a, StringComparison.Ordinal)))
            {
                return JsonSerializer.Serialize(new { id, ok = true, body = Convert.ToBase64String(await Http.GetByteArrayAsync(url)) });
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException or KeyNotFoundException or InvalidOperationException or FormatException)
        {
            // answered below
        }
        return JsonSerializer.Serialize(new { id, ok = false, body = "" });
    }
}