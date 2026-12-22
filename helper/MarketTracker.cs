using StatisticsAnalysisTool.Network;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace AlbionHelper;

/// <summary>
/// Things the player sees on the in-game market: live prices of opened items, own open orders,
/// and finished trades from marketplace mails. Written to live.js / orders.js / journal.js for the page.
/// </summary>
public sealed class MarketTracker
{
    private static readonly string[] Cities = ["Fort Sterling", "Bridgewatch", "Lymhurst", "Martlock", "Thetford", "Caerleon", "Brecilien"];
    private static readonly TimeSpan SaveDelay = TimeSpan.FromMilliseconds(800);
    private const double FixPoint = 10000d;

    private readonly string _folder;
    private readonly Dictionary<string, string> _clusterNames;
    private readonly Lock _lock = new();
    private readonly Dictionary<string, LivePrice> _live;
    private readonly Dictionary<string, List<Order>> _orders;   // city -> my orders there
    private readonly Dictionary<long, Trade> _journal;          // mail id -> trade
    private readonly Dictionary<long, MailInfo> _mailInfos = new();
    private readonly HashSet<string> _dirty = [];
    private System.Threading.Timer? _saveTimer;

    public string City { get; private set; } = "";
    /// <summary>Character name from the Join response: tells own orders apart in market lists.</summary>
    public string Player { get; private set; } = "";
    public event Action<string>? Changed;

    public MarketTracker(string folder, Dictionary<string, string> clusterNames)
    {
        _folder = folder;
        _clusterNames = clusterNames;
        // last known place: the helper may be (re)started while the game already stands in a city
        if (LoadJson<State>("state.json") is { } state)
        {
            City = state.City ?? "";
            Player = state.Player ?? "";
        }
        _live = LoadJson<Dictionary<string, LivePrice>>("live.json") ?? [];
        _orders = LoadJson<Dictionary<string, List<Order>>>("orders.json") ?? [];
        _journal = (LoadJson<List<Trade>>("journal.json") ?? []).GroupBy(x => x.MailId).ToDictionary(g => g.Key, g => g.First());
        var weekAgo = DateTimeOffset.UtcNow.AddDays(-7).ToUnixTimeMilliseconds();
        foreach (var key in _live.Where(x => x.Value.T < weekAgo).Select(x => x.Key).ToList())
        {
            _live.Remove(key);
        }
    }

    public void ClusterChanged(string? clusterKey)
    {
        if (string.IsNullOrEmpty(clusterKey))
        {
            return;
        }
        var id = clusterKey.Split('@', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? clusterKey;
        SetCity(CityOf(id));
    }

    /// <summary>A bank was opened: its cluster ("guid@clusterId") is where the player stands now.</summary>
    public void BankOpened(string location)
    {
        var at = location.LastIndexOf('@');
        if (at >= 0 && at < location.Length - 1)
        {
            SetCity(CityOf(location[(at + 1)..]));
        }
    }

    public void PlayerJoined(string? name)
    {
        if (!string.IsNullOrWhiteSpace(name) && name != Player)
        {
            Player = name;
            SaveState();
        }
    }

    private void SetCity(string city)
    {
        if (city != City)
        {
            City = city;
            SaveState();
        }
    }

    private void SaveState()
    {
        try
        {
            WriteAtomic(Path.Combine(_folder, "state.json"), JsonSerializer.Serialize(new State { City = City, Player = Player }, JsonOptions));
        }
        catch
        {
            // not critical
        }
    }

    /// <summary>
    /// The game's "my orders" window comes as an ordinary offers/requests list; it is ours when every entry
    /// belongs to the player (or, before the name is known, to one owner across several different items).
    /// </summary>
    public bool IsMine(IReadOnlyList<AuctionEntry> entries, bool isBuy)
    {
        var owners = entries.Select(e => isBuy ? e.BuyerName : e.SellerName).Distinct().ToList();
        if (owners.Count != 1 || string.IsNullOrEmpty(owners[0]))
        {
            return false;
        }
        if (!string.IsNullOrEmpty(Player))
        {
            return string.Equals(owners[0], Player, StringComparison.OrdinalIgnoreCase);
        }
        return entries.Select(e => e.ItemTypeId).Distinct().Count() > 1;
    }

    public string CityOf(string clusterId)
    {
        var name = _clusterNames.TryGetValue(clusterId, out var n) ? n : clusterId;
        return Cities.FirstOrDefault(c => name.Contains(c, StringComparison.OrdinalIgnoreCase)) ?? name;
    }

    /// <summary>Sell offers (isBuy=false) or buy requests (isBuy=true) shown for one item in the market window.</summary>
    public void MarketListing(IEnumerable<AuctionEntry> entries, bool isBuy)
    {
        if (string.IsNullOrEmpty(City))
        {
            return;
        }
        lock (_lock)
        {
            UpdateLevels(City, entries, isBuy, fromFeed: false);
            _dirty.Add("live");
        }
        ScheduleSave();
    }

    /// <summary>
    /// Orders other players' Data Clients just uploaded (public AODP feed): same shape as a market window page.
    /// Saved quietly once a minute; the page is told at most every 5 minutes.
    /// </summary>
    public void FeedListing(string city, IEnumerable<AuctionEntry> entries, bool isBuy)
    {
        lock (_lock)
        {
            UpdateLevels(city, entries, isBuy, fromFeed: true);
            _feedDirty = true;
        }
    }

    private bool _feedDirty;
    private DateTime _feedNotified = DateTime.MinValue;

    /// <summary>Called by a 1-minute timer: writes feed data, never more than one page reload per 5 minutes.</summary>
    public void FlushFeed()
    {
        lock (_lock)
        {
            if (!_feedDirty)
            {
                return;
            }
            _feedDirty = false;
            // feed data goes stale fast: keep a day of it
            var dayAgo = DateTimeOffset.UtcNow.AddDays(-1).ToUnixTimeMilliseconds();
            foreach (var key in _live.Where(x => (x.Value.SF || x.Value.BF) && x.Value.T < dayAgo).Select(x => x.Key).ToList())
            {
                _live.Remove(key);
            }
            // keep the page file small (~2-3 MB): at most 20 000 feed entries, newest first
            const int MaxFeed = 20_000;
            var feed = _live.Where(x => x.Value.SF || x.Value.BF).ToList();
            if (feed.Count > MaxFeed)
            {
                foreach (var old in feed.OrderByDescending(x => x.Value.T).Skip(MaxFeed))
                {
                    _live.Remove(old.Key);
                }
            }
            Write("live", "LIVE", _live);
        }
        if (DateTime.UtcNow - _feedNotified > TimeSpan.FromMinutes(5))
        {
            _feedNotified = DateTime.UtcNow;
            Changed?.Invoke("live");
        }
    }

    /// <summary>Replaces one side (sell offers / buy requests) of every item+quality in the list with its price levels.</summary>
    private void UpdateLevels(string city, IEnumerable<AuctionEntry> entries, bool isBuy, bool fromFeed)
    {
        var now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        foreach (var group in entries.Where(e => e.UnitPriceSilver > 0).GroupBy(e => (Id: ItemId(e), Q: Math.Max(1, e.QualityLevel))))
        {
            var key = $"{group.Key.Id}|{group.Key.Q}|{city}";
            if (!_live.TryGetValue(key, out var price))
            {
                price = new LivePrice();
                _live[key] = price;
            }
            // depth: amount at every price level (up to 20 levels), so the page can tell how many can really be bought/sold
            var levels = group.GroupBy(e => e.UnitPriceSilver / FixPoint)
                .Select(l => new[] { (long) l.Key, (long) l.Sum(e => e.Amount) });
            if (isBuy)
            {
                price.BL = levels.OrderByDescending(l => l[0]).Take(20).ToArray();
                price.B = price.BL[0][0];
                price.BA = (int) price.BL[0][1];
                price.BT = now;
                price.BF = fromFeed;
            }
            else
            {
                price.SL = levels.OrderBy(l => l[0]).Take(20).ToArray();
                price.S = price.SL[0][0];
                price.SA = (int) price.SL[0][1];
                price.ST = now;
                price.SF = fromFeed;
            }
            price.T = now;
        }
    }

    /// <summary>The player's own open sell offers / buy requests at the current market.</summary>
    public void MyOrders(IEnumerable<AuctionEntry> entries, bool isBuy)
    {
        if (string.IsNullOrEmpty(City))
        {
            return;
        }
        lock (_lock)
        {
            var list = _orders.TryGetValue(City, out var l) ? l : [];
            list.RemoveAll(o => o.Buy == isBuy);
            list.AddRange(entries.Select(e => new Order
            {
                Id = e.Id,
                Item = ItemId(e),
                Q = Math.Max(1, e.QualityLevel),
                Price = (long) (e.UnitPriceSilver / FixPoint),
                Amount = e.Amount,
                Buy = isBuy,
                Expires = e.Expires
            }));
            _orders[City] = list;
            _dirty.Add("orders");
        }
        ScheduleSave();
    }

    public void MailInfos(IEnumerable<MailInfo> infos)
    {
        lock (_lock)
        {
            foreach (var info in infos)
            {
                _mailInfos[info.Id] = info;
            }
        }
    }

    /// <summary>Content of an opened marketplace mail: "quantity|item|total|unit[|...]" with prices in internal fixed point.</summary>
    public void MailRead(long mailId, string content)
    {
        MailInfo? info;
        lock (_lock)
        {
            if (_journal.ContainsKey(mailId) || !_mailInfos.TryGetValue(mailId, out info))
            {
                return;
            }
        }

        var kind = info.Type switch
        {
            "MARKETPLACE_SELLORDER_FINISHED_SUMMARY" => "sold",
            "MARKETPLACE_BUYORDER_FINISHED_SUMMARY" => "bought",
            _ => null
        };
        var parts = content.Split('|');
        if (kind is null || parts.Length < 4 || !int.TryParse(parts[0], out var qty) || !long.TryParse(parts[2], out var total))
        {
            return;
        }

        lock (_lock)
        {
            _journal[mailId] = new Trade
            {
                MailId = mailId,
                Kind = kind,
                Item = parts[1],
                Amount = qty,
                Total = (long) (total / FixPoint),
                City = CityOf(info.Cluster),
                Time = info.Time
            };
            _dirty.Add("journal");
        }
        ScheduleSave();
    }

    private static string ItemId(AuctionEntry e)
    {
        var id = e.ItemTypeId ?? "";
        return e.EnchantmentLevel > 0 && !id.Contains('@') ? $"{id}@{e.EnchantmentLevel}" : id;
    }

    private void ScheduleSave()
    {
        _saveTimer ??= new System.Threading.Timer(_ => Save(), null, Timeout.Infinite, Timeout.Infinite);
        _saveTimer.Change(SaveDelay, Timeout.InfiniteTimeSpan);
    }

    private void Save()
    {
        List<string> saved;
        lock (_lock)
        {
            saved = [.. _dirty];
            _dirty.Clear();
            foreach (var what in saved)
            {
                switch (what)
                {
                    case "live": Write("live", "LIVE", _live); break;
                    case "orders": Write("orders", "ORDERS", _orders); break;
                    case "journal": Write("journal", "JOURNAL", _journal.Values.OrderByDescending(x => x.Time).ToList()); break;
                }
            }
        }
        foreach (var what in saved)
        {
            Changed?.Invoke(what);
        }
    }

    private void Write<T>(string name, string variable, T data)
    {
        var json = JsonSerializer.Serialize(data, JsonOptions);
        WriteAtomic(Path.Combine(_folder, name + ".json"), json);
        WriteAtomic(Path.Combine(_folder, name + ".js"), $"window.{variable}={json};\n");
    }

    private static void WriteAtomic(string path, string content)
    {
        var tmp = path + ".tmp";
        File.WriteAllText(tmp, content, new UTF8Encoding(false));
        File.Move(tmp, path, true);
    }

    private T? LoadJson<T>(string file)
    {
        try
        {
            var path = Path.Combine(_folder, file);
            return File.Exists(path) ? JsonSerializer.Deserialize<T>(File.ReadAllText(path), JsonOptions) : default;
        }
        catch
        {
            return default;
        }
    }

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingDefault,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    public sealed class LivePrice
    {
        /// <summary>Cheapest sell offer and its amount.</summary>
        public long S { get; set; }
        public int SA { get; set; }
        /// <summary>Best buy request and its amount.</summary>
        public long B { get; set; }
        public int BA { get; set; }
        /// <summary>Sell offers by price level, cheapest first: [price, amount] (what the market window showed).</summary>
        public long[][]? SL { get; set; }
        /// <summary>Buy requests by price level, highest first: [price, amount].</summary>
        public long[][]? BL { get; set; }
        /// <summary>Unix ms when seen (latest side); ST / BT per side.</summary>
        public long T { get; set; }
        public long ST { get; set; }
        public long BT { get; set; }
        /// <summary>That side came from other players' uploads (AODP feed), not from this game window.</summary>
        public bool SF { get; set; }
        public bool BF { get; set; }
    }

    public sealed class Order
    {
        public long Id { get; set; }
        public string Item { get; set; } = "";
        public int Q { get; set; }
        public long Price { get; set; }
        public int Amount { get; set; }
        public bool Buy { get; set; }
        public DateTime Expires { get; set; }
    }

    public sealed class Trade
    {
        public long MailId { get; set; }
        public string Kind { get; set; } = "";
        public string Item { get; set; } = "";
        public int Amount { get; set; }
        public long Total { get; set; }
        public string City { get; set; } = "";
        public DateTime Time { get; set; }
    }

    public sealed record MailInfo(long Id, string Type, string Cluster, DateTime Time);

    public sealed class State
    {
        public string? City { get; set; }
        public string? Player { get; set; }
    }
}

/// <summary>Reads a JSON string, or null/number/anything else as its text (BuyerName may be null or non-string).</summary>
internal sealed class LooseStringConverter : JsonConverter<string?>
{
    public override string? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        switch (reader.TokenType)
        {
            case JsonTokenType.String:
                return reader.GetString();
            case JsonTokenType.Null:
                return null;
            default:
                using (var doc = JsonDocument.ParseValue(ref reader))
                {
                    return doc.RootElement.ToString();
                }
        }
    }

    public override void Write(Utf8JsonWriter writer, string? value, JsonSerializerOptions options) => writer.WriteStringValue(value);
}

/// <summary>Market entry as the game sends it (JSON string); field names as in SAT's AuctionEntry.</summary>
public sealed class AuctionEntry
{
    public long Id { get; set; }
    public long UnitPriceSilver { get; set; }
    public int Amount { get; set; }
    public int Tier { get; set; }
    public string? AuctionType { get; set; }
    public string? ItemTypeId { get; set; }
    [JsonConverter(typeof(LooseStringConverter))]
    public string? SellerName { get; set; }
    [JsonConverter(typeof(LooseStringConverter))]
    public string? BuyerName { get; set; }
    public int EnchantmentLevel { get; set; }
    public int QualityLevel { get; set; }
    public DateTime Expires { get; set; }
}
