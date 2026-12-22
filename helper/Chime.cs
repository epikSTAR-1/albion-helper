using System.Media;

namespace AlbionHelper;

/// <summary>
/// Own alert sound: a short three-note chime synthesized in memory, so it plays even when the Windows
/// sound scheme is silent and while a fullscreen game hides tray banners.
/// </summary>
internal static class Chime
{
    private static readonly Lazy<byte[]> Wave = new(Build);

    public static void Play()
    {
        ThreadPool.QueueUserWorkItem(_ =>
        {
            try
            {
                using var stream = new MemoryStream(Wave.Value);
                using var player = new SoundPlayer(stream);
                player.PlaySync();
            }
            catch
            {
                // no audio device: nothing to do
            }
        });
    }

    private static byte[] Build()
    {
        const int rate = 44100;
        double[] notes = [880, 1175, 1568];          // A5, D6, G6
        const double noteSec = 0.16, gapSec = 0.03;
        var samples = new List<short>();
        foreach (var f in notes)
        {
            var n = (int) (rate * noteSec);
            for (var i = 0; i < n; i++)
            {
                var t = (double) i / rate;
                var env = Math.Min(1, i / (rate * 0.005)) * Math.Exp(-4 * t / noteSec);
                var v = (Math.Sin(2 * Math.PI * f * t) + 0.3 * Math.Sin(4 * Math.PI * f * t)) * env * 0.55;
                samples.Add((short) (v * short.MaxValue));
            }
            samples.AddRange(new short[(int) (rate * gapSec)]);
        }

        using var ms = new MemoryStream();
        using var w = new BinaryWriter(ms);
        var dataBytes = samples.Count * 2;
        w.Write("RIFF"u8); w.Write(36 + dataBytes); w.Write("WAVE"u8);
        w.Write("fmt "u8); w.Write(16); w.Write((short) 1); w.Write((short) 1); w.Write(rate); w.Write(rate * 2); w.Write((short) 2); w.Write((short) 16);
        w.Write("data"u8); w.Write(dataBytes);
        foreach (var s in samples)
        {
            w.Write(s);
        }
        w.Flush();
        return ms.ToArray();
    }
}
