import {showPhrase} from './show-phrase.js';

export const beat = 60 / 56;
export const barDuration = beat * 4;
export const sceneBars = 84;
export const sceneDuration = sceneBars * barDuration;
export const chapters = [0, 16, 32, 52, 64];
export const names = ['Field', 'Mechanism', 'Groove', 'Reflections', 'Return'];
export const defaults = {depth:65, pulse:80, density:55, space:50, seed:217, arrangement:0};

export const soundKeys=['depth','pulse','density','space'];
export const characters=[
  {name:'Air',values:[30,35,28,82],hint:'Sparse notes, light bass and a long echo.'},
  {name:'Pulse',values:[65,92,55,48],hint:'Crisp rhythmic accents and short replies.'},
  {name:'Weight',values:[88,72,88,38],hint:'Deep bass and a dense melody with a close, intimate sound.'}
];

// The same seed and bar produce the same blend in playback, seeking and WAV.
export function characterAt(bar,seed,bars){
  if(!bars)return null;
  const section=Math.floor(bar/bars);
  function colour(index){
    const cycle=Math.floor(index/3), slot=(index%3+3)%3;
    const rng=random(seed^Math.imul(cycle+1,2246822519));
    // Keep the anchor distinct at the wrap and swap the two answering colours.
    const first=(seed%3+3)%3, order=rng()<.5?[0,1,2]:[0,2,1];
    const lead=(first+order[slot])%3;
    const mix=random(seed^Math.imul(index+7,3266489917));
    const weights=[.08,.08,.08];
    weights[lead]=.61+mix()*.14;
    const echo=(lead+1+(mix()<.5?0:1))%3;
    weights[echo]=1-weights[lead]-.08;
    return {lead,echo,weights};
  }
  const previous=colour(section-1), current=colour(section);
  const blend=Math.min(1,(bar%bars+1)/Math.min(3,bars));
  const values=soundKeys.map((key,i)=>Math.round(characters.reduce((sum,preset,j)=>
    sum+preset.values[i]*(previous.weights[j]*(1-blend)+current.weights[j]*blend),0)));
  return {values:Object.fromEntries(soundKeys.map((key,i)=>[key,values[i]])),
    label:characters[current.lead].name+' + '+characters[current.echo].name};
}

// Relative to the original score. Cells are onsets within one four-beat bar.
export const arrangements=[
  {name:'Ground',transpose:0,cells:[],voice:'plate',depth:65,pulse:80,density:55,space:50},
  {name:'Underbrush',transpose:-5,cells:[0,2.75],voice:'bass',depth:83,pulse:48,density:36,space:65},
  {name:'Glass',transpose:7,cells:[.5,1.75,3.5],voice:'pin',depth:44,pulse:64,density:73,space:77},
  {name:'Footsteps',transpose:-2,cells:[0,.75,2,3.25],voice:'grain',depth:62,pulse:95,density:60,space:38},
  {name:'Chimes',transpose:5,cells:[0,4/3,8/3],voice:'rod',depth:53,pulse:68,density:66,space:85},
  {name:'Distant bells',transpose:-7,voice:'bell',cells:[0,2.75],scale:[0,2,5,7,10],phrase:[0,2,1,3,2,4],depth:68,pulse:57,density:48,space:87},
  {name:'Singing bowls',transpose:0,voice:'bowl',cells:[0,3.33],scale:[0,5,7,12,14],phrase:[0,1,2,1,3,2],depth:36,pulse:24,density:32,space:93},
  {name:'Willow grove',transpose:5,voice:'flute',cells:[0,.75,1.5,2.75],scale:[0,2,4,7,9,12],phrase:[0,2,1,3,5,4,2,3],depth:27,pulse:63,density:74,space:58},
  {name:'Chamber current',transpose:2,voice:'mallet',cells:[0,.75,1.5,2,2.75,3.5],scale:[0,2,3,7,9,10],phrase:[0,3,1,4,2,5,1],depth:45,pulse:95,density:72,space:28}
];

export function chapter(bar) {
  return chapters.findLastIndex(start => start <= bar % sceneBars);
}

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// A four-bar gesture has one empty bar. Its contour belongs to the phrase,
// while its timing and material belong to individual answers.
const detailIntervals = [0, 2, 5, 7, 9, 12, 14];
function addDetails(events, bar, section, root, settings) {
  const density = settings.density / 100;
  const slot = bar % 4;
  if (!density || slot === 3) return;

  const phrase = random(settings.seed ^ Math.imul(1 + Math.floor(bar / 4), 2246822519));
  const rng = random(settings.seed ^ Math.imul(bar + 1, 3266489917));
  const first = Math.floor(phrase() * detailIntervals.length);
  const side = phrase() < .5 ? -.57 : .57;
  const chance = [.47, .76, .50, .90, .52][section] * Math.sqrt(density);
  if (rng() >= chance + (slot === 0 ? .19 * density : 0)) return;
  const count = 1 + Number(rng() < density * .85) + Number(rng() < density * .28);
  const start = [.71, 1.68, 2.15][slot] + rng() * .21;
  const material = ['pin', 'wire', 'grain'][(first + slot) % 3];
  for (let i = 0; i < count; i++) {
    const at = start + i * .39 + rng() * .09;
    if (events.some(event => Math.abs(event.at - at) < .16)) continue;
    const interval = detailIntervals[(first + [0, 2, 1][slot] + i) % detailIntervals.length];
    const hz = root * (material === 'grain' ? 4 : 8) * 2 ** (interval / 12);
    events.push({at, type:material, hz, level:(.027 + .021 * rng()) * .78 ** i,
      pan:slot === 1 ? -side : side, touch:rng()});
  }
}

export function ensembleRoot(arrangement,seed){
  return 55*2**((arrangement.transpose+[0,2,-3,5,-5,3,7][seed%7])/12);
}

// One 16-bar D-major waltz. At 64 transport BPM each four-beat transport bar
// lasts 3.75 seconds: its three dance beats fall at 0, 4/3 and 8/3, and the
// complete A / A' / B / return form lasts exactly one minute.
const winterMelody = [
  [0,4,7,4,2,0], [2,4,5,7,5,2], [4,7,9,7,4,2], [0,null,null,7,null,null],
  [0,4,7,9,7,4], [5,7,9,12,9,7], [9,7,5,4,2,4], [7,null,5,null,4,null],
  [7,9,12,9,7,5], [5,7,9,7,5,4], [4,5,7,9,11,9], [7,null,4,null,2,null],
  [0,4,7,4,2,0], [5,4,2,0,2,4], [7,5,4,2,0,null], [0,null,null,null,null,null],
];
const winterChords = [0,5,9,7, 0,5,9,7, 5,0,9,7, 0,5,7,0];
export const holidayRoot = 73.41619197935188; // D2, shared by bass and pedal.

function holidayBar(phraseBar,settings){
  const index=((phraseBar%16)+16)%16, density=Math.max(0,Math.min(1,settings.density/100));
  const pulse=Math.max(0,Math.min(1,settings.pulse/100));
  const root=holidayRoot*2**(winterChords[index]/12);
  // A enters at chamber scale, A' opens up, B crests, then the return settles.
  const phraseGain=[.66,.84,1.08,.92][Math.floor(index/4)];
  const events=[];
  const add=(at,type,hz,level,pan)=>events.push({at,type,hz,level:level*phraseGain,pan,touch:.5});
  const positions=[0,2/3,4/3,2,8/3,10/3];
  for(let i=0;i<6;i++){
    const degree=winterMelody[index][i];
    if(degree===null)continue;
    const level=(i===0?.145:i%2===0?.105:.073)*(index===15?.83:1);
    add(positions[i],'celesta',holidayRoot*8*2**(degree/12),level,i<3?-.33:.33);
  }
  // The audible ONE-two-three is independent of the melody's eighth notes.
  add(0,'bass',root,.125*(.45+.55*pulse),-.18);
  if(index!==15){
    const thirds=winterChords[index]===9?3:4; // B minor in the middle.
    for(const at of [4/3,8/3]){
      add(at,'pluck',root*4,.036*(.45+.55*pulse),at<2?-.23:.23);
      add(at,'pluck',root*4*2**(thirds/12),.027*(.45+.55*pulse),at<2?-.23:.23);
      add(at,'pluck',root*4*2**(7/12),.023*(.45+.55*pulse),at<2?-.23:.23);
    }
  }
  if(index%4===1 || index%4===2){
    add(0,'flute',root*4,.058*(.65+.35*density),-.42);
    if(index%4===2)add(2,'flute',root*4*2**(7/12),.047*(.65+.35*density),.42);
  }
  if(index%4===3)add(0,'bell',holidayRoot*8*2**(winterMelody[index][0]/12),index===15?.052:.039,.38);
  if(density>.35 && index!==15 && index%4!==3)
    add(10/3,'pin',holidayRoot*16*2**(winterMelody[index][0]/12),.018*density,.55);
  return events.sort((a,b)=>a.at-b.at);
}

// The waltz clock starts on the actual switching beat, even in the middle of
// a transport bar. Split its four-beat virtual bars across transport bars.
export function holidayEventsInTransportBar(bar,startBeat,settings){
  const first=bar*4,last=first+4,events=[];
  const firstPhrase=Math.max(0,Math.floor((first-startBeat)/4));
  for(let phrase=firstPhrase;phrase<=firstPhrase+1;phrase++){
    const phraseStart=startBeat+phrase*4;
    if(phraseStart>=last)break;
    for(const event of holidayBar(phrase,settings)){
      const absolute=phraseStart+event.at;
      if(absolute>=first-1e-8 && absolute<last-1e-8)
        events.push({...event,at:absolute-first});
    }
  }
  return events.sort((a,b)=>a.at-b.at);
}

// These ensembles replace the industrial foreground. The common four-beat
// clock lets an ensemble change on a bar line while old resonances die away.
function ensembleBar(bar,section,settings,arrangement,rng,phraseBar) {
  const {voice,cells,scale,phrase}=arrangement;
  const density=settings.density/100,pulse=settings.pulse/100;
  const key=ensembleRoot(arrangement,settings.seed);
  const slot=phraseBar%7;
  const change=[0,1,0,1,2,3,0][slot];
  const register=voice==='flute'?8:voice==='mallet'?4:2;
  const notes=[];
  function note(at,type,hz,level,pan=0){
    notes.push({at,type,hz,level,pan,touch:rng()});
  }
  for(let i=0;i<cells.length;i++){
    if(i && rng()>.29+density*.65+(section===2?.15:0))continue;
    const index=(slot%2+i+section+settings.seed%phrase.length)%phrase.length;
    const degree=phrase[index]+change;
    const interval=scale[degree%scale.length]+12*Math.floor(degree/scale.length);
    const hz=key*register*2**(interval/12);
    const at=cells[i]+(slot===2 || slot===3 ? (i?.12:0):0);
    note(at,voice,slot===6 && !i?key*register:hz,(i?.14:.22)*(.82+.26*rng()),slot<2?-.47:slot<4?.47:i%2?.47:-.47);
  }
  // A changing pulse instrument gives the four ensembles different footprints.
  if(voice==='bell'){
    if(bar%2===0)note(0,'bass',key,.15*pulse,-.12);
    if(bar%2 || section===2)note(1.5,'bell',key*6,.13*pulse,.66);
  }else if(voice==='bowl'){
    if(bar%2===0)note(1.25,'bowl',key*3,.12*density*(.4+.9*pulse),.68);
    if(section!==3 && bar%2===1)note(2.5,'grain',key*5,.10*pulse,.38);
  }else if(voice==='flute'){
    note(.5,'pluck',key*4,.17*pulse,-.57);
    if(bar%2 || section===2)note(2.25,'pluck',key*6,.13*pulse,.54);
  }else{
    note(.5,'bass',key,.19*pulse,-.22);
    if(section!==3){
      note(1.75,'grain',key*6,.14*pulse,.55);
      note(3,'kick',key*.73,.2*pulse);
    }
  }
  return notes.filter(note=>slot!==6 || note.at<2).sort((a,b)=>a.at-b.at);
}

// The show reshapes the selected ensemble without replacing the player's
// sound controls. All choices depend on the absolute score bar, so seeking,
// replay and a new arrangement at the next bar have the same phrase contour.
function shapeShowBar(events, bar, settings, arrangement) {
  const program = settings.showProgram;
  if (!['path','dialogue','fibres','current'].includes(program)) return events;
  const {section,localBar} = showPhrase(bar * 4);
  const density = Math.max(0,Math.min(1,settings.density / 100));
  const pulse = Math.max(0,Math.min(1,settings.pulse / 100));
  const root = ensembleRoot(arrangement,settings.seed);
  const rng = random(settings.seed ^ Math.imul(bar + 31, 1597334677));
  const profiles = {
    path:     {statement:.73,answer:.86,development:1.13,breath:.39,return:.94},
    dialogue: {statement:.66,answer:.89,development:1.10,breath:.35,return:1},
    fibres:   {statement:.56,answer:.73,development:.96,breath:.31,return:.82},
    current:  {statement:.83,answer:.98,development:1.18,breath:.32,return:1.05},
  };
  const gain = profiles[program][section];
  let shaped = events.filter(event => {
    if (section !== 'breath') return true;
    // Keep the sustained opening note, leave the second breath bar almost bare.
    return event.at < (localBar === 12 ? 1.3 : .3) &&
      (event.type !== 'kick' && event.type !== 'tick' && event.type !== 'grain');
  }).map(event => ({...event,level:event.level * gain}));
  const accent = (at,type,hz,level,pan) => shaped.push({
    at,type,hz,level,pan,touch:rng(),
  });
  if (section === 'breath') {
    if (localBar === 12 && density > .2)
      accent(2.65,program === 'fibres' ? 'bowl' : 'pin',root*8,.028*density,.53);
  } else if (program === 'path') {
    // A walking two-note subject answers from the other side, then gathers pace.
    const note = section === 'answer' ? 7 : section === 'return' ? 12 : 0;
    accent(.25,'flute',root*8*2**(note/12),.12*(.6+.4*density),-.48);
    if (section !== 'statement' || localBar % 2)
      accent(2.35,'pluck',root*4*2**((note+5)/12),.095*(.5+.5*pulse),.49);
    if (section === 'development') accent(3.2,'pluck',root*8,.055*density,-.18);
  } else if (program === 'dialogue') {
    // Left and right voices exchange the leading gesture every two bars.
    const side = localBar % 4 < 2 ? -.64 : .64;
    const interval = section === 'answer' ? 5 : section === 'development' ? 9 : 0;
    accent(.3,'bell',root*4*2**(interval/12),.11*(.55+.45*density),side);
    if (section !== 'statement' || localBar % 2)
      accent(section === 'development' ? 1.6 : 2.25,'rod',root*8*2**((interval+7)/12),.085*(.5+.5*density),-side);
    if (section === 'development') accent(3.25,'pin',root*16,.038*density,side);
  } else if (program === 'fibres') {
    // Long resonances, tiny rising points, and a deliberately wide pause.
    if (localBar % 2 === 0 || section === 'return')
      accent(.12,'bowl',root*4*2**((localBar%4)*2/12),.11*(.55+.45*density),-.3);
    if (section === 'answer' || section === 'development')
      accent(2.85,'pin',root*16*2**((localBar%4)*2/12),.047*density,.58);
    if (section === 'development' && localBar % 2)
      accent(3.45,'pin',root*24,.028*density,-.54);
  } else {
    // The current has a continuous low push and quick, crossing replies.
    accent(0,'bass',root*.75,.13*pulse,-.25);
    if (section !== 'statement' || localBar % 2)
      accent(1.45,'mallet',root*8*2**((localBar%4)*3/12),.11*(.55+.45*density),.52);
    if (section === 'development') {
      accent(2.75,'grain',root*8,.068*density,-.55);
      accent(3.5,'kick',root*.5,.13*pulse,0);
    }
  }
  return shaped.sort((a,b) => a.at-b.at);
}

// Score positions are in beats. Pan belongs to the object, so answers from
// a second object retain their location throughout a motif.
export function scoreBar(bar, settings, phraseBar=bar, clockBar=bar) {
  if(settings.holiday)return holidayBar(phraseBar,settings);
  const local = bar % sceneBars, section = chapter(bar);
  const rng = random(settings.seed ^ Math.imul(bar + 1, 2654435761));
  const density = settings.density / 100, pulse = settings.pulse / 100;
  const events = [];
  function add(at, type, hz, level, pan=0) {
    events.push({at, type, hz, level, pan, touch:rng()});
  }
  const arrangement=arrangements[settings.arrangement]??arrangements[0];
  if(arrangement.scale)return shapeShowBar(ensembleBar(bar,section,settings,arrangement,rng,phraseBar),clockBar,settings,arrangement);
  const root = 2**(arrangement.transpose/12)*[82.41,82.41,73.42,82.41,110,98][(Math.floor(bar/4) + settings.seed % 6) % 6];
  const motif = (bar + settings.seed) % 4;
  const plate = root * [3, 4, 3, 2.5][motif];
  if (motif === 0 || rng() < density * .76) {
    const at = section === 0 ? rng() * 1.3 : .04 + rng() * .09;
    add(at,motif===3?'shell':'plate',plate,.19,motif===3?.12:-.48);
    if (density > .15 && rng() < .32 + density * .55)
      add(at + 1.48 + rng() * .16,'rod',plate * 2.414,.085,.57);
  }
  if ((bar % 4 === 2 || section === 3) && rng() < density + .12)
    add(.5 + rng(),'friction',root * 4,.055,.18);
  const groove = [0,(local-16)/16,1,local<56?0:.42,Math.max(0,1-(local-64)/14)][section] * pulse;
  if (groove > .02) {
    for(let b=0;b<4;b++) {
      if (groove > .55 || (b % 2 === 0 && rng() < groove))
        add(b,'kick',48,.28 * groove);
      if (b % 2 === 1 && rng() < groove + density * .24)
        add(b+.51,'bass',root / 2 * (b===3 && motif===2?1.5:1),.16 * groove);
      if (rng() < density * .62 + groove * .48)
        add(b+.5+(b%2)*.035,'tick',1900,.068 * groove,.26);
    }
  }
  if (section===1 && local%2===0) {
    const loose=1-(local-16)/16;
    for(let i=0;i<3;i++) add(.5+i+(rng()-.5)*loose*.56,'tick',900+i*230,.045,-.22);
  }
  if(local===51 || local===63){
    const turn=(Math.floor(bar/sceneBars)+(local===63?1:0))%3;
    if(turn===0) add(3,'rod',plate*2,.13,.78);
    if(turn===1) {
      add(2.5,'plate',plate,.11,-.6);
      add(3.25,'rod',plate*2.414,.075,.72);
    }
    if(turn===2) add(1.5,'friction',plate*.75,.07,.62);
  }
  for(const [i,at] of arrangement.cells.entries()){
    const octave=arrangement.voice==='bass'?.5:arrangement.voice==='pin'?8:3;
    add(at,arrangement.voice,root*octave*2**([0,7,3,5][(i+motif)%4]/12),
      (.065+.07*pulse)*(i===0?1:.7),i%2?.47:-.47);
  }
  // A two-bar question returns from the opposite side, then expands and resolves.
  const slot=phraseBar%7;
  const contour=[[0,3,7,5],[0,2,5,7],[0,5,3,2]][settings.seed%3];
  const voice=arrangement.cells.length?arrangement.voice:'plate';
  const octave=voice==='bass'?1:voice==='pin'?4:2;
  const degree=slot===6?0:contour[(slot<4?slot%2:slot-2)%4];
  add(slot<2?.25:slot<4?.75:slot===6?0:.5,voice,root*octave*2**(degree/12),
    .09+.045*density,slot<2?-.55:slot<4?.55:0);
  if(slot!==6 && density>.25){
    const replyAt=slot<2?1.75:slot<4?2.25:2.75;
    const answer=contour[(slot+1+Math.floor(phraseBar/7))%contour.length];
    add(replyAt,voice,root*octave*2**(answer/12),.055+.045*density,slot<2?.43:-.43);
  }
  if(section===0 && pulse>0 && slot!==6)
    add(slot%2?2.5:2,'bass',root*.5,.16*pulse,slot%2?.25:-.25);
  addDetails(events,bar,section,root,settings);
  return shapeShowBar(events.filter(event=>slot!==6 || event.at<2).sort((a,b)=>a.at-b.at),clockBar,settings,arrangement);
}
