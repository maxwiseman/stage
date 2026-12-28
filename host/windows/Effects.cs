using Microsoft.Graphics.Canvas;
using Microsoft.Graphics.Canvas.Effects;
using System.Numerics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using Windows.Foundation;

namespace Stage;

// Translate the same small shade() dialect as the Linux and browser
// adapters. D3DCompiler and Win2D run the effect directly on Windows.
internal sealed class Effects : IDisposable
{
    private readonly Dictionary<string, PixelShaderEffect> shaders = [];
    private readonly HashSet<string> unsupported = [];

    [DllImport("d3dcompiler_47", ExactSpelling = true)]
    private static extern int D3DCompile(byte[] data, nuint size, nint file, nint macros, nint include,
        [MarshalAs(UnmanagedType.LPStr)] string entry, [MarshalAs(UnmanagedType.LPStr)] string target,
        uint flags, uint flags2, out nint code, out nint error);

    // ID3DBlob inherits IUnknown and exposes GetBufferPointer / GetBufferSize.
    private static unsafe byte[] Blob(nint blob)
    {
        if (blob == 0) return [];
        nint* table = *(nint**)blob;
        var data = ((delegate* unmanaged[Stdcall]<nint, byte*>)table[3])(blob);
        var size = ((delegate* unmanaged[Stdcall]<nint, nuint>)table[4])(blob);
        return new ReadOnlySpan<byte>(data, checked((int)size)).ToArray();
    }

    internal static byte[] Compile(string source)
    {
        string body = Regex.Replace(source, @",\s*constant\s+Frame\s*&\s*f,\s*texture2d<float>\s+a,\s*texture2d<float>\s+b", ", StageFrame f");
        body = Regex.Replace(body, @"\b(in|out|pass|line|point|sample|texture|matrix|linear|triangle|vector|shared|uniform|technique|filter|noise)\b(?!\s*\(smp)", "stage_$1");
        body = Regex.Replace(body, @"\b([ab])\.sample\(smp,\s*", "sample_$1(");
        body = Regex.Replace(body, @"\bfloat([234])\(\s*(-?[\d.]+)\s*\)", "((float$1)($2))");
        string shader = """
            #define mix lerp
            #define fract frac
            #define M_PI_F 3.14159265
            struct StageFrame { float2 size; float scale; float time; float p[16]; };
            cbuffer Constants : register(b0) {
                float4 viewport;
                float4 p0;
                float4 p1;
                float4 p2;
                float4 p3;
                float4 layerSizes;
            };
            Texture2D stage_a : register(t0);
            Texture2D stage_b : register(t1);
            SamplerState stage_a_sampler : register(s0);
            SamplerState stage_b_sampler : register(s1);
            // Direct2D can tile or pad its input textures. Map normalized deck
            // coordinates relative to the current pixel using D2D's texel steps.
            static float4 coordA, coordB;
            static float2 origin;
            float4 sample_a(float2 uv) {
                return stage_a.Sample(stage_a_sampler, coordA.xy + (uv * layerSizes.xy - origin) * coordA.zw);
            }
            float4 sample_b(float2 uv) {
                return stage_b.Sample(stage_b_sampler, coordB.xy + (uv * layerSizes.zw - origin) * coordB.zw);
            }
            """ + "\n" + body + "\n" + """
            float4 main(float4 position : SV_POSITION, float4 scene : SCENE_POSITION,
                        float4 uv0 : TEXCOORD0, float4 uv1 : TEXCOORD1) : SV_TARGET {
                origin = scene.xy;
                coordA = uv0;
                coordB = uv1;
                StageFrame f;
                f.size = viewport.xy;
                f.scale = viewport.z;
                f.time = viewport.w;
                [unroll] for (int i = 0; i < 4; ++i) {
                    f.p[i] = p0[i]; f.p[i+4] = p1[i]; f.p[i+8] = p2[i]; f.p[i+12] = p3[i];
                }
                float2 px = scene.xy / f.scale;
                return shade(px / f.size, px, f);
            }
            """;
        byte[] bytes = Encoding.UTF8.GetBytes(shader);
        // Win2D's PixelShaderEffect accepts shader model 4 bytecode.
        int result = D3DCompile(bytes, (nuint)bytes.Length, 0, 0, 0, "main", "ps_4_0", 0, 0, out var code, out var errors);
        try
        {
            if (result < 0) throw new InvalidDataException(Encoding.UTF8.GetString(Blob(errors)).TrimEnd('\0'));
            return Blob(code);
        }
        finally
        {
            if (code != 0) Marshal.Release(code);
            if (errors != 0) Marshal.Release(errors);
        }
    }

    public void Draw(CanvasDrawingSession ds, string source, ReadOnlySpan<float> a,
                     IReadOnlyDictionary<int, CanvasRenderTarget> layers)
    {
        if (unsupported.Contains(source)) return;
        try
        {
            if (!shaders.TryGetValue(source, out var effect))
                shaders.Add(source, effect = new PixelShaderEffect(Compile(source)));
            if (layers.TryGetValue((int)a[10], out var first))
            {
                effect.Source1Mapping = SamplerCoordinateMapping.Unknown;
                effect.Source1 = first;
            }
            if (layers.TryGetValue((int)a[11], out var second))
            {
                effect.Source2Mapping = SamplerCoordinateMapping.Unknown;
                effect.Source2 = second;
            }
            if (effect.Properties.ContainsKey("layerSizes"))
                effect.Properties["layerSizes"] = new Vector4((float)(first?.Size.Width ?? 0), (float)(first?.Size.Height ?? 0),
                    (float)(second?.Size.Width ?? 0), (float)(second?.Size.Height ?? 0)) * (ds.Dpi / 96);
            effect.Properties["viewport"] = new Vector4(a[6], a[7], ds.Dpi / 96, a[12]);
            for (int i = 0; i < 4; i++)
            {
                string key = "p" + i;
                if (effect.Properties.ContainsKey(key)) effect.Properties[key] = new Vector4(a.Slice(13 + i * 4, 4));
            }
            ds.DrawImage(effect, new Vector2(-a[6] / 2, -a[7] / 2), new Rect(0, 0, a[6], a[7]));
        }
        catch (Exception ex)
        {
            unsupported.Add(source);
            App.Log(ex);
            throw new InvalidDataException($"Could not draw a custom 2D shader. {ex.Message}", ex);
        }
    }

    public void Dispose()
    {
        foreach (var effect in shaders.Values) effect.Dispose();
        shaders.Clear();
    }
}
