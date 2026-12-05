package ir.bitcap.mobile;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.zip.*;
import org.json.*;
import com.arthenica.ffmpegkit.*;
import org.vosk.Model;
import org.vosk.Recognizer;

public class Main extends Activity {
 WebView web; File dir,input,output; ValueCallback<Uri[]> picker;
 volatile boolean cancel,busy;
 String[] ids={"vosk-model-small-fa-0.42","tiny","base"};
 String pending;
 native byte[] decode(String path,byte[] pcm,int count);
 JSONObject obj(Object... pairs){JSONObject o=new JSONObject();try{for(int i=0;i<pairs.length;i+=2)o.put((String)pairs[i],pairs[i+1]);}catch(Exception ignored){}return o;}
 void reply(Object o){runOnUiThread(()->web.evaluateJavascript("window.reply("+ (o instanceof String?JSONObject.quote((String)o):o.toString())+")",null));}
 void log(String tag){SharedPreferences p=getPreferences(0);String s=new Date()+" "+tag+"\n"+p.getString("log","");p.edit().putString("log",s.substring(0,Math.min(8192,s.length()))).apply();}
 public void onCreate(Bundle state){
 super.onCreate(state);
 dir=new File(getCacheDir(),"work");clean(dir);dir.mkdirs();input=new File(dir,"source");output=new File(dir,"result.mp4");
 web=new WebView(this);setContentView(web);
 web.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;});
 WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setBlockNetworkLoads(true);s.setMediaPlaybackRequiresUserGesture(false);
 web.setWebViewClient(new WebViewClient(){public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}});
 web.setWebChromeClient(new WebChromeClient(){
 public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
 picker=cb;startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),1);return true;}
 });
 web.addJavascriptInterface(new Bridge(),"Native");
 web.loadUrl("file:///android_asset/index.html");
 }
 @Override public void onBackPressed(){web.evaluateJavascript("(()=>{let d=document.querySelector('dialog');if(d?.open){d.close();return true}return false})()",x->{if(!"true".equals(x)&&!busy)new AlertDialog.Builder(this).setMessage("تغییرات ذخیره‌نشده از دست می‌روند. خارج شوید؟").setNegativeButton("ماندن",null).setPositiveButton("خروج",(a,b)->finish()).show();});}
 void save(String name,String data,int code){
 pending=data;runOnUiThread(()->startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(code==3?"video/mp4":"application/octet-stream").putExtra(Intent.EXTRA_TITLE,name),code));}
 protected void onActivityResult(int code,int result,Intent data){
 Uri u=result==RESULT_OK&&data!=null?data.getData():null;
 if(code==1){if(picker!=null)picker.onReceiveValue(u==null?null:new Uri[]{u});picker=null;return;}
 new Thread(()->{
 boolean ok=false;
 if(u!=null)try(OutputStream stream=getContentResolver().openOutputStream(u,"wt")){
 if(code==3)try(InputStream in=new FileInputStream(output)){copy(in,stream,false);}
 else stream.write(pending.getBytes("UTF-8"));
 ok=true;
 }catch(Exception ex){ok=false;log("SAVE");runOnUiThread(()->android.widget.Toast.makeText(this,"ذخیره نشد",1).show());}
 if(code==3){output.delete();busy=false;reply(obj("burn",ok?"ویدئو ذخیره شد":"ویدئو ذخیره نشد"));}
 else reply(ok?"saved":"cancelled");
 }).start();}
 void clean(File f){File[] list=f.listFiles();if(list!=null)for(File x:list)clean(x);f.delete();}
 void check()throws IOException{if(cancel)throw new IOException();}
 void copy(InputStream in,OutputStream out,boolean downloading)throws IOException{
 byte[] b=new byte[65536];int n;long size=0;
 while((n=in.read(b))!=-1){if(downloading){check();if(size/1048576!=(size+n)/1048576)reply(obj("progress",(size+n)/1048576+" MB"));if(size>300000000)throw new IOException();}size+=n;out.write(b,0,n);}
 }
 class Bridge{
 @JavascriptInterface public boolean begin(){if(busy)return false;cancel=false;input.delete();return !input.exists();}
 @JavascriptInterface public boolean chunk(String data){if(cancel||busy)return false;try(FileOutputStream f=new FileOutputStream(input,true)){f.write(android.util.Base64.decode(data,0));return true;}catch(Exception e){return false;}}
 @JavascriptInterface public void send(String s){
 if(s.equals("speech|cancel")){cancel=true;if(busy)FFmpegKit.cancel();return;}
 if(s.equals("abort")){input.delete();return;}
 if(s.equals("logs")){String report=getPreferences(0).getString("log","خطایی ثبت نشده");runOnUiThread(()->new AlertDialog.Builder(Main.this).setMessage(report).setPositiveButton("ذخیره",(a,b)->save("BitCap-errors.txt",report,2)).setNegativeButton("بستن",null).show());return;}
 if(s.startsWith("{")){try{JSONObject doc=new JSONObject(s);save(doc.getString("name"),doc.getString("data"),2);}catch(Exception e){reply("error");}return;}
 if(s.equals("speech|list")){JSONArray models=new JSONArray();for(String id:ids)if(new File(getFilesDir(),id).exists())models.put(id);reply(obj("models",models));return;}
 boolean burn=s.startsWith("burn|");
 if(!burn&&!s.startsWith("speech|")){if(s.matches("[A-Z]+(:[0-9]+)?"))log(s);return;}
 if(busy)return;
 busy=true;if(!burn&&!s.startsWith("speech|run"))cancel=false;
 new Thread(()->{
 JSONObject response=null;
 try{
 check();
 if(burn){render(new JSONObject(s.substring(5)));check();}
 else{
 String[] p=s.split("\\|");String id=p[2];
 if(!Arrays.asList(ids).contains(id))throw new IOException();
 File model=new File(getFilesDir(),id);
 if(p[1].equals("delete"))clean(model);
 else if(!model.exists())download(model,id);
 response=obj("done",true);
 if(p[1].equals("run"))response.put("result",speech(model,id).toString());
 check();}
 }catch(Throwable e){if(!cancel)log((burn?"RENDER ":"MODEL ")+e.getClass().getSimpleName());response=obj(burn?"burn":"error",cancel?"لغو شد":"عملیات انجام نشد. اتصال، فضای گوشی یا فرمت فایل را بررسی کنید.");}
 input.delete();new File(dir,"pcm").delete();new File(dir,"sub.ass").delete();
 if(response==null)save("BitCap.mp4",null,3);
 else{output.delete();busy=false;reply(response);}
 }).start();
 }}

 void download(File model,String id)throws Exception{
 boolean vosk=id.startsWith("vosk");
 File tmp=new File(dir,"model");clean(tmp);
 String url=vosk?"https://alphacephei.com/vosk/models/"+id+".zip":"https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-"+id+".bin";
 URLConnection c=new URL(url).openConnection();c.setConnectTimeout(30000);c.setReadTimeout(45000);
 try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(tmp)){copy(in,out,true);}
 if(tmp.length()<40000000||(c.getContentLengthLong()>0&&tmp.length()!=c.getContentLengthLong()))throw new IOException();
 if(vosk){
 File unpack=new File(dir,"unpack");clean(unpack);unpack.mkdirs();
 try(ZipInputStream z=new ZipInputStream(new FileInputStream(tmp))){
 ZipEntry x;while((x=z.getNextEntry())!=null){
 File f=new File(unpack,x.getName());
 if(!f.getCanonicalPath().startsWith(unpack.getCanonicalPath()+"/"))throw new IOException();
 if(x.isDirectory())f.mkdirs();else{f.getParentFile().mkdirs();try(OutputStream o=new FileOutputStream(f)){copy(z,o,true);}}
 }}
 tmp.delete();tmp=new File(unpack,id);
 if(!new File(tmp,"am/final.mdl").exists())throw new IOException();
 }
 check();if(!tmp.renameTo(model))throw new IOException();
 }
 void ff(String... args)throws Exception{check();if(!ReturnCode.isSuccess(FFmpegKit.executeWithArguments(args).getReturnCode()))throw new IOException();check();}
 JSONArray cues;
 void collect(String json)throws Exception{
 JSONArray list=new JSONObject(json).optJSONArray("result");if(list==null||list.length()==0)return;
 for(int i=0;i<list.length();i++){JSONObject w=list.getJSONObject(i);w.put("text",w.getString("word"));}
 cues.put(obj("words",list));
 }
 JSONObject speech(File model,String id)throws Exception{
 File pcm=new File(dir,"pcm");
 ff("-y","-protocol_whitelist","file","-format_whitelist","mov,matroska,webm,wav,mp3,ogg,flac,aac,avi,mpegts","-i",input.toString(),"-vn","-ac","1","-ar","16000","-f","s16le",pcm.toString());
 cues=new JSONArray();
 try(RandomAccessFile f=new RandomAccessFile(pcm,"r")){
 if(id.startsWith("vosk")){
 Model m=new Model(model.toString());
 try{Recognizer rec=new Recognizer(m,16000);try{
 rec.setWords(true);byte[] buf=new byte[32000];int n;
 while((n=f.read(buf))>0){check();if(rec.acceptWaveForm(buf,n))collect(rec.getResult());reply(obj("progress",100*f.getFilePointer()/f.length()+"%"));}
 collect(rec.getFinalResult());
 }finally{rec.close();}}finally{m.close();}
 }else{
 System.loadLibrary("bitcap");byte[] buf=new byte[960000];double last=0;
 while(f.getFilePointer()<f.length()){
 check();double offset=f.getFilePointer()/32000.;
 int n=(int)Math.min(buf.length,f.length()-f.getFilePointer());f.readFully(buf,0,n);
 Arrays.fill(buf,n,buf.length,(byte)0);
 for(String line:new String(decode(model.toString(),buf,Math.max(n,32000)),"UTF-8").split("\n")){
 String[] parts=line.split(" ",3);if(parts.length<3||parts[2].trim().isEmpty())continue;
 double a=Math.max(last,offset+Double.parseDouble(parts[0])/100),b=Math.min(f.getFilePointer()/32000.,offset+Double.parseDouble(parts[1])/100);
 if(b<=a)continue;
 String[] words=parts[2].trim().split("\\s+");JSONArray row=new JSONArray();
 for(int j=0;j<words.length;j++)row.put(obj("text",words[j],"start",a+(b-a)*j/words.length,"end",j==words.length-1?b:a+(b-a)*(j+1)/words.length));
 cues.put(obj("words",row));last=b;
 }
 reply(obj("progress",100*f.getFilePointer()/f.length()+"%"));
 }
 }}
 return obj("version",1,"cues",cues);
 }
 String stamp(double t){long n=Math.round(t*100);return String.format(Locale.US,"%d:%02d:%02d.%02d",n/360000,n/6000%60,n/100%60,n%100);}

 void render(JSONObject o)throws Exception{
 File fonts=new File(dir,"fonts");fonts.mkdirs();
 try(InputStream in=getAssets().open("font.ttf");OutputStream out=new FileOutputStream(new File(fonts,"default.ttf"))){copy(in,out,false);}
 FFmpegKitConfig.setFontDirectoryList(this,Arrays.asList("/system/fonts",fonts.toString()),null);
 int w=o.getInt("w"),h=o.getInt("h"),size=Math.max(12,(int)(Math.min(w,h)*.082));
 String style=o.getString("style"),font=o.optString("font");
 font=font.equals("serif")?"Noto Naskh Arabic":font.equals("sans-serif")?"Roboto":font.equals("monospace")?"Droid Sans Mono":"Noto Sans Arabic";
 File ass=new File(dir,"sub.ass");JSONArray rows=o.getJSONArray("rows");
 try(Writer f=new OutputStreamWriter(new FileOutputStream(ass),"UTF-8")){
 f.write("[Script Info]\nScriptType: v4.00+\nPlayResX: "+w+"\nPlayResY: "+h+"\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,"+font+","+size+","+(style.equals("violet")?"&H00FFB6D7":"&H00FFFFFF")+",&H00FFFFFF,&H30000000,&H33160F12,-1,0,0,0,100,100,0,0,"+(style.equals("plain")?1:4)+","+size*.025+","+size*.12+",2,"+w/14+","+w/14+","+h/18+",1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n");
 for(int i=0;i<rows.length();i++){
 JSONArray r=rows.getJSONArray(i);
 f.write("Dialogue: 0,"+stamp(r.getDouble(0))+","+stamp(r.getDouble(1))+",Default,,0,0,0,,"+r.getString(2).replace("\\","\\\u2060").replace("{","\\{").replace("}","\\}").replace("\r","").replace("\n","\\N")+"\n");
 }}
 FFmpegKitConfig.enableStatisticsCallback(s->reply(obj("seconds",s.getTime()/1000.)));
 try{
 for(String codec:new String[]{"h264_mediacodec","mpeg4"}){
 try{ff("-y","-protocol_whitelist","file","-format_whitelist","mov,matroska,webm,wav,mp3,ogg,flac,aac,avi,mpegts","-i",input.toString(),"-map","0:V:0","-map","0:a:0?","-vf","pad=ceil(iw/2)*2:ceil(ih/2)*2,ass="+ass+":fontsdir="+fonts,"-c:v",codec,"-b:v","12M","-c:a","aac","-movflags","+faststart",output.toString());return;}
 catch(IOException ex){if(cancel||codec.equals("mpeg4"))throw ex;}
 }
 }finally{FFmpegKitConfig.enableStatisticsCallback(null);}
 }
}