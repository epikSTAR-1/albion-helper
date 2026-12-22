using StatisticsAnalysisTool.Network;
using System.Text;
using System.Text.Json;

namespace AlbionHelper;

/// <summary>
/// FullAchievementInfo (sent at login, verified 2026-12-22): the player's Destiny Board.
/// 1 = indices of completed nodes (level 100), 2 = node indices, 3 = their levels.
/// Index = position among achievement/templateachievement elements of the game's achievements.xml (see destiny.js).
/// Saved as destiny.js so the crafting tab fills masteries by itself.
/// </summary>
public sealed class DestinyHandler(Action<string> changed) : EventPacketHandler<RawEvent>((int) EventCodes.FullAchievementInfo)
{
    protected override Task OnActionAsync(RawEvent e)
    {
        try
        {
            var levels = new SortedDictionary<long, long>();
            foreach (var done in Param.ToLongs(e.P.GetValueOrDefault((byte) 1)))
            {
                levels[done] = 100;
            }
            var idx = Param.ToLongs(e.P.GetValueOrDefault((byte) 2));
            var lvl = Param.ToLongs(e.P.GetValueOrDefault((byte) 3));
            for (var i = 0; i < Math.Min(idx.Count, lvl.Count); i++)
            {
                if (lvl[i] > 0)
                {
                    levels[idx[i]] = Math.Max(levels.GetValueOrDefault(idx[i]), lvl[i]);
                }
            }
            if (levels.Count == 0)
            {
                return Task.CompletedTask;
            }
            var json = JsonSerializer.Serialize(levels.ToDictionary(x => x.Key.ToString(), x => x.Value));
            var stamp = DateTime.Now.ToString("dd.MM HH:mm");
            Write("destiny.json", json);
            Write("destiny.js", $"window.DESTINY={json};window.DESTINY_T='{stamp}';\n");
            DebugLog.Line($"destiny board: {levels.Count} nodes saved");
            changed("destiny");
        }
        catch (Exception ex)
        {
            DebugLog.Line("destiny board failed: " + ex.Message);
        }
        return Task.CompletedTask;
    }

    private static void Write(string name, string content)
    {
        var path = Path.Combine(UserData.Folder, name);
        File.WriteAllText(path + ".tmp", content, new UTF8Encoding(false));
        File.Move(path + ".tmp", path, true);
    }
}
