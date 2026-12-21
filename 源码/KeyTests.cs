using System;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using FullMarquee;
class KeyTests {
    [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr h, int msg, IntPtr w, IntPtr l);
    private static void Check(bool yes,string item){ if(!yes) throw new Exception(item); }
    private static void Signal(QuickKey key) {
        // Send only to our own message-only window. No desktop key events.
        SendMessage(key.Handle,0x0312,new IntPtr(4721),new IntPtr((0x56<<16)|1));
    }
    [STAThread] public static int Main(){
        bool front=false;
        using(var key=new QuickKey(delegate{return front;}))
        using(var other=new QuickKey(delegate{return true;})){
            key.Refresh();Check(!key.Armed,"inactive window");
            front=true;key.Refresh();Check(key.Armed,"Alt+V unavailable on this machine");
            for(int i=0;i<12;i++) other.Refresh();
            Check(!other.Armed&&other.Result=="BUSY","registration conflict");
            front=false;Signal(key);Check(key.Result!="FIRE","other window ignored");
            key.Refresh();Check(!key.Armed,"release on deactivation");
            front=true;key.Refresh();Check(key.Armed,"re-acquire");
            Signal(key);Check(!key.Armed && key.Result=="FIRE","trigger");
            key.Refresh();Check(!key.Armed,"only once");
        }
        using(var next=new QuickKey(delegate{return true;})){
            next.Refresh();Check(next.Armed,"reuse");
            next.Stop(); next.Refresh(); Check(!next.Armed&&next.Result=="STOP","cleanup");
        }
        Console.WriteLine("PASS Windows Alt+V registration, duplicate conflict, activation and release, WM_HOTKEY on private test window, reuse, cleanup.");
        return 0;
    }
}
