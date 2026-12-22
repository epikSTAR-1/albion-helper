using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace AlbionHelper;

/// <summary>
/// Desktop window that hosts the market tool (market.html) in WebView2.
/// Closing the window only hides it; the app keeps recording in the tray.
/// </summary>
public sealed class MainWindow : Form
{
    private const string Host = "albion.helper";
    private readonly WebView2 _web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(22, 24, 28) };
    private bool _exiting;

    public MainWindow()
    {
        Text = "Albion Helper";
        Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!);
        BackColor = Color.FromArgb(22, 24, 28);
        MinimumSize = new Size(900, 500);
        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(1500, 900);
        Controls.Add(_web);
        Load += async (_, _) => await InitAsync();
    }

    private async Task InitAsync()
    {
        var dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AlbionHelper", "WebView");
        var env = await CoreWebView2Environment.CreateAsync(null, dataDir);
        await _web.EnsureCoreWebView2Async(env);
        var core = _web.CoreWebView2;
        core.SetVirtualHostNameToFolderMapping(Host, AppContext.BaseDirectory, CoreWebView2HostResourceAccessKind.Allow);
        core.SetVirtualHostNameToFolderMapping("data.albion.helper", UserData.Folder, CoreWebView2HostResourceAccessKind.Allow);
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.AreDefaultContextMenusEnabled = true;
        // external links open in the normal browser
        core.NewWindowRequested += (_, e) =>
        {
            e.Handled = true;
            try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(e.Uri) { UseShellExecute = true }); } catch { }
        };
        // the page asks for a tray notification (watchlist price hit): "alert:<text>"
        core.WebMessageReceived += (_, e) =>
        {
            string? msg;
            try { msg = e.TryGetWebMessageAsString(); } catch { msg = null; }
            if (msg is { Length: > 6 } && msg.StartsWith("alert:", StringComparison.Ordinal))
            {
                PageAlert?.Invoke(msg[6..]);
            }
            else if (msg is not null)
            {
                PageMessage?.Invoke(msg);
            }
        };
        core.Navigate($"https://{Host}/market.html?lang={Lang.Code}");
    }

    public event Action<string>? PageAlert;
    /// <summary>Other page requests: "getsettings", "settings:{json}".</summary>
    public event Action<string>? PageMessage;

    /// <summary>Start hidden in the tray (autostart with Windows).</summary>
    private bool _startHidden;

    protected override void OnShown(EventArgs e)
    {
        base.OnShown(e);
        // tray start: the window was created invisible (Opacity 0) so WebView loads normally; now hide it
        if (_startHidden)
        {
            _startHidden = false;
            Hide();
            Opacity = 1;
        }
    }

    public void PrepareHiddenStart()
    {
        _startHidden = true;
        Opacity = 0;
    }

    /// <summary>Tells the page that new data (e.g. bank contents) is on disk.</summary>
    public void Notify(string message)
    {
        if (_web.CoreWebView2 is not null)
        {
            _web.CoreWebView2.PostWebMessageAsString(message);
        }
    }

    public void ShowWindow()
    {
        Show();
        if (WindowState == FormWindowState.Minimized)
        {
            WindowState = FormWindowState.Normal;
        }
        Activate();
    }

    public void ExitApp()
    {
        _exiting = true;
        Close();
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (!_exiting && e.CloseReason == CloseReason.UserClosing)
        {
            e.Cancel = true;
            Hide();
            return;
        }
        base.OnFormClosing(e);
    }
}
