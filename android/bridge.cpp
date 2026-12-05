#include <jni.h>
#include "whisper.h"
#include <vector>
#include <string>
extern "C" JNIEXPORT jbyteArray JNICALL Java_ir_bitcap_mobile_Main_decode(JNIEnv* e,jobject,jstring path,jbyteArray raw,jint n){
 auto p=e->GetStringUTFChars(path,nullptr);
 auto cp=whisper_context_default_params();cp.use_gpu=false;
 auto ctx=whisper_init_from_file_with_params(p,cp);
 e->ReleaseStringUTFChars(path,p);
 if(!ctx)return nullptr;
 auto b=e->GetByteArrayElements(raw,nullptr);
 std::vector<float> samples(n/2);
 for(int i=0;i<n/2;i++)samples[i]=((short*)b)[i]/32768.f;
 e->ReleaseByteArrayElements(raw,b,JNI_ABORT);
 auto cfg=whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
 cfg.language="fa";cfg.n_threads=4;cfg.print_progress=false;cfg.print_realtime=false;
 std::string s;
 int rc=whisper_full(ctx,cfg,samples.data(),samples.size());
 if(!rc)for(int i=0;i<whisper_full_n_segments(ctx);i++)
 s+=std::to_string(whisper_full_get_segment_t0(ctx,i))+" "+std::to_string(whisper_full_get_segment_t1(ctx,i))+" "+whisper_full_get_segment_text(ctx,i)+"\n";
 whisper_free(ctx);
 if(rc)return nullptr;
 auto result=e->NewByteArray(s.size());e->SetByteArrayRegion(result,0,s.size(),(const jbyte*)s.data());return result;
}