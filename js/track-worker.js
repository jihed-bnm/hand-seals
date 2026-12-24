// One tracking model in its own thread, so it can never hold up the drawing.
// The model was written for normal pages, so it gets a small stand-in for the page parts it expects.
const hands=location.search.startsWith('?hands'),BASE='https://cdn.jsdelivr.net/npm/@mediapipe/'+(hands?'hands@0.4.1675469240/':'selfie_segmentation@0.1.1675465747/');
self.window=self;self.HTMLVideoElement=class{};self.HTMLImageElement=class{};self.HTMLCanvasElement=self.OffscreenCanvas;
const later=f=>setTimeout(f,0);
function add(s){try{importScripts(s.src);later(()=>s._done('load',{}))}catch(e){later(()=>s._done('error',e))}return s}
self.document={currentScript:{src:BASE},head:{appendChild:add},body:{appendChild:add},addEventListener(){},querySelector:()=>null,createElement(n){
 if(n==='canvas'){const c=new OffscreenCanvas(1,1);c.style={};return c}
 if(n==='script'){const l={};return{setAttribute(k,v){this[k]=v},addEventListener(k,f){l[k]=f},_done(k,e){(l[k]||this['on'+k]||(()=>{}))(e)}}}
 return{style:{},setAttribute(){},appendChild(){}}}};
if(!hands)self.createImageBitmap=undefined;                    // makes the model copy its outline at once instead of late (see person.html)
importScripts(BASE+(hands?'hands.js':'selfie_segmentation.js'));
let model,most=1280,got=null;const pic=new OffscreenCanvas(4,4),g=pic.getContext('2d'),out=new OffscreenCanvas(4,4),o=out.getContext('2d'),tiny=new OffscreenCanvas(24,48).getContext('2d',{willReadFrequently:true});
async function run(b){const k=Math.min(1,most/Math.max(b.width,b.height)),w=Math.round(b.width*k),h=Math.round(b.height*k);if(pic.width!==w||pic.height!==h){pic.width=w;pic.height=h}g.drawImage(b,0,0,w,h);got=null;await model.send({image:pic});return got}
function result(r){if(hands){got=(r.multiHandLandmarks||[]).slice(0,2).map((h,i)=>({label:r.multiHandedness?.[i]?.label,points:h.map(p=>({x:p.x,y:p.y}))}));return}
 const m=r.segmentationMask;if(out.width!==m.width||out.height!==m.height){out.width=m.width;out.height=m.height}o.globalCompositeOperation='copy';o.drawImage(m,0,0);
 // measure the outline here too, because reading a picture back makes whoever asks wait
 tiny.globalCompositeOperation='copy';tiny.drawImage(out,0,0,24,48);const d=tiny.getImageData(0,0,24,48).data;let all=0,top=-1,low=-1;
 for(let y=0;y<48;y++){let n=0;for(let x=0;x<24;x++)if(d[(y*24+x)*4+3]>140)n++;all+=n;if(n>=2){if(top<0)top=y;low=y}}got={all,top,low}}
onmessage=async({data:d})=>{try{
 if(d.setup){most=d.most||1280;model=new(hands?Hands:SelfieSegmentation)({locateFile:f=>BASE+f});model.setOptions(d.setup);model.onResults(result);
  // the first runs are slow because they build everything, so do them now and not in front of the user
  const w=new OffscreenCanvas(1280,720),c=w.getContext('2d');c.fillStyle='#888';c.fillRect(0,0,1280,720);await run(w);await run(w);postMessage({ready:true});return}
 const t=performance.now(),r=await run(d.image);
 if(hands){d.image.close();postMessage({hands:r||[],ms:performance.now()-t})}
 else if(!r){d.image.close();postMessage({ms:0})}
 else{const mask=out.transferToImageBitmap();postMessage({image:d.image,mask,size:r,ms:performance.now()-t},[d.image,mask])}
}catch(e){postMessage({error:String(e&&e.message||e)})}};
