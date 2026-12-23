namespace AlbionHelper;

/// <summary>
/// Per-player data (bank, live prices, orders, journal, last city, debug log) lives in the Windows profile,
/// never next to the exe: copying or sharing the program folder gives a friend a clean start.
/// </summary>
internal static class UserData
{
    /// <summary>Settings and log; also the data of the Europe world (the only one before 1.1).</summary>
    public static readonly string Root;

    /// <summary>For testing: a second copy with its own data next to the player's one (environment variable ALBION_HELPER_HOME = folder).</summary>
    public static readonly string? TestHome = Environment.GetEnvironmentVariable("ALBION_HELPER_HOME");
    public static readonly string Home = TestHome ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AlbionHelper");

    static UserData() => Folder = Root = Path.Combine(Home, "Data");

    /// <summary>Bank, orders, journal and live prices of the chosen world.</summary>
    public static string Folder { get; private set; }

    public static void UseRegion(string region)
    {
        Folder = region == Regions.Default ? Root : Path.Combine(Root, region);
        Directory.CreateDirectory(Folder);
    }

    private static readonly string[] Files =
    [
        "vaults.json", "vaults.js", "live.json", "live.js", "orders.json", "orders.js",
        "journal.json", "journal.js", "destiny.json", "destiny.js", "state.json", "debug.log", "debug.log.old"
    ];

    /// <summary>Creates the folder and moves data an older version kept beside the exe.</summary>
    public static void Prepare()
    {
        Directory.CreateDirectory(Root);
        foreach (var name in Files)
        {
            var old = Path.Combine(AppContext.BaseDirectory, name);
            var now = Path.Combine(Root, name);
            try
            {
                if (File.Exists(old) && !File.Exists(now))
                {
                    File.Move(old, now);
                }
            }
            catch
            {
                // a locked or read-only file stays where it is
            }
        }
    }
}
