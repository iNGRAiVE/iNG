// Recovered code is never injected into our application origin.
export function isolatedDocument(html) {
  if(typeof html!=='string'||new TextEncoder().encode(html).length>65536)throw Error('HTML exceeds supported size');
  const csp="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";
  return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="referrer" content="no-referrer">'+html;
}
export function runIsolated(container,html) {
  const frame=document.createElement('iframe');
  frame.setAttribute('sandbox','allow-scripts');
  frame.setAttribute('referrerpolicy','no-referrer');
  frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; clipboard-read 'none'; clipboard-write 'none'");
  frame.title='Isolated reconstructed application';
  frame.srcdoc=isolatedDocument(html);
  container.replaceChildren(frame);
  return frame;
}
