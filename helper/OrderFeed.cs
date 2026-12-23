using System.Net.Sockets;
using System.Text;
using System.Text.Json;

namespace AlbionHelper;

/// <summary>
/// Listens (read-only) to the public Albion Online Data Project order feed of one game world: orders that other players'
/// Data Clients upload when they open an item on the market, with amounts. Minimal NATS text protocol over TCP.
/// Traffic is small (~100 KB per minute).
/// </summary>
public sealed class OrderFeed : IDisposable
{
    private const string Host = "nats.albion-online-data.com";
    private const string Subject = "marketorders.ingest";

    // AODP location ids of the markets the tool works with
    private static readonly Dictionary<int, string> Markets = new()
    {
        [7] = "Thetford", [1002] = "Lymhurst", [2004] = "Bridgewatch", [3008] = "Martlock",
        [4002] = "Fort Sterling", [3005] = "Caerleon", [3003] = "Black Market", [5003] = "Brecilien"
    };

    private readonly MarketTracker _market;
    private readonly int _port;
    private readonly CancellationTokenSource _stop = new();
    private Task? _loop;

    public long Orders { get; private set; }
    public DateTime LastMessageUtc { get; private set; }

    public OrderFeed(MarketTracker market, int port)
    {
        _market = market;
        _port = port;
    }

    public bool Running => _loop is { IsCompleted: false };

    public void Start()
    {
        if (!Running)
        {
            _loop = Task.Run(() => RunAsync(_stop.Token));
        }
    }

    public void Dispose()
    {
        _stop.Cancel();
        _stop.Dispose();
    }

    private async Task RunAsync(CancellationToken stop)
    {
        var delay = TimeSpan.FromSeconds(5);
        while (!stop.IsCancellationRequested)
        {
            try
            {
                await ListenAsync(stop);
                delay = TimeSpan.FromSeconds(5);
            }
            catch (OperationCanceledException) when (stop.IsCancellationRequested)
            {
                return;
            }
            catch (Exception ex)
            {
                DebugLog.Line("order feed: " + ex.Message);
            }
            // reconnect with growing pause (max 5 min)
            try { await Task.Delay(delay, stop); } catch (OperationCanceledException) { return; }
            delay = TimeSpan.FromSeconds(Math.Min(300, delay.TotalSeconds * 2));
        }
    }

    private async Task ListenAsync(CancellationToken stop)
    {
        using var tcp = new TcpClient();
        await tcp.ConnectAsync(Host, _port, stop);
        await using var net = tcp.GetStream();
        using var reader = new StreamReader(net, new UTF8Encoding(false), false, 65536);
        await using var writer = new StreamWriter(net, new UTF8Encoding(false)) { NewLine = "\r\n", AutoFlush = true };

        var info = await reader.ReadLineAsync(stop);
        if (info is null || !info.StartsWith("INFO", StringComparison.Ordinal))
        {
            throw new IOException("unexpected greeting");
        }
        await writer.WriteLineAsync("CONNECT {\"verbose\":false,\"pedantic\":false,\"user\":\"public\",\"pass\":\"thenewalbiondata\",\"name\":\"AlbionHelper\",\"lang\":\"csharp\",\"version\":\"" + Updater.CurrentText + "\"}");
        await writer.WriteLineAsync($"SUB {Subject} 1");
        DebugLog.Line("order feed: connected");

        var buffer = new char[1 << 20];
        while (!stop.IsCancellationRequested)
        {
            // the server pings every 2 minutes; silence for 5 means a dead connection
            using var idle = CancellationTokenSource.CreateLinkedTokenSource(stop);
            idle.CancelAfter(TimeSpan.FromMinutes(5));
            var line = await reader.ReadLineAsync(idle.Token) ?? throw new IOException("connection closed");
            if (line == "PING")
            {
                await writer.WriteLineAsync("PONG");
                continue;
            }
            if (line.StartsWith("-ERR", StringComparison.Ordinal))
            {
                throw new IOException(line);
            }
            if (!line.StartsWith("MSG ", StringComparison.Ordinal))
            {
                continue;
            }
            // MSG <subject> <sid> [reply-to] <#bytes>
            var size = int.Parse(line[(line.LastIndexOf(' ') + 1)..]);
            var payload = size <= buffer.Length ? buffer : new char[size];
            var got = 0;
            while (got < size)
            {
                var n = await reader.ReadAsync(payload.AsMemory(got, size - got), idle.Token);
                if (n == 0)
                {
                    throw new IOException("connection closed");
                }
                got += n;
            }
            await reader.ReadLineAsync(idle.Token); // trailing CRLF
            Handle(new string(payload, 0, size));
        }
    }

    private void Handle(string json)
    {
        try
        {
            var upload = JsonSerializer.Deserialize<Upload>(json, JsonOptions);
            if (upload?.Orders is not { Count: > 0 } orders)
            {
                return;
            }
            LastMessageUtc = DateTime.UtcNow;
            Orders += orders.Count;
            // one upload = one page of one market window: group by market and side
            foreach (var group in orders.GroupBy(o => (o.LocationId, Buy: o.AuctionType == "request")))
            {
                if (Markets.TryGetValue(group.Key.LocationId, out var city))
                {
                    _market.FeedListing(city, group.Select(o => new AuctionEntry
                    {
                        Id = o.Id,
                        ItemTypeId = o.ItemTypeId,
                        EnchantmentLevel = o.EnchantmentLevel,
                        QualityLevel = o.QualityLevel,
                        UnitPriceSilver = o.UnitPriceSilver,
                        Amount = o.Amount,
                        AuctionType = o.AuctionType
                    }), group.Key.Buy);
                }
            }
        }
        catch (JsonException)
        {
            // not an order upload
        }
    }

    // some clients send numbers as strings
    private static readonly JsonSerializerOptions JsonOptions = new() { NumberHandling = System.Text.Json.Serialization.JsonNumberHandling.AllowReadingFromString };

    private sealed class Upload
    {
        public List<FeedOrder>? Orders { get; set; }
    }

    private sealed class FeedOrder
    {
        public long Id { get; set; }
        public string? ItemTypeId { get; set; }
        public int LocationId { get; set; }
        public int QualityLevel { get; set; }
        public int EnchantmentLevel { get; set; }
        public long UnitPriceSilver { get; set; }
        public int Amount { get; set; }
        public string? AuctionType { get; set; }
    }
}
