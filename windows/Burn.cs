using System;
using System.IO;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
internal sealed partial class EditorWindow {
 bool burning;
 async void Burn(string json,CoreWebView2WebMessageReceivedEventArgs e){
 if(burning||job!=null){Reply(new{burn="عملیات دیگری در حال اجراست."});return;}
 burning=true;
 string work=null,temp=null,message="خروجی لغو شد.";
 try{
 var source=((CoreWebView2File)e.AdditionalObjects[0]).Path;
 await Task.Yield();
 string target;
 using(var d=new SaveFileDialog{Filter="MP4|*.mp4",FileName=Path.GetFileNameWithoutExtension(source)+"-BitCap.mp4",OverwritePrompt=false}){
 if(d.ShowDialog(this)!=DialogResult.OK)return;
 target=d.FileName;
 if(File.Exists(target)||!target.EndsWith(".mp4",StringComparison.OrdinalIgnoreCase)){message="نام تازه‌ای با پسوند MP4 انتخاب کنید.";return;}
 }
 work=Directory.CreateDirectory(Path.Combine(Path.GetTempPath(),Guid.NewGuid().ToString())).FullName;
 var doc=Path.Combine(work,"project.json");
 File.WriteAllText(doc,json);
 temp=Path.Combine(Path.GetDirectoryName(target),Guid.NewGuid()+".mp4");
 var dir=AppDomain.CurrentDomain.BaseDirectory;
 var uv=Directory.GetFiles(dir,"uv.exe",SearchOption.AllDirectories)[0];
 var args="run --no-project --managed-python --python 3.11 --with imageio-ffmpeg==0.6.0 --with fonttools==4.59.1 python -u render.py \""+source+"\" \""+temp+"\" \""+doc+"\"";
 var info=new ProcessStartInfo(uv,args){WorkingDirectory=dir,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true};
 info.EnvironmentVariables["PYTHONUTF8"]="1";
 cancelled=false;
 job=Process.Start(info);
 var errors=job.StandardError.ReadToEndAsync();
 string line;
 while((line=await job.StandardOutput.ReadLineAsync())!=null)
 if(line.StartsWith("out_time_us=")&&long.TryParse(line.Substring(12),out long us))Reply(new{seconds=us/1e6});
 var log=await errors;
 await Task.Run(()=>job.WaitForExit());
 if(cancelled)return;
 if(job.ExitCode!=0){
 Record("RENDER exit="+job.ExitCode+(log.Contains("download")?" DOWNLOAD":""));
 message="خروجی ساخته نشد. اینترنت، فضای دیسک و فرمت ویدئو را بررسی کنید.";return;}
 File.Move(temp,target);
 message="ویدئو ذخیره شد.";
 }catch(Exception ex){Record("RENDER",ex);message="ذخیره ویدئو ممکن نشد. نام یا پوشه دیگری انتخاب کنید.";}
 finally{
 try{if(job!=null){CancelSpeech();job.Dispose();job=null;}if(temp!=null)File.Delete(temp);if(work!=null)Directory.Delete(work,true);}
 catch(Exception ex){Record("RENDER_CLEANUP",ex);}
 burning=false;Reply(new{burn=message});
 }
 }
}