// Rendering language follows the recording, never the language of the editor.
// Only unlabelled sources (e.g. a static HTML page) need a text-based fallback.
export function contentLanguage(language,text=''){
  if(language==='zh'||language==='en')return language;
  const latin=text.match(/\p{Script=Latin}/gu)?.length||0;
  const han=text.match(/\p{Script=Han}/gu)?.length||0;
  return latin>han*4?'en':'zh';
}

const graphemes=new Intl.Segmenter('en',{granularity:'grapheme'});
const wide=/[\u2e80-\uffef]|\p{Extended_Pictographic}/u;
const widthOf=segment=>wide.test(segment)?2:1;

// Budget counts half-width characters. Keep Latin words, numbers and units
// together; only break a token between graphemes if it cannot fit on any line.
export function wrapText(input,budget,{balance=false}={}){
  const tokens=[];
  let gap='';
  for(const [token] of input.matchAll(/\s+|(?:[\u2e80-\uffef]|[^\s\u2e80-\uffef]+)[。，、！？；：”’）】》]*/gu)){
    if(/^\s/u.test(token)){gap=' ';continue;}
    const parts=Array.from(graphemes.segment(token),part=>part.segment);
    const size=parts.reduce((n,part)=>n+widthOf(part),0);
    if(size<=budget)tokens.push({token,size,gap});
    else parts.forEach((part,i)=>tokens.push({token:part,size:widthOf(part),gap:i?'':gap}));
    gap='';
  }
  function pack(limit){
    const lines=[];let line='',width=0;
    for(const {token,size,gap} of tokens){
      if(line&&width+gap.length+size>limit){lines.push(line);line='';width=0;}
      if(line){line+=gap;width+=gap.length;}
      line+=token;width+=size;
    }
    if(line)lines.push(line);
    return lines;
  }
  let lines=pack(budget);
  // Avoid flashing one final word for a fraction of a second. Find the
  // narrowest lines that can still display the phrase in the same cue count.
  if(balance&&lines.length>1){
    let low=1,high=budget;
    while(low<high){
      const mid=Math.floor((low+high)/2),trial=pack(mid);
      if(trial.length>lines.length)low=mid+1;
      else{lines=trial;high=mid;}
    }
  }
  return lines;
}

export function captionLines(text,limit=22){
  // Keep Chinese clause boundaries. ASCII punctuation inside a number, URL
  // or abbreviation is not a new cue; the original audio remains untouched.
  const phrases=text.split(/(?<=[。！？，、；：][”’）】》]*)(?![。！？，、；：”’）】》])|(?<=[.!?]["’”')]*)(?=\s)/u);
  return phrases.flatMap(phrase=>wrapText(phrase,limit*2,{balance:true}));
}
