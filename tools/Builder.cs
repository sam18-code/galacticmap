// Parses cached Wookieepedia wikitext into map data. C# 5 (Windows PowerShell's compiler).
using System; using System.Collections.Generic; using System.IO; using System.Linq; using System.Text;
using System.Text.RegularExpressions; using System.Web; using System.Web.Script.Serialization;

public static class Builder {
  class Page { public string Title, Img, Kind; public char C; public Dictionary<string, string> F; public string Name, Intro, Grid; public double X = double.NaN, Y; public string Approx; public double V; }
  static Dictionary<string, Page> pages = new Dictionary<string, Page>();
  static readonly string[] Regions = { "Deep Core", "Core Worlds", "Colonies", "Inner Rim", "Expansion Region", "Mid Rim", "Outer Rim", "Wild Space", "Unknown Regions" };

  // ---------- wikitext ----------
  static string NoRefs(string s) {
    s = Regex.Replace(s, @"<!--.*?-->", "", RegexOptions.Singleline);
    s = Regex.Replace(s, @"<ref[^>]*/>", "");
    return Regex.Replace(s, @"<ref[^>]*>.*?</ref>", "", RegexOptions.Singleline);
  }
  static string NoTemplates(string s) {
    s = Regex.Replace(s, @"\{\{C\|([^{}]*)\}\}", "($1)");
    for (int i = 0; i < 8; i++) { var t = Regex.Replace(s, @"\{\{[^{}]*\}\}", ""); if (t == s) break; s = t; }
    return s;
  }
  static string Inline(string s) {
    s = NoTemplates(s);
    s = Regex.Replace(s, @"\[\[(?:File|Image):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]", "");
    s = Regex.Replace(s, @"\[\[[^\]|]*\|([^\]]*)\]\]", "$1");
    s = Regex.Replace(s, @"\[\[([^\]]*)\]\]", "$1");
    s = Regex.Replace(s, @"\[https?://\S+ ([^\]]*)\]", "$1");
    s = Regex.Replace(s, @"'{2,}", ""); s = Regex.Replace(s, @"<br\s*/?>", "; "); s = Regex.Replace(s, @"<[^>]+>", "");
    return Regex.Replace(HttpUtility.HtmlDecode(s), @"[ \t\u00a0]+", " ").Trim();
  }
  static string List(string s) { // bullets to "a; b; c"
    var parts = Inline(s).Split('\n').Select(l => l.Trim().TrimStart('*', '#', ':').Trim()).Where(l => l != "");
    var r = string.Join("; ", parts.ToArray()).Replace(":;", ":").Replace("; ;", ";");
    return r.Length > 700 ? r.Substring(0, r.LastIndexOf(' ', 700)) + "…" : r;
  }
  static List<string> Links(string s) {
    return Regex.Matches(s ?? "", @"\[\[([^\]|#]+)").Cast<Match>().Select(m => m.Groups[1].Value.Trim()).Where(l => !l.StartsWith("File:")).ToList();
  }
  static string Base(string t) { return t.EndsWith("/Legends") ? t.Substring(0, t.Length - 8) : t; }
  static string Short(string t) { return Regex.Replace(Base(t), @" \([^)]*\)$", ""); }

  static Dictionary<string, string> Infobox(string s, string name, out int end) {
    var f = new Dictionary<string, string>(); end = 0;
    int a = s.IndexOf("{{" + name, StringComparison.OrdinalIgnoreCase); if (a < 0) return f;
    int depth = 0, start = -1, i = a;
    Action<int> flush = e => {
      if (start < 0) return; var part = s.Substring(start, e - start); int q = part.IndexOf('=');
      if (q > 0) { var v = part.Substring(q + 1).Trim(); if (v != "") f[part.Substring(0, q).Trim().ToLowerInvariant()] = v; }
    };
    for (; i < s.Length; i++) {
      if (i + 1 < s.Length) {
        var two = s.Substring(i, 2);
        if (two == "{{" || two == "[[") { depth++; i++; continue; }
        if (two == "}}" || two == "]]") { depth--; if (depth == 0) { flush(i); start = -1; i += 2; break; } i++; continue; }
      }
      if (s[i] == '|' && depth == 1) { flush(i); start = i + 1; }
    }
    if (i >= s.Length) flush(s.Length);
    end = Math.Min(i, s.Length); return f;
  }
  static char Continuity(string title, string text) {
    if (title.EndsWith("/Legends")) return 'L';
    var m = Regex.Match(text, @"\{\{Top([^{}]*)\}\}", RegexOptions.IgnoreCase); if (!m.Success) return 'C';
    var tok = m.Groups[1].Value.ToLowerInvariant().Split('|').Select(x => x.Trim()).ToList();
    if (tok.Any(x => x == "ncc" || x == "ncl" || x == "rwp" || x == "rwm" || x == "real")) return 'N';
    if (tok.Any(x => x == "leg" || x.StartsWith("canon="))) return 'L';
    return 'C';
  }
  static string F(Page p, string k) { string v; return p.F.TryGetValue(k, out v) ? v : ""; }
  static int[] Years(string s) {
    var ys = Regex.Matches(Inline(s), @"([\d,]+)(?:\s*[-–—]\s*([\d,]+))?\s*(BBY|ABY)").Cast<Match>().SelectMany(m => {
      int sign = m.Groups[3].Value == "BBY" ? -1 : 1; var r = new List<int>();
      foreach (int g in new[] { 1, 2 }) { int v; if (int.TryParse(m.Groups[g].Value.Replace(",", ""), out v)) r.Add(sign * v); } return r;
    }).ToList();
    return ys.Count == 0 ? null : new[] { ys.Min(), ys.Max() };
  }

  // ---------- positions ----------
  static double Hash(string s) { uint h = 2166136261; foreach (char c in s) { h ^= c; h *= 16777619; } h ^= h >> 15; h *= 2246822519; h ^= h >> 13; h *= 3266489917; h ^= h >> 16; return h / 4294967296.0; }
  static Page Find(string title, char c, params string[] kinds) {
    var b = Base(title); Page p, alt = null;
    foreach (var t in c == 'L' ? new[] { b + "/Legends", b } : new[] { b, b + "/Legends" })
      if (pages.TryGetValue(t, out p) && kinds.Contains(p.Kind)) { if (p.C == c) return p; if (alt == null) alt = p; }
    return alt;
  }
  static string SectorOf(Page p) { var l = Links(F(p, "sector")); return l.Count > 0 ? Base(l[0]) : ""; }
  static int RegionOf(Page p) {
    var s = Inline(F(p, "region")); int best = -1, at = int.MaxValue;
    for (int i = 0; i < Regions.Length; i++) { int k = s.IndexOf(Regions[i], StringComparison.OrdinalIgnoreCase); if (k >= 0 && k < at) { at = k; best = i; } }
    return best;
  }

  static object[] Trace(int[,] g, int w, int h, int id, double ox, double oy, double step) {
    // Boundary edges with the area on the left, chained into rings, then rounded.
    var next = new Dictionary<long, List<long>>(); Func<int, int, long> K = (x, y) => (long)y * 100000 + x;
    Action<long, long> add = (a, b) => { List<long> l; if (!next.TryGetValue(a, out l)) next[a] = l = new List<long>(); l.Add(b); };
    Func<int, int, bool> on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && g[x, y] == id;
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) if (g[x, y] == id) {
      if (!on(x, y - 1)) add(K(x, y), K(x + 1, y)); if (!on(x + 1, y)) add(K(x + 1, y), K(x + 1, y + 1));
      if (!on(x, y + 1)) add(K(x + 1, y + 1), K(x, y + 1)); if (!on(x - 1, y)) add(K(x, y + 1), K(x, y));
    }
    var outer = new List<List<double[]>>(); var holes = new List<List<double[]>>();
    while (next.Count > 0) {
      long s = next.Keys.First(), c = s; var ring = new List<double[]>();
      do { ring.Add(new[] { (double)(c % 100000), (double)(c / 100000) }); var l = next[c]; long n = l[l.Count - 1]; l.RemoveAt(l.Count - 1); if (l.Count == 0) next.Remove(c); c = n; } while (c != s && next.ContainsKey(c));
      for (int it = 0; it < 3; it++) { // average then thin: turns stair-steps into curves
        int n = ring.Count; var r2 = new List<double[]>(n);
        for (int i = 0; i < n; i++) { var a = ring[(i + n - 1) % n]; var b = ring[i]; var d = ring[(i + 1) % n]; r2.Add(new[] { (a[0] + 2 * b[0] + d[0]) / 4, (a[1] + 2 * b[1] + d[1]) / 4 }); }
        ring = r2;
      }
      double area = 0; for (int i = 0; i < ring.Count; i++) { var a = ring[i]; var b = ring[(i + 1) % ring.Count]; area += a[0] * b[1] - b[0] * a[1]; }
      if (Math.Abs(area) < 8) continue;
      if (ring.Count > 24) ring = ring.Where((v, i) => i % 2 == 0).ToList();
      (area > 0 ? outer : holes).Add(ring);
    }
    Func<List<double[]>, double[], bool> inside = (r, q) => { bool z = false; for (int i = 0, j = r.Count - 1; i < r.Count; j = i++) if ((r[i][1] > q[1]) != (r[j][1] > q[1]) && q[0] < (r[j][0] - r[i][0]) * (q[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) z = !z; return z; };
    Func<List<double[]>, object> conv = r => r.Concat(r.Take(1)).Select(q => new[] { Math.Round(ox + q[0] * step, 3), Math.Round(oy + q[1] * step, 3) }).ToArray();
    return outer.Select(o => (object)new[] { conv(o) }.Concat(holes.Where(z => inside(o, z[0])).Select(conv)).ToArray()).ToArray();
  }

  // ---------- output ----------
  // data.js holds what the map, the territories and name search need. Everything long (summaries, facts, pictures) goes to
  // text\part-<build>-<n>.js: one row per place, then per battle, in data.js order. Row: [img, d, facts] or [img, d, dt, pl, w].
  static readonly string[] EntCore = { "t", "n", "c", "k", "x", "y", "g", "ga", "r", "s", "sy", "v" }, BattleCore = { "t", "n", "c", "y", "at", "x", "z", "r", "s1", "s2", "v" };
  static bool Blank(object v) { return v == null || (v is string && (string)v == ""); }
  static string Json(JavaScriptSerializer js, object o) { // the serializer writes plain quotes and ampersands as \u0027: undo that
    return Regex.Replace(js.Serialize(o), @"\\(u0027|u0026|u003c|u003e|.)", m => { switch (m.Value) { case "\\u0027": return "'"; case "\\u0026": return "&"; case "\\u003c": return "<"; case "\\u003e": return ">"; default: return m.Value; } }).Replace("</", "<\\/");
  }
  public static void Save(Dictionary<string, object> data, string outFile) {
    var js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 200 }; var utf = new UTF8Encoding(false);
    var dir = Path.Combine(Path.GetDirectoryName(Path.GetFullPath(outFile)), "text"); Directory.CreateDirectory(dir); var old = Directory.GetFiles(dir, "part-*.js"); var build = DateTime.UtcNow.ToString("yyyyMMddHHmmss");
    var starts = new List<int>(); var rows = new StringBuilder(); int count = 0; var made = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    Action flush = () => { if (rows.Length == 0) return; var file = Path.Combine(dir, "part-" + build + "-" + (starts.Count - 1) + ".js"); File.WriteAllText(file, "GALAXY_TEXT(" + (starts.Count - 1) + ",[" + rows + "]);", utf); made.Add(file); rows.Length = 0; };
    Action<object> row = o => { if (rows.Length == 0) starts.Add(count); else rows.Append(",\n"); rows.Append(Json(js, o)); count++; if (rows.Length > 700000) flush(); };
    Func<Dictionary<string, object>, string, object> get = (o, k) => { object v; return o.TryGetValue(k, out v) ? v : null; };
    var ents = new List<object>(); foreach (Dictionary<string, object> e in (System.Collections.IEnumerable)data["ents"]) {
      var core = EntCore.Where(k => !Blank(get(e, k))).ToDictionary(k => k, k => e[k]); var f = new Dictionary<string, object>((Dictionary<string, object>)e["f"]); object a;
      if (f.TryGetValue("affiliation", out a)) { core["a"] = a; f.Remove("affiliation"); } ents.Add(core); row(new[] { get(e, "img") ?? "", get(e, "d") ?? "", f });
    }
    var battles = new List<object>(); foreach (Dictionary<string, object> b in (System.Collections.IEnumerable)data["battles"]) {
      battles.Add(BattleCore.Where(k => !Blank(get(b, k))).ToDictionary(k => k, k => b[k])); row(new[] { "img", "d", "dt", "pl", "w" }.Select(k => get(b, k) ?? "").ToArray());
    }
    flush();
    var all = new Dictionary<string, object>(data); all["ents"] = ents; all["battles"] = battles; all["build"] = build; all["parts"] = starts;
    File.WriteAllText(outFile, "window.GALAXY=" + Json(js, all) + ";", utf);
    foreach (var file in old) if (!made.Contains(file)) File.Delete(file); // last, so a failed build leaves the previous one working
  }

  public static void Run(string raw, string outFile, string date) {
    var js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 200 };
    int skipped = 0;
    foreach (var kind in new[] { "CelestialBody", "System", "Sector", "Region", "TradeRoute", "Battle" })
      foreach (var file in Directory.GetFiles(raw, kind + ".*.json").OrderBy(x => x)) {
        foreach (var e in (Dictionary<string, object>)js.DeserializeObject(File.ReadAllText(file))) {
          var d = (Dictionary<string, object>)e.Value; if (!d.ContainsKey("text") || pages.ContainsKey(e.Key)) continue;
          var text = (string)d["text"]; var c = Continuity(e.Key, text); if (c == 'N') { skipped++; continue; }
          text = NoRefs(text); int end; var p = new Page { Title = e.Key, Kind = kind, C = c, F = Infobox(text, kind, out end) };
          if (d.ContainsKey("img")) p.Img = (string)d["img"];
          p.Name = p.F.ContainsKey("name") ? List(p.F["name"]).Split(';')[0].Trim() : ""; if (p.Name == "" || p.Name.Length > 70) p.Name = Short(e.Key);
          var body = Inline(text.Substring(end)); int cut = body.IndexOf("\n=="); if (cut >= 0) body = body.Substring(0, cut);
          var intro = body.Split('\n').Select(l => l.Trim()).FirstOrDefault(l => l.Length > 40 && !l.StartsWith("=") && !l.StartsWith("*") && !l.StartsWith("|")) ?? "";
          p.Intro = intro.Length > 620 ? intro.Substring(0, intro.LastIndexOf(' ', 620)) + "…" : intro;
          var gm = Regex.Match(Inline(F(p, "coordinates")), @"\b([A-Z])-?(\d{1,2})\b"); if (gm.Success && int.Parse(gm.Groups[2].Value) <= 24) p.Grid = gm.Groups[1].Value + "-" + int.Parse(gm.Groups[2].Value);
          p.V = Math.Min(text.Length, 24000) / 1000.0 + p.F.Count * 0.4;
          pages[e.Key] = p;
        }
      }
    var all = pages.Values.ToList();
    var bodies = all.Where(p => p.Kind == "CelestialBody").ToList(); var systems = all.Where(p => p.Kind == "System").ToList();

    // Grid square: the article's own, else its system's, else its sector's.
    var systemOf = new Dictionary<Page, Page>();
    foreach (var p in bodies) {
      foreach (var l in Links(F(p, "system"))) { var s = Find(l, p.C, "System"); if (s != null) { systemOf[p] = s; break; } }
    }
    foreach (var kv in systemOf) if (kv.Value.Grid == null && kv.Key.Grid != null) kv.Value.Grid = kv.Key.Grid;
    foreach (var s in systems.Where(x => x.Grid == null)) { var o = Find(s.Title, s.C == 'C' ? 'L' : 'C', "System"); if (o != null && o != s && o.Grid != null) { s.Grid = o.Grid; s.Approx = "other continuity"; } }
    foreach (var p in bodies.Where(x => x.Grid == null)) { Page s; if (systemOf.TryGetValue(p, out s) && s.Grid != null) { p.Grid = s.Grid; p.Approx = s.Approx; } }
    foreach (var p in bodies.Where(x => x.Grid == null)) { var o = Find(p.Title, p.C == 'C' ? 'L' : 'C', "CelestialBody"); if (o != null && o != p && o.Grid != null && o.Approx == null) { p.Grid = o.Grid; p.Approx = "other continuity"; } }
    foreach (var p in bodies.Concat(systems).Where(x => x.Grid == null)) {
      var l = SectorOf(p); if (l == "") continue; var s = Find(l, p.C, "Sector"); if (s != null && s.Grid != null) { p.Grid = s.Grid; p.Approx = "sector"; }
    }

    // Moons whose article names no system belong with the planet they orbit.
    var parent = new Dictionary<Page, Page>();
    foreach (var p in bodies.Where(x => !systemOf.ContainsKey(x))) foreach (var l in Links(F(p, "orbited"))) {
      var q = Find(l, p.C, "CelestialBody"); if (q == null || q == p || parent.ContainsKey(q)) continue;
      parent[p] = q; if (q.Grid != null) { p.Grid = q.Grid; p.Approx = q.Approx; } break;
    }

    // Inside a square: sectors lean toward their own centre, systems scatter around the sector.
    var placed = bodies.Concat(systems).Where(p => p.Grid != null).ToList();
    Func<Page, double[]> cell = p => new[] { p.Grid[0] - 'A' + 0.5, int.Parse(p.Grid.Substring(2)) - 0.5 };
    var centre = placed.Where(p => SectorOf(p) != "" && p.Approx != "sector").GroupBy(SectorOf).ToDictionary(g => g.Key, g => new[] { g.Average(p => cell(p)[0]), g.Average(p => cell(p)[1]) });
    Func<Page, string> sysKey = p => { Page s; if (parent.TryGetValue(p, out s)) p = s; if (p.Kind == "System") return Base(p.Title); if (systemOf.TryGetValue(p, out s)) return Base(s.Title); return Base(p.Title) + " system"; };
    foreach (var p in placed) {
      var g = cell(p); var sec = SectorOf(p); var key = sysKey(p) + p.Grid; double x = g[0], y = g[1], a, r;
      double[] ct; if (sec != "" && centre.TryGetValue(sec, out ct)) {
        double dx = ct[0] - x, dy = ct[1] - y, len = Math.Sqrt(dx * dx + dy * dy); if (len > 0.05) { x += dx / len * Math.Min(len, 0.22); y += dy / len * Math.Min(len, 0.22); }
        a = Hash("s" + sec) * 6.2832; r = 0.2 * Math.Sqrt(Hash("q" + sec)); x += Math.Cos(a) * r; y += Math.Sin(a) * r;
        a = Hash("a" + key) * 6.2832; r = 0.2 * Math.Sqrt(Hash("r" + key)); x += Math.Cos(a) * r; y += Math.Sin(a) * r;
      } else { x += (Hash("a" + key) - .5) * .94; y += (Hash("r" + key) - .5) * .94; }
      p.X = Math.Max(g[0] - .48, Math.Min(g[0] + .48, x)); p.Y = Math.Max(g[1] - .48, Math.Min(g[1] + .48, y));
    }

    foreach (var kv in parent) if (kv.Key.Grid != null && kv.Key.Grid == kv.Value.Grid) { kv.Key.X = kv.Value.X; kv.Key.Y = kv.Value.Y; }

    // Hyperspace lanes.
    var routes = new List<object>(); var laneNodes = new List<KeyValuePair<Page, List<Page>>>(); int unresolved = 0, stopsSeen = 0;
    foreach (var r in all.Where(p => p.Kind == "TradeRoute")) {
      Func<string, List<Page>> resolve = s => {
        var res = new List<Page>();
        foreach (var part in Regex.Split(NoTemplates(s), @"\n|\s[-–—]\s|<br\s*/?>|&[mn]dash;")) {
          var l = Links(part); var t = l.Count > 0 ? l[0] : Inline(part).TrimStart('*', '#', ' '); if (t == "" || t.Length > 60) continue; stopsSeen++;
          var p = Find(t, r.C, "CelestialBody", "System"); if (p == null) p = Find(t + " system", r.C, "System"); if (p == null) p = Find(Short(t) + " system", r.C, "System");
          if (p == null || double.IsNaN(p.X) || p.Approx == "sector") { unresolved++; continue; }
          if (res.Count == 0 || res[res.Count - 1] != p) res.Add(p);
        } return res;
      };
      var stops = resolve(F(r, "otherobjects")); var ends = resolve(F(r, "endpoints"));
      if (stops.Count < 2) { var mid = resolve(F(r, "transitpoints")); mid.AddRange(stops); stops = ends.Take(1).Concat(mid.Where(m => !ends.Contains(m))).Concat(ends.Skip(1)).ToList(); }
      laneNodes.Add(new KeyValuePair<Page, List<Page>>(r, stops));
    }
    // Straighten lanes by easing stops toward the line between their neighbours, inside their own square.
    var byKey = placed.GroupBy(p => sysKey(p) + p.Grid).ToDictionary(g => g.Key, g => g.ToList());
    for (int it = 0; it < 40; it++) foreach (var kv in laneNodes) for (int i = 1; i + 1 < kv.Value.Count; i++) {
      var a = kv.Value[i - 1]; var b = kv.Value[i]; var c = kv.Value[i + 1]; var g = cell(b);
      double nx = Math.Max(g[0] - .48, Math.Min(g[0] + .48, b.X * .7 + (a.X + c.X) * .15)), ny = Math.Max(g[1] - .48, Math.Min(g[1] + .48, b.Y * .7 + (a.Y + c.Y) * .15));
      foreach (var q in byKey[sysKey(b) + b.Grid]) { q.X = nx; q.Y = ny; }
    }
    // Bodies orbit their system's point.
    foreach (var g in byKey.Values) { int n = 0; foreach (var p in g.Where(q => q.Kind == "CelestialBody").OrderByDescending(q => q.V).GroupBy(q => Base(q.Title))) { if (n > 0) { double a = n * 2.4, r = 0.006 * Math.Sqrt(n) + .004; foreach (var q in p) { q.X += Math.Cos(a) * r; q.Y += Math.Sin(a) * r; } } n++; } }

    Func<Page, int[]> cc = p => new[] { p.Grid[0] - 'A', int.Parse(p.Grid.Substring(2)) };
    foreach (var kv in laneNodes) {
      var segs = new List<object>(); var cur = new List<double[]>(); Page last = null;
      foreach (var p in kv.Value) {
        if (last != null && Math.Sqrt(Math.Pow(p.X - last.X, 2) + Math.Pow(p.Y - last.Y, 2)) > 5) { if (cur.Count > 1) segs.Add(cur.ToArray()); cur = new List<double[]>(); }
        cur.Add(new[] { Math.Round(p.X, 4), Math.Round(p.Y, 4) }); last = p; p.V += 1.5;
      }
      if (cur.Count > 1) segs.Add(cur.ToArray()); var r = kv.Key;
      routes.Add(new { t = r.Title, n = r.Name, c = r.C.ToString(), p = segs, s = kv.Value.Select(p => p.Title).ToArray(), d = r.Intro, y = List(F(r, "founded")), v = Math.Round(r.V, 1) });
    }

    // Battles: located through the first place we can resolve.
    var battles = new List<object>(); int located = 0;
    foreach (var b in all.Where(p => p.Kind == "Battle")) {
      var y = Years(F(b, "date")); Page at = null;
      foreach (var l in Links(F(b, "place"))) { var p = Find(l, b.C, "CelestialBody", "System") ?? Find(l + " system", b.C, "System"); if (p != null && !double.IsNaN(p.X)) { at = p; break; } }
      if (at != null) { located++; at.V += 1; }
      battles.Add(new { t = b.Title, n = b.Name, c = b.C.ToString(), y = y, dt = List(F(b, "date")), pl = List(F(b, "place")), at = at == null ? null : at.Title, x = at == null ? 0 : Math.Round(at.X, 4), z = at == null ? 0 : Math.Round(at.Y, 4), w = List(F(b, "conflict")), r = List(F(b, "result")), s1 = List(F(b, "side1")), s2 = List(F(b, "side2")), d = b.Intro, img = b.Img, v = Math.Round(b.V, 1) });
    }

    // Region and sector outlines: nearest-system areas on a fine raster.
    const double step = 0.1; const int W = 260, H = 240; var regionShapes = new List<object>(); var sectorShapes = new List<object>();
    foreach (char c in "CL") {
      var pts = placed.Where(p => p.Approx == null && p.C == c).GroupBy(p => sysKey(p) + p.Grid).Select(g => new { X = g.First().X, Y = g.First().Y, R = g.Select(RegionOf).FirstOrDefault(i => i >= 0), HasR = g.Any(p => RegionOf(p) >= 0), S = g.Select(SectorOf).FirstOrDefault(s => s != "") ?? "" }).ToList();
      var names = pts.Select(p => p.S).Where(s => s != "").Distinct().ToList(); var ids = names.Select((n, i) => new { n, i }).ToDictionary(z => z.n, z => z.i);
      var rg = new int[W, H]; var sg = new int[W, H]; const int B = 10; // only the systems around each block of cells are worth measuring
      for (int by = 0; by < H; by += B) for (int bx = 0; bx < W; bx += B) { double lx = bx * step - 1.62, hx = (bx + B) * step + 1.62, ly = by * step - 1.62, hy = (by + B) * step + 1.62; var around = pts.Where(p => p.X > lx && p.X < hx && p.Y > ly && p.Y < hy).ToList();
      for (int y = by; y < Math.Min(H, by + B); y++) for (int x = bx; x < Math.Min(W, bx + B); x++) {
        double px = (x + .5) * step, py = (y + .5) * step; rg[x, y] = -1; sg[x, y] = -1;
        var near = around.Select(p => new { p, d = (p.X - px) * (p.X - px) + (p.Y - py) * (p.Y - py) }).Where(z => z.d < 2.6).ToList(); if (near.Count == 0) continue;
        var reg = near.Where(z => z.p.HasR).OrderBy(z => z.d).Take(14).ToList();
        if (reg.Count > 0 && reg[0].d < 1.7) rg[x, y] = reg.GroupBy(z => z.p.R).OrderByDescending(g => g.Sum(z => 1 / (z.d + .15))).First().Key;
        var sn = near.OrderBy(z => z.d).First(); var ss = near.Where(z => z.p.S != "").OrderBy(z => z.d).FirstOrDefault(); if (ss != null && ss.d < .3) sg[x, y] = ids[ss.p.S];
      } }
      for (int i = 0; i < Regions.Length; i++) { var t = Trace(rg, W, H, i, 0, 0, step); if (t.Length > 0) regionShapes.Add(new { n = Regions[i], i = i, c = c.ToString(), p = t }); }
      for (int i = 0; i < names.Count; i++) { var t = Trace(sg, W, H, i, 0, 0, step); if (t.Length > 0) sectorShapes.Add(new { n = Short(names[i]), t = names[i] + (c == 'L' && pages.ContainsKey(names[i] + "/Legends") ? "/Legends" : ""), i = i, c = c.ToString(), p = t }); }
    }

    var keys = new[] { "class", "distance", "suns", "orbited", "position", "moons", "routes", "lengthday", "lengthyear", "diameter", "atmosphere", "climate", "gravity", "terrain", "water", "interest", "flora", "fauna", "otherlife", "species", "otherspecies", "socialgroup", "language", "government", "population", "demonym", "cities", "imports", "exports", "affiliation", "stations", "orbits" };
    Func<Page, object> ent = p => {
      var f = new Dictionary<string, string>(); foreach (var k in keys) { var v = List(F(p, k)); if (v != "") f[k] = v; }
      Page s; systemOf.TryGetValue(p, out s); var first = p.Intro.Length > 220 ? p.Intro.Substring(0, 220) : p.Intro;
      var kind = p.Kind == "System" ? "system" : Regex.IsMatch(first, @"\b(was|is|were) (a|an|the|one of)\b[^.]*\b(star|sun)\b(?! system)", RegexOptions.IgnoreCase) && !Regex.IsMatch(first, @"\b(planet|world|moon)", RegexOptions.IgnoreCase) ? "star" : Regex.IsMatch(first, @"asteroid|comet", RegexOptions.IgnoreCase) && !Regex.IsMatch(first, @"\b(planet|moon)\b", RegexOptions.IgnoreCase) ? "asteroid" : F(p, "orbited") != "" || Regex.IsMatch(first, @"\b(a|an|the|only|sole|largest|first|second|third) (?:\w+ ){0,3}moon\b", RegexOptions.IgnoreCase) ? "moon" : "planet";
      bool at = !double.IsNaN(p.X);
      return new { t = p.Title, n = p.Name, c = p.C.ToString(), k = kind, x = at ? (object)Math.Round(p.X, 4) : null, y = at ? (object)Math.Round(p.Y, 4) : null, g = p.Grid, ga = p.Approx, r = RegionOf(p), s = Short(SectorOf(p)), sy = s == null ? List(F(p, "system")) : s.Name, img = p.Img, f = f, d = p.Intro, v = Math.Round(p.V, 1) };
    };
    // A system is listed only when none of its bodies stands in for it.
    var covered = new HashSet<Page>(systemOf.Values);
    var ents = bodies.Select(ent).Concat(systems.Where(s => !covered.Contains(s)).Select(ent)).ToArray();
    var data = new { date = date, regions = Regions, ents = ents, routes = routes, battles = battles, regionShapes = regionShapes, sectorShapes = sectorShapes };
    Save((Dictionary<string, object>)js.DeserializeObject(js.Serialize(data)), outFile);

    var o2 = Console.Out;
    o2.WriteLine("pages {0} (non-canon skipped {1}); canon {2}, legends {3}", all.Count, skipped, all.Count(p => p.C == 'C'), all.Count(p => p.C == 'L'));
    o2.WriteLine("bodies {0}, on map {1}; systems {2}, on map {3}; entries {4}", bodies.Count, bodies.Count(p => !double.IsNaN(p.X)), systems.Count, systems.Count(p => !double.IsNaN(p.X)), ents.Length);
    o2.WriteLine("routes {0}, drawn {1}; stops {2}, unresolved {3}", routes.Count, laneNodes.Count(k => k.Value.Count > 1), stopsSeen, unresolved);
    o2.WriteLine("battles {0}, located {1}, dated {2}", battles.Count, located, all.Count(p => p.Kind == "Battle" && Years(F(p, "date")) != null));
    o2.WriteLine("region shapes {0}, sector shapes {1}, data.js {2:F1} MB, texts {3:F1} MB", regionShapes.Count, sectorShapes.Count, new FileInfo(outFile).Length / 1048576.0, new DirectoryInfo(Path.Combine(Path.GetDirectoryName(outFile), "text")).GetFiles("part-*.js").Sum(z => z.Length) / 1048576.0);
    foreach (var t in new[] { "Tatooine", "Coruscant", "Corellia", "Alderaan", "Hoth", "Naboo", "Endor", "Ryloth", "Csilla", "Exegol" }) { Page p; if (pages.TryGetValue(t, out p)) o2.WriteLine("  {0} {1} {2} ({3:F2},{4:F2}) {5} region {6}", t, p.C, p.Grid, p.X, p.Y, p.Approx, RegionOf(p)); }
  }
}
