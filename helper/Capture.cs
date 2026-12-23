using Libpcap;
using StatisticsAnalysisTool.Abstractions;
using System.Buffers.Binary;

namespace AlbionHelper;

/// <summary>
/// Reads Albion's UDP traffic (Photon, ports 5055/5056/5058) through Npcap and feeds it to the Photon parser.
/// Read-only: nothing is sent to the game or modified. Simplified from SAT's LibpcapPacketProvider.
/// </summary>
public sealed class Capture(IPhotonReceiver receiver, string region) : IDisposable
{
    private const string Filter = "(ip and ((udp and (port 5055 or port 5056 or port 5058)) or (ip[6:2] & 0x3fff != 0))) or (ip6 and udp and (port 5055 or port 5056 or port 5058))";
    private static readonly HashSet<ushort> PhotonPorts = [5055, 5056, 5058];

    private readonly Dictionary<(uint Src, uint Dst, ushort Id), Fragments> _fragments = new();
    private PcapDispatcher? _dispatcher;
    private Thread? _thread;
    private volatile bool _stop;
    private Pcap? _active;

    public DateTime LastPacketUtc { get; private set; } = DateTime.MinValue;

    /// <summary>The game is on another world than the one chosen in the app: its packets are skipped so markets don't mix.</summary>
    public string? OtherServer { get; private set; }
    public event Action<string>? OtherServerSeen;

    /// <summary>Opens every running network adapter; returns how many were opened.</summary>
    public int Start()
    {
        _dispatcher = new PcapDispatcher(Dispatch);
        var opened = 0;
        foreach (var device in Pcap.ListDevices())
        {
            if (device.Flags.HasFlag(PcapDeviceFlags.Loopback) || !device.Flags.HasFlag(PcapDeviceFlags.Up))
            {
                continue;
            }
            try
            {
                _dispatcher.OpenDevice(device, pcap => pcap.NonBlocking = true);
                _dispatcher.Filter = Filter;
                opened++;
            }
            catch
            {
                // adapter cannot be opened (e.g. disabled VPN) — skip it
            }
        }

        if (opened > 0)
        {
            _thread = new Thread(Loop) { IsBackground = true, Name = "capture" };
            _thread.Start();
        }
        return opened;
    }

    private void Loop()
    {
        while (!_stop)
        {
            try
            {
                if (_dispatcher!.Dispatch(50) <= 0)
                {
                    Thread.Sleep(15);
                }
                // after 20 s of silence allow another adapter to take over (e.g. VPN switched)
                if (_active is not null && DateTime.UtcNow - LastPacketUtc > TimeSpan.FromSeconds(20))
                {
                    _active = null;
                }
            }
            catch (Exception) when (!_stop)
            {
                Thread.Sleep(250);
            }
        }
    }

    private void Dispatch(Pcap pcap, ref Packet packet)
    {
        if (_active is not null && !ReferenceEquals(_active, pcap))
        {
            return;
        }

        var data = packet.Data;
        ReadOnlySpan<byte> l3;
        switch (pcap.DataLink)
        {
            case PcapDataLink.DLT_EN10MB:
                if (data.Length < 14)
                {
                    return;
                }
                var etherType = BinaryPrimitives.ReadUInt16BigEndian(data[12..]);
                var offset = 14;
                if (etherType == 0x8100 && data.Length >= 18) // VLAN tag
                {
                    etherType = BinaryPrimitives.ReadUInt16BigEndian(data[16..]);
                    offset = 18;
                }
                if (etherType != 0x0800 && etherType != 0x86DD)
                {
                    return;
                }
                l3 = data[offset..];
                break;
            case PcapDataLink.DLT_RAW:
                l3 = data;
                break;
            default:
                return;
        }

        if (l3.IsEmpty)
        {
            return;
        }

        switch (l3[0] >> 4)
        {
            case 4:
                HandleIPv4(pcap, l3);
                break;
            case 6 when l3.Length > 40 && l3[6] == 17:
                HandleUdp(pcap, l3[40..]);
                break;
        }
    }

    private void HandleIPv4(Pcap pcap, ReadOnlySpan<byte> ip)
    {
        if (ip.Length < 20)
        {
            return;
        }
        var headerLength = (ip[0] & 0x0F) * 4;
        var totalLength = BinaryPrimitives.ReadUInt16BigEndian(ip[2..]);
        if (headerLength < 20 || totalLength < headerLength || ip.Length < totalLength || ip[9] != 17)
        {
            return;
        }

        var server = Regions.OfServer(ip[12..]) ?? Regions.OfServer(ip[16..]);
        if (server is not null && server != region)
        {
            if (OtherServer != server)
            {
                OtherServer = server;
                OtherServerSeen?.Invoke(server);
            }
            return;
        }
        if (server is not null)
        {
            OtherServer = null;
        }

        var flags = BinaryPrimitives.ReadUInt16BigEndian(ip[6..]);
        var moreFragments = (flags & 0x2000) != 0;
        var fragmentOffset = (flags & 0x1FFF) * 8;
        var payload = ip[headerLength..totalLength];

        if (!moreFragments && fragmentOffset == 0)
        {
            HandleUdp(pcap, payload);
            return;
        }

        // IP fragmentation: big Photon packets (e.g. a full bank tab) can be split by the network
        var key = (BinaryPrimitives.ReadUInt32BigEndian(ip[12..]), BinaryPrimitives.ReadUInt32BigEndian(ip[16..]), BinaryPrimitives.ReadUInt16BigEndian(ip[4..]));
        if (_fragments.Count > 128)
        {
            foreach (var old in _fragments.Where(x => DateTime.UtcNow - x.Value.Seen > TimeSpan.FromSeconds(15)).Select(x => x.Key).ToList())
            {
                _fragments.Remove(old);
            }
        }
        if (!_fragments.TryGetValue(key, out var f))
        {
            f = new Fragments();
            _fragments[key] = f;
        }
        f.Seen = DateTime.UtcNow;
        if (fragmentOffset + payload.Length > f.Buffer.Length)
        {
            _fragments.Remove(key);
            return;
        }
        payload.CopyTo(f.Buffer.AsSpan(fragmentOffset));
        f.Received += payload.Length;
        if (!moreFragments)
        {
            f.Total = fragmentOffset + payload.Length;
        }
        if (f.Total > 0 && f.Received >= f.Total)
        {
            _fragments.Remove(key);
            HandleUdp(pcap, f.Buffer.AsSpan(0, f.Total));
        }
    }

    private void HandleUdp(Pcap pcap, ReadOnlySpan<byte> udp)
    {
        if (udp.Length <= 8)
        {
            return;
        }
        var src = BinaryPrimitives.ReadUInt16BigEndian(udp);
        var dst = BinaryPrimitives.ReadUInt16BigEndian(udp[2..]);
        if (!PhotonPorts.Contains(src) && !PhotonPorts.Contains(dst))
        {
            return;
        }

        _active ??= pcap;
        LastPacketUtc = DateTime.UtcNow;
        try
        {
            receiver.ReceivePacket(udp[8..]);
        }
        catch
        {
            // a broken packet must never stop the capture
        }
    }

    public void Dispose()
    {
        _stop = true;
        _thread?.Join(2000);
        _dispatcher?.Dispose();
    }

    private sealed class Fragments
    {
        public byte[] Buffer { get; } = new byte[65535];
        public int Received { get; set; }
        public int Total { get; set; }
        public DateTime Seen { get; set; } = DateTime.UtcNow;
    }
}
