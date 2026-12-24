# Serves the web folder at http://localhost:8138 (this computer only). Stop with Ctrl+C.
# Requests run side by side, text files are sent gzipped, and unchanged files are answered with "304 Not Modified".
param([int]$Port = 8138, [string]$Root = (Join-Path (Split-Path $PSScriptRoot) 'web'))
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.IO; using System.IO.Compression; using System.Net; using System.Threading;
public class AtlasServer {
  class Entry { public string Tag; public byte[] Raw, Zip; }
  static readonly Dictionary<string, string> Types = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
    { ".html", "text/html; charset=utf-8" }, { ".css", "text/css; charset=utf-8" }, { ".js", "text/javascript; charset=utf-8" }, { ".json", "application/json" },
    { ".png", "image/png" }, { ".jpg", "image/jpeg" }, { ".svg", "image/svg+xml" }, { ".wav", "audio/wav" }, { ".mp3", "audio/mpeg" }, { ".ogg", "audio/ogg" }, { ".woff2", "font/woff2" } };
  readonly Dictionary<string, Entry> cache = new Dictionary<string, Entry>(StringComparer.OrdinalIgnoreCase);
  readonly string root; readonly HttpListener listener = new HttpListener();
  public AtlasServer(string folder, int port) { root = Path.GetFullPath(folder).TrimEnd('\\'); listener.Prefixes.Add("http://localhost:" + port + "/"); }
  public void Start() {
    listener.Start();
    for (int i = 0; i < 6; i++) { var t = new Thread(Loop); t.IsBackground = true; t.Start(); }
  }
  public void Stop() { listener.Close(); }
  void Loop() {
    while (listener.IsListening) {
      HttpListenerContext c; try { c = listener.GetContext(); } catch { return; }
      try { Answer(c); } catch { } finally { try { c.Response.Close(); } catch { } }
    }
  }
  Entry Load(string file) {
    var info = new FileInfo(file); string tag = "\"" + info.LastWriteTimeUtc.Ticks.ToString("x") + "-" + info.Length.ToString("x") + "\""; Entry e;
    lock (cache) if (cache.TryGetValue(file, out e) && e.Tag == tag) return e;
    e = new Entry { Tag = tag, Raw = File.ReadAllBytes(file) }; string type; Types.TryGetValue(info.Extension, out type);
    if (type != null && !type.StartsWith("image/p") && !type.StartsWith("image/j") && !type.StartsWith("font") && !type.StartsWith("audio") && e.Raw.Length > 1000)
      using (var m = new MemoryStream()) { using (var z = new GZipStream(m, CompressionLevel.Fastest)) z.Write(e.Raw, 0, e.Raw.Length); e.Zip = m.ToArray(); }
    lock (cache) cache[file] = e; return e;
  }
  void Answer(HttpListenerContext c) {
    var path = Uri.UnescapeDataString(c.Request.Url.AbsolutePath).TrimStart('/'); if (path == "" || path.EndsWith("/")) path += "index.html";
    var file = Path.GetFullPath(Path.Combine(root, path)); var r = c.Response;
    if (path == "sounds/list.json") { // the names of the user's own sound files
      var names = new List<string>(); var dir = Path.Combine(root, "sounds");
      if (Directory.Exists(dir)) foreach (var f in Directory.GetFiles(dir)) { string kind; if (Types.TryGetValue(Path.GetExtension(f), out kind) && kind.StartsWith("audio")) names.Add("\"" + Path.GetFileName(f).Replace("\"", "") + "\""); }
      var list = System.Text.Encoding.UTF8.GetBytes("[" + string.Join(",", names.ToArray()) + "]"); r.ContentType = "application/json"; r.Headers["Cache-Control"] = "no-store"; r.OutputStream.Write(list, 0, list.Length); return;
    }
    if (!file.StartsWith(root + "\\", StringComparison.OrdinalIgnoreCase) || !File.Exists(file)) { r.StatusCode = 404; return; }
    var e = Load(file); string type; r.ContentType = Types.TryGetValue(Path.GetExtension(file), out type) ? type : "application/octet-stream";
    r.Headers["Cache-Control"] = "no-cache"; r.Headers["ETag"] = e.Tag; r.Headers["Vary"] = "Accept-Encoding"; // the browser keeps its copy but asks each time
    if (c.Request.Headers["If-None-Match"] == e.Tag) { r.StatusCode = 304; return; }
    var body = e.Raw; if (e.Zip != null && (c.Request.Headers["Accept-Encoding"] ?? "").Contains("gzip")) { body = e.Zip; r.Headers["Content-Encoding"] = "gzip"; }
    r.ContentLength64 = body.Length; if (c.Request.HttpMethod != "HEAD") r.OutputStream.Write(body, 0, body.Length);
  }
}
'@
$s = New-Object AtlasServer $Root, $Port
$s.Start()
"Galactic Atlas: http://localhost:$Port/"
try { while ($true) { Start-Sleep -Milliseconds 500 } } finally { $s.Stop() }
