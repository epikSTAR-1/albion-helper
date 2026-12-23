namespace AlbionHelper;

/// <summary>Interface language of the host-side texts (tray, dialogs, update status). The page translates itself.</summary>
internal static class Lang
{
    public static readonly string[] Codes = ["en", "uk", "pl", "es", "pt"];

    /// <summary>One of <see cref="Codes"/>; "en" by default.</summary>
    public static string Code { get; set; } = "en";

    // everyday tray texts, keyed by the English one: pl, es, pt; rare texts (Npcap setup, errors) fall back to English
    private static readonly Dictionary<string, string[]> More = new()
    {
        ["Open"] = ["Otwórz", "Abrir", "Abrir"],
        ["Settings"] = ["Ustawienia", "Ajustes", "Configurações"],
        ["My data (folder)"] = ["Moje dane (folder)", "Mis datos (carpeta)", "Meus dados (pasta)"],
        ["Test alert sound"] = ["Sprawdź dźwięk alertu", "Probar el sonido de aviso", "Testar som do alerta"],
        ["Exit"] = ["Wyjście", "Salir", "Sair"],
        ["This is how a price alert sounds."] = ["Tak brzmi alert cenowy.", "Así suena un aviso de precio.", "É assim que soa um alerta de preço."],
        ["Albion Helper — price!"] = ["Albion Helper — cena!", "Albion Helper — ¡precio!", "Albion Helper — preço!"],
        ["Albion Helper is connected. Your watchlist price alerts will arrive here."] = ["Albion Helper połączony. Tu będą przychodzić alerty cenowe z obserwowanych.", "Albion Helper está conectado. Aquí llegarán los avisos de precio de tu lista.", "Albion Helper conectado. Os alertas de preço da sua lista chegarão aqui."],
        ["Downloading the update…"] = ["Pobieram aktualizację…", "Descargando la actualización…", "Baixando a atualização…"],
        ["Installing…"] = ["Instaluję…", "Instalando…", "Instalando…"]
    };

    /// <summary>Picks the text for the current language.</summary>
    public static string L(string uk, string en)
    {
        if (Code == "uk")
        {
            return uk;
        }
        var i = Array.IndexOf(Codes, Code) - 2;
        return i >= 0 && More.TryGetValue(en, out var t) ? t[i] : en;
    }
}
