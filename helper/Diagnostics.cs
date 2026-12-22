using StatisticsAnalysisTool.Network;
using System.Collections;
using System.Text;

namespace AlbionHelper;

/// <summary>
/// Writes a short description of market / mail packets to debug.log, so a wrong packet layout
/// can be fixed from a player's log without guessing. Size-capped; personal data is limited to item ids and prices.
/// </summary>
internal static class DebugLog
{
    private const long MaxBytes = 2_000_000;
    private static readonly Lock Gate = new();
    private static readonly string FilePath = Path.Combine(UserData.Folder, "debug.log");

    public static void Packet(string kind, int code, Dictionary<byte, object> p, string? note = null)
    {
        var sb = new StringBuilder();
        sb.Append($"{DateTime.Now:HH:mm:ss} {kind} {code} {NameOf(code)}");
        if (note is not null)
        {
            sb.Append(" [").Append(note).Append(']');
        }
        foreach (var (key, value) in p.OrderBy(x => x.Key))
        {
            if (key is 252 or 253)
            {
                continue;
            }
            sb.Append("\n   ").Append(key).Append(": ").Append(Describe(value));
        }
        Write(sb.ToString());
    }

    public static void Line(string text) => Write($"{DateTime.Now:HH:mm:ss} {text}");

    private static string NameOf(int code) => Enum.IsDefined(typeof(OperationCodes), code) ? ((OperationCodes) code).ToString() : "?";

    private static string Describe(object? v)
    {
        switch (v)
        {
            case null:
                return "null";
            case string s:
                return $"\"{Cut(s, 300)}\"";
            case byte[] bytes:
                return $"byte[{bytes.Length}]";
            case IEnumerable e:
                var items = e.Cast<object?>().ToList();
                var head = string.Join(", ", items.Take(3).Select(x => x is string str ? $"\"{Cut(str, 300)}\"" : x?.ToString() ?? "null"));
                return $"{v.GetType().Name}[{items.Count}] {head}{(items.Count > 3 ? ", …" : "")}";
            default:
                return $"{v.GetType().Name} {v}";
        }
    }

    private static string Cut(string s, int max) => s.Length > max ? s[..max] + "…" : s;

    private static void Write(string text)
    {
        try
        {
            lock (Gate)
            {
                var info = new FileInfo(FilePath);
                if (info.Exists && info.Length > MaxBytes)
                {
                    File.Move(FilePath, FilePath + ".old", true);
                }
                File.AppendAllText(FilePath, text + Environment.NewLine, Encoding.UTF8);
            }
        }
        catch
        {
            // logging must never break capture
        }
    }

    /// <summary>True for packets worth logging: market entries, marketplace mails, or auction/mail operations.</summary>
    public static bool Interesting(int code, Dictionary<byte, object> p)
    {
        var name = NameOf(code);
        if (name.Contains("Auction", StringComparison.Ordinal) || name.Contains("Mail", StringComparison.Ordinal))
        {
            return true;
        }
        return p.Values.Any(v => Mentions(v, "UnitPriceSilver") || Mentions(v, "MARKETPLACE"));
    }

    private static bool Mentions(object? v, string needle) => v switch
    {
        string s => s.Contains(needle, StringComparison.Ordinal),
        string[] a => a.Any(x => x?.Contains(needle, StringComparison.Ordinal) == true),
        object[] a => a.Any(x => x is string s && s.Contains(needle, StringComparison.Ordinal)),
        _ => false
    };
}

/// <summary>
/// Destiny Board ("achievements" inside the game) arrives in full at login. Layout is not documented,
/// so the raw parameters are dumped to achievements-*.json for analysis (own character data, stays in the profile).
/// </summary>
public sealed class AchievementDumpHandler(EventCodes code) : EventPacketHandler<RawEvent>((int) code)
{
    private int _n;

    protected override Task OnActionAsync(RawEvent e)
    {
        if (Interlocked.Increment(ref _n) > 5)
        {
            return Task.CompletedTask;
        }
        try
        {
            var dump = e.P.Where(x => x.Key < 252).ToDictionary(x => x.Key.ToString(), x => Plain(x.Value));
            var path = Path.Combine(UserData.Folder, $"achievements-{code}-{_n}.json");
            File.WriteAllText(path, System.Text.Json.JsonSerializer.Serialize(dump));
            DebugLog.Line($"event {(int) code} {code}: dumped {dump.Count} params to {Path.GetFileName(path)}");
        }
        catch (Exception ex)
        {
            DebugLog.Line($"event {code} dump failed: {ex.Message}");
        }
        return Task.CompletedTask;
    }

    private static object? Plain(object? v) => v switch
    {
        null => null,
        string s => s,
        byte[] b => b.Select(x => (int) x).ToArray(),
        Dictionary<byte, object> d => d.ToDictionary(x => x.Key.ToString(), x => Plain(x.Value)),
        IEnumerable e => e.Cast<object?>().Select(Plain).ToArray(),
        _ => v.ToString()
    };
}

/// <summary>Catch-all for response codes nobody handles: logs market/mail looking packets.</summary>
public sealed class DiagResponseHandler(int code) : ResponsePacketHandler<RawEvent>(code)
{
    private int _seen;

    protected override Task OnActionAsync(RawEvent e)
    {
        if (DebugLog.Interesting(Code, e.P))
        {
            DebugLog.Packet("resp", Code, e.P);
        }
        else if (Interlocked.Increment(ref _seen) <= 20)
        {
            // short trace of everything else: shows which operation a game window really uses
            DebugLog.Line($"resp {Code} keys {string.Join(",", e.P.Keys.Where(k => k < 252))}");
        }
        return Task.CompletedTask;
    }
}

/// <summary>Catch-all for requests: logs auction/mail requests (shows which operation a game window uses).</summary>
public sealed class DiagRequestHandler(int code) : RequestPacketHandler<RawEvent>(code)
{
    protected override Task OnActionAsync(RawEvent e)
    {
        if (DebugLog.Interesting(Code, e.P))
        {
            DebugLog.Packet("req ", Code, e.P);
        }
        return Task.CompletedTask;
    }
}
