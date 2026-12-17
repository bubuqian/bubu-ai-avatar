// A stale config path must not mask a working copy in PATH or WinGet.
// Check actual tool identities: another executable can also accept "-v".
export function detectPoppler(vars,{absolute,exists,queryPath,packagePaths,info}){
  const paths={},missing=[];
  for(const name of ['pdfinfo','pdftoppm','pdftotext']){
    const key='AVATAR_'+name.toUpperCase(),exe=name+'.exe';
    const candidates=[vars[key],...queryPath(exe),...packagePaths('oschwartz10612.Poppler',exe)];
    const version=new RegExp('^'+name+'\\s+version\\s+\\d+\\.\\d+','imu');
    const found=[...new Set(candidates.filter(Boolean).map(absolute))].find(path=>
      path&&/\.exe$/iu.test(path)&&exists(path)&&version.test(info(path,['-v'])));
    paths[key]=found||'';
    if(!found)missing.push(name);
  }
  return {paths,missing,canRender:!!(paths.AVATAR_PDFINFO&&paths.AVATAR_PDFTOPPM),
    canExtractText:!!paths.AVATAR_PDFTOTEXT,ready:!missing.length};
}
