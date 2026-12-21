using System;
using System.Diagnostics;
using System.Windows.Forms;
using System.Drawing;
using System.IO;
using System.Text;
using System.Reflection;
using FullMarquee;
class Tests{
    static void Check(bool ok,string why){ if(!ok) throw new Exception(why); }
    [STAThread] public static int Main(){
        Application.EnableVisualStyles();
        var a=new Point(30,64);var b=new Point(610,459);
        Check(Tracker.Format(a,b,Keys.None)=="BOX|30|64|610|459|set","normal");
        Check(Tracker.Format(b,a,Keys.Shift)=="BOX|610|459|30|64|add","shift");
        Check(Tracker.Format(b,a,Keys.Alt)=="BOX|610|459|30|64|remove","alt");
        Check(Tracker.Format(b,a,Keys.Alt|Keys.Shift)=="BOX|610|459|30|64|remove","mixed");
        Check(Tracker.Format(a,new Point(31,428),Keys.None)=="CANCEL","tiny");
        Check(Tracker.Format(a,a,Keys.None)=="CANCEL","click");
        foreach(float scale in new float[]{1,1.5f,2}){
            using(var g=new Guide(scale)){
                g.Instructions(new Rectangle(111,142,3264,1921),true);
                using(var t=new Bitmap(g.Width,g.Height)){
                    g.DrawToBitmap(t,g.ClientRectangle);
                    Check(t.GetPixel(0,0).ToArgb()!=Color.Magenta.ToArgb(),"empty hint");
                    if(scale==1.5f)t.Save("hint.png");
                }
                foreach(string mode in new string[]{"set","remove","add"}){
                    g.Marquee(b,a,mode);
                    using(var t=new Bitmap(g.Width,g.Height)){
                        g.DrawToBitmap(t,g.ClientRectangle);
                        int pad=(g.Width-581)/2;
                        Check(t.GetPixel(240,190).ToArgb()==Color.Magenta.ToArgb(),"not transparent");
                        Check(t.GetPixel(238,pad).ToArgb()!=Color.Magenta.ToArgb(),"missing top border");
                        Check(t.GetPixel(pad,239).ToArgb()!=Color.Magenta.ToArgb(),"missing left border");
                        Check(t.GetPixel(g.Width-pad-1,214).ToArgb()!=Color.Magenta.ToArgb(),"missing right border");
                        Check(t.GetPixel(241,g.Height-pad-1).ToArgb()!=Color.Magenta.ToArgb(),"missing bottom border");
                    }
                }
            }
        }
        Console.WriteLine("PASS drag coordinates, key modes, click cancel, guide rendering at 100%, 150%, 200%.");
        var info=new ProcessStartInfo(Path.GetFullPath(@"..\com.fullmarquee.illustrator\Marquee.exe"),"0 0 once");
        info.UseShellExecute=false;info.WindowStyle=ProcessWindowStyle.Hidden;info.CreateNoWindow=true;info.RedirectStandardOutput=true;
        using(var p=Process.Start(info)){
            string response=p.StandardOutput.ReadToEnd().Trim();p.WaitForExit();
            Check(p.ExitCode==0&&response=="SIZE!","No stdout from winexe: "+response);
        }
        Console.WriteLine("PASS packaged x64 helper startup and stdout protocol.");
        return 0;
    }
}

