// Wait for one specific Windows accelerator while the Illustrator document window
// is active. No keyboard hook, polling of key state, document access or file I/O.
using System;
using System.Windows.Forms;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.IO;

[assembly:System.Reflection.AssemblyTitle("全部框选 · Alt + V")]
[assembly:System.Reflection.AssemblyVersion("1.1.0.0")]

namespace FullMarquee {
    internal sealed class QuickKey : NativeWindow, IDisposable {
        private const int Id=4721;
        private const uint AltNoRepeat=0x4001, LetterV=0x56;
        private const int HotkeyMessage=0x0312;
        [DllImport("user32.dll")] private static extern bool RegisterHotKey(IntPtr hwnd,int id,uint mod,uint vk);
        [DllImport("user32.dll")] private static extern bool UnregisterHotKey(IntPtr hwnd,int id);
        [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] private static extern bool IsWindowEnabled(IntPtr hwnd);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr hwnd,StringBuilder text,int n);
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr h, out int pid);
        private readonly Func<bool> inFront;
        private readonly Timer check=new Timer();
        private volatile bool stopRequested;
        private int failures;
        private bool registered,finished;
        internal string Result="STOP";
        internal bool Armed { get {return registered;} }
        internal QuickKey(Func<bool> active) {
            inFront=active;
            CreateHandle(new CreateParams {Caption="FullMarquee.AltV",Parent=new IntPtr(-3)});
            check.Interval=50;
            check.Tick+=delegate {Refresh();};
        }
        private void Release() {
            if(registered) { UnregisterHotKey(Handle,Id);registered=false; }
        }
        private void Done(string message) {
            if(finished) return;
            finished=true;
            check.Stop();
            Release();
            Result=message;
            if(Application.MessageLoop) Application.ExitThread();
        }
        internal void Refresh() {
            if(finished) return;
            if(stopRequested) {Done("STOP");return;}
            if(!inFront()) {Release();failures=0;return;}
            if(!registered) {
                registered=RegisterHotKey(Handle,Id,AltNoRepeat,LetterV);
                if(registered) failures=0;
                else if(++failures>=12) Done("BUSY");
            }
        }
        protected override void WndProc(ref Message m) {
            if(m.Msg==HotkeyMessage && m.WParam.ToInt32()==Id) {
                if(registered && !stopRequested && inFront()) Done("FIRE");
                return;
            }
            base.WndProc(ref m);
        }
        internal void Stop() {stopRequested=true;}
        private void WaitForPanelClose() {
            // CEP closes the standard input pipe when its panel process exits.
            // A single byte also means that the panel turned off this binding.
            try {Console.OpenStandardInput().ReadByte();} catch(IOException) {}
            Stop();
        }
        internal void Run() {
            if(Console.IsInputRedirected) {
                var input=new System.Threading.Thread(WaitForPanelClose);
                input.IsBackground=true;input.Start();
            }
            Refresh();
            if(!finished) {check.Start();Application.Run();}
        }
        public void Dispose() {check.Dispose(); Release(); DestroyHandle();}
        private static int hostPid;
        private static bool HostActive() {
            IntPtr h=GetForegroundWindow();
            if(h==IntPtr.Zero || !IsWindowEnabled(h)) return false;
            int pid;
            GetWindowThreadProcessId(h,out pid);
            if(pid!=hostPid) return false;
            var name=new StringBuilder(48);
            GetClassName(h,name,48);
            return name.ToString().Equals("illustrator",StringComparison.OrdinalIgnoreCase);
        }
        private static string Listen() {
            var hosts=Process.GetProcessesByName("Illustrator");
            if(hosts.Length!=1) return "HOST";
            using(var host=hosts[0])
            using(var key=new QuickKey(HostActive)) {
                hostPid=host.Id;
                host.EnableRaisingEvents=true;
                host.Exited+=delegate {key.Stop();};
                if(host.HasExited) return "STOP";
                key.Run();
                return key.Result;
            }
        }
        [STAThread] public static void Main(string[] args) {
            if(args.Length!=1 || args[0]!="--alt-v" || !Console.IsOutputRedirected) return;
            string reply;
            try {reply=Listen();} catch {reply="ERROR";}
            try {
                byte[] bytes=Encoding.ASCII.GetBytes(reply+"!\n");
                using(var output=Console.OpenStandardOutput()) {output.Write(bytes,0,bytes.Length);output.Flush();}
            } catch(IOException) {}
        }
    }
}
