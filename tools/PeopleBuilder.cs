// Characters and their journeys for web\people.js. Compiled together with Builder.cs and LoreBuilder.cs.
public static partial class Builder {
  class Stop { public string Place, Text, Part, Battle; public int? Year; }
  const string Going = @"\b(arriv\w*|travel\w*|land(?:ed|ing)|journey\w*|return\w*|fle[wd]|flying|escap\w*|went|goes|sent|head(?:ed|ing)|reach\w*|visit\w*|exile\w*|crash\w*|came|brought|taken|took|moved|depart\w*|set course|jump\w*|dispatched|assigned|mission|relocat\w*|follow\w*|track\w*|transport\w*|settled|route)\b";
  static string[] Sentences(string s) { return Regex.Split(s, @"(?<=[a-z0-9\]\)""'][.!?][""']{0,3})\s+(?=[A-Z""'\[])"); }

  static List<Stop> Journey(string body, char c, Dictionary<string, Page> worlds, Dictionary<string, Page> battles) {
    var m = Regex.Match(body, @"^==\s*Biography\s*==\s*$(.*?)(?=^==[^=]|\z)", RegexOptions.Multiline | RegexOptions.Singleline); if (m.Success) body = m.Groups[1].Value;
    body = Regex.Replace(NoTemplates(body), @"\[\[(?:File|Image):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]", "");
    // The wiki links a world once per article, so later visits are found by name.
    var names = new Dictionary<string, string>();
    foreach (Match l in Regex.Matches(body, @"\[\[([^\]|#]+)(?:\|([^\]]*))?\]\]")) {
      Page w = Pick(worlds, l.Groups[1].Value.Trim(), c); if (w == null) continue; names[Short(w.Title)] = w.Title; var shown = l.Groups[2].Value.Trim(); if (shown.Length > 3 && char.IsUpper(shown[0]) && Short(w.Title).Contains(shown)) names[shown] = w.Title;
    }
    var stops = new List<Stop>(); if (names.Count == 0) return stops;
    var any = new Regex(@"\b(?<how>on|onto|to|at|over|above|for|in|near|reached|visited|orbiting|toward|towards)\s+(?:the\s+)?(?:[\w'’-]+\s+){0,3}?(?<w>" + string.Join("|", names.Keys.OrderByDescending(k => k.Length).Select(Regex.Escape).ToArray()) + @")(?![\w-]|['’]s\b| (?:system|sector|native))");
    string part = ""; int? year = null; var going = new Regex(Going);
    foreach (var raw in body.Split('\n')) {
      var line = raw.Trim(); if (LoreStop.IsMatch(line)) break;
      var h = Regex.Match(line, @"^={3,}\s*(.*?)\s*={3,}$"); if (h.Success) { part = Inline(h.Groups[1].Value); continue; }
      if (line.Length < 60 || "=*#|:;{!".IndexOf(line[0]) >= 0) continue;
      foreach (var s in Sentences(line)) {
        var text = Inline(s); var y = Regex.Match(text, @"\b([\d,]+)\s*(BBY|ABY)"); int n; if (y.Success && int.TryParse(y.Groups[1].Value.Replace(",", ""), out n)) year = y.Groups[2].Value == "BBY" ? -n : n;
        foreach (Match l in Regex.Matches(s, @"\[\[([^\]|#]+)")) {
          Page b = Pick(battles, l.Groups[1].Value.Trim(), c); if (b == null) continue; var at = Links(F(b, "place")).Select(p => Pick(worlds, p, c)).FirstOrDefault(p => p != null); if (at == null) continue;
          var by = Years(F(b, "date")); if (by != null && by[0] == by[1]) year = by[0]; stops.Add(new Stop { Place = at.Title, Text = text, Part = part, Year = year, Battle = b.Title });
        }
        foreach (Match w in any.Matches(text)) { // "to X" and "for X" need a verb of travel; "on X" does not
          var how = w.Groups["how"].Value; if ((how == "to" || how == "for" || how == "in" || how == "near" || how.StartsWith("toward")) && !going.IsMatch(text)) continue;
          stops.Add(new Stop { Place = names[w.Groups["w"].Value], Text = text, Part = part, Year = year });
        }
      }
    }
    var kept = new List<Stop>(); foreach (var s in stops) { var last = kept.LastOrDefault(); if (last != null && last.Place == s.Place) { if (last.Battle == null) last.Battle = s.Battle; continue; } kept.Add(s); }
    return kept;
  }

  public static void RunPeople(string raw, string outFile) {
    var js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 200 }; var o = Console.Out;
    Func<string, Dictionary<string, Page>> index = kind => { var d = new Dictionary<string, Page>(); foreach (var l in LoadLore(raw, kind)) { var k = l.P.C + Base(l.P.Title); if (!d.ContainsKey(k)) d[k] = l.P; } return d; };
    var worlds = index("CelestialBody"); var battles = index("Battle");
    var keys = new[] { "homeworld", "birth", "death", "species", "gender", "pronouns", "height", "mass", "hair", "eyes", "skin", "cyber", "affiliation", "masters", "apprentices", "class", "manufacturer" };
    var texts = new Dictionary<string, Dictionary<string, object>>();
    foreach (var file in Directory.GetFiles(raw, "People.*.json")) foreach (var e in (Dictionary<string, object>)js.DeserializeObject(File.ReadAllText(file))) { var d = (Dictionary<string, object>)e.Value; if (d.ContainsKey("text") && !((string)d["text"]).StartsWith("#")) texts[e.Key] = d; }
    var made = new List<KeyValuePair<double, object>>(); var boxes = new Dictionary<string, int>(); var fields = new Dictionary<string, int>(); int stops = 0, dated = 0, without = 0;
    System.Threading.Tasks.Parallel.ForEach(texts, e => {
      var text = NoRefs((string)e.Value["text"]); var c = Continuity(e.Key, text); if (c == 'N') return;
      var box = Regex.Match(text, @"\{\{([^{}|\n]+?)\s*\n\s*\|\s*(?:type|image|name|hideb|option\w*)\s*="); int end = 0; var p = new Page { Title = e.Key, C = c, F = box.Success ? Infobox(text, box.Groups[1].Value, out end) : new Dictionary<string, string>() };
      p.Name = p.F.ContainsKey("name") ? List(p.F["name"]).Split(';')[0].Trim() : ""; if (p.Name == "" || p.Name.Length > 60) p.Name = Short(e.Key);
      var body = text.Substring(end); var j = Journey(body, c, worlds, battles); var show = j.Take(90).ToList();
      double v = Math.Round(20 + Math.Min(60, text.Length / 5000.0), 1);
      var item = new { t = e.Key, n = p.Name, c = c.ToString(), v = v, img = e.Value.ContainsKey("img") ? e.Value["img"] : null, f = Fields(p, keys), d = Paragraphs(Regex.Split(body, @"^==", RegexOptions.Multiline)[0], 1800), more = j.Count - show.Count,
        j = show.Select(s => new object[] { s.Place, s.Year, s.Text.Length > 230 ? s.Text.Substring(0, s.Text.LastIndexOf(' ', 230)) + "…" : s.Text, s.Part, s.Battle }).ToArray() };
      lock (made) { made.Add(new KeyValuePair<double, object>(v, item)); stops += show.Count; dated += show.Count(s => s.Year != null); if (j.Count == 0) without++; var b = box.Success ? box.Groups[1].Value : "none"; boxes[b] = (boxes.ContainsKey(b) ? boxes[b] : 0) + 1; foreach (var k in p.F.Keys) if (!keys.Contains(k)) fields[k] = (fields.ContainsKey(k) ? fields[k] : 0) + 1; }
    });
    File.WriteAllText(outFile, "window.PEOPLE=" + Json(js, made.OrderByDescending(z => z.Key).Select(z => z.Value).ToArray()) + ";", new UTF8Encoding(false));
    o.WriteLine("characters {0}, stops {1} ({2} dated), without a journey {3}, {4:F1} MB", made.Count, stops, dated, without, new FileInfo(outFile).Length / 1048576.0);
    o.WriteLine("infoboxes: {0}", string.Join(", ", boxes.OrderByDescending(z => z.Value).Take(12).Select(z => z.Key + " " + z.Value).ToArray())); o.WriteLine("unused fields: {0}", string.Join(", ", fields.OrderByDescending(z => z.Value).Take(16).Select(z => z.Key + " " + z.Value).ToArray()));
  }
}
