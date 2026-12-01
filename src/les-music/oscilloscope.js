// Canvas trace adapted from mathiasvr/audio-oscilloscope, src/index.js.
// Copyright (c) 2015-2018 Mathias Rasmussen. MIT License.
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

export function createOscilloscope(canvas,reading){
  const ctx=canvas.getContext('2d');
  let envelope=0,lastTime=0;
  return (frame,now)=>{
    if(!ctx || !canvas.clientWidth || !canvas.clientHeight)return;
    const ratio=Math.min(window.devicePixelRatio||1,2);
    const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
    ctx.clearRect(0,0,w,h);
    ctx.lineWidth=ratio;
    if(reading){
      ctx.strokeStyle='rgba(218,218,218,.16)';
      ctx.beginPath();
      for(let i=1;i<4;i++){ctx.moveTo(w*i/4,0);ctx.lineTo(w*i/4,h);}
      ctx.moveTo(0,h/2);ctx.lineTo(w,h/2);ctx.stroke();
    }

    const samples=frame?.samples;
    const count=samples?Math.min(samples.length,Math.round(frame.sampleRate*.020)):0;
    let peak=0,start=0;
    if(count){
      for(const sample of samples)peak=Math.max(peak,Math.abs(sample));
      // Align on a rising crossing to keep a held note readable.
      for(let i=1;i<=samples.length-count;i++){
        if(samples[i-1]<=0 && samples[i]>0){start=i;break;}
      }
    }
    const dt=Math.max(0,(now-lastTime)/1000);
    envelope=count?Math.max(peak,envelope*Math.exp(-dt/.7)):0;
    lastTime=now;
    const zoom=envelope>0?2**Math.max(-4,Math.min(6,Math.floor(Math.log2(1/envelope)))):1;
    ctx.strokeStyle='#ccc';
    ctx.lineWidth=(reading?1.35:1)*ratio;
    ctx.beginPath();
    if(!count){ctx.moveTo(0,h/2);ctx.lineTo(w,h/2);}
    for(let i=0;i<count;i++){
      const x=i*w/(count-1),y=h*(.5-.46*samples[start+i]*zoom);
      if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.stroke();
    if(reading){
      const db=frame?.rawRms>0?Math.round(20*Math.log10(frame.rawRms)):'−∞';
      const label='Input '+db+' dBFS · ×'+zoom;
      if(reading.textContent!==label)reading.textContent=label;
    }
  };
}
