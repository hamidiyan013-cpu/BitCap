using System;
using System.IO;
using System.Windows.Forms;
internal sealed partial class EditorWindow {
 static readonly object gate=new object();
 static string logDir;
 static string LogPath => Path.Combine(logDir,"errors.txt");
 static bool lost;
 static void SetupLog(string test){
 logDir=test??Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"BitCap","Logs");
 AppDomain.CurrentDomain.UnhandledException+=(s,e)=>Record("FATAL",e.ExceptionObject as Exception);
 Application.ThreadException+=(s,e)=>{Record("WINDOW",e.Exception);MessageBox.Show("خطای برنامه. گزارش خطا را در تنظیمات پروژه بررسی کنید.");};
 System.Threading.Tasks.TaskScheduler.UnobservedTaskException+=(s,e)=>Record("TASK",e.Exception);
 }
 static void Record(string code,Exception ex=null){
 lock(gate)try{
 Directory.CreateDirectory(logDir);
 if(File.Exists(LogPath)&&new FileInfo(LogPath).Length>=262144){
 File.Delete(LogPath+".old");File.Move(LogPath,LogPath+".old");}
 File.AppendAllText(LogPath,DateTimeOffset.Now.ToString("o")+" BitCap "+typeof(EditorWindow).Assembly.GetName().Version+" "+code+(ex==null?"":" "+ex.GetType().Name+" "+ex.HResult.ToString("X"))+Environment.NewLine);
 }catch{lost=true;}
 }
 static string Report(){
 lock(gate){
 string result="";
 foreach(var path in new[]{LogPath+".old",LogPath})if(File.Exists(path))result+=File.ReadAllText(path);
 return (lost?"ثبت برخی خطاها ممکن نبود.\r\n":"")+result;
 }}
 void ShowReport(){
 try{
 var report=Report();
 using(var panel=new Form{Text="گزارش خطا · BitCap",Width=770,Height=430,StartPosition=FormStartPosition.CenterParent}){
 var box=new TextBox{Multiline=true,ReadOnly=true,WordWrap=false,ScrollBars=ScrollBars.Both,Dock=DockStyle.Fill,Text=report.Length==0?"خطایی ثبت نشده است":report};
 var save=new Button{Dock=DockStyle.Bottom,Height=42,Text="ذخیره گزارش",Enabled=report.Length>0};
 save.Click+=(s,e)=>{using(var d=new SaveFileDialog{FileName="BitCap-errors.txt",Filter="Text|*.txt"})
 if(d.ShowDialog(panel)==DialogResult.OK)try{File.WriteAllText(d.FileName,report);}catch(Exception err){Record("EXPORT_LOG",err);MessageBox.Show("گزارش ذخیره نشد.");}};
 panel.Controls.Add(box);panel.Controls.Add(save);
 panel.Shown+=(s,e)=>{box.Select(box.TextLength,0);box.ScrollToCaret();};
 panel.ShowDialog(this);}
 }catch{MessageBox.Show("خواندن گزارش ممکن نیست.");}
 }
}