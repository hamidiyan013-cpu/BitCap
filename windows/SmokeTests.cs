using System;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

internal sealed partial class EditorWindow
{
    async Task TestAsync()
    {
        try
        {
            // Capture the reference viewport even on a smaller CI display.
            view.Dock = DockStyle.None;
            view.Size = new Size(1672, 941);
            await Task.Delay(700);
            var core = view.CoreWebView2;
            Record("TEST",new Exception("PRIVATE_SENTINEL"));
            await core.ExecuteScriptAsync("dispatchEvent(new ErrorEvent('error',{lineno:765,message:'PRIVATE_SENTINEL'}))");
            for(int k=0;k<50&&!Report().Contains("UI:765");k++)await Task.Delay(100);
            if(!Report().Contains("UI:765")||!Report().Contains("TEST Exception")||Report().Contains("PRIVATE_SENTINEL"))throw new Exception("Diagnostics failed");
            using (var file = File.Create(Path.Combine(testOutput, "BitCap-Editor.png")))
                await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, file);
            var script = @"(() => {
              const pick = s => document.querySelector(s);
              const undoFa=()=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'ظ',code:'KeyZ',ctrlKey:true,bubbles:true}));
              const setting=name=>{pick('[data-act=project]').click();Array.from(document.querySelectorAll('dialog button')).find(x=>x.textContent===name).click()};
              if(getComputedStyle(pick('#ruler')).userSelect!=='none'||getComputedStyle(pick('#tracks')).cursor!=='default')return false;
              setting('طول زیرنویس');pick('dialog select').value=2;pick('#dialogBody button').click();
              if(document.querySelectorAll('.num').length<=4)return false;
              undoFa();if(document.querySelectorAll('.num').length!==4)return false;
              setting('فونت و ظاهر زیرنویس');const font=pick('dialog select');font.value='Tahoma';font.onchange();pick('dialog').close();
              if(pick('#overlay').style.fontFamily!=='Tahoma')return false;
              undoFa();
              pick('.generate').click(); if(pick('dialog select').options.length!==7)return false;pick('dialog').close();
              const z=pick('.timeline-tools input');z.value=2;z.oninput();if(pick('#tracks').clientWidth<1.9*pick('.viewport').clientWidth)return false;z.value=1;z.oninput();
              if (pick('.window-tools').hidden || !pick('.poster').naturalWidth) return false;
              pick('.selected .word').click();
              pick('[data-act=move-prev]').click();
              if (pick('.selected .num').textContent !== '۲') return false;
              pick('[data-act=undo]').click();
              return pick('.selected .num').textContent === '۳';
            })()";
            if (await core.ExecuteScriptAsync(script) != "true") throw new Exception("Desktop editor smoke test failed");
            // A two-second VP8 test clip exercises the actual file-input handler.
            const string video = "GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAALIEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHGTbuMU6uEElTDZ1OsggETTbuMU6uEHFO7a1OsggKy7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmoCrXsYMPQkBNgIRMYXZmV0GETGF2ZkSJiECfQAAAAAAAFlSua8iuAQAAAAAAAD/XgQFzxYgAAAAAAAAAAZyBACK1nIN1bmSIgQCGhVZfVlA4g4EBI+ODhAvrwgDgkLCBoLqBWpqBAlWwhFW5gQESVMNn0HNzzWPAi2PFiAAAAAAAAAABZ8iYRaOHRU5DT0RFUkSHi0xhdmMgbGlidnB4Z8ihRaOIRFVSQVRJT05Eh5MwMDowMDowMi4wMDAwMDAwMDAAH0O2dUFE54EAo9aBAACAMAYAnQEqoABaAABHCIWFiIWEiAICAnWqA/gD+gIGypPghqqTXcQ6qk13EOqpNdxDqqTXcQ6qk13EGAD+/sDr//EgPqx1/8SF/+lvdZOh//SkAKOYgQDIABECAAUQrAAYABhYL/QACICBAAAAo5iBAZAAEQIABRCsABgAGFgv9AAIgIEAAACjmIECWAARAgAFEKwAGAAYWC/0AAiAgQAAAKOYgQMgABECAAUQrAAYABhYL/QACICBAAAAo5iBA+gAEQIABRCsABgAGFgv9AAIgIEAAACjmIEEsAARAgAFEKwAGAAYWC/0AAiAgQAAAKOXgQV4APEBAAUQEBRgAGFgv9AAIgIEAACjmIEGQAARAgAFEKwAGAAYWC/0AAiAgQAAAKOYgQcIABECAAUQrAAYABhYL/QACICBAAAAHFO7a5G7j7OBALeK94EB8YIBaPCBAw==";
            await core.ExecuteScriptAsync(@"(() => {
              window.confirm = () => true;
              const bytes = Uint8Array.from(atob('" + video + @"'), c => c.charCodeAt(0));
              const transfer = new DataTransfer();
              transfer.items.add(new File([bytes], 'sample.webm', {type:'video/webm'}));
              const input = document.querySelector('#mediaFile');
              input.files = transfer.files;
              input.dispatchEvent(new Event('change'));
            })()");
            for (int i = 0; i < 50; i++)
            {
                if (await core.ExecuteScriptAsync("document.querySelector('video').readyState >= 2") == "true") break;
                await Task.Delay(100);
            }
            if (await core.ExecuteScriptAsync("document.querySelector('video').videoWidth") != "160")
                throw new Exception("Video import failed");
            await core.ExecuteScriptAsync("document.querySelector('[data-act=mute]').click();document.querySelector('[data-act=play]').click();");
            await Task.Delay(750);
            if (await core.ExecuteScriptAsync("document.querySelector('video').currentTime > 0") != "true")
                throw new Exception("Video playback failed");
            FinishTest(null);
        }
        catch (Exception ex) { FinishTest(ex.ToString()); }
    }

    void FinishTest(string error)
    {
        if (error != null)
        {
            File.WriteAllText(Path.Combine(testOutput, "error.txt"), error);
            Environment.ExitCode = 1;
        }
        canClose = true;
        BeginInvoke(new Action(Close));
    }
}
