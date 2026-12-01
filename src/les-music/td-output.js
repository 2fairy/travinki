import {stableLayout, TD_PROTOCOL} from '../les-v2/td.js';

// Acknowledged outgoing frames. Never take a second light lease or queue frames
// behind a slow receiver. Layout and session change together on scene switch.
export function musicOutput(url, registry, onStatus) {
  const endpoint = new URL(url);
  if (!['ws:', 'wss:'].includes(endpoint.protocol)) throw Error('Введите адрес ws:// или wss://.');
  const ws = new WebSocket(endpoint);
  const sessionId=crypto.randomUUID(), layout=stableLayout(registry,1);
  let state='welcome', seq=0, waiting=false, last=-Infinity, timer, first=true;
  const send=message=>ws.send(JSON.stringify({...message,sessionId}));
  function close(message='Отключено') {
    if (state==='closed') return;
    clearTimeout(timer);
    state='closed'; ws.close(); onStatus(message,false,true);
  }
  function deadline() {
    clearTimeout(timer);
    timer=setTimeout(()=>close('Приёмник не ответил. Проверьте адрес и версию callbacks.'),15000);
  }
  ws.onopen=()=>send({type:'hello',protocol:TD_PROTOCOL,capabilities:['music-source'],requestedFrameRate:12});
  ws.onerror=()=>close('Ошибка подключения. Проверьте Web Server DAT.');
  ws.onclose=()=>close('Соединение закрыто');
  ws.onmessage=event=>{
    let msg;
    try {msg=JSON.parse(event.data);} catch {return;}
    if (state==='closed' || msg?.sessionId!==sessionId) return;
    if (state==='welcome' && msg.type==='welcome') {
      if (msg.acceptedProtocol!==TD_PROTOCOL || !msg.capabilities?.includes('music-source')) {
        close('Обновите callbacks из папки tools/touchdesigner этого проекта.'); return;
      }
      state='layout';
      send({type:'layout',...layout,coordinateSystem:'metres-y-up'});
      deadline();
    } else if (state==='layout' && msg.type==='layoutAck' && msg.layoutId===layout.layoutId &&
      msg.hash===layout.hash && msg.acceptedCount===registry.length) {
      state='ready'; clearTimeout(timer);
      onStatus('Раскладка принята · '+registry.length+' адресов',false,false);
    } else if (state==='ready' && waiting && msg.type==='musicAck' && msg.layoutId===layout.layoutId && msg.seq===seq) {
      waiting=false; clearTimeout(timer);
      if (first) {first=false; onStatus('Кадры подтверждены · '+registry.length+' адресов',true,false);}
    }
  };
  deadline();
  return {close, publish(now,data,bytes) {
    if (state!=='ready' || waiting || ws.readyState!==1 || now-last<(data.playing?1000/12:250)) return;
    last=now; seq++; waiting=true;
    send({type:'musicFrame',layoutId:layout.layoutId,seq,...data,rgb8:btoa(String.fromCharCode(...bytes))});
    deadline();
  }};
}
