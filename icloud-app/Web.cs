using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

namespace ICloudNotesApp
{
    // everything that talks to the web engine: keeping the sign-in, outside links
    public record CookieRec(string Name, string Value, string Domain, string Path, string? Expires, bool HttpOnly, bool Secure, int SameSite);

    public static class Web
    {
        // the same code builds two apps: iCloudNotes.exe and iCloudCalendar.exe
        public static readonly bool Cal = string.Equals(System.Reflection.Assembly.GetEntryAssembly()?.GetName().Name, "iCloudCalendar", StringComparison.OrdinalIgnoreCase);
        public static readonly string AppName = Cal ? "iCloud Calendar" : "iCloud Notes";
        public static readonly string Home = Cal ? "https://www.icloud.com/calendar" : "https://www.icloud.com/notes";
        const string NotesMutex = "ahough.icloudnotes.app";
        public static readonly string MutexName = Cal ? "ahough.icloudcal.app" : NotesMutex;
        // both apps share this folder and its WebView2 profile, so they share one live sign-in
        public static readonly string Data = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "iCloudNotesApp");
        static readonly string CookieFile = System.IO.Path.Combine(Data, "cookies.json");
        static Task<CoreWebView2Environment>? env;

        // notes keeps the sign-in whenever it runs; calendar only when notes isn't running
        public static bool Owner
        {
            get
            {
                if (!Cal) return true;
                try { using var m = Mutex.OpenExisting(NotesMutex); return false; } catch { return true; }
            }
        }

        public static Task<CoreWebView2Environment> Env()
        {
            Directory.CreateDirectory(Data);
            return env ??= CoreWebView2Environment.CreateAsync(null, System.IO.Path.Combine(Data, "WebView"));
        }

        static readonly string[] AppleHosts = { "icloud.com", "apple.com", "icloud-content.com", "cdn-apple.com", "apple-cloudkit.com", "mzstatic.com" };
        public static bool IsApple(string url)
        {
            if (!Uri.TryCreate(url, UriKind.Absolute, out var u)) return true;
            if (u.Scheme != "https" && u.Scheme != "http") return true;
            var h = u.Host.ToLowerInvariant();
            return AppleHosts.Any(a => h == a || h.EndsWith("." + a));
        }

        public static async Task Ping(CoreWebView2 core)
        {
            if (!Owner) return;
            try { await core.ExecuteScriptAsync("fetch('https://setup.icloud.com/setup/ws/1/validate',{method:'POST',credentials:'include',body:'null'})"); } catch { }
        }

        // save every cookie, including the session ones that normally die on quit
        static bool saving;
        static string? lastSaved;
        public static async Task SaveCookies(CoreWebView2 core)
        {
            if (saving || !Owner) return;
            saving = true;
            try
            {
                var list = await core.CookieManager.GetCookiesAsync("");
                var recs = list.Select(c => new CookieRec(c.Name, c.Value, c.Domain, c.Path,
                    c.IsSession ? null : c.Expires.ToUniversalTime().ToString("o", CultureInfo.InvariantCulture),
                    c.IsHttpOnly, c.IsSecure, (int)c.SameSite)).ToList();
                var json = JsonSerializer.Serialize(recs);
                if (json == lastSaved) return;
                var tmp = CookieFile + (Cal ? ".c.tmp" : ".n.tmp");
                File.WriteAllText(tmp, json);
                File.Move(tmp, CookieFile, true);
                lastSaved = json;
            }
            catch { }
            finally { saving = false; }
        }

        // put the session cookies back (lasting ones are kept by WebView2 itself)
        public static async Task RestoreCookies(CoreWebView2 core)
        {
            try
            {
                if (!File.Exists(CookieFile)) return;
                var recs = JsonSerializer.Deserialize<List<CookieRec>>(File.ReadAllText(CookieFile)) ?? new List<CookieRec>();
                var cm = core.CookieManager;
                foreach (var r in recs)
                {
                    if (r.Expires != null) continue;
                    try
                    {
                        var c = cm.CreateCookie(r.Name, r.Value, r.Domain, r.Path);
                        c.IsHttpOnly = r.HttpOnly;
                        c.IsSecure = r.Secure;
                        c.SameSite = (CoreWebView2CookieSameSiteKind)r.SameSite;
                        cm.AddOrUpdateCookie(c);
                    }
                    catch (Exception ex) { Log("restore failed " + r.Name + ": " + ex.Message); }
                }
                var now = await cm.GetCookiesAsync(Home);
                Log(AppName + " start: " + recs.Count + " saved, " + now.Count + " loaded, last save " + File.GetLastWriteTime(CookieFile).ToString("s"));
            }
            catch { }
        }

        // open Zen directly, so Windows never asks "pick an app"
        static string? ZenPath()
        {
            try
            {
                foreach (var root in new[] { Microsoft.Win32.Registry.CurrentUser, Microsoft.Win32.Registry.LocalMachine })
                {
                    using var k = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\zen.exe");
                    if (k?.GetValue("") is string p && File.Exists(p)) return p;
                }
            }
            catch { }
            foreach (var p in new[] {
                System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Zen Browser", "zen.exe"),
                System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Zen Browser", "zen.exe"),
                System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Zen Browser", "zen.exe") })
                if (File.Exists(p)) return p;
            return null;
        }

        public static bool OpenOutside(string url)
        {
            try
            {
                if (!Uri.TryCreate(url, UriKind.Absolute, out var u) || (u.Scheme != "https" && u.Scheme != "http")) return false;
                var zen = ZenPath();
                if (zen != null) System.Diagnostics.Process.Start(zen, "\"" + u.AbsoluteUri + "\"");
                else System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true });
                return true;
            }
            catch { return false; }
        }

        public static void Log(string s) { try { File.AppendAllText(System.IO.Path.Combine(Data, "login.log"), DateTime.Now.ToString("s") + " " + s + Environment.NewLine); } catch { } }

        public static void Setup(CoreWebView2 core)
        {
            core.Settings.IsStatusBarEnabled = false;
            core.WebResourceResponseReceived += (_, e) => { var u = e.Request.Uri; if (u.Contains("/validate") || u.Contains("/accountLogin")) Log((Cal ? "[cal] " : "") + new Uri(u).AbsolutePath + " " + e.Response.StatusCode); };
            try { core.Profile.PreferredColorScheme = CoreWebView2PreferredColorScheme.Dark; } catch { }
            // a link to another site clicked inside a note or event: open it in Zen, stay put
            core.NavigationStarting += (_, e) =>
            {
                if (!e.IsUserInitiated || IsApple(e.Uri)) return;
                e.Cancel = true;
                OpenOutside(e.Uri);
            };
            core.ContextMenuRequested += (_, e) =>
            {
                try
                {
                    var t = e.ContextMenuTarget;
                    if (!t.HasLinkUri) return;
                    var linkUrl = t.LinkUri;
                    var item = core.Environment.CreateContextMenuItem("Open link in Zen", null, CoreWebView2ContextMenuItemKind.Command);
                    item.CustomItemSelected += (_, _) => OpenOutside(linkUrl);
                    e.MenuItems.Insert(0, item);
                }
                catch { }
            };
        }
    }
}
