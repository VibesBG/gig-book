// Gig Book Setup: a small per-user installer for Windows (no admin rights, no extra downloads).
// Gig Book is a web app, so "installing" means: an app window (Edge, or Chrome, in app mode) opened from
// a Start menu and a desktop icon, plus an entry in Settings > Apps so it can be removed like any program.
// The songs stay where they always are: in that browser's storage, and in the cloud when signed in.
//
//   GigBookSetup.exe                 the window with Install / Remove
//   GigBookSetup.exe /silent         install without the window
//   GigBookSetup.exe /uninstall      remove (Settings > Apps calls this)
//   GigBookSetup.exe /test:<folder>  everything goes into <folder> and a test registry key (for checking the setup)
//
// Built with the C# compiler that every Windows 10/11 already has (.NET Framework 4.8): see build.cmd.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Gig Book Setup")]
[assembly: AssemblyProduct("Gig Book")]
[assembly: AssemblyCompany("VibesBG")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

static class Setup
{
    const string Url = "https://vibesbg.github.io/gig-book/";
    const string AppName = "Gig Book";
    static string KeyName = "GigBook";
    static string Root, StartMenu, Desktop;
    static bool Bg = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "bg";
    static string T(string en, string bg) { return Bg ? bg : en; }

    static string InstallDir { get { return Path.Combine(Root, "Gig Book"); } }
    static string InstalledExe { get { return Path.Combine(InstallDir, "GigBookSetup.exe"); } }
    static string IconPath { get { return Path.Combine(InstallDir, "gigbook.ico"); } }
    static string StartLink { get { return Path.Combine(StartMenu, AppName + ".lnk"); } }
    static string DeskLink { get { return Path.Combine(Desktop, AppName + ".lnk"); } }
    static string UninstallKey { get { return @"Software\Microsoft\Windows\CurrentVersion\Uninstall\" + KeyName; } }

    [STAThread]
    static int Main(string[] args)
    {
        Root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs");
        StartMenu = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
        Desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        bool silent = false, uninstall = false;
        foreach (var a in args)
        {
            var x = a.ToLowerInvariant();
            if (x == "/silent" || x == "/s") silent = true;
            else if (x == "/uninstall" || x == "/u") uninstall = true;
            else if (x.StartsWith("/test:"))
            {
                var dir = a.Substring(6); Root = Path.Combine(dir, "Programs");
                StartMenu = Path.Combine(dir, "StartMenu"); Desktop = Path.Combine(dir, "Desktop");
                KeyName = "GigBook_SetupTest"; silent = true;
            }
        }
        try
        {
            if (uninstall) { Uninstall(); if (!silent) MessageBox.Show(T("Gig Book was removed. Your songs are still in your browser and in the cloud.", "Gig Book е премахнат. Песните ти остават в браузъра и в облака."), AppName); return 0; }
            if (silent) { Install(true); return 0; }
        }
        catch (Exception e)
        {
            if (!silent) MessageBox.Show(e.Message, AppName, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Console.Error.WriteLine(e.Message); return 1;
        }
        Application.EnableVisualStyles();
        Application.Run(new SetupForm());
        return 0;
    }

    // The browser that opens Gig Book as an app window: Edge (on every Windows 10/11), else Chrome
    static string Browser()
    {
        foreach (var exe in new[] { "msedge.exe", "chrome.exe" })
            foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
                using (var k = hive.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\App Paths\" + exe))
                {
                    var p = k == null ? null : k.GetValue("") as string;
                    if (!string.IsNullOrEmpty(p) && File.Exists(p.Trim('"'))) return p.Trim('"');
                }
        return null;
    }

    public static bool IsInstalled()
    {
        using (var k = Registry.CurrentUser.OpenSubKey(UninstallKey)) return k != null;
    }

    public static void Install(bool desktopIcon)
    {
        var browser = Browser();
        if (browser == null) throw new Exception(T("Gig Book needs Microsoft Edge or Google Chrome. Install one of them, then run this again.",
                                                   "Gig Book има нужда от Microsoft Edge или Google Chrome. Инсталирай единия и пусни това отново."));
        Directory.CreateDirectory(InstallDir);
        // the setup copies itself there, so Settings > Apps can remove Gig Book later
        var me = Assembly.GetExecutingAssembly().Location;
        if (!string.Equals(Path.GetFullPath(me), Path.GetFullPath(InstalledExe), StringComparison.OrdinalIgnoreCase))
            File.Copy(me, InstalledExe, true);
        using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("gigbook.ico"))
        using (var f = File.Create(IconPath)) s.CopyTo(f);

        var appArgs = "--app=" + Url;
        Directory.CreateDirectory(StartMenu);
        Shortcut(StartLink, browser, appArgs, IconPath);
        if (desktopIcon) { Directory.CreateDirectory(Desktop); Shortcut(DeskLink, browser, appArgs, IconPath); }
        else if (File.Exists(DeskLink)) File.Delete(DeskLink);

        using (var k = Registry.CurrentUser.CreateSubKey(UninstallKey))
        {
            k.SetValue("DisplayName", AppName);
            k.SetValue("DisplayIcon", IconPath);
            k.SetValue("DisplayVersion", "1.0");
            k.SetValue("Publisher", "VibesBG");
            k.SetValue("URLInfoAbout", Url + "welcome.html");
            k.SetValue("InstallLocation", InstallDir);
            k.SetValue("UninstallString", "\"" + InstalledExe + "\" /uninstall");
            k.SetValue("QuietUninstallString", "\"" + InstalledExe + "\" /uninstall /silent");
            k.SetValue("NoModify", 1, RegistryValueKind.DWord);
            k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            k.SetValue("EstimatedSize", 200, RegistryValueKind.DWord);
            k.SetValue("InstallDate", DateTime.Now.ToString("yyyyMMdd"));
        }
    }

    public static void Open()
    {
        var b = Browser();
        if (b != null) Process.Start(b, "--app=" + Url); else Process.Start(Url);
    }

    static void Uninstall()
    {
        foreach (var l in new[] { StartLink, DeskLink }) if (File.Exists(l)) File.Delete(l);
        Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false);
        if (!Directory.Exists(InstallDir)) return;
        var running = Assembly.GetExecutingAssembly().Location;
        if (running.StartsWith(InstallDir, StringComparison.OrdinalIgnoreCase))
        {
            // a program can't delete itself while it runs: a hidden cmd does it two seconds later
            Process.Start(new ProcessStartInfo("cmd.exe", "/c ping 127.0.0.1 -n 3 >nul & rmdir /s /q \"" + InstallDir + "\"")
            { CreateNoWindow = true, UseShellExecute = false, WindowStyle = ProcessWindowStyle.Hidden });
        }
        else Directory.Delete(InstallDir, true);
    }

    // A .lnk file through the shell's own COM object (no extra libraries)
    static void Shortcut(string path, string target, string args, string icon)
    {
        var shellType = Type.GetTypeFromProgID("WScript.Shell");
        var shell = Activator.CreateInstance(shellType);
        var lnk = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { path });
        var t = lnk.GetType();
        t.InvokeMember("TargetPath", BindingFlags.SetProperty, null, lnk, new object[] { target });
        t.InvokeMember("Arguments", BindingFlags.SetProperty, null, lnk, new object[] { args });
        t.InvokeMember("IconLocation", BindingFlags.SetProperty, null, lnk, new object[] { icon + ",0" });
        t.InvokeMember("Description", BindingFlags.SetProperty, null, lnk, new object[] { T("Your gigs, chords and lyrics", "Твоите участия, акорди и текстове") });
        t.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, lnk, new object[] { Path.GetDirectoryName(target) });
        t.InvokeMember("Save", BindingFlags.InvokeMethod, null, lnk, null);
    }

    class SetupForm : Form
    {
        static readonly Color Bg0 = Color.FromArgb(14, 16, 21), Panel = Color.FromArgb(24, 27, 34), Accent = Color.FromArgb(255, 183, 77), Ink = Color.FromArgb(236, 238, 242), Muted = Color.FromArgb(150, 156, 170);
        readonly Button go = new Button(), open = new Button(), remove = new Button();
        readonly CheckBox desk = new CheckBox();
        readonly Label msg = new Label();

        public SetupForm()
        {
            Text = T("Gig Book Setup", "Инсталиране на Gig Book");
            FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = false; MinimizeBox = false; StartPosition = FormStartPosition.CenterScreen;
            AutoScaleMode = AutoScaleMode.Dpi; AutoSize = true; AutoSizeMode = AutoSizeMode.GrowAndShrink;
            BackColor = Bg0; ForeColor = Ink; Font = new Font("Segoe UI", 10f);
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("gigbook.ico")) Icon = new Icon(s);

            // one column, every row as tall as it needs: nothing is cut, in any language or screen scale
            var col = new TableLayoutPanel { ColumnCount = 1, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Padding = new Padding(24, 22, 24, 22), Dock = DockStyle.Fill };
            var head = new FlowLayoutPanel { AutoSize = true, WrapContents = false, Margin = new Padding(0, 0, 0, 14) };
            var pic = new PictureBox { SizeMode = PictureBoxSizeMode.Zoom, Size = new Size(64, 64), Margin = new Padding(0, 0, 14, 0) };
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("logo.png")) pic.Image = new Bitmap(s);
            var names = new FlowLayoutPanel { AutoSize = true, FlowDirection = FlowDirection.TopDown, WrapContents = false, Margin = new Padding(0, 4, 0, 0) };
            names.Controls.Add(new Label { Text = AppName, Font = new Font("Segoe UI", 20f, FontStyle.Bold), ForeColor = Ink, AutoSize = true, UseCompatibleTextRendering = true, Margin = new Padding(0) });
            names.Controls.Add(new Label { Text = T("Your gigs, chords and lyrics, in their own window.", "Твоите участия, акорди и текстове, в свой прозорец."), ForeColor = Muted, AutoSize = true, Margin = new Padding(2, 0, 0, 0) });
            head.Controls.Add(pic); head.Controls.Add(names);
            var info = new Label
            {
                Text = T("Adds Gig Book to the Start menu. It opens in its own window and works without internet once it has opened online. Nothing else is installed, and no admin rights are needed.",
                         "Добавя Gig Book в менюто Старт. Отваря се в собствен прозорец и работи без интернет, след като веднъж се е отворил онлайн. Нищо друго не се инсталира и не трябват администраторски права."),
                AutoSize = true, MaximumSize = new Size(440, 0), Margin = new Padding(0, 0, 0, 12)
            };
            desk.Text = T("Also put an icon on the desktop", "Сложи икона и на работния плот"); desk.Checked = true; desk.AutoSize = true; desk.ForeColor = Ink; desk.Margin = new Padding(0, 0, 0, 8);
            msg.AutoSize = true; msg.MaximumSize = new Size(440, 0); msg.ForeColor = Accent; msg.Margin = new Padding(0, 0, 0, 12);
            var row = new FlowLayoutPanel { AutoSize = true, WrapContents = false, Margin = new Padding(0) };
            Style(go, T("Install", "Инсталирай"), true); Style(open, T("Open Gig Book", "Отвори Gig Book"), true); Style(remove, T("Remove", "Премахни"), false);
            open.Visible = false; remove.Visible = IsInstalled();
            if (IsInstalled()) { go.Text = T("Install again", "Инсталирай пак"); msg.Text = T("Gig Book is already installed.", "Gig Book вече е инсталиран."); }
            row.Controls.AddRange(new Control[] { go, open, remove });

            go.Click += (s, e) =>
            {
                try
                {
                    Install(desk.Checked);
                    msg.Text = T("Done. Gig Book is in the Start menu.", "Готово. Gig Book е в менюто Старт.");
                    go.Visible = false; open.Visible = true; remove.Visible = true; AcceptButton = open;
                }
                catch (Exception ex) { msg.Text = ex.Message; }
            };
            open.Click += (s, e) => { Open(); Close(); };
            remove.Click += (s, e) =>
            {
                try
                {
                    Uninstall();
                    msg.Text = T("Removed. Your songs are still in your browser and in the cloud.", "Премахнат. Песните ти остават в браузъра и в облака.");
                    remove.Visible = false; open.Visible = false; go.Visible = true; go.Text = T("Install", "Инсталирай"); AcceptButton = go;
                }
                catch (Exception ex) { msg.Text = ex.Message; }
            };
            col.Controls.AddRange(new Control[] { head, info, desk, msg, row });
            Controls.Add(col);
            AcceptButton = go;
        }

        static void Style(Button b, string text, bool primary)
        {
            b.Text = text; b.FlatStyle = FlatStyle.Flat; b.FlatAppearance.BorderSize = 0; b.Cursor = Cursors.Hand;
            b.BackColor = primary ? Accent : Panel; b.ForeColor = primary ? Color.FromArgb(20, 20, 20) : Ink;
            b.Font = new Font("Segoe UI", 10.5f, FontStyle.Bold);
            b.AutoSize = true; b.MinimumSize = new Size(130, 40); b.Padding = new Padding(10, 0, 10, 0); b.Margin = new Padding(0, 0, 10, 0);
        }
    }
}
