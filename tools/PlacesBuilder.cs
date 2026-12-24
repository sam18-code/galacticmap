// Landmarks and cities for web\places.js. Compiled together with the other builders.
public static partial class Builder {
  // What makes a place a Jedi or a Sith site: its name first, then who built, owned or used it, then how the article introduces it.
  static string Side(string name, Dictionary<string, string> f, string intro) {
    var sith = new Regex(@"\bSith\b|\bDark side\b|\bDarth\b|Korriban Academy|Valley of the Dark Lords|Inquisitori", RegexOptions.IgnoreCase); var jedi = new Regex(@"\bJedi\b|Praxeum", RegexOptions.IgnoreCase);
    bool s = sith.IsMatch(name), j = jedi.IsMatch(name); if (s != j) return s ? "sith" : "jedi";
    var opening = Sentences(intro).FirstOrDefault() ?? ""; string v; bool holy = Regex.IsMatch(name + " " + (f.TryGetValue("type", out v) ? v : "") + " " + opening, @"\b(temples?|tombs?|academy|enclave|shrine|monastery|sanctuary|praxeum|crypt|archives?|holocron|dojo|chapter house)\b", RegexOptions.IgnoreCase);
    var used = !holy ? "" : string.Join(" ; ", new[] { "affiliation", "builder", "owner", "constructed by", "architect", "purpose", "type" }.Select(k => f.TryGetValue(k, out v) ? v : "").ToArray()); s = sith.IsMatch(used); j = jedi.IsMatch(used); if (s != j) return s ? "sith" : "jedi";
    var first = opening; if (Regex.IsMatch(first, @"\b(temples?|tombs?|academy|enclave|shrine|monastery|sanctuary|ruins?|archives?|fortress|praxeum|burial|crypt|holocron|vault)\b", RegexOptions.IgnoreCase)) { s = sith.IsMatch(first); j = jedi.IsMatch(first); if (s != j) return s ? "sith" : "jedi"; if (s) return "force"; }
    return Regex.IsMatch(first + " " + name, @"\bthe Force\b|Force[- ](?:nexus|vergence|sensitive|wielders?)|vergence", RegexOptions.IgnoreCase) && Regex.IsMatch(first + " " + name, @"\b(temple|shrine|nexus|vergence|cave|sanctuary|monastery)\b", RegexOptions.IgnoreCase) ? "force" : null;
  }
  public static void RunPlaces(string raw, string outFile) {
    var js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 200 }; var o = Console.Out;
    var moved = new Dictionary<string, string>(); var texts = new Dictionary<string, Dictionary<string, object>>();
    foreach (var file in Directory.GetFiles(raw, "Places.*.json")) foreach (var e in (Dictionary<string, object>)js.DeserializeObject(File.ReadAllText(file))) { var d = (Dictionary<string, object>)e.Value; if (d.ContainsKey("to")) moved[e.Key] = (string)d["to"]; else if (d.ContainsKey("text")) texts[e.Key] = d; }
    Func<string, string> real = t => { t = t.Replace('_', ' '); if (t.Length > 0) t = char.ToUpperInvariant(t[0]) + t.Substring(1); string to; return moved.TryGetValue(t, out to) ? to : t; };
    var on = new Dictionary<string, List<string>>(); var city = new HashSet<string>(); var bodies = LoadLore(raw, "CelestialBody"); var isBody = new HashSet<string>(bodies.Select(b => b.P.Title));
    foreach (var b in bodies.OrderByDescending(z => z.P.V)) foreach (var k in new[] { "cities", "interest" }) foreach (var l in Links(F(b.P, k)).Select(real).Distinct()) { if (isBody.Contains(l) || !texts.ContainsKey(l)) continue; List<string> x; if (!on.TryGetValue(l, out x)) on[l] = x = new List<string>(); if (!x.Contains(b.P.Title)) x.Add(b.P.Title); if (k == "cities") city.Add(l); }
    var fights = new Dictionary<string, List<string>>(); foreach (var b in LoadLore(raw, "Battle").OrderBy(z => { var y = Years(F(z.P, "date")); return y == null ? int.MaxValue : y[0]; })) foreach (var l in Links(F(b.P, "place")).Select(real).Distinct()) if (on.ContainsKey(l)) { List<string> x; if (!fights.TryGetValue(l, out x)) fights[l] = x = new List<string>(); x.Add(b.P.Title); }
    var keys = new[] { "type", "constructed", "built", "destroyed", "rebuilt", "builder", "owner", "location", "climate", "terrain", "population", "species", "language", "height", "purpose", "affiliation", "founded", "founder", "interest", "government" };
    var made = new List<KeyValuePair<double, object>>(); var boxes = new Dictionary<string, int>(); var fields = new Dictionary<string, int>(); var sides = new Dictionary<string, int>(); int skipped = 0;
    System.Threading.Tasks.Parallel.ForEach(on, kv => {
      if (kv.Value.Count > 6) { lock (made) skipped++; return; } // a kind of building found everywhere, not one place
      var d = texts[kv.Key]; var text = NoRefs((string)d["text"]); var c = Continuity(kv.Key, text); if (c == 'N') return;
      var box = Regex.Match(text, @"\{\{([^{}|\n]+?)\s*\n\s*\|\s*(?:type|image|name|hideb|option\w*)\s*="); int end = 0; var p = new Page { Title = kv.Key, C = c, F = box.Success ? Infobox(text, box.Groups[1].Value, out end) : new Dictionary<string, string>() };
      p.Name = p.F.ContainsKey("name") ? List(p.F["name"]).Split(';')[0].Trim() : ""; if (p.Name == "" || p.Name.Length > 70) p.Name = Short(kv.Key);
      if (box.Success && Regex.IsMatch(box.Groups[1].Value, "^(Character|Droid|Species|Band|Artifact|Government|Company|Organization|Battle|War|Event|Food|Plant|Book|Media|TitleOrPosition|Military|Vehicle|Year|Holiday|Religion|Family|Device|Weapon|Drink|Substance)", RegexOptions.IgnoreCase)) { lock (made) skipped++; return; } // linked from the planet, but not a place
      var intro = Paragraphs(text.Substring(end), 1300); var f = Fields(p, keys); var side = Side(p.Name, f, intro.FirstOrDefault() ?? ""); List<string> war; fights.TryGetValue(kv.Key, out war);
      double v = Math.Round(Math.Min(24, text.Length / 1000.0) + (war == null ? 0 : Math.Min(war.Count * 2, 10)), 1);
      var item = new { t = kv.Key, n = p.Name, c = c.ToString(), k = city.Contains(kv.Key) ? "City" : "Landmark", s = side, p = kv.Value, v = v, img = d.ContainsKey("img") ? d["img"] : null, f = f, d = intro, b = war };
      lock (made) { made.Add(new KeyValuePair<double, object>(v, item)); var b = box.Success ? box.Groups[1].Value : "none"; boxes[b] = (boxes.ContainsKey(b) ? boxes[b] : 0) + 1; var sd = side ?? "other"; sides[sd] = (sides.ContainsKey(sd) ? sides[sd] : 0) + 1; foreach (var k in p.F.Keys) if (!keys.Contains(k)) fields[k] = (fields.ContainsKey(k) ? fields[k] : 0) + 1; }
    });
    File.WriteAllText(outFile, "window.PLACES=" + Json(js, made.OrderByDescending(z => z.Key).Select(z => z.Value).ToArray()) + ";", new UTF8Encoding(false));
    o.WriteLine("landmarks {0} (left out {1} that are not one place), sides {2}, {3:F1} MB", made.Count, skipped, string.Join(", ", sides.Select(z => z.Key + " " + z.Value).ToArray()), new FileInfo(outFile).Length / 1048576.0);
    o.WriteLine("infoboxes: {0}", string.Join(", ", boxes.OrderByDescending(z => z.Value).Take(14).Select(z => z.Key + " " + z.Value).ToArray())); o.WriteLine("unused fields: {0}", string.Join(", ", fields.OrderByDescending(z => z.Value).Take(18).Select(z => z.Key + " " + z.Value).ToArray()));
  }
}
