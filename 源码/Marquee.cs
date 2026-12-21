// This process only collects one local mouse drag. It has no document or COM access.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

[assembly:System.Reflection.AssemblyTitle("全部框选 · 画布选框")]
[assembly:System.Reflection.AssemblyProduct("全部框选")]
[assembly:System.Reflection.AssemblyVersion("1.2.0.0")]

namespace FullMarquee {
    internal static class Canvas {
        private delegate bool Visit(IntPtr hwnd, IntPtr param);
        [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr root, Visit callback, IntPtr param);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
        [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr h);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder name, int count);
        [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out RECT box);
        [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref Point p);
        [DllImport("user32.dll")] internal static extern uint GetDpiForWindow(IntPtr h);
        [DllImport("user32.dll")] internal static extern bool SetForegroundWindow(IntPtr h);
        [DllImport("user32.dll")] internal static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr h, out int pid);
        [StructLayout(LayoutKind.Sequential)] struct RECT {public int x,y,w,h;}
        internal static Rectangle Box(IntPtr h) {
            RECT c; Point origin = Point.Empty;
            if (!IsWindowVisible(h) || !GetClientRect(h,out c) || !ClientToScreen(h,ref origin)) return Rectangle.Empty;
            return new Rectangle(origin.X,origin.Y,c.w,c.h);
        }
        static string ClassOf(IntPtr h) {
            var s=new StringBuilder(128); GetClassName(h,s,128); return s.ToString();
        }
        static bool IsDocumentChild(IntPtr h, IntPtr root) {
            for(int i=0;i<12 && h!=IntPtr.Zero && h!=root;i++) {
                if(ClassOf(h)=="OWL.Document") return true;
                h=GetParent(h);
            }
            return false;
        }
        internal static bool HostInFront() {
            int pid; GetWindowThreadProcessId(GetForegroundWindow(),out pid);
            try {
                using(var p=Process.GetProcessById(pid)) {
                    return p.ProcessName.Equals("Illustrator",StringComparison.OrdinalIgnoreCase)
                        || p.ProcessName.Equals("CEPHtmlEngine",StringComparison.OrdinalIgnoreCase);
                }
            } catch { return false; }
        }
        internal static IntPtr Find(int width,int height,out IntPtr main) {
            main=IntPtr.Zero;
            var matches=new List<IntPtr>();
            foreach(var p in Process.GetProcessesByName("Illustrator")) {
                using(p) {
                    IntPtr root=p.MainWindowHandle;
                    if(root==IntPtr.Zero || !IsWindowVisible(root) || IsIconic(root)) continue;
                    int old=matches.Count;
                    EnumChildWindows(root,delegate(IntPtr h,IntPtr ignored) {
                        Rectangle area=Box(h);
                        if(area.Width==width && area.Height==height &&
                            ClassOf(h)=="DroverLord - Window Class" && IsDocumentChild(h,root)) matches.Add(h);
                        return true;
                    },IntPtr.Zero);
                    if(matches.Count>old) main=root;
                }
            }
            return matches.Count==1 ? matches[0] : IntPtr.Zero;
        }
    }

    // A separate click-through window draws the high-contrast marquee and hint.
    internal sealed class Guide : Form {
        private readonly float scale;
        private readonly Font hintFont;
        private string hint;
        private Color edge;
        private int pad;
        internal Guide(float dpiScale) {
            scale=dpiScale;
            pad=Math.Max(2,(int)Math.Round(scale*2));
            hintFont=new Font("Microsoft YaHei UI",13f*scale,FontStyle.Regular,GraphicsUnit.Pixel);
            AutoScaleMode=AutoScaleMode.None;
            FormBorderStyle=FormBorderStyle.None; ShowInTaskbar=false; StartPosition=FormStartPosition.Manual;
            BackColor=TransparencyKey=Color.Magenta;
            DoubleBuffered=true; ResizeRedraw=true;
        }
        protected override bool ShowWithoutActivation {get{return true;}}
        protected override CreateParams CreateParams {
            get { var cp=base.CreateParams; cp.ExStyle |= 0x08000000|0x00080000|0x20|0x80; return cp; }
        }
        internal void Instructions(Rectangle area,bool repeat) {
            hint=(repeat ? "连续框选" : "全部框选")+"    拖动鼠标选取    ·    Esc 或右键退出";
            int width=Math.Min(area.Width-8,TextRenderer.MeasureText(hint,hintFont).Width+(int)(36*scale));
            Bounds=new Rectangle(area.X+(area.Width-width)/2,area.Y+(int)(14*scale),width,(int)(34*scale));
            Invalidate();
        }
        internal void Marquee(Point a,Point b,string mode) {
            hint=null;
            edge=mode=="add"?Color.FromArgb(34,218,153):mode=="remove"?Color.FromArgb(255,147,59):Color.FromArgb(26,166,255);
            Bounds=new Rectangle(Math.Min(a.X,b.X)-pad,Math.Min(a.Y,b.Y)-pad,Math.Abs(a.X-b.X)+2*pad+1,Math.Abs(a.Y-b.Y)+2*pad+1);
            Invalidate();
        }
        protected override void OnPaint(PaintEventArgs e) {
            var g=e.Graphics;
            if(hint!=null) {
                g.Clear(Color.FromArgb(31,36,43));
                using(var brush=new SolidBrush(Color.FromArgb(61,178,255))) g.FillRectangle(brush,0,0,Math.Max(3,3*scale),Height);
                TextRenderer.DrawText(g,hint,hintFont,ClientRectangle,Color.White,
                    TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|TextFormatFlags.EndEllipsis|TextFormatFlags.SingleLine);
                return;
            }
            var r=new Rectangle(pad,pad,Width-1-2*pad,Height-1-2*pad);
            if(r.Width<1 || r.Height<1) return;
            using(var halo=new Pen(Color.FromArgb(22,42,60),Math.Max(3f,scale*2.4f)))
            using(var ink=new Pen(edge,Math.Max(1f,scale*1.5f)))
            using(var dash=new Pen(Color.White,1)) {
                g.DrawRectangle(halo,r); g.DrawRectangle(ink,r);
                dash.DashStyle=DashStyle.Custom; dash.DashPattern=new float[]{3*scale,5*scale};
                g.DrawRectangle(dash,r);
            }
        }
        protected override void Dispose(bool disposing) { if(disposing) hintFont.Dispose(); base.Dispose(disposing); }
    }

    internal sealed class Tracker : Form {
        private readonly IntPtr canvas;
        private readonly Rectangle area;
        private readonly Guide guide;
        private readonly bool repeat;
        private readonly Timer watchdog=new Timer();
        private Point origin;
        private bool dragging,armed,finished;
        internal Action<string> Released;
        internal string Result="CANCEL";
        internal Tracker(IntPtr handle,Rectangle area,float scale,bool repeat) {
            this.canvas=handle; this.area=area; this.repeat=repeat;
            FormBorderStyle=FormBorderStyle.None; StartPosition=FormStartPosition.Manual;
            ShowInTaskbar=false; AutoScaleMode=AutoScaleMode.None; TopMost=true;
            Bounds=area; BackColor=Color.Black; Opacity=0.012; Cursor=Cursors.Cross;
            KeyPreview=true; Text="全部框选";
            guide=new Guide(scale);
            watchdog.Interval=300;
            watchdog.Tick+=delegate {
                if(Canvas.Box(canvas)!=area || (Canvas.GetForegroundWindow()!=Handle &&
                    (dragging || !Canvas.HostInFront()))) End("CANCEL");
            };
        }
        protected override void OnShown(EventArgs e) {
            base.OnShown(e); Bounds=area;
            Activate(); Canvas.SetForegroundWindow(Handle);
            guide.Instructions(area,repeat); guide.Show(this);
            armed=true; watchdog.Start();
        }
        private void End(string result) {
            if(finished) return;
            finished=true; watchdog.Stop(); Result=result;
            Capture=false;
            // Let the CEP host begin selection before WinForms tears down
            // two full-resolution layered windows and the message loop.
            if(result.StartsWith("BOX|") && Released!=null) Released(result);
            guide.Hide(); Close();
        }
        internal static string Mode(Keys keys) {
            if((keys & Keys.Alt)!=0) return "remove";
            if((keys & Keys.Shift)!=0) return "add";
            return "set";
        }
        internal static string Format(Point a,Point b,Keys keys) {
            if(Math.Abs(a.X-b.X)<2 || Math.Abs(a.Y-b.Y)<2) return "CANCEL";
            return "BOX|"+a.X+"|"+a.Y+"|"+b.X+"|"+b.Y+"|"+Mode(keys);
        }
        protected override void OnMouseDown(MouseEventArgs e) {
            if(e.Button==MouseButtons.Right) {End("CANCEL");return;}
            if(e.Button!=MouseButtons.Left || dragging) return;
            origin=e.Location; dragging=true; Capture=true;
            guide.Marquee(PointToScreen(origin),PointToScreen(origin),Mode(ModifierKeys));
        }
        protected override void OnMouseMove(MouseEventArgs e) {
            if(dragging && !finished) guide.Marquee(PointToScreen(origin),PointToScreen(e.Location),Mode(ModifierKeys));
        }
        protected override void OnMouseUp(MouseEventArgs e) {
            if(!dragging || e.Button!=MouseButtons.Left || finished) return;
            dragging=false;
            if(Canvas.Box(canvas)!=area || Bounds!=area) {End("MOVED");return;}
            End(Format(origin,e.Location,ModifierKeys));
        }
        protected override void OnDeactivate(EventArgs e) {
            base.OnDeactivate(e);
            if(armed && !finished) End("CANCEL");
        }
        protected override bool ProcessCmdKey(ref Message msg,Keys keys) {
            if((keys & Keys.KeyCode)==Keys.Escape) { End("CANCEL");return true; }
            return base.ProcessCmdKey(ref msg,keys);
        }
        protected override void Dispose(bool disposing) {
            if(disposing) {watchdog.Dispose();guide.Dispose();} base.Dispose(disposing);
        }
    }

    internal static class Program {
        private static bool sent;
        private static void Send(string result) {
            if(sent) return;
            try {
                var bytes=Encoding.ASCII.GetBytes(result+"!\n");
                using(var stream=Console.OpenStandardOutput()) {stream.Write(bytes,0,bytes.Length);stream.Flush();}
                sent=true;
            } catch(IOException) {}
        }
        static string Collect(string[] args) {
            int w,h;
            if(args.Length!=3 || !int.TryParse(args[0],out w) || !int.TryParse(args[1],out h) ||
                w<80 || h<80 || w>65535 || h>65535) return "SIZE";
            IntPtr main;
            var canvas=Canvas.Find(w,h,out main);
            if(canvas==IntPtr.Zero) return "VIEW";
            if(!Canvas.HostInFront()) return "CANCEL";
            var rect=Canvas.Box(canvas);
            float ratio=Math.Max(1f,Canvas.GetDpiForWindow(canvas)/96f);
            using(var overlay=new Tracker(canvas,rect,ratio,args[2]=="repeat")) {
                overlay.Released=delegate(string box) {
                    Send(box);
                    Canvas.SetForegroundWindow(main);
                };
                Application.Run(overlay);
                return overlay.Result;
            }
        }
        [STAThread] public static void Main(string[] args) {
            string result;
            try {
                Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                result=Collect(args);
            } catch {result="ERROR";}
            Send(result);
        }
    }
}
