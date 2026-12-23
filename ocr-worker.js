/* Runs the Tesseract text engine off the main thread. Two readers: normal text, and digits only. */
/* Use the bundled engine when it is beside this file, else load the same version from jsDelivr.
   Browsers without WebAssembly SIMD get the slower build. */
{const simd=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11])),f=simd?'tesseract-core-simd-lstm.wasm.js':'tesseract-core-lstm.wasm.js';
 try{importScripts('vendor/'+f)}catch(_){importScripts('https://cdn.jsdelivr.net/npm/tesseract.js-core@6.1.2/'+f)}}
let T,text,num;
async function start(){
  const raw=atob((await (await fetch('ocr-eng.json')).json()).data),b=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)b[i]=raw.charCodeAt(i);
  const data=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  T=await TesseractCore({TesseractProgress(){}});T.FS.writeFile('eng.traineddata',data);
  const make=v=>{const a=new T.TessBaseAPI();if(a.Init(null,'eng',1)===-1)throw Error('init');a.SetVariable('debug_file','/dev/null');for(const k in v)a.SetVariable(k,v[k]);return a};
  text=make({tessedit_pageseg_mode:'6'});num=make({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789%'});
}
const ready=start().then(()=>postMessage({ready:1}),e=>postMessage({fail:String(e)}));
onmessage=async({data:{n,kind,w,h,px}})=>{ // px: one byte per pixel, 0 black to 255 white
  await ready;try{const head=new TextEncoder().encode(`P5\n${w} ${h}\n255\n`),f=new Uint8Array(head.length+px.length);f.set(head);f.set(px,head.length);T.FS.writeFile('/input',f);
    const a=kind==='num'?num:text;if(a.SetImageFile(1,0)===1)throw Error('image');a.Recognize(null);postMessage({n,text:a.GetUTF8Text().replace(/\s+/g,' ').trim(),conf:a.MeanTextConf()})}catch(e){postMessage({n,text:'',conf:0,err:String(e)})}};
