# Downloads Wookieepedia articles (CC BY-SA) by infobox template into data\raw.
# Batches already on disk are skipped, so an interrupted run can simply be restarted.
# Requests go one at a time with a pause: the wiki blocks faster clients (HTTP 429).
# Use -Refresh to download everything again.
param([switch]$Refresh, [int]$DelayMs = 1500)
$ErrorActionPreference = 'Stop'
$raw = Join-Path (Split-Path $PSScriptRoot) 'data\raw'
New-Item -ItemType Directory -Force $raw | Out-Null

Add-Type -ReferencedAssemblies System.Net.Http, System.Web.Extensions, System.Core, System -TypeDefinition @'
using System; using System.Collections; using System.Collections.Generic; using System.IO; using System.Linq;
using System.Net; using System.Net.Http; using System.Text; using System.Threading; using System.Threading.Tasks;
using System.Web.Script.Serialization;
public class RateLimited : Exception { public RateLimited(string m) : base(m) { } }
public static class WikiFetch {
  static int DelayMs;
  const string Api = "https://starwars.fandom.com/api.php";
  const int KeepChars = 24000; // infobox and lead section
  static HttpClient http;
  public static int Done, Total; public static List<string> Errors = new List<string>();
  static JavaScriptSerializer Js() { return new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 200 }; }
  static Dictionary<string, object> Call(Dictionary<string, string> q) {
    for (int attempt = 0; ; attempt++) {
      try {
        // Built by hand: FormUrlEncodedContent rejects long title lists.
        var body = string.Join("&", q.Select(k => Uri.EscapeDataString(k.Key) + "=" + Uri.EscapeDataString(k.Value)).ToArray());
        Thread.Sleep(DelayMs);
        var res = http.PostAsync(Api, new StringContent(body, Encoding.UTF8, "application/x-www-form-urlencoded")).Result;
        if ((int)res.StatusCode == 429) {
          var ra = res.Headers.RetryAfter; var wait = ra != null && ra.Delta.HasValue ? ra.Delta.Value : TimeSpan.FromMinutes(60);
          throw new RateLimited("The wiki asked us to wait. Run again after " + DateTime.Now.Add(wait).ToString("HH:mm"));
        }
        res.EnsureSuccessStatusCode();
        var d = (Dictionary<string, object>)Js().DeserializeObject(res.Content.ReadAsStringAsync().Result);
        if (d.ContainsKey("error")) throw new Exception(Js().Serialize(d["error"]));
        return d;
      } catch (RateLimited) { throw; }
      catch (Exception) { if (attempt >= 4) throw; Thread.Sleep(2000 * (attempt + 1)); }
    }
  }
  // Continuation values must be added to the original query each time; keeping old ones loops forever.
  static Dictionary<string, string> Next(Dictionary<string, string> original, Dictionary<string, object> d) {
    var q = new Dictionary<string, string>(original);
    foreach (var k in (Dictionary<string, object>)d["continue"]) q[k.Key] = Convert.ToString(k.Value);
    return q;
  }
  static List<string> Titles(string template) {
    var list = new List<string>();
    var q = new Dictionary<string, string> { {"format","json"},{"action","query"},{"list","embeddedin"},{"einamespace","0"},{"eilimit","500"},{"eititle","Template:" + template} }; var original = q;
    while (true) {
      var d = Call(q);
      foreach (Dictionary<string, object> e in (IEnumerable)((Dictionary<string, object>)d["query"])["embeddedin"]) list.Add((string)e["title"]);
      if (!d.ContainsKey("continue")) return list;
      q = Next(original, d);
    }
  }
  static void Batch(List<string> titles, string file) {
    bool people = Path.GetFileName(file).StartsWith("People."), named = people || Path.GetFileName(file).StartsWith("Places."); // these go by title; people get whole articles
    var pages = new Dictionary<string, Dictionary<string, string>>();
    var q = new Dictionary<string, string> { {"format","json"},{"action","query"},{"prop","revisions|pageimages"},{"rvprop","content"},{"rvslots","main"},{"piprop","thumbnail"},{"pithumbsize","480"},{"pilimit","50"},{"titles",string.Join("|", titles.ToArray())} }; if (named) q["redirects"] = "1"; var original = q;
    while (true) {
      var d = Call(q); object moved;
      if (((Dictionary<string, object>)d["query"]).TryGetValue("redirects", out moved)) foreach (Dictionary<string, object> m in (IEnumerable)moved) pages[(string)m["from"]] = new Dictionary<string, string> { { "to", (string)m["to"] } };
      foreach (Dictionary<string, object> p in ((Dictionary<string, object>)((Dictionary<string, object>)d["query"])["pages"]).Values) {
        var t = (string)p["title"]; Dictionary<string, string> o;
        if (!pages.TryGetValue(t, out o)) pages[t] = o = new Dictionary<string, string>();
        if (p.ContainsKey("thumbnail")) o["img"] = (string)((Dictionary<string, object>)p["thumbnail"])["source"];
        if (p.ContainsKey("revisions") && ((object[])p["revisions"]).Length > 0) { // empty when a long article follows in the next part
          var rev = (Dictionary<string, object>)((object[])p["revisions"])[0];
          var s = (string)((Dictionary<string, object>)((Dictionary<string, object>)rev["slots"])["main"])["*"];
          o["text"] = s.Length > KeepChars && !people ? s.Substring(0, KeepChars) : s;
        }
      }
      if (!d.ContainsKey("continue")) break;
      q = Next(original, d);
    }
    int missing = titles.Count(t => !pages.ContainsKey(t) || !pages[t].ContainsKey("text"));
    if (missing > 0 && !named) lock (Errors) Errors.Add(Path.GetFileName(file) + ": " + missing + " pages without text");
    File.WriteAllText(file + ".tmp", Js().Serialize(pages), new UTF8Encoding(false));
    File.Move(file + ".tmp", file);
  }
  // Landmarks and cities: every article linked from those fields of the planet pages.
  public static int Places(string dir) {
    var set = new SortedSet<string>(StringComparer.Ordinal); var bodies = new HashSet<string>();
    foreach (var f in Directory.GetFiles(dir, "CelestialBody.*.json")) foreach (var e in (Dictionary<string, object>)Js().DeserializeObject(File.ReadAllText(f))) {
      bodies.Add(e.Key); var o = (Dictionary<string, object>)e.Value; if (!o.ContainsKey("text")) continue;
      var t = System.Text.RegularExpressions.Regex.Replace((string)o["text"], @"<ref[^>]*/>|<ref[^>]*>.*?</ref>", "", System.Text.RegularExpressions.RegexOptions.Singleline);
      foreach (System.Text.RegularExpressions.Match m in System.Text.RegularExpressions.Regex.Matches(t, @"^\|\s*(?:interest|cities)\s*=(.*?)(?=^\||^\}\})", System.Text.RegularExpressions.RegexOptions.Multiline | System.Text.RegularExpressions.RegexOptions.Singleline))
        foreach (System.Text.RegularExpressions.Match l in System.Text.RegularExpressions.Regex.Matches(m.Groups[1].Value, @"\[\[([^\]|#]+)")) { var n = l.Groups[1].Value.Trim().Replace('_', ' '); if (n.Length > 1 && !n.Contains(":") && !System.Text.RegularExpressions.Regex.IsMatch(n, @"^[\d,]+ (BBY|ABY)")) set.Add(char.ToUpperInvariant(n[0]) + n.Substring(1)); }
    }
    set.ExceptWith(bodies); var list = string.Join("\n", set.ToArray()); var file = Path.Combine(dir, "Places.titles.txt");
    if (!File.Exists(file) || File.ReadAllText(file) != list) { foreach (var f in Directory.GetFiles(dir, "Places.*.json")) File.Delete(f); File.WriteAllText(file, list, new UTF8Encoding(false)); }
    return set.Count;
  }
  public static void Run(string dir, string[] templates, int delayMs, bool refresh) {
    DelayMs = delayMs;
    ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12; ServicePointManager.DefaultConnectionLimit = 1;
    http = new HttpClient(new HttpClientHandler { AutomaticDecompression = DecompressionMethods.GZip }) { Timeout = TimeSpan.FromSeconds(90) };
    http.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", "personal-hobby-map/0.1");
    var jobs = new List<KeyValuePair<string, List<string>>>();
    foreach (var t in templates) {
      var listFile = Path.Combine(dir, t + ".titles.txt");
      if ((refresh || !File.Exists(listFile)) && t != "People" && t != "Places") {
        foreach (var f in Directory.GetFiles(dir, t + ".*.json")) File.Delete(f);
        File.WriteAllLines(listFile, Titles(t).ToArray());
      }
      var all = File.ReadAllLines(listFile);
      for (int i = 0; i < all.Length; i += 50) {
        var file = Path.Combine(dir, string.Format("{0}.{1:D4}.json", t, i / 50));
        if (!File.Exists(file)) jobs.Add(new KeyValuePair<string, List<string>>(file, all.Skip(i).Take(50).ToList()));
      }
    }
    Total = jobs.Count;
    foreach (var j in jobs) {
      try { Batch(j.Value, j.Key); Interlocked.Increment(ref Done); }
      catch (RateLimited e) { Errors.Add(e.Message); break; }
      catch (Exception e) { Errors.Add(Path.GetFileName(j.Key) + ": " + e.GetBaseException().Message); }
    }
  }
}
'@
# Characters: every name in people.txt, as canon and as Legends. A changed list is downloaded again.
$people = @(Get-Content (Join-Path $PSScriptRoot 'people.txt') -Encoding UTF8 | Where-Object { $_ } | ForEach-Object { $_; "$_/Legends" })
$listFile = Join-Path $raw 'People.titles.txt'; $now = $people -join "`n"
$old = if (Test-Path $listFile) { ([IO.File]::ReadAllText($listFile)).Trim() } else { '' }
if ($Refresh -or $old -ne $now) { Remove-Item (Join-Path $raw 'People.*.json') -ErrorAction Ignore; [IO.File]::WriteAllText($listFile, $now, (New-Object Text.UTF8Encoding($false))) }
$sw = [Diagnostics.Stopwatch]::StartNew()
[WikiFetch]::Run($raw, @('CelestialBody','System','Sector','TradeRoute','Battle','Region','War','Campaign','Species','People'), $DelayMs, [bool]$Refresh)
if (-not [WikiFetch]::Errors.Count) { "Landmarks: $([WikiFetch]::Places($raw))"; $first = [WikiFetch]::Done; [WikiFetch]::Done = 0; [WikiFetch]::Run($raw, @('Places'), $DelayMs, $false); "Before landmarks: $first batches" }
"Downloaded $([WikiFetch]::Done) of $([WikiFetch]::Total) batches in $([int]$sw.Elapsed.TotalSeconds)s"
if ([WikiFetch]::Errors.Count) { "Problems:"; [WikiFetch]::Errors; "Run the script again to retry failed batches."; exit 1 }
