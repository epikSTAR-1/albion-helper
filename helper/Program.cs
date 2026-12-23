using StatisticsAnalysisTool.Network;
using System.Diagnostics;

namespace AlbionHelper;

internal static class Program
{
    private const string Title = "Albion Helper";
    private const string RestartArg = "--updated";
    private static readonly string InstanceName = UserData.TestHome is null ? @"Local\AlbionHelper" : @"Local\AlbionHelper.Test";
    private static readonly string ShowSignalName = InstanceName + ".Show";

    [STAThread]
    private static void Main(string[] args)
    {
        var trayStart = args.Contains("--tray", StringComparer.OrdinalIgnoreCase);
        using var single = new Mutex(true, InstanceName, out var first);
        if (!first && args.Contains(RestartArg))
        {
            // started by the updater or a change of game world: the old copy is closing, wait for it
            try { first = single.WaitOne(TimeSpan.FromSeconds(15)); }
            catch (AbandonedMutexException) { first = true; }
        }
        if (!first)
        {
            // already running: ask the first copy to show its window
            if (EventWaitHandle.TryOpenExisting(ShowSignalName, out var signal))
            {
                signal.Set();
            }
            return;
        }

        ApplicationConfiguration.Initialize();

        UserData.Prepare();
        // first launch: the page itself offers autostart (Settings.Asked = false until answered)
        var settings = Settings.Load();
        Lang.Code = settings.Language;
        UserData.UseRegion(settings.Region);

        // Npcap can't be bundled (license): offer a one-click download + install from npcap.com
        if (!NpcapSetup.Ensure())
        {
            return;
        }

        settings.ApplyAutostart();
        Updater.CleanUp();
        settings.StartDataClientIfWanted();
        var tracker = new BankTracker(UserData.Folder);
        var builder = ReceiverBuilder.Create();
        // catch-alls first: real handlers below replace them for their codes
        for (var code = 0; code < 1000; code++)
        {
            builder.AddResponseHandler(new DiagResponseHandler(code));
            builder.AddRequestHandler(new DiagRequestHandler(code));
        }
        foreach (var code in new[] { EventCodes.NewSimpleItem, EventCodes.NewFurnitureItem, EventCodes.NewKillTrophyItem, EventCodes.NewJournalItem, EventCodes.NewLaborerItem })
        {
            builder.AddEventHandler(new SimpleItemHandler(code, tracker));
        }
        builder.AddEventHandler(new EquipmentItemHandler(tracker));
        Action<string>? destinyChanged = null;
        builder.AddEventHandler(new DestinyHandler(what => destinyChanged?.Invoke(what)));
        var market = new MarketTracker(UserData.Folder, tracker.ClusterNames);
        builder.AddEventHandler(new BankVaultInfoHandler(tracker, market));
        builder.AddEventHandler(new AttachItemContainerHandler(tracker));

        builder.AddResponseHandler(new JoinHandler(market));
        builder.AddResponseHandler(new ChangeClusterHandler(market));
        builder.AddResponseHandler(new AuctionListHandler(OperationCodes.AuctionGetOffers, market, isBuy: false, mine: false));
        builder.AddResponseHandler(new AuctionListHandler(OperationCodes.AuctionGetRequests, market, isBuy: true, mine: false));
        builder.AddResponseHandler(new AuctionListHandler(OperationCodes.AuctionGetMyOpenOffers, market, isBuy: false, mine: true));
        builder.AddResponseHandler(new AuctionListHandler(OperationCodes.AuctionGetMyOpenRequests, market, isBuy: true, mine: true));
        builder.AddResponseHandler(new MyOpenAuctionsHandler(market));
        builder.AddResponseHandler(new MailInfosHandler(market));
        builder.AddResponseHandler(new ReadMailHandler(market));

        using var capture = new Capture(builder.Build(), settings.Region);
        try
        {
            if (capture.Start() == 0)
            {
                MessageBox.Show(Lang.L("Не знайдено жодної робочої мережевої карти для Npcap.", "No working network adapter found for Npcap."), Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }
        }
        catch (Exception ex)
        {
            MessageBox.Show(Lang.L("Не вдалося запустити перехоплення: ", "Could not start capture: ") + ex.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }

        var window = new MainWindow();
        using var tray = new NotifyIcon
        {
            Icon = window.Icon,
            Visible = true,
            Text = Title
        };
        var menu = new ContextMenuStrip();
        void RelabelMenu()
        {
            menu.Items.Clear();
            menu.Items.Add(Lang.L("Відкрити", "Open"), null, (_, _) => window.ShowWindow());
            menu.Items.Add(Lang.L("Налаштування", "Settings"), null, (_, _) =>
        {
                window.ShowWindow();
                window.Notify("opensettings");
            });
            menu.Items.Add(Lang.L("Мої дані (папка)", "My data (folder)"), null, (_, _) => Open(UserData.Folder));
            menu.Items.Add(Lang.L("Перевірити звук сповіщення", "Test alert sound"), null, (_, _) =>
        {
                tray.ShowBalloonTip(5000, Title, Lang.L("Так звучить сповіщення про ціну.", "This is how a price alert sounds."), ToolTipIcon.Info);
                Chime.Play();
            });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(Lang.L("Вихід", "Exit"), null, (_, _) => window.ExitApp());
        }
        RelabelMenu();
        tray.ContextMenuStrip = menu;
        tray.DoubleClick += (_, _) => window.ShowWindow();

        var vaultSaved = false;
        tracker.Changed += where => window.BeginInvoke(() =>
        {
            vaultSaved = true;
            tray.Text = Trim(Lang.L($"{Title} — {where} збережено {DateTime.Now:HH:mm}", $"{Title} — {where} saved {DateTime.Now:HH:mm}"));
            tray.ShowBalloonTip(2500, Title, Lang.L($"Склад оновлено: {where}", $"Storage updated: {where}"), ToolTipIcon.None);
            window.Notify("vaults");
        });

        market.Changed += what => window.BeginInvoke(() => window.Notify(what));

        // other players' market uploads (amounts in cities the player hasn't opened); written once a minute
        OrderFeed? feed = null;
        void ApplyFeed()
        {
            if (settings.LiveFeed && feed is null)
            {
                feed = new OrderFeed(market, Regions.FeedPort(settings.Region));
                feed.Start();
            }
            else if (!settings.LiveFeed && feed is not null)
            {
                feed.Dispose();
                feed = null;
            }
        }
        ApplyFeed();
        using var feedTimer = new System.Windows.Forms.Timer { Interval = 60_000 };
        feedTimer.Tick += (_, _) => Task.Run(market.FlushFeed);
        feedTimer.Start();
        capture.OtherServerSeen += server =>
        {
            DebugLog.Line($"the game is on server {server}, the app is set to {settings.Region}: packets skipped");
            window.BeginInvoke(() => window.Notify("otherserver:" + server));
        };
        // everything (data folder, feed, capture) is bound to one world at start, so a change simply restarts the app
        void ChangeRegion(string? region)
        {
            if (!Regions.IsKnown(region) || region == settings.Region)
            {
                return;
            }
            settings.Region = region!;
            settings.Save();
            Process.Start(new ProcessStartInfo(Environment.ProcessPath!, window.Visible ? RestartArg : RestartArg + " --tray") { UseShellExecute = false, WorkingDirectory = AppContext.BaseDirectory });
            window.ExitApp();
        }
        destinyChanged = what => window.BeginInvoke(() => window.Notify(what));
        var phone = new Phone(settings);
        async Task AskPhone(string json)
        {
            var result = "failed";
            try
            {
                using var doc = System.Text.Json.JsonDocument.Parse(json);
                result = await phone.HandleAsync(doc.RootElement.GetProperty("action").GetString() ?? "", doc.RootElement.GetProperty("value").GetString() ?? "",
                    Lang.L("Albion Helper підключено. Сюди приходитимуть ціни зі стеження.", "Albion Helper is connected. Your watchlist price alerts will arrive here."));
            }
            catch (Exception ex) when (ex is System.Text.Json.JsonException or KeyNotFoundException or InvalidOperationException)
            {
                // malformed request from the page
            }
            window.Notify("phone:" + System.Text.Json.JsonSerializer.Serialize(new { msg = result, Telegram = settings.TelegramKey is not null, Discord = settings.DiscordKey is not null }));
        }
        async Task AskPublic(string json) => window.Notify("got:" + await PublicData.AnswerAsync(json));
        window.PageAlert += text =>
        {
            _ = phone.SendAsync("🔔 " + text);
            tray.ShowBalloonTip(8000, Lang.L("Albion Helper — ціна!", "Albion Helper — price!"), text.Length > 250 ? text[..250] : text, ToolTipIcon.Info);
            if (settings.AlertSound)
            {
                Chime.Play();
                FlashTaskbar(window);
            }
        };
        var updater = new Updater();
        var updating = false;
        async Task CheckUpdate(bool manual)
        {
            if (updating || (!manual && !settings.CheckUpdates))
            {
                return;
            }
            var found = await updater.CheckAsync();
            if (found)
            {
                window.Notify("update:" + System.Text.Json.JsonSerializer.Serialize(new { version = updater.Latest!.ToString(3), notes = updater.Notes }));
                if (!window.Visible)
                {
                    tray.ShowBalloonTip(6000, Title, Lang.L($"Є нова версія {updater.Latest.ToString(3)} — відкрий програму, щоб оновити.", $"New version {updater.Latest.ToString(3)} is out — open the app to update."), ToolTipIcon.Info);
                }
            }
            else if (manual)
            {
                window.Notify("update:" + System.Text.Json.JsonSerializer.Serialize(new { none = true, version = Updater.CurrentText }));
            }
        }
        async Task InstallUpdate()
        {
            if (updating)
            {
                return;
            }
            updating = true;
            if (await updater.InstallAsync(text => window.BeginInvoke(() => window.Notify("updstate:" + text))))
            {
                window.ExitApp();
                return;
            }
            updating = false;
        }
        window.PageMessage += msg =>
        {
            if (msg == "getsettings")
            {
                window.Notify("settings:" + settings.ToJson(capture.OtherServer));
            }
            else if (msg.StartsWith("region:", StringComparison.Ordinal))
            {
                ChangeRegion(msg[7..]);
            }
            else if (msg.StartsWith("settings:", StringComparison.Ordinal))
            {
                try
                {
                    using var doc = System.Text.Json.JsonDocument.Parse(msg[9..]);
                    var r = doc.RootElement;
                    if (r.TryGetProperty("Autostart", out var a)) settings.Autostart = a.GetBoolean();
                    if (r.TryGetProperty("StartDataClient", out var d)) settings.StartDataClient = d.GetBoolean();
                    if (r.TryGetProperty("AlertSound", out var s)) settings.AlertSound = s.GetBoolean();
                    if (r.TryGetProperty("Asked", out var q)) settings.Asked = q.GetBoolean();
                    if (r.TryGetProperty("CheckUpdates", out var u)) settings.CheckUpdates = u.GetBoolean();
                    if (r.TryGetProperty("LiveFeed", out var lf)) settings.LiveFeed = lf.GetBoolean();
                    if (r.TryGetProperty("Language", out var lg) && Lang.Codes.Contains(lg.GetString()))
                    {
                        settings.Language = lg.GetString()!;
                        Lang.Code = settings.Language;
                        RelabelMenu();
                    }
                    ApplyFeed();
                    settings.Save();
                    settings.ApplyAutostart();
                    settings.StartDataClientIfWanted();
                }
                catch
                {
                    // malformed request from the page: ignore
                }
                window.Notify("settings:" + settings.ToJson(capture.OtherServer));
            }
            else if (msg.StartsWith("phone:", StringComparison.Ordinal))
            {
                _ = AskPhone(msg[6..]);
            }
            else if (msg.StartsWith("get:", StringComparison.Ordinal))
            {
                _ = AskPublic(msg[4..]);
            }
            else if (msg == "checkupdate")
            {
                _ = CheckUpdate(true);
            }
            else if (msg == "doupdate")
            {
                _ = InstallUpdate();
            }
            else if (msg == "openreleases")
            {
                Open(Updater.ReleasesPage);
            }
            else if (msg == "openfolder")
            {
                Open(UserData.Folder);
            }
            else if (msg == "testsound")
            {
                tray.ShowBalloonTip(5000, Title, Lang.L("Так звучить сповіщення про ціну.", "This is how a price alert sounds."), ToolTipIcon.Info);
                Chime.Play();
            }
        };
        if (trayStart)
        {
            window.PrepareHiddenStart();
        }

        // a second launch shows the window of this copy
        using var showSignal = new EventWaitHandle(false, EventResetMode.AutoReset, ShowSignalName);
        ThreadPool.RegisterWaitForSingleObject(showSignal, (_, _) => window.BeginInvoke(window.ShowWindow), null, -1, false);

        // tray tooltip: is the game traffic visible?
        using var status = new System.Windows.Forms.Timer { Interval = 5000 };
        bool? lastLive = null;
        status.Tick += (_, _) =>
        {
            var live = DateTime.UtcNow - capture.LastPacketUtc < TimeSpan.FromSeconds(30);
            if (live != lastLive)
            {
                lastLive = live;
                DebugLog.Line(live ? "game traffic: yes" : "game traffic: none");
            }
            if (!vaultSaved)
            {
                tray.Text = Trim(live ? Lang.L($"{Title} — бачу гру", $"{Title} — game detected") : Lang.L($"{Title} — чекаю гру", $"{Title} — waiting for the game"));
            }
        };
        status.Start();

        // new version on GitHub: 20 s after start, then every 6 hours
        using var updateTimer = new System.Windows.Forms.Timer { Interval = 20_000 };
        updateTimer.Tick += async (_, _) =>
        {
            updateTimer.Interval = 6 * 60 * 60 * 1000;
            await CheckUpdate(false);
        };
        updateTimer.Start();

        Application.Run(window);
        tray.Visible = false;
    }

    [System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)]
    private struct FlashInfo
    {
        public uint Size;
        public IntPtr Hwnd;
        public uint Flags;
        public uint Count;
        public uint Timeout;
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")]
    private static extern bool FlashWindowEx(ref FlashInfo info);

    /// <summary>Taskbar button blinks until the window is opened (visible after alt-tab out of the game).</summary>
    private static void FlashTaskbar(Form window)
    {
        if (!window.Visible)
        {
            return;
        }
        var info = new FlashInfo
        {
            Size = (uint) System.Runtime.InteropServices.Marshal.SizeOf<FlashInfo>(),
            Hwnd = window.Handle,
            Flags = 3 | 12, // caption + tray, until foreground
        };
        FlashWindowEx(ref info);
    }

    private static string Trim(string s) => s.Length > 127 ? s[..127] : s;

    private static void Open(string target)
    {
        try
        {
            Process.Start(new ProcessStartInfo(target) { UseShellExecute = true });
        }
        catch
        {
            // nothing to do if the shell cannot open it
        }
    }
}
