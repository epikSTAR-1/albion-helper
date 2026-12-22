namespace AlbionHelper;

/// <summary>Interface language of the host-side texts (tray, dialogs, update status). The page translates itself.</summary>
internal static class Lang
{
    /// <summary>"en" (default) or "uk".</summary>
    public static string Code { get; set; } = "en";

    public static bool En => Code != "uk";

    /// <summary>Picks the text for the current language.</summary>
    public static string L(string uk, string en) => En ? en : uk;
}
