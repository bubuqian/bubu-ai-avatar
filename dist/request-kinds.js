// Shared by the HTTP handler and browser. Never send bodies, query strings
// (URLs, project names, etc.) or raw request paths to the progress UI.
const types=new Map([
  ['director/plan','explainer'],['director/preview','preview'],
  ['director/brief','align'],['director/submit','preview'],['director/frames','preview'],
  ['assets','upload'],['preflight','preflight'],['video-reference','reference'],
  ['anchor/check','portrait'],['audio/info','audio'],['actions/validate','actions'],
  ['prompts/translate-actions','translate'],['performance/plan','performance'],['actions/recommend','performance'],
  ['compile','compile'],['agent/guide','guide'],
  ['manuscript/plan','manuscript'],['explainer/plan','explainer'],
  ['explainer/validate','validate'],['ai/models','models'],['ai/test','testAI'],
  ['animations/html','animation'],['animations/video-info','video'],['animations/preview','preview'],
  ['captions/align','align'],['production/report','report'],['portable/import','unpack'],
  ['presenters','presenter'],['jobs','submit'],['shows/export','seriesExport']
]);
export function requestKind(path,method='POST',action=''){
  const route=path.split('?',1)[0].replace(/^\/api\//u,'');
  if(method==='GET'){
    if(route==='preflight')return 'preflight';
    if(/^presentation\/[^/]+\/deck$/u.test(route))return 'deck';
    return '';
  }
  if(method!=='POST')return '';
  if(types.has(route))return types.get(route);
  const deck=/^presentation\/[^/]+\/(file|url|plan)$/u.exec(route);
  if(deck)return deck[1]==='plan'?'presentation':'importDeck';
  if(/^portable\/[^/]+\/prepare$/u.test(route))return 'pack';
  if(/^jobs\/[^/]+\/seams$/u.test(route))return 'seams';
  if(/^jobs\/[^/]+\/srt$/u.test(route))return 'subtitles';
  if(/^jobs\/[^/]+\/(?:resume|retry-anchor|recompose(?:-scene)?|quality\/(?:inspect|adopt|rerun))$/u.test(route)
    ||/^studio-versions\/[^/]+\/[^/]+\/render$/u.test(route))return 'submit';
  if(/^studio-versions\/[^/]+\/[^/]+\/adopt$/u.test(route))return 'adopt';
  if(route==='operations'&&action&&!['list','catalog'].includes(action))return 'operations';
  return '';
}
