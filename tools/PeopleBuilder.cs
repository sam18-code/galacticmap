// Characters and their journeys for web\people.js. Compiled together with Builder.cs and LoreBuilder.cs.
public static partial class Builder {
  class Stop { public string Place, Text, Part, Battle; public int? Year; public int At; }
  const string Going = @"\b(arriv\w*|travel\w*|land(?:ed|ing)|journey\w*|return\w*|fle[wd]|flying|escap\w*|went|goes|sent|head(?:ed|ing)|reach\w*|visit\w*|exile\w*|crash\w*|came|brought|taken|took|moved|depart\w*|set course|jump\w*|dispatched|assigned|mission|relocat\w*|follow\w*|track\w*|transport\w*|settled|route)\b";
  static string[] Sentences(string s) { return Regex.Split(s, @"(?<=[a-z0-9\]\)""'][.!?][""']{0,3})\s+(?=[A-Z""'\[])"); }

  static List<Stop> Journey(Page who, string body, char c, Dictionary<string, Page> worlds, Dictionary<string, Page> battles) {
    var m = Regex.Match(body, @"^==\s*Biography\s*==\s*$(.*?)(?=^==[^=]|\z)", RegexOptions.Multiline | RegexOptions.Singleline); if (m.Success) body = m.Groups[1].Value;
    body = Regex.Replace(NoTemplates(body), @"\[\[(?:File|Image):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]", "");
    // The wiki links a world once per article, so later visits are found by name.
    var names = new Dictionary<string, string>();
    foreach (Match l in Regex.Matches(body, @"\[\[([^\]|#]+)(?:\|([^\]]*))?\]\]")) {
      Page w = Pick(worlds, l.Groups[1].Value.Trim(), c); if (w == null) continue; names[Short(w.Title)] = w.Title; var shown = l.Groups[2].Value.Trim(); if (shown.Length > 3 && char.IsUpper(shown[0]) && Short(w.Title).Contains(shown)) names[shown] = w.Title;
    }
    var stops = new List<Stop>(); if (names.Count == 0) return stops;
    var any = new Regex(@"\b(?<how>on|onto|to|at|over|above|for|in|near|reached|visited|orbiting|toward|towards)\s+(?:the\s+)?(?:[\w'’-]+\s+){0,3}?(?<w>" + string.Join("|", names.Keys.OrderByDescending(k => k.Length).Select(Regex.Escape).ToArray()) + @")(?![\w-]|['’]s\b| (?:system|sector|native))");
    string part = ""; var going = new Regex(Going); int at = 0; var seen = new List<KeyValuePair<int, int>>(); // sentence number and a year it mentions
    var birth = Years(F(who, "birth")); var death = Years(F(who, "death")); int from = birth == null ? int.MinValue : birth[0], until = death == null ? int.MaxValue : death[1] + 1;
    bool headed = Regex.Matches(body, @"^===[^=]", RegexOptions.Multiline).Count > 1; // then what comes before the first heading is only a summary
    var self = new Regex(@"\b(he|she|they|him|her|his|them|their" + string.Concat(Regex.Split(who.Name + " " + Short(who.Title), @"[\s""“”]+").Where(w => w.Length > 2 && w != "the" && w != "Darth").Distinct().Select(w => "|" + Regex.Escape(w)).ToArray()) + @")\b", RegexOptions.IgnoreCase);
    foreach (var raw in body.Split('\n')) {
      var line = raw.Trim(); if (LoreStop.IsMatch(line)) break;
      var h = Regex.Match(line, @"^={3,}\s*(.*?)\s*={3,}$"); if (h.Success) { part = Inline(h.Groups[1].Value); continue; }
      if (line.Length < 60 || "=*#|:;{!".IndexOf(line[0]) >= 0) continue;
      if (headed && part == "") continue;
      foreach (var s in Sentences(line)) { at++;
        var text = Inline(s); var y = Regex.Match(text, @"\b([\d,]+)\s*(BBY|ABY)"); int n; if (y.Success && int.TryParse(y.Groups[1].Value.Replace(",", ""), out n)) { if (y.Groups[2].Value == "BBY") n = -n; if (n >= from && n <= until) seen.Add(new KeyValuePair<int, int>(at, n)); }
        if (!self.IsMatch(text)) continue; // about someone else
        foreach (Match l in Regex.Matches(s, @"\[\[([^\]|#]+)")) {
          Page b = Pick(battles, l.Groups[1].Value.Trim(), c); if (b == null) continue; var where = Links(F(b, "place")).Select(p => Pick(worlds, p, c)).FirstOrDefault(p => p != null); if (where == null) continue;
          var by = Years(F(b, "date")); if (by != null && by[0] == by[1] && by[0] >= from && by[0] <= until) seen.Add(new KeyValuePair<int, int>(at, by[0])); stops.Add(new Stop { Place = where.Title, Text = text, Part = part, At = at, Battle = b.Title });
        }
        foreach (Match w in any.Matches(text)) { // "to X" and "for X" need a verb of travel; "on X" does not
          var how = w.Groups["how"].Value; if ((how == "to" || how == "for" || how == "in" || how == "near" || how.StartsWith("toward")) && !going.IsMatch(text)) continue;
          stops.Add(new Stop { Place = names[w.Groups["w"].Value], Text = text, Part = part, At = at });
        }
      }
    }
    // A biography runs forward in time, so keep the longest run of years that never goes back and drop asides and flashbacks.
    int m2 = seen.Count; var best = new int[m2]; var prev = new int[m2]; int last2 = -1; for (int i = 0; i < m2; i++) { best[i] = 1; prev[i] = -1; for (int k = 0; k < i; k++) if (seen[k].Value <= seen[i].Value && best[k] + 1 > best[i]) { best[i] = best[k] + 1; prev[i] = k; } if (last2 < 0 || best[i] >= best[last2]) last2 = i; }
    var years = new List<KeyValuePair<int, int>>(); for (int i = last2; i >= 0; i = prev[i]) years.Insert(0, seen[i]);
    foreach (var s in stops) foreach (var z in years) { if (z.Key > s.At) break; s.Year = z.Value; }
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
      var text = NoRefs((string)e.Value["text"]); var c = Continuity(e.Key, text); if (c == 'N' || text.Contains("{{TitleOrPosition")) return;
      var box = Regex.Match(text, @"\{\{([^{}|\n]+?)\s*\n\s*\|\s*(?:type|image|name|hideb|option\w*)\s*="); int end = 0; var p = new Page { Title = e.Key, C = c, F = box.Success ? Infobox(text, box.Groups[1].Value, out end) : new Dictionary<string, string>() };
      p.Name = p.F.ContainsKey("name") ? List(p.F["name"]).Split(';')[0].Trim() : ""; if (p.Name == "" || p.Name.Length > 60) p.Name = Short(e.Key);
      var body = text.Substring(end); var j = Journey(p, body, c, worlds, battles); var show = j.Take(250).ToList();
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
