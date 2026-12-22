using StatisticsAnalysisTool.Network;
using System.Collections;

namespace AlbionHelper;

// Parameter layouts follow Statistics Analysis Tool's event classes (Network/Events/*.cs).

/// <summary>Raw event parameters, so one model type serves every item event.</summary>
public sealed class RawEvent(Dictionary<byte, object> parameters)
{
    public Dictionary<byte, object> P { get; } = parameters;
}

/// <summary>NewSimpleItem / NewFurnitureItem / NewKillTrophyItem / NewJournalItem / NewLaborerItem: 0 objectId, 1 item index, 2 quantity.</summary>
public sealed class SimpleItemHandler(EventCodes code, BankTracker tracker) : EventPacketHandler<RawEvent>((int) code)
{
    protected override Task OnActionAsync(RawEvent e)
    {
        if (e.P.TryGetValue(0, out var id) && Param.ToLong(id) is { } objectId)
        {
            tracker.ItemSeen(objectId, Param.ToInt(e.P.GetValueOrDefault((byte) 1)), Param.ToInt(e.P.GetValueOrDefault((byte) 2)), 0);
        }
        return Task.CompletedTask;
    }
}

/// <summary>NewEquipmentItem: like simple items plus quality at key 6 (7 when key 6 holds the crafter name).</summary>
public sealed class EquipmentItemHandler(BankTracker tracker) : EventPacketHandler<RawEvent>((int) EventCodes.NewEquipmentItem)
{
    protected override Task OnActionAsync(RawEvent e)
    {
        if (!e.P.TryGetValue(0, out var id) || Param.ToLong(id) is not { } objectId)
        {
            return Task.CompletedTask;
        }

        var shifted = e.P.TryGetValue(6, out var six) && six is string;
        var quality = Param.ToInt(e.P.GetValueOrDefault(shifted ? (byte) 7 : (byte) 6));
        tracker.ItemSeen(objectId, Param.ToInt(e.P.GetValueOrDefault((byte) 1)), Param.ToInt(e.P.GetValueOrDefault((byte) 2)), quality);
        return Task.CompletedTask;
    }
}

/// <summary>BankVaultInfo: 1 "guid@cluster", 2 tab guids, 3 tab names, 4 icon tags.</summary>
public sealed class BankVaultInfoHandler(BankTracker tracker, MarketTracker market) : EventPacketHandler<RawEvent>((int) EventCodes.BankVaultInfo)
{
    protected override Task OnActionAsync(RawEvent e)
    {
        var location = e.P.GetValueOrDefault((byte) 1)?.ToString();
        if (!string.IsNullOrEmpty(location))
        {
            market.BankOpened(location);
            tracker.BankOpened(location,
                Param.ToGuids(e.P.GetValueOrDefault((byte) 2)),
                Param.ToStrings(e.P.GetValueOrDefault((byte) 3)),
                Param.ToStrings(e.P.GetValueOrDefault((byte) 4)));
        }
        return Task.CompletedTask;
    }
}

/// <summary>AttachItemContainer: 2 private container guid, 3 object ids of the slots.</summary>
public sealed class AttachItemContainerHandler(BankTracker tracker) : EventPacketHandler<RawEvent>((int) EventCodes.AttachItemContainer)
{
    protected override Task OnActionAsync(RawEvent e)
    {
        if (Param.ToGuid(e.P.GetValueOrDefault((byte) 2)) is { } guid && guid != Guid.Empty)
        {
            tracker.ContainerOpened(guid, Param.ToLongs(e.P.GetValueOrDefault((byte) 3)));
        }
        return Task.CompletedTask;
    }
}

internal static class Param
{
    public static long? ToLong(object? v) => v switch
    {
        byte b => b, short s => s, ushort us => us, int i => i, uint ui => ui, long l => l, _ => null
    };

    public static int ToInt(object? v) => ToLong(v) is { } l and >= int.MinValue and <= int.MaxValue ? (int) l : 0;

    public static List<long> ToLongs(object? v) => v switch
    {
        long[] a => [.. a],
        int[] a => a.Select(x => (long) x).ToList(),
        short[] a => a.Select(x => (long) x).ToList(),
        byte[] a => a.Select(x => (long) x).ToList(),
        object[] a => a.Select(x => ToLong(x) ?? 0).ToList(),
        _ => []
    };

    public static Guid? ToGuid(object? v)
    {
        try
        {
            if (v is IEnumerable e)
            {
                var bytes = e.Cast<object>().Select(x => x switch { byte b => b, sbyte sb => unchecked((byte) sb), _ => (byte) 0 }).ToArray();
                return bytes.Length == 16 ? new Guid(bytes) : null;
            }
        }
        catch
        {
            // malformed guid
        }
        return null;
    }

    public static List<Guid> ToGuids(object? v)
    {
        if (v is byte[] bytes)
        {
            return Enumerable.Range(0, bytes.Length / 16).Select(i => new Guid(bytes.AsSpan(i * 16, 16))).ToList();
        }
        if (v is object[] arr)
        {
            return arr.Select(ToGuid).Where(g => g.HasValue).Select(g => g!.Value).ToList();
        }
        return [];
    }

    public static List<string> ToStrings(object? v) => v switch
    {
        string[] a => [.. a],
        object[] a => a.Select(x => x?.ToString() ?? "").ToList(),
        string s => [s],
        _ => []
    };
}
