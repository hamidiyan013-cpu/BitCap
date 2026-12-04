using System;
using System.Diagnostics;
using System.IO;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
internal sealed partial class EditorWindow {
 Process job;
 bool cancelled;
 void Reply(object data){if(!IsDisposed)view.CoreWebView2.PostWebMessageAsJson(new JavaScriptSerializer{MaxJsonLength=int.MaxValue}.Serialize(data));}
 void CancelSpeech(){
   if(job==null)return;
   cancelled=true;
   if(!job.HasExited) Process.Start(new ProcessStartInfo("taskkill.exe","/T /F /PID "+job.Id){UseShellExecute=false,CreateNoWindow=true}).WaitForExit(3000);
 }
 async void Speech(string request,CoreWebView2WebMessageReceivedEventArgs e){
 try{
 var p=request.Split('|');
 if(p[1]=="cancel"){CancelSpeech();return;}
 if(job!=null)return;
 string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"BitCap","Models");
 Directory.CreateDirectory(root);
 string[] models={"vosk-model-small-fa-0.42","vosk-model-fa-0.42","tiny","base","small","medium","large-v3"};
 if(p[1]=="list"){Reply(new{models=Array.FindAll(models,m=>Directory.Exists(Path.Combine(root,m)))});return;}
 if(Array.IndexOf(models,p[2])<0)return;
 if(p[1]=="delete"){Directory.Delete(Path.Combine(root,p[2]),true);Reply(new{done=true});return;}
 string action=p[1]=="run"?"run":"install";
 string media=action=="run"?((CoreWebView2File)e.AdditionalObjects[0]).Path:"";
 var dir=AppDomain.CurrentDomain.BaseDirectory;
 var uv=Directory.GetFiles(dir,"uv.exe",SearchOption.AllDirectories)[0];
 string args="run --no-project --managed-python --python 3.11 --with faster-whisper==1.2.1 --with vosk==0.3.45 python -u speech.py \""+root+"\" "+p[2]+" "+action+" "+(p[3]=="cuda"?"cuda":"cpu")+" \""+media+"\"";
 var info=new ProcessStartInfo(uv,args){WorkingDirectory=dir,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true};
 info.EnvironmentVariables["PYTHONUTF8"]="1";
 cancelled=false;
 job=Process.Start(info);
 var errors=job.StandardError.ReadToEndAsync();
 string line,result=null;
 while((line=await job.StandardOutput.ReadLineAsync())!=null){
 if(line.StartsWith("{"))result=line;
 else if(line.StartsWith("\""))Reply(new{progress=new JavaScriptSerializer().Deserialize<string>(line)});
 }
 var log=await errors;
 await Task.Run(()=>job.WaitForExit());
 var code=job.ExitCode;
 job.Dispose();job=null;
 if(!cancelled && (code!=0 || (action=="run"&&result==null))){
 var reason=Array.Find(new[]{"TIMEOUT","SSL","CONNECTION","NO SPACE","CUDA","CUDNN","MEMORY","INVALIDDATA","PERMISSION","404","403"},x=>log.IndexOf(x,StringComparison.OrdinalIgnoreCase)>=0);
 Record("MODEL "+action+" "+p[2]+" "+(p[3]=="cuda"?"cuda":"cpu")+" exit="+code+" "+reason);
 }
 if(cancelled)Reply(new{error="لغو شد"});
 else if(code!=0 || (action=="run" && result==null))Reply(new{error="اینترنت، فضای دیسک و انتخاب CPU را بررسی کنید. "+log.Substring(Math.Max(0,log.Length-350))});
 else Reply(new{done=true,result});
 }catch(Exception ex){Record("MODEL_HOST",ex);Reply(new{error=ex.Message});}
 }
}
