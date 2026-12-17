// Native-resolution chroma settings from the approved friction-lesson pilot.
export async function sampleGreen(ffmpeg, shot, times, regions) {
  const samples=[];
  for(const time of times){
    let found=false;
    for(const crop of regions){
      const out=await ffmpeg(['-ss',String(time),'-i',shot,'-vf',`crop=${crop},format=yuv444p,scale=1:1:flags=area`,
        '-frames:v','1','-f','rawvideo','-pix_fmt','yuv444p','pipe:1'],{encoding:'buffer'});
      const s=[...out.stdout];
      if(s.length===3&&s[1]<=101&&s[2]<=101){samples.push(s);found=true;}
    }
    if(!found)throw Error(`在 ${time.toFixed(2)} 秒的画角没找到绿幕样本；检查定妆背景和人物遮挡`);
  }
  const yuv=[0,1,2].map(i=>samples.map(x=>x[i]).sort((a,b)=>a-b)[Math.floor(samples.length/2)]);
  return {hex:'0x'+yuv.map(x=>x.toString(16).padStart(2,'0')).join('')};
}
export function keyedOverlay({frames,hex,place}){
  const [w,h,x,y]=place;
  return `[1:v]trim=end_frame=${frames},setpts=PTS-STARTPTS,format=yuva444p,chromakey=${hex}:0.125:0.105:1,format=gbrap,`+
    `despill=type=green:mix=0.52:expand=0:alpha=0,gblur=sigma=0.55:planes=8,premultiply=inplace=1,scale=${w}:${h}:flags=bicubic,format=gbrap[person];`+
    `[0:v]format=gbrp[board];[board][person]overlay=x=${x}:y=${y}:shortest=1:format=gbrp:alpha=premultiplied`;
}
