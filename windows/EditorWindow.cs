using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed partial class EditorWindow : Form
{
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hwnd, uint msg, IntPtr wparam, IntPtr lparam);

    const int Grip = 5;
    readonly WebView2 view = new WebView2();
    readonly Uri page = new Uri(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "BitCap.html"));
    readonly string testOutput;
    bool canClose;
    bool checkingClose;
    bool fullScreen;
    Rectangle restoreBounds;
    FormWindowState restoreState;

    [STAThread]
    static void Main(string[] args)
    {
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        var smoke = args.Length == 2 && args[0] == "--test" ? args[1] : null;
        SetupLog(smoke);
        Application.Run(new EditorWindow(smoke));
    }

    EditorWindow(string smoke)
    {
        testOutput = smoke;
        Text = "BitCap";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.None;
        BackColor = Color.FromArgb(18, 16, 25);
        MinimumSize = new Size(800, 550);
        Size = new Size(1270, 750);
        Padding = new Padding(Grip);
        MaximizedBounds = Screen.PrimaryScreen.WorkingArea;
        if (smoke == null) WindowState = FormWindowState.Maximized;
        else ClientSize = new Size(1682, 951);
        view.Dock = DockStyle.Fill;
        view.DefaultBackgroundColor = BackColor;
        Controls.Add(view);
        Shown += async (sender, e) => await StartAsync();
        Resize += (sender, e) => Padding = new Padding(fullScreen || WindowState != FormWindowState.Normal ? 0 : Grip);
        FormClosing += CheckEdits;
    }

    async Task StartAsync()
    {
        try
        {
            string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BitCap", "WebView");
            var env = await CoreWebView2Environment.CreateAsync(null, profile);
            await view.EnsureCoreWebView2Async(env);
            var core = view.CoreWebView2;
            FormClosed += (sender2,args2) => CancelSpeech();
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.NavigationStarting += (s, e) => e.Cancel = !page.Equals(new Uri(e.Uri));
            core.NewWindowRequested += (s, e) => e.Handled = true;
            core.WebMessageReceived += (s, e) => {
                if (!page.Equals(new Uri(e.Source))) return;
                string request = e.TryGetWebMessageAsString();
                if(request.StartsWith("burn|")){Burn(request.Substring(5),e);return;}
                if(request=="logs"){BeginInvoke(new Action(ShowReport));return;}
                if(System.Text.RegularExpressions.Regex.IsMatch(request,@"\A(UI|PROMISE|MEDIA|IMPORT|EDIT|RESULT|BRIDGE|PLAY|WAVE)(:[0-9]{1,7})?\z")){Record(request);return;}
                if(request.StartsWith("speech|")) { Speech(request, e); return; }
                BeginInvoke(new Action(() => HandleRequest(request)));
            };
            core.ContainsFullScreenElementChanged += (s, e) => SetFullScreen(core.ContainsFullScreenElement);
            core.NavigationCompleted += async (s, e) => {
                if (testOutput != null) await TestAsync();
            };
            core.ProcessFailed += (s,e)=>Record("WEBVIEW "+e.ProcessFailedKind);
            await core.AddScriptToExecuteOnDocumentCreatedAsync("addEventListener('error',e=>chrome.webview.postMessage('UI:'+(e.lineno||0)));addEventListener('unhandledrejection',()=>chrome.webview.postMessage('PROMISE'))");
            core.Navigate(page.AbsoluteUri);
        }
        catch (Exception ex)
        {
            Record("START",ex);
            if (testOutput != null) FinishTest(ex.ToString());
            else
            {
                MessageBox.Show("پنجرهٔ BitCap باز نشد. نسخهٔ مرورگر باز می‌شود.\n" + ex.Message, Text);
                System.Diagnostics.Process.Start(page.LocalPath);
                canClose = true;
                Close();
            }
        }
    }

    void HandleRequest(string request)
    {
        switch (request)
        {
            case "minimize": WindowState = FormWindowState.Minimized; break;
            case "maximize":
                MaximizedBounds = Screen.FromControl(this).WorkingArea;
                WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized;
                break;
            case "close": Close(); break;
            case "drag":
                if (WindowState == FormWindowState.Normal)
                {
                    ReleaseCapture();
                    SendMessage(Handle, 0x00A1, (IntPtr)2, IntPtr.Zero);
                }
                break;
            default: SaveDocument(request); break;
        }
    }

    public sealed class Document
    {
        public string name { get; set; }
        public string data { get; set; }
    }

    void SaveDocument(string request)
    {
        var result = "cancelled";
        string temp = null;
        try
        {
            var document = new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Deserialize<Document>(request);
            var ext = Path.GetExtension(document.name);
            if ((ext != ".bitcap" && ext != ".srt") || document.data == null)
                throw new InvalidDataException();
            using (var picker = new SaveFileDialog {
                FileName = Path.GetFileName(document.name), DefaultExt = ext.TrimStart('.'),
                Filter = "BitCap (*" + ext + ")|*" + ext, OverwritePrompt = true })
            {
                if (picker.ShowDialog(this) == DialogResult.OK)
                {
                    string path = picker.FileName;
                    temp = Path.Combine(Path.GetDirectoryName(path), Path.GetRandomFileName());
                    File.WriteAllText(temp, document.data, new UTF8Encoding(false));
                    if (File.Exists(path)) File.Replace(temp, path, null);
                    else File.Move(temp, path);
                    result = "saved";
                }
            }
        }
        catch (Exception ex) { Record("SAVE",ex); MessageBox.Show(this, "ذخیره انجام نشد.\n" + ex.Message, Text); }
        finally
        {
            if (temp != null && File.Exists(temp)) { try { File.Delete(temp); } catch (IOException) { } }
            view.CoreWebView2.PostWebMessageAsString(result);
        }
    }

    async void CheckEdits(object sender, FormClosingEventArgs e)
    {
        if(burning){e.Cancel=true;MessageBox.Show("ابتدا خروجی ویدئو را لغو کنید یا منتظر پایان آن بمانید.");return;}
        if (canClose || view.CoreWebView2 == null) return;
        e.Cancel = true;
        if (checkingClose) return;
        checkingClose = true;
        bool modified = true;
        try { modified = await view.ExecuteScriptAsync("window.hasUnsavedEdits?.()") == "true"; }
        catch (InvalidOperationException) { }
        checkingClose = false;
        if (modified && MessageBox.Show(this, "تغییرات ذخیره نشده‌اند. ادیتور بسته شود؟",
            Text, MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return;
        canClose = true;
        BeginInvoke(new Action(Close));
    }

    void SetFullScreen(bool enabled)
    {
        if (enabled == fullScreen) return;
        fullScreen = enabled;
        if (enabled)
        {
            var display = Screen.FromControl(this);
            restoreState = WindowState;
            restoreBounds = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            WindowState = FormWindowState.Normal;
            Bounds = display.Bounds;
        }
        else
        {
            Bounds = restoreBounds;
            WindowState = restoreState;
        }
    }

    protected override void WndProc(ref Message m)
    {
        base.WndProc(ref m);
        if (m.Msg != 0x0084 || fullScreen || WindowState != FormWindowState.Normal) return;
        Point p = PointToClient(Cursor.Position);
        bool left = p.X < Grip, right = p.X >= ClientSize.Width - Grip;
        if (p.Y < Grip) m.Result = (IntPtr)(left ? 13 : right ? 14 : 12);
        else if (p.Y >= ClientSize.Height - Grip) m.Result = (IntPtr)(left ? 16 : right ? 17 : 15);
        else if (left || right) m.Result = (IntPtr)(left ? 10 : 11);
    }
}
