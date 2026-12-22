using StatisticsAnalysisTool.Network;
using System.Text.Json;

namespace AlbionHelper;

// Parameter layouts follow Statistics Analysis Tool (Network/Operations/Responses/*.cs).

/// <summary>Join (login / zone load): 8 map index.</summary>
public sealed class JoinHandler(MarketTracker market) : ResponsePacketHandler<RawEvent>((int) OperationCodes.Join)
{
    protected override Task OnActionAsync(RawEvent e)
    {
        market.ClusterChanged(e.P.GetValueOrDefault((byte) 8)?.ToString());
        market.PlayerJoined(e.P.GetValueOrDefault((byte) 2) as string);
        return Task.CompletedTask;
    }
}

/// <summary>ChangeCluster response: 0 "clusterId[@...]".</summary>
public sealed class ChangeClusterHandler(MarketTracker market) : ResponsePacketHandler<RawEvent>((int) OperationCodes.ChangeCluster)
{
    protected override Task OnActionAsync(RawEvent e)
    {
        market.ClusterChanged(e.P.GetValueOrDefault((byte) 0)?.ToString());
        return Task.CompletedTask;
    }
}

/// <summary>Market window lists: 0 = array of JSON strings (one per offer/request).</summary>
public sealed class AuctionListHandler(OperationCodes code, MarketTracker market, bool isBuy, bool mine) : ResponsePacketHandler<RawEvent>((int) code)
{
    protected override Task OnActionAsync(RawEvent e)
    {
        var entries = Auction.Parse(e.P.GetValueOrDefault((byte) 0));
        if (mine)
        {
            DebugLog.Packet("resp", Code, e.P, $"my orders: {entries.Count} parsed, city '{market.City}'");
            market.MyOrders(entries, isBuy);
        }
        else if (entries.Count > 0)
        {
            var own = market.IsMine(entries, isBuy);
            DebugLog.Line($"resp {Code} {(OperationCodes) Code}: {entries.Count} entries, city '{market.City}', " +
                          $"owners {entries.Select(x => isBuy ? x.BuyerName : x.SellerName).Distinct().Count()}, items {entries.Select(x => x.ItemTypeId).Distinct().Count()}, mine {own}");
            if (own)
            {
                market.MyOrders(entries, isBuy);
            }
            else
            {
                market.MarketListing(entries, isBuy);
            }
        }
        return Task.CompletedTask;
    }
}

/// <summary>
/// "My orders" window (verified in game 2026-12-22): 0 = JSON strings of own orders, 2 = list kind (1 sell offers, 2 buy requests).
/// An empty answer still clears that kind.
/// </summary>
public sealed class MyOpenAuctionsHandler(MarketTracker market) : ResponsePacketHandler<RawEvent>((int) OperationCodes.AuctionGetMyOpenAuctions)
{
    protected override Task OnActionAsync(RawEvent e)
    {
        var kind = Param.ToInt(e.P.GetValueOrDefault((byte) 2));
        if (kind is 1 or 2)
        {
            var entries = Auction.Parse(e.P.GetValueOrDefault((byte) 0));
            DebugLog.Line($"my orders: kind {kind}, {entries.Count} entries, city '{market.City}'");
            market.MyOrders(entries, isBuy: kind == 2);
        }
        return Task.CompletedTask;
    }
}

/// <summary>Mailbox list: 3 mail ids, 7 subject (cluster id), 11 mail type, 12 timestamps (ticks).</summary>
public sealed class MailInfosHandler(MarketTracker market) : ResponsePacketHandler<RawEvent>((int) OperationCodes.GetMailInfos)
{
    protected override Task OnActionAsync(RawEvent e)
    {
        DebugLog.Packet("resp", Code, e.P, "mail list");
        var ids = Param.ToLongs(e.P.GetValueOrDefault((byte) 3));
        var subjects = Param.ToStrings(e.P.GetValueOrDefault((byte) 7));
        var types = Param.ToStrings(e.P.GetValueOrDefault((byte) 11));
        var ticks = Param.ToLongs(e.P.GetValueOrDefault((byte) 12));
        var n = new[] { ids.Count, subjects.Count, types.Count, ticks.Count }.Min();
        var infos = new List<MarketTracker.MailInfo>(n);
        for (var i = 0; i < n; i++)
        {
            var time = ticks[i] > DateTime.MinValue.Ticks && ticks[i] < DateTime.MaxValue.Ticks ? new DateTime(ticks[i], DateTimeKind.Utc) : DateTime.UtcNow;
            infos.Add(new MarketTracker.MailInfo(ids[i], types[i], subjects[i], time));
        }
        market.MailInfos(infos);
        return Task.CompletedTask;
    }
}

/// <summary>Opened mail: 0 mail id, 1 content.</summary>
public sealed class ReadMailHandler(MarketTracker market) : ResponsePacketHandler<RawEvent>((int) OperationCodes.ReadMail)
{
    protected override Task OnActionAsync(RawEvent e)
    {
        DebugLog.Packet("resp", Code, e.P, "mail read");
        if (Param.ToLong(e.P.GetValueOrDefault((byte) 0)) is { } id && e.P.GetValueOrDefault((byte) 1)?.ToString() is { Length: > 0 } content)
        {
            market.MailRead(id, content);
        }
        return Task.CompletedTask;
    }
}

internal static class Auction
{
    public static List<AuctionEntry> Parse(object? value)
    {
        var result = new List<AuctionEntry>();
        if (value is not IEnumerable<string> and not object[])
        {
            return result;
        }
        foreach (var s in Param.ToStrings(value))
        {
            try
            {
                if (JsonSerializer.Deserialize<AuctionEntry>(s) is { } entry)
                {
                    result.Add(entry);
                }
            }
            catch (JsonException)
            {
                // not a market entry
            }
        }
        return result;
    }
}
