const mobile=new EventTarget();
mobile.postMessage=s=>Native.send(s);
window.reply=data=>mobile.dispatchEvent(new MessageEvent("message",{data}));
mobile.postMessageWithAdditionalObjects=async(s,[file])=>{
 try{
 if(!Native.begin())throw Error();
 for(let i=0;i<file.size;i+=262144){
 const reader=new FileReader();
 const chunk=await new Promise((resolve,reject)=>{reader.onload=()=>resolve(reader.result.split(",")[1]);reader.onerror=reject;reader.readAsDataURL(file.slice(i,i+262144))});
 if(!Native.chunk(chunk))throw Error();
 }
 Native.send(s);
 }catch{Native.send("abort");reply(s.startsWith("burn")?{burn:"لغو شد یا فضای کافی موجود نیست"}:{error:"لغو شد یا فضای کافی موجود نیست"})}
};
