using System.Diagnostics;
using System.IO.Compression;
using System.Net.Http.Headers;
using System.Reflection;
using System.Text.Json;

namespace AlbionHelper;

/// <summary>
/// Checks GitHub releases for a newer version and installs it in place:
/// the running exe is renamed (Windows allows that), new files are copied next to it, the new exe is started.
/// Personal data lives in %LOCALAPPDATA% and is never touched.
/// </summary>
public sealed class Updater
{
    public const string Repo = "epikSTAR-1/albion-helper";
    public const string ReleasesPage = "https://github.com/" + Repo + "/releases";
    private const string AssetName = "AlbionHelper.zip";

    // order matters: static initializers run top to bottom, the HTTP client needs the version
    public static Version Current { get; } = Assembly.GetExecutingAssembly().GetName().Version ?? new Version(1, 0, 0);
    public static string CurrentText => $"{Current.Major}.{Current.Minor}.{Current.Build}";
    private static readonly HttpClient Http = CreateClient();

    public Version? Latest { get; private set; }
    public string Notes { get; private set; } = "";
    private string? _zipUrl;

    private static HttpClient CreateClient()
    {
        var http = new HttpClient { Timeout = TimeSpan.FromMinutes(5) };
        http.DefaultRequestHeaders.UserAgent.Add(new ProductInfoHeaderValue("AlbionHelper", CurrentText));
        http.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
        return http;
    }

    /// <summary>True when GitHub has a newer release with the zip attached.</summary>
    public async Task<bool> CheckAsync()
    {
        try
        {
            using var doc = JsonDocument.Parse(await Http.GetStringAsync($"https://api.github.com/repos/{Repo}/releases/latest"));
            var root = doc.RootElement;
            if (!Version.TryParse(root.GetProperty("tag_name").GetString()?.TrimStart('v', 'V'), out var latest))
            {
                return false;
            }
            _zipUrl = root.GetProperty("assets").EnumerateArray()
                .Where(a => a.GetProperty("name").GetString() == AssetName)
                .Select(a => a.GetProperty("browser_download_url").GetString())
                .FirstOrDefault();
            Latest = latest;
            Notes = root.TryGetProperty("body", out var body) ? body.GetString() ?? "" : "";
            DebugLog.Line($"update check: current {CurrentText}, latest {latest}");
            return _zipUrl is not null && Normalize(latest) > Normalize(Current);
        }
        catch (Exception ex)
        {
            DebugLog.Line("update check failed: " + ex.Message);
            return false;
        }
    }

    private static Version Normalize(Version v) => new(v.Major, v.Minor, Math.Max(v.Build, 0));

    /// <summary>Downloads and installs; on success starts the new exe and returns true (caller exits).</summary>
    public async Task<bool> InstallAsync(Action<string> status)
    {
        if (_zipUrl is null)
        {
            return false;
        }
        var dir = AppContext.BaseDirectory;
        var exe = Environment.ProcessPath!;
        var temp = Path.Combine(Path.GetTempPath(), "AlbionHelper_update");
        try
        {
            status(Lang.L("Завантажую оновлення…", "Downloading the update…"));
            Directory.CreateDirectory(temp);
            var zip = Path.Combine(temp, AssetName);
            await using (var src = await Http.GetStreamAsync(_zipUrl))
            await using (var dst = File.Create(zip))
            {
                await src.CopyToAsync(dst);
            }
            var unpacked = Path.Combine(temp, "files");
            if (Directory.Exists(unpacked))
            {
                Directory.Delete(unpacked, true);
            }
            ZipFile.ExtractToDirectory(zip, unpacked);
            if (!File.Exists(Path.Combine(unpacked, "AlbionHelper.exe")))
            {
                throw new InvalidDataException(Lang.L("в архіві немає AlbionHelper.exe", "AlbionHelper.exe is missing from the archive"));
            }

            status(Lang.L("Встановлюю…", "Installing…"));
            var old = Path.Combine(dir, "AlbionHelper.old.exe");
            File.Delete(old);
            File.Move(exe, old);
            try
            {
                foreach (var file in Directory.GetFiles(unpacked))
                {
                    File.Copy(file, Path.Combine(dir, Path.GetFileName(file)), true);
                }
            }
            catch
            {
                // put the working exe back
                if (!File.Exists(exe))
                {
                    File.Move(old, exe);
                }
                throw;
            }
            Directory.Delete(temp, true);
            Process.Start(new ProcessStartInfo(Path.Combine(dir, "AlbionHelper.exe"), "--updated") { UseShellExecute = false, WorkingDirectory = dir });
            DebugLog.Line($"updated to {Latest}");
            return true;
        }
        catch (Exception ex)
        {
            DebugLog.Line("update failed: " + ex);
            status(Lang.L("Не вдалося оновити (" + ex.Message + "). Скачай нову версію вручну зі сторінки релізів.", "Update failed (" + ex.Message + "). Download the new version manually from the releases page."));
            return false;
        }
    }

    /// <summary>Removes the previous exe left after an update.</summary>
    public static void CleanUp()
    {
        try
        {
            File.Delete(Path.Combine(AppContext.BaseDirectory, "AlbionHelper.old.exe"));
        }
        catch
        {
            // still locked right after the update: next start
        }
    }
}
