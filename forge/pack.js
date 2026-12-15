// Forge keeps a project small enough to travel as one independently recoverable memory.
export const RAW_LIMIT=16384;
export const DRAFT_KEY='ig-forge-handoff-v1';
export function packProject({html='',css='',js=''}) {
  for(const v of [html,css,js])if(typeof v!=='string')throw Error('Editors must contain text');
  if(/<\/style[\s/>]/i.test(css)||/<\/script[\s/>]/i.test(js))throw Error('Remove literal closing style/script tags from those editors');
  const source='<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>\n'+css+'\n</style></head><body>\n'+html+'\n<script>\n'+js+'\n</script></body></html>';
  const bytes=new TextEncoder().encode(source).length;
  if(bytes>RAW_LIMIT)throw Error('Project is '+bytes+' bytes; the current limit is 16,384');
  return {source,bytes};
}
export function projectName(name){return (String(name).replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,40)||'ghost-page')+'.html'}
