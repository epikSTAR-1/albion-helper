using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace AlbionHelper;

/// <summary>
/// Sends watchlist alerts to the player's own Telegram bot or Discord channel.
/// Keys are kept encrypted for this Windows user (DPAPI) and never go back to the page or into the log.
/// </summary>
internal sealed partial class Phone(Settings settings)
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(15) };

    [GeneratedRegex(@"^\d{5,}:[\w-]{30,}$")]
    private static partial Regex TokenFormat();

    [GeneratedRegex(@"^https://(?:(?:ptb|canary)\.)?discord(?:app)?\.com/api/webhooks/\d+/[\w-]+$")]
    private static partial Regex WebhookFormat();

    /// <summary>Runs a request of the settings page; returns the code of the text the page shows.</summary>
    public async Task<string> HandleAsync(string action, string value, string hello)
    {
        try
        {
            switch (action)
            {
                case "telegram":
                    return await ConnectTelegramAsync(value, hello);
                case "discord":
                    if (!WebhookFormat().IsMatch(value)) return "badurl";
                    if (!await SendDiscordAsync(value, hello)) return "failed";
                    settings.DiscordKey = Protect(value);
                    settings.Save();
                    return "discord";
                case "off":
                    if (value == "telegram") settings.TelegramKey = null; else settings.DiscordKey = null;
                    settings.Save();
                    return "off";
                case "test":
                    return await SendAsync(value) ? "sent" : "failed";
                default:
                    return "failed";
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            return "failed";
        }
    }

    /// <summary>To every connected channel; false if any of them failed.</summary>
    public async Task<bool> SendAsync(string text)
    {
        var ok = true;
        try
        {
            // "<chat id> <token>"
            if (Unprotect(settings.TelegramKey)?.Split(' ') is [var chat, var token]) ok &= await SendTelegramAsync(token, chat, text);
            if (Unprotect(settings.DiscordKey) is { } url) ok &= await SendDiscordAsync(url, text);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            ok = false; // the message would name the address with the key, so only the fact is logged
        }
        if (!ok) DebugLog.Line("phone alert was not delivered");
        return ok;
    }

    private async Task<string> ConnectTelegramAsync(string token, string hello)
    {
        if (!TokenFormat().IsMatch(token)) return "badtoken";
        using var r = await Http.GetAsync($"https://api.telegram.org/bot{token}/getUpdates");
        if (!r.IsSuccessStatusCode) return "refused";
        using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync());
        // the newest private message to the bot is its owner saying hello
        string? chat = null;
        foreach (var u in doc.RootElement.GetProperty("result").EnumerateArray())
        {
            if (u.TryGetProperty("message", out var m) && m.TryGetProperty("chat", out var c) && c.GetProperty("type").GetString() == "private")
            {
                chat = c.GetProperty("id").GetRawText();
            }
        }
        if (chat is null) return "nomessage";
        if (!await SendTelegramAsync(token, chat, hello)) return "failed";
        settings.TelegramKey = Protect($"{chat} {token}");
        settings.Save();
        return "telegram";
    }

    private static async Task<bool> SendTelegramAsync(string token, string chat, string text)
    {
        using var r = await Http.PostAsJsonAsync($"https://api.telegram.org/bot{token}/sendMessage", new { chat_id = chat, text = Cut(text) });
        return r.IsSuccessStatusCode;
    }

    private static async Task<bool> SendDiscordAsync(string url, string text)
    {
        using var r = await Http.PostAsJsonAsync(url, new { username = "Albion Helper", content = Cut(text), allowed_mentions = new { parse = Array.Empty<string>() } });
        return r.IsSuccessStatusCode;
    }

    private static string Cut(string s) => s.Length > 1900 ? s[..1900] + "…" : s;

    private static string Protect(string s) => Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(s), null, DataProtectionScope.CurrentUser));

    private static string? Unprotect(string? s)
    {
        if (string.IsNullOrEmpty(s)) return null;
        try
        {
            return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(s), null, DataProtectionScope.CurrentUser));
        }
        catch (Exception ex) when (ex is CryptographicException or FormatException)
        {
            return null; // settings copied from another computer
        }
    }
}