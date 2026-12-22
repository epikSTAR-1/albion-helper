namespace AlbionHelper;

/// <summary>
/// Per-player data (bank, live prices, orders, journal, last city, debug log) lives in the Windows profile,
/// never next to the exe: copying or sharing the program folder gives a friend a clean start.
/// </summary>
internal static class UserData
{
    public static readonly string Folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AlbionHelper", "Data");

    private static readonly string[] Files =
    [
        "vaults.json", "vaults.js", "live.json", "live.js", "orders.json", "orders.js",
        "journal.json", "journal.js", "destiny.json", "destiny.js", "state.json", "debug.log", "debug.log.old"
    ];

    /// <summary>Creates the folder and moves data an older version kept beside the exe.</summary>
    public static void Prepare()
    {
        Directory.CreateDirectory(Folder);
        foreach (var name in Files)
        {
            var old = Path.Combine(AppContext.BaseDirectory, name);
            var now = Path.Combine(Folder, name);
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
