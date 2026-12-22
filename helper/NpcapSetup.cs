using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography.X509Certificates;
using System.Text.RegularExpressions;

namespace AlbionHelper;

/// <summary>
/// Npcap may not be bundled (its free license forbids redistribution), so the app downloads the official installer
/// from npcap.com, checks its digital signature and starts it; the user clicks through the installer himself.
/// </summary>
public sealed partial class NpcapSetup : Form
{
    private const string NpcapSite = "https://npcap.com/";
    private const string Signer = "Nmap Software LLC";
    private readonly Label _text = new() { Dock = DockStyle.Top, Height = 150, Padding = new Padding(0, 0, 0, 8) };
    private readonly ProgressBar _bar = new() { Dock = DockStyle.Top, Height = 18, Visible = false };
    private readonly Button _install = new() { Text = Lang.L("Встановити Npcap", "Install Npcap"), AutoSize = true, Padding = new Padding(8, 2, 8, 2) };
    private readonly Button _cancel = new() { Text = Lang.L("Скасувати", "Cancel"), AutoSize = true, DialogResult = DialogResult.Cancel };

    public static bool Installed => File.Exists(Path.Combine(Environment.SystemDirectory, "Npcap", "wpcap.dll"));

    [GeneratedRegex(@"dist/npcap-[\d.]+\.exe")]
    private static partial Regex InstallerLink();

    private NpcapSetup()
    {
        Text = Lang.L("Albion Helper — потрібен Npcap", "Albion Helper — Npcap required");
        Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = MinimizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(480, 250);
        Padding = new Padding(16);
        Font = new Font("Segoe UI", 9.5f);
        _text.Text = Lang.L(
            "Щоб бачити склад, ордери й ціни з гри, потрібна безкоштовна програма Npcap (вона дає читати мережевий трафік гри; її ставлять і для Albion Data Client).\n\n" +
            "Натисни «Встановити»: програма завантажить її з офіційного сайту npcap.com і відкриє установку — там просто тисни «Next» / «I Agree» / «Install».",
            "To read your bank, orders and prices from the game you need the free Npcap driver (it lets apps read the game's network traffic; Albion Data Client uses it too).\n\n" +
            "Click \"Install Npcap\": the app downloads it from the official site npcap.com and opens the installer — just click \"I Agree\" / \"Install\" / \"Finish\".");
        var buttons = new FlowLayoutPanel { Dock = DockStyle.Bottom, FlowDirection = FlowDirection.RightToLeft, AutoSize = true };
        buttons.Controls.Add(_cancel);
        buttons.Controls.Add(_install);
        Controls.Add(_bar);
        Controls.Add(_text);
        Controls.Add(buttons);
        AcceptButton = _install;
        CancelButton = _cancel;
        _install.Click += async (_, _) => await InstallAsync();
    }

    /// <summary>True when Npcap is (now) installed and the app can start.</summary>
    public static bool Ensure()
    {
        if (Installed)
        {
            return true;
        }
        using var dialog = new NpcapSetup();
        return dialog.ShowDialog() == DialogResult.OK && Installed;
    }

    private void Say(string text) => _text.Text = text;

    private async Task InstallAsync()
    {
        _install.Enabled = false;
        _bar.Visible = true;
        _bar.Style = ProgressBarStyle.Marquee;
        var file = Path.Combine(Path.GetTempPath(), "AlbionHelper_npcap.exe");
        try
        {
            Say(Lang.L("Шукаю останню версію на npcap.com…", "Looking for the latest version on npcap.com…"));
            using var http = new HttpClient { Timeout = TimeSpan.FromMinutes(5) };
            http.DefaultRequestHeaders.UserAgent.ParseAdd("AlbionHelper/" + Updater.CurrentText);
            var page = await http.GetStringAsync(NpcapSite);
            var link = InstallerLink().Match(page);
            if (!link.Success)
            {
                throw new InvalidDataException(Lang.L("на сайті не знайшов посилання на інсталятор", "no installer link found on the site"));
            }
            var url = NpcapSite + link.Value;

            Say(Lang.L("Завантажую ", "Downloading ") + Path.GetFileName(url) + "…");
            using (var response = await http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead))
            {
                response.EnsureSuccessStatusCode();
                var total = response.Content.Headers.ContentLength ?? 0;
                if (total > 0)
                {
                    _bar.Style = ProgressBarStyle.Continuous;
                }
                await using var src = await response.Content.ReadAsStreamAsync();
                await using var dst = File.Create(file);
                var buffer = new byte[81920];
                long done = 0;
                int read;
                while ((read = await src.ReadAsync(buffer)) > 0)
                {
                    await dst.WriteAsync(buffer.AsMemory(0, read));
                    done += read;
                    if (total > 0)
                    {
                        _bar.Value = (int) Math.Min(100, done * 100 / total);
                    }
                }
            }

            Say(Lang.L("Перевіряю цифровий підпис…", "Checking the digital signature…"));
            if (!SignedBy(file, Signer))
            {
                File.Delete(file);
                throw new InvalidDataException(Lang.L("файл не підписаний розробником Npcap — не запускаю", "the file is not signed by the Npcap developer — not running it"));
            }

            Say(Lang.L("Відкрилася установка Npcap — тисни «I Agree», «Install», «Finish». Галочки залиш як є.", "The Npcap installer is open — click \"I Agree\", \"Install\", \"Finish\". Leave the checkboxes as they are."));
            _bar.Style = ProgressBarStyle.Marquee;
            using (var setup = Process.Start(new ProcessStartInfo(file) { UseShellExecute = true }))
            {
                if (setup is not null)
                {
                    await setup.WaitForExitAsync();
                }
            }
            if (Installed)
            {
                DialogResult = DialogResult.OK;
                return;
            }
            Say(Lang.L("Схоже, установку не завершено. Натисни «Встановити Npcap» ще раз.", "Looks like the install didn't finish. Click \"Install Npcap\" again."));
        }
        catch (System.ComponentModel.Win32Exception)
        {
            // UAC prompt declined
            Say(Lang.L("Установку скасовано (потрібен дозвіл адміністратора). Натисни «Встановити Npcap» ще раз.", "Install cancelled (administrator permission is needed). Click \"Install Npcap\" again."));
        }
        catch (Exception ex)
        {
            DebugLog.Line("npcap setup failed: " + ex);
            Say(Lang.L("Не вийшло: ", "Failed: ") + ex.Message + Lang.L(".\n\nМожна встановити вручну: npcap.com → «Npcap … installer», потім знову запусти Albion Helper.", ".\n\nYou can install it manually: npcap.com → \"Npcap … installer\", then start Albion Helper again."));
        }
        finally
        {
            try { File.Delete(file); } catch { /* installer may still hold it */ }
        }
        _bar.Visible = false;
        _install.Enabled = true;
    }

    /// <summary>Authenticode signature is valid (WinVerifyTrust) and the signer is the expected company.</summary>
    private static bool SignedBy(string file, string company)
    {
        try
        {
#pragma warning disable SYSLIB0057
            var cert = X509Certificate.CreateFromSignedFile(file);
#pragma warning restore SYSLIB0057
            return cert.Subject.Contains("CN=" + company, StringComparison.Ordinal) && WinTrust.Verify(file);
        }
        catch
        {
            return false;
        }
    }

    private static class WinTrust
    {
        private static readonly Guid GenericVerifyV2 = new("00AAC56B-CD44-11d0-8CC2-00C04FC295EE");

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct FileInfo
        {
            public uint Size;
            public string Path;
            public IntPtr Handle;
            public IntPtr KnownSubject;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct Data
        {
            public uint Size;
            public IntPtr PolicyCallbackData;
            public IntPtr SipClientData;
            public uint UiChoice;          // 2 = none
            public uint RevocationChecks;  // 0 = none
            public uint UnionChoice;       // 1 = file
            public IntPtr File;
            public uint StateAction;
            public IntPtr StateData;
            public IntPtr UrlReference;
            public uint ProvFlags;
            public uint UiContext;
            public IntPtr SignatureSettings;
        }

        [DllImport("wintrust.dll", CharSet = CharSet.Unicode)]
        private static extern int WinVerifyTrust(IntPtr hwnd, ref Guid action, ref Data data);

        public static bool Verify(string path)
        {
            var info = new FileInfo { Size = (uint) Marshal.SizeOf<FileInfo>(), Path = path };
            var infoPtr = Marshal.AllocHGlobal(Marshal.SizeOf<FileInfo>());
            try
            {
                Marshal.StructureToPtr(info, infoPtr, false);
                var data = new Data { Size = (uint) Marshal.SizeOf<Data>(), UiChoice = 2, UnionChoice = 1, File = infoPtr };
                var action = GenericVerifyV2;
                return WinVerifyTrust(new IntPtr(-1), ref action, ref data) == 0;
            }
            finally
            {
                Marshal.DestroyStructure<FileInfo>(infoPtr);
                Marshal.FreeHGlobal(infoPtr);
            }
        }
    }
}
