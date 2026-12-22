using System.Collections.Concurrent;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace AlbionHelper;

/// <summary>
/// Collects items seen in the game and the bank tabs the player opens,
/// and writes them to vaults.js / vaults.json (same shape as Statistics Analysis Tool's Vaults.json).
/// </summary>
public sealed class BankTracker
{
    private const int MaxDiscoveredItems = 300_000;
    private static readonly TimeSpan SaveDelay = TimeSpan.FromMilliseconds(700);

    private readonly string _jsonPath;
    private readonly string _jsPath;
    private readonly Dictionary<string, string> _clusterNames;
    private readonly ConcurrentDictionary<long, SeenItem> _seen = new();
    private readonly Lock _lock = new();
    private readonly Dictionary<string, Bank> _banks;
    private CurrentBank? _current;
    private System.Threading.Timer? _saveTimer;

    public event Action<string>? Changed;

    public BankTracker(string folder)
    {
        _jsonPath = Path.Combine(folder, "vaults.json");
        _jsPath = Path.Combine(folder, "vaults.js");
        _clusterNames = LoadClusterNames();
        _banks = Load();
    }

    public int BankCount { get { lock (_lock) return _banks.Count; } }

    public void ItemSeen(long objectId, int itemIndex, int quantity, int quality)
    {
        if (_seen.Count > MaxDiscoveredItems)
        {
            _seen.Clear();
        }
        _seen[objectId] = new SeenItem(itemIndex, quantity, quality);
    }

    public void BankOpened(string locationKey, List<Guid> tabs, List<string> names, List<string> icons)
    {
        var at = locationKey.LastIndexOf('@');
        var cluster = at >= 0 ? locationKey[(at + 1)..] : "";
        lock (_lock)
        {
            _current = new CurrentBank(locationKey, cluster, tabs, names, icons);
        }
    }

    public void ContainerOpened(Guid containerGuid, IReadOnlyList<long> slotObjectIds)
    {
        lock (_lock)
        {
            if (_current is null)
            {
                return;
            }

            var tabIndex = _current.Tabs.IndexOf(containerGuid);
            if (tabIndex < 0)
            {
                return; // not a tab of the bank we are standing at (inventory, chest, etc.)
            }

            var bank = GetOrCreateBank(_current);
            bank.MainLocationIndex = _current.Cluster;
            var tab = bank.VaultContainer.FirstOrDefault(x => x.Guid == containerGuid);
            if (tab is null)
            {
                tab = new BankTab { Guid = containerGuid };
                bank.VaultContainer.Add(tab);
            }

            tab.Name = TabName(_current.Names.ElementAtOrDefault(tabIndex));
            tab.Icon = _current.Icons.ElementAtOrDefault(tabIndex) ?? "";
            tab.LastUpdate = DateTime.UtcNow;
            tab.Items = slotObjectIds
                .Select(id => id != 0 && _seen.TryGetValue(id, out var it)
                    ? new BankItem { I = it.ItemIndex, Q = it.Quantity, L = it.Quality }
                    : new BankItem())
                .ToList();

            // keep tabs in the in-game order
            bank.VaultContainer = bank.VaultContainer
                .OrderBy(x => { var i = _current.Tabs.IndexOf(x.Guid); return i < 0 ? int.MaxValue : i; })
                .ToList();
        }

        ScheduleSave();
    }

    private Bank GetOrCreateBank(CurrentBank current)
    {
        var name = _clusterNames.TryGetValue(current.Cluster, out var n) ? n : "Bank " + current.Cluster;
        if (!_banks.TryGetValue(current.Cluster, out var bank))
        {
            bank = new Bank { Location = name, MainLocationIndex = current.Cluster };
            _banks[current.Cluster] = bank;
        }
        return bank;
    }

    private static string TabName(string? raw) => raw switch
    {
        null or "" => "Вкладка",
        "@BUILDINGS_T1_BANK" => "Банк",
        _ => raw
    };

    private void ScheduleSave()
    {
        _saveTimer ??= new System.Threading.Timer(_ => Save(), null, Timeout.Infinite, Timeout.Infinite);
        _saveTimer.Change(SaveDelay, Timeout.InfiniteTimeSpan);
    }

    private void Save()
    {
        string json;
        string where;
        lock (_lock)
        {
            json = JsonSerializer.Serialize(_banks.Values.OrderBy(b => b.Location).ToList(), JsonOptions);
            where = _current is not null && _clusterNames.TryGetValue(_current.Cluster, out var n) ? n : Lang.L("банк", "bank");
        }

        WriteAtomic(_jsonPath, json);
        var stamp = DateTime.Now.ToString("dd.MM HH:mm");
        WriteAtomic(_jsPath, $"window.VAULTS={json};\nwindow.VAULTS_T='{stamp}';\n");
        Changed?.Invoke(where);
    }

    private static void WriteAtomic(string path, string content)
    {
        var tmp = path + ".tmp";
        File.WriteAllText(tmp, content, new UTF8Encoding(false));
        File.Move(tmp, path, true);
    }

    private Dictionary<string, Bank> Load()
    {
        try
        {
            if (File.Exists(_jsonPath))
            {
                var list = JsonSerializer.Deserialize<List<Bank>>(File.ReadAllText(_jsonPath), JsonOptions) ?? [];
                return list.Where(b => !string.IsNullOrEmpty(b.MainLocationIndex))
                    .GroupBy(b => b.MainLocationIndex)
                    .ToDictionary(g => g.Key, g => g.Last());
            }
        }
        catch
        {
            // a broken file is replaced on the next save
        }
        return [];
    }

    public Dictionary<string, string> ClusterNames => _clusterNames;

    private static Dictionary<string, string> LoadClusterNames()
    {
        var result = new Dictionary<string, string>();
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("world.txt");
        if (stream is null)
        {
            return result;
        }
        using var reader = new StreamReader(stream);
        while (reader.ReadLine() is { } line)
        {
            var sep = line.IndexOf(':');
            if (sep > 0)
            {
                result[line[..sep].Trim()] = line[(sep + 1)..].Trim();
            }
        }
        return result;
    }

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingDefault,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    private readonly record struct SeenItem(int ItemIndex, int Quantity, int Quality);

    private sealed record CurrentBank(string LocationKey, string Cluster, List<Guid> Tabs, List<string> Names, List<string> Icons);

    public sealed class Bank
    {
        public string Location { get; set; } = "";
        public string MainLocationIndex { get; set; } = "";
        public int MapType { get; set; }
        public List<BankTab> VaultContainer { get; set; } = [];
    }

    public sealed class BankTab
    {
        public DateTime LastUpdate { get; set; }
        public Guid Guid { get; set; }
        public string Name { get; set; } = "";
        public string Icon { get; set; } = "";
        public List<BankItem> Items { get; set; } = [];
    }

    public sealed class BankItem
    {
        public int I { get; set; }
        public int Q { get; set; }
        /// <summary>Quality 1..5 for equipment, 0 when unknown.</summary>
        public int L { get; set; }
    }
}
