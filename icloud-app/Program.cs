using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ICloudNotesApp
{
    static class Program
    {
        [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int pid);

        [STAThread]
        static void Main(string[] args)
        {
            // one window per app: opening it again jumps to the one that's already open
            using var mutex = new Mutex(true, Web.MutexName, out bool first);
            using var show = new EventWaitHandle(false, EventResetMode.AutoReset, Web.MutexName + ".show");
            if (!first) { if (Array.IndexOf(args, "--hidden") < 0) { AllowSetForegroundWindow(-1); show.Set(); } return; }
            Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false); Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
            var form = new NotesForm(null, null);
            if (Array.IndexOf(args, "--hidden") >= 0) form.StartHidden();
            ThreadPool.RegisterWaitForSingleObject(show, (_, _) => { if (form.IsHandleCreated) form.BeginInvoke(new Action(form.Reveal)); }, null, -1, false);
            Application.Run(form);
        }
    }

    record WinState(int X, int Y, int W, int H, bool Max);

    class NotesForm : Form
    {
        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int attr, ref int val, int size);

        static readonly string WinFile = Path.Combine(Web.Data, Web.Cal ? "calwindow.json" : "window.json");
        readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill };
        readonly bool isMain;
        readonly CoreWebView2NewWindowRequestedEventArgs? request;
        readonly CoreWebView2Deferral? deferral;
        bool saved;

        public NotesForm(CoreWebView2NewWindowRequestedEventArgs? req, CoreWebView2Deferral? def)
        {
            isMain = req == null;
            request = req;
            deferral = def;
            Text = Web.AppName;
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            var bg = Color.FromArgb(30, 30, 30);
            BackColor = bg;
            web.DefaultBackgroundColor = bg;
            Size = isMain ? new Size(1280, 860) : new Size(520, 680);
            StartPosition = FormStartPosition.CenterScreen;
            if (isMain) LoadWindow();
            Controls.Add(web);
            Load += async (_, _) => await Init();
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            int dark = 1;
            DwmSetWindowAttribute(Handle, 20, ref dark, sizeof(int)); // dark title bar
        }

        FormWindowState back = FormWindowState.Normal;
        public void StartHidden() { back = WindowState; WindowState = FormWindowState.Minimized; Shown += (_, _) => Hide(); }
        public void Reveal() { Show(); if (WindowState == FormWindowState.Minimized) WindowState = back; Activate(); }

        async Task Init()
        {
            var env = await Web.Env();
            await web.EnsureCoreWebView2Async(env);
            var core = web.CoreWebView2;
            Web.Setup(core);
            core.NewWindowRequested += (_, e) =>
            {
                var blank = string.IsNullOrEmpty(e.Uri) || e.Uri.StartsWith("about:");
                // links to other sites open in Zen
                if (!blank && !Web.IsApple(e.Uri)) { e.Handled = true; Web.OpenOutside(e.Uri); return; }
                // Apple links that would open a new tab open right here; only sized pop-ups get their own window
                if (!blank && !e.WindowFeatures.HasSize && !e.WindowFeatures.HasPosition) { e.Handled = true; core.Navigate(e.Uri); return; }
                var d = e.GetDeferral();
                new NotesForm(e, d).Show();
            };
            core.DocumentTitleChanged += (_, _) => Text = string.IsNullOrWhiteSpace(core.DocumentTitle) ? Web.AppName : core.DocumentTitle;
            core.WindowCloseRequested += (_, _) => Close();
            if (isMain)
            {
                // notes and calendar share one web engine and one sign-in; whichever runs alone keeps it
                core.NavigationCompleted += async (_, _) => await Web.SaveCookies(core);
                if (Web.Owner) await Web.RestoreCookies(core); else Web.Log(Web.AppName + " start: joined the running notes sign-in");
                core.Navigate(Web.Home);
                // sign-ins inside a page don't count as page loads, so also save every 15s
                var timer = new System.Windows.Forms.Timer { Interval = 15000 };
                timer.Tick += async (_, _) => await Web.SaveCookies(core);
                timer.Start();
                // keep Apple's session alive: every 5 min, and right after the pc wakes
                var ping = new System.Windows.Forms.Timer { Interval = 20000 };
                ping.Tick += async (_, _) => { ping.Interval = 300000; await Web.Ping(core); };
                ping.Start();
                Microsoft.Win32.SystemEvents.PowerModeChanged += (_, e) =>
                {
                    if (e.Mode == Microsoft.Win32.PowerModes.Suspend) Web.Log("pc sleeping");
                    if (e.Mode == Microsoft.Win32.PowerModes.Resume) BeginInvoke(new Action(async () => { Web.Log("pc woke"); await Web.Ping(core); }));
                };
            }
            else if (request != null)
            {
                request.NewWindow = core;
                deferral?.Complete();
            }
        }

        protected override async void OnFormClosing(FormClosingEventArgs e)
        {
            if (isMain && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; if (WindowState != FormWindowState.Minimized) back = WindowState; SaveWindow(); Hide(); if (web.CoreWebView2 != null) await Web.SaveCookies(web.CoreWebView2); return; }
            if (isMain && e.CloseReason == CloseReason.WindowsShutDown) { Web.Log("windows shutting down"); SaveWindow(); base.OnFormClosing(e); return; }
            if (isMain && !saved && web.CoreWebView2 != null)
            {
                e.Cancel = true;
                saved = true;
                SaveWindow();
                await Web.SaveCookies(web.CoreWebView2);
                Close();
                return;
            }
            base.OnFormClosing(e);
        }

        void LoadWindow()
        {
            try
            {
                var s = JsonSerializer.Deserialize<WinState>(File.ReadAllText(WinFile));
                if (s == null) return;
                var r = new Rectangle(s.X, s.Y, s.W, s.H);
                foreach (var scr in Screen.AllScreens)
                {
                    if (!scr.WorkingArea.IntersectsWith(r)) continue;
                    StartPosition = FormStartPosition.Manual;
                    Bounds = r;
                    if (s.Max) WindowState = FormWindowState.Maximized;
                    return;
                }
            }
            catch { }
        }

        void SaveWindow()
        {
            try
            {
                var r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                Directory.CreateDirectory(Web.Data);
                File.WriteAllText(WinFile, JsonSerializer.Serialize(new WinState(r.X, r.Y, r.Width, r.Height, WindowState == FormWindowState.Maximized)));
            }
            catch { }
        }
    }
}
