using Microsoft.Win32;
using System.Diagnostics;
using System.Text.Json;

namespace AlbionHelper;

/// <summary>App settings (per Windows user, in the profile data folder) and the actions they control.</summary>
public sealed class Settings
{
    private const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string RunName = "AlbionHelper";
    private static readonly string FilePath = Path.Combine(UserData.Folder, "settings.json");
    private static readonly string DataClientExe = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Albion Data Client", "albiondata-client.exe");

    /// <summary>Start with Windows, hidden in the tray (the only reliable "start with the game": something must already run to notice the game).</summary>
    public bool Autostart { get; set; }
    /// <summary>Also start Albion Data Client (shares prices with everyone, keeps public prices fresh).</summary>
    public bool StartDataClient { get; set; } = true;
    /// <summary>Sound + taskbar flash on watchlist hits.</summary>
    public bool AlertSound { get; set; } = true;
    /// <summary>Look for a new version on GitHub at start and every 6 hours.</summary>
    public bool CheckUpdates { get; set; } = true;
    /// <summary>Listen to other players' market uploads (AODP feed) for amounts in cities the player hasn't opened.</summary>
    public bool LiveFeed { get; set; } = true;
    /// <summary>Interface language: "en" (default) or "uk".</summary>
    public string Language { get; set; } = "en";
    /// <summary>First launch already asked about autostart.</summary>
    public bool Asked { get; set; }

    public static bool DataClientInstalled => File.Exists(DataClientExe);

    public static Settings Load()
    {
        try
        {
            if (File.Exists(FilePath) && JsonSerializer.Deserialize<Settings>(File.ReadAllText(FilePath)) is { } s)
            {
                return s;
            }
        }
        catch
        {
            // broken file: defaults
        }
        return new Settings();
    }

    public void Save()
    {
        try
        {
            File.WriteAllText(FilePath, JsonSerializer.Serialize(this));
        }
        catch
        {
            // not critical
        }
    }

    /// <summary>Writes/removes the per-user Run entry (no admin rights needed).</summary>
    public void ApplyAutostart()
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(RunKey, true) ?? Registry.CurrentUser.CreateSubKey(RunKey);
            if (Autostart)
            {
                key.SetValue(RunName, $"\"{Environment.ProcessPath}\" --tray");
            }
            else if (key.GetValue(RunName) is not null)
            {
                key.DeleteValue(RunName, false);
            }
        }
        catch
        {
            // registry blocked by policy: nothing else to do
        }
    }

    public void StartDataClientIfWanted()
    {
        if (!StartDataClient || !DataClientInstalled || Process.GetProcessesByName("albiondata-client").Length > 0)
        {
            return;
        }
        try
        {
            Process.Start(new ProcessStartInfo(DataClientExe) { UseShellExecute = true, WindowStyle = ProcessWindowStyle.Minimized, WorkingDirectory = Path.GetDirectoryName(DataClientExe)! });
        }
        catch
        {
            // user cancelled UAC or similar
        }
    }

    public string ToJson() => JsonSerializer.Serialize(new { Autostart, StartDataClient, AlertSound, CheckUpdates, LiveFeed, Language, Asked, DataClientInstalled, Version = Updater.CurrentText });
}
