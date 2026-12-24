// Wars, species and regions for web\lore.js. Compiled together with Builder.cs, whose wikitext helpers it shares.
public static partial class Builder {
  static readonly Regex LoreStop = new Regex(@"^=+\s*(Behind the scenes|Appearances|Non-canon appearances|Sources|Non-canon sources|Notes and references|External links|Bibliography)", RegexOptions.IgnoreCase);
  static string[] Paragraphs(string body, int max) {
    var r = new List<string>(); int n = 0;
    foreach (var raw in Inline(body).Split('\n')) {
      var l = raw.Trim(); if (LoreStop.IsMatch(l)) break;
      if (l.Length < 60 || "=*#|:;{!".IndexOf(l[0]) >= 0) continue;
      if (n + l.Length > max) { if (n == 0) r.Add(l.Substring(0, l.LastIndexOf(' ', max)) + "…"); break; }
      r.Add(l); n += l.Length;
    }
    return r.ToArray();
  }
  class Lore { public Page P; public string Body; }
  static List<Lore> LoadLore(string raw, string kind) {
    var all = new List<Lore>();
    System.Threading.Tasks.Parallel.ForEach(Directory.GetFiles(raw, kind + ".*.json"), file => {
      var js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 200 }; var mine = new List<Lore>();
      foreach (var e in (Dictionary<string, object>)js.DeserializeObject(File.ReadAllText(file))) {
        var d = (Dictionary<string, object>)e.Value; if (!d.ContainsKey("text")) continue;
        var text = (string)d["text"]; var c = Continuity(e.Key, text); if (c == 'N') continue;
        text = NoRefs(text); int end; var p = new Page { Title = e.Key, Kind = kind, C = c, F = Infobox(text, kind, out end) };
        if (d.ContainsKey("img")) p.Img = (string)d["img"];
        p.Name = p.F.ContainsKey("name") ? List(p.F["name"]).Split(';')[0].Trim() : ""; if (p.Name == "" || p.Name.Length > 70) p.Name = Short(e.Key);
        p.V = Math.Min(text.Length, 24000) / 1000.0; mine.Add(new Lore { P = p, Body = text.Substring(end) });
      }
      lock (all) all.AddRange(mine);
    });
    return all.GroupBy(x => x.P.Title).Select(g => g.First()).OrderBy(x => x.P.Title, StringComparer.Ordinal).ToList();
  }
  static T Pick<T>(Dictionary<string, T> by, string title, char c) where T : class { // same continuity first
    T v; var b = Base(title); if (by.TryGetValue(c + b, out v)) return v; return null;
  }
  static Dictionary<string, string> Fields(Page p, string[] keys) { var f = new Dictionary<string, string>(); foreach (var k in keys) { var v = List(F(p, k)); if (v != "") f[k] = v; } return f; }

  public static void RunLore(string raw, string outFile) {
    var js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue }; var o = Console.Out;

    // Wars and campaigns, each with its battles. A conflict without an article of its own still gets a page if two battles name it.
    var wars = LoadLore(raw, "War").Concat(LoadLore(raw, "Campaign")).GroupBy(x => x.P.Title).Select(g => g.First()).ToList();
    var warBy = new Dictionary<string, Lore>(); foreach (var w in wars) { var k = w.P.C + Base(w.P.Title); if (!warBy.ContainsKey(k)) warBy[k] = w; }
    var fought = new Dictionary<string, List<Page>>(); var loose = new Dictionary<string, List<Page>>();
    foreach (var b in LoadLore(raw, "Battle")) foreach (var l in Links(F(b.P, "conflict")).Select(Base).Distinct()) {
      var k = b.P.C + l; var into = warBy.ContainsKey(k) ? fought : loose; List<Page> x; if (!into.TryGetValue(k, out x)) into[k] = x = new List<Page>(); x.Add(b.P);
    }
    Func<List<Page>, string[]> order = x => x.OrderBy(b => { var y = Years(F(b, "date")); return y == null ? int.MaxValue : y[0]; }).Select(b => b.Title).ToArray();
    Func<List<Page>, int[]> range = x => { var y = x.Select(b => Years(F(b, "date"))).Where(v => v != null).ToList(); return y.Count == 0 ? null : new[] { y.Min(v => v[0]), y.Max(v => v[1]) }; };
    var warKeys = new[] { "begin", "end", "date", "place", "result", "side1", "side2", "side3", "side4", "commanders1", "commanders2", "commanders3", "commanders4" };
    var warOut = new List<object>();
    foreach (var w in wars) {
      List<Page> x; if (!fought.TryGetValue(w.P.C + Base(w.P.Title), out x)) x = new List<Page>();
      var own = Years(F(w.P, "begin") + " " + F(w.P, "end") + " " + F(w.P, "date"));
      warOut.Add(new { t = w.P.Title, n = w.P.Name, c = w.P.C.ToString(), y = own ?? range(x), f = Fields(w.P, warKeys), img = w.P.Img, d = Paragraphs(w.Body, 2600), b = order(x), v = Math.Round(w.P.V + Math.Min(x.Count, 40), 1) });
    }
    int stubs = 0; foreach (var kv in loose.Where(z => z.Value.Count > 1)) { stubs++; var t = kv.Key.Substring(1); warOut.Add(new { t = t, n = Short(t), c = kv.Key.Substring(0, 1), y = range(kv.Value), d = new string[0], b = order(kv.Value), v = kv.Value.Count }); }

    // Species, with the worlds that list them.
    var species = LoadLore(raw, "Species"); var spBy = new Dictionary<string, Lore>(); foreach (var s in species) { var k = s.P.C + Base(s.P.Title); if (!spBy.ContainsKey(k)) spBy[k] = s; }
    var home = new Dictionary<Lore, List<string>>(); var also = new Dictionary<Lore, List<string>>();
    foreach (var b in LoadLore(raw, "CelestialBody").OrderByDescending(z => z.P.V)) foreach (var set in new[] { new { k = "species", to = home }, new { k = "otherspecies", to = also } })
      foreach (var l in Links(F(b.P, set.k)).Distinct()) { var s = Pick(spBy, l, b.P.C); if (s == null) continue; List<string> x; if (!set.to.TryGetValue(s, out x)) set.to[s] = x = new List<string>(); x.Add(b.P.Title); }
    var spKeys = new[] { "designation", "class", "classification", "type", "subspecies", "races", "origins", "origin", "planet", "homeworld", "habitat", "height", "length", "mass", "skincolor", "haircolor", "feathercolor", "eyecolor", "distinctions", "lifespan", "diet", "language", "societies" };
    var spOut = species.Select(s => {
      List<string> h, a; home.TryGetValue(s, out h); also.TryGetValue(s, out a); int worlds = (h == null ? 0 : h.Count) + (a == null ? 0 : a.Count);
      return (object)new { t = s.P.Title, n = s.P.Name, c = s.P.C.ToString(), f = Fields(s.P, spKeys), img = s.P.Img, d = Paragraphs(s.Body, worlds > 2 ? 2000 : 700), h = h, a = a == null ? null : a.Take(120).ToArray(), v = Math.Round(s.P.V + Math.Min(worlds, 40), 1) };
    }).ToArray();

    // The nine main regions.
    var regs = LoadLore(raw, "Region"); var rOut = new List<object>();
    for (int i = 0; i < Regions.Length; i++) foreach (char c in "CL") {
      var r = regs.FirstOrDefault(z => z.P.C == c && (Base(z.P.Title) == Regions[i] || Base(z.P.Title) == Regions[i] + " Territories")); if (r == null) { o.WriteLine("no article for {0} {1}", Regions[i], c); continue; }
      rOut.Add(new { i = i, t = r.P.Title, c = c.ToString(), img = r.P.Img, d = Paragraphs(r.Body, 3600), routes = List(F(r.P, "routes")) });
    }
    File.WriteAllText(outFile, "window.LORE=" + Json(js, new { wars = warOut, species = spOut, regions = rOut }) + ";", new UTF8Encoding(false));
    o.WriteLine("wars {0} (plus {1} known only from battles), battles linked {2}", wars.Count, stubs, fought.Values.Concat(loose.Values.Where(z => z.Count > 1)).Sum(z => z.Count));
    o.WriteLine("species {0}, with known worlds {1}; region pages {2}; {3:F1} MB", species.Count, home.Keys.Union(also.Keys).Count(), rOut.Count, new FileInfo(outFile).Length / 1048576.0);
    foreach (var kind in new[] { "War", "Campaign", "Species" }) { // shows field names this file does not use yet
      var used = warKeys.Concat(spKeys).ToList(); o.WriteLine("unused {0} fields: {1}", kind, string.Join(", ", (kind == "Species" ? species : wars.Where(w => w.P.Kind == kind)).SelectMany(z => z.P.F.Keys).Where(k => !used.Contains(k)).GroupBy(k => k).OrderByDescending(g => g.Count()).Take(16).Select(g => g.Key + " " + g.Count()).ToArray()));
    }
  }
}
