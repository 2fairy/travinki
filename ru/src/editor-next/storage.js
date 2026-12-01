import {MOTIFS} from './patterns.js';
import {DEFAULT_SITE,siteBounds,validSite,ORIGIN,UNIT} from './site.js';
import {validateTreeSigns} from './light-signs.js';
export const STORAGE_KEY='les-editor-next-v1';
const kinds=new Set(['motif','carpet','circle','square','polygon','spiral','wave','line','path','tree','rock','block']);
const naturalKeyValid=key=>typeof key==='string'&&/^(?:rock:)?(0|-?[1-9]\d*),(0|-?[1-9]\d*)(?::(0|[1-9]\d*))?$/.test(key)&&key.replace('rock:','').split(/[:,]/).every(part=>Number.isSafeInteger(Number(part)))&&key.startsWith('rock:')===key.replace('rock:','').includes(':');
export function validateDocument(input){
 const v=typeof input==='string'?JSON.parse(input):structuredClone(input);
 if(v?.format!=='les-editor-next'||v.version!==1||!Array.isArray(v.objects)||!Array.isArray(v.sources)||v.objects.length>120||v.sources.length>60)throw Error('Это не проект новой версии ЛЕС');
 if(v.projectId!==undefined&&(typeof v.projectId!=='string'||!/^[0-9a-f-]{36}$/i.test(v.projectId)))throw Error('Повреждён идентификатор проекта');
 if(v.site!==undefined&&!validSite(v.site))throw Error('Повреждены размеры участка');
 const SITE=siteBounds(v.site||DEFAULT_SITE);
 if(v.paths!==undefined){
  if(!Array.isArray(v.paths)||v.paths.length>120||v.paths.reduce((n,p)=>n+(p?.cells?.length||0),0)>40000)throw Error('Повреждены тропинки');
  const pathIds=new Set(),objectIds=new Set([...v.objects.map(o=>o.id),...v.sources.map(s=>s.id)]);
  for(const path of v.paths){
   if(!/^path\d+$/.test(path?.id)||pathIds.has(path.id)||objectIds.has(path.id)||typeof path.name!=='string'||path.name.length>80||/[<>]/.test(path.name)||!Array.isArray(path.cells)||path.cells.length>20000)throw Error('Повреждена тропинка');
   pathIds.add(path.id);const seen=new Set();
   for(const cell of path.cells){if(!Array.isArray(cell)||cell.length!==2||!cell.every(Number.isSafeInteger)||ORIGIN.x+cell[0]*UNIT<SITE.left||ORIGIN.x+(cell[0]+1)*UNIT>SITE.right||ORIGIN.y+cell[1]*UNIT<SITE.top||ORIGIN.y+(cell[1]+1)*UNIT>SITE.bottom||seen.has(cell.join(',')))throw Error('Повреждены клетки тропинки');seen.add(cell.join(','));}
  }
 }
 if(v.forestVisible!==undefined&&typeof v.forestVisible!=='boolean')throw Error('Повреждён режим леса');
 if(v.terrainSmoothness!==undefined&&(!Number.isInteger(v.terrainSmoothness)||v.terrainSmoothness<0||v.terrainSmoothness>100))throw Error('Повреждена плавность земли');
 if(v.serial!==undefined&&(!Number.isSafeInteger(v.serial)||v.serial<1))throw Error('Повреждён счётчик объектов');
 if(v.removedNatural!==undefined&&(!Array.isArray(v.removedNatural)||v.removedNatural.length>4096||v.removedNatural.some(key=>!naturalKeyValid(key))||new Set(v.removedNatural).size!==v.removedNatural.length))throw Error('Повреждены удалённые природные объекты');
 const ids=new Set();const number=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
 const naturalKeys=new Set();
 for(const s of v.sources){if(!/^power\d+$/.test(s.id)||ids.has(s.id)||!number(s.x,SITE.left,SITE.right)||!number(s.y,SITE.top,SITE.bottom))throw Error('Повреждены источники питания');ids.add(s.id);}
 for(const o of v.objects){if(!/^shape\d+$/.test(o.id)||ids.has(o.id)||!kinds.has(o.kind)||typeof o.name!=='string'||o.name.length>80||/[<>]/.test(o.name)||!/^#[a-f\d]{6}$/i.test(o.color)||!number(o.cx,SITE.left,SITE.right)||!number(o.cy,SITE.top,SITE.bottom)||!number(o.w,.01,SITE.right-SITE.left)||!number(o.h,.01,SITE.bottom-SITE.top))throw Error('Повреждён объект проекта');ids.add(o.id);
 if(o.naturalKey!==undefined){if(!['tree','rock'].includes(o.kind)||!naturalKeyValid(o.naturalKey)||o.kind==='rock'!==o.naturalKey.startsWith('rock:')||naturalKeys.has(o.naturalKey))throw Error('Повреждён ключ природного объекта');naturalKeys.add(o.naturalKey);}
 if(!number(o.active,1,1500)||!Number.isInteger(o.active)||!number(o.total,100,1500)||o.total%100||o.active>o.total||![20,25,30,35].includes(o.step)||!['fixed','auto','manual'].includes(o.mode)||!number(o.pattern,0,5)||!number(o.patternScale,60,100)||!number(o.cycles,1,8)||!number(o.sweep,.01,Math.PI*2)||!number(o.start,-Math.PI*4,Math.PI*4))throw Error('Повреждены параметры ленты');
 if(o.trimStart!==undefined&&(!Number.isInteger(o.trimStart)||o.trimStart<0||o.trimStart>=o.active))throw Error('Повреждён начальный адрес рисунка');
 if(o.tailLimit!==undefined&&(!Number.isInteger(o.tailLimit)||o.tailLimit<o.active||o.tailLimit>o.total))throw Error('Повреждён конечный адрес продолжения');
 if(o.autoFit!==undefined&&typeof o.autoFit!=='boolean')throw Error('Повреждён автоматический подбор лент');
 if(o.kind==='motif'&&!MOTIFS.some(([id])=>id===o.motif))throw Error('Неизвестный рисунок');
 if(o.meanderPasses!==undefined&&(!Number.isInteger(o.meanderPasses)||!number(o.meanderPasses,2,12)))throw Error('Повреждено число проходов змейки');
 if(o.meanderLead!==undefined&&typeof o.meanderLead!=='boolean')throw Error('Повреждён подвод змейки');
 if(o.flipX!==undefined&&typeof o.flipX!=='boolean')throw Error('Повреждено отражение');
 if(o.flipY!==undefined&&typeof o.flipY!=='boolean')throw Error('Повреждено отражение');
 if(o.rotation!==undefined&&!number(o.rotation,-Math.PI*4,Math.PI*4))throw Error('Повреждён поворот');
 if(o.cornerRound!==undefined&&(!Number.isInteger(o.cornerRound)||!number(o.cornerRound,0,100)))throw Error('Повреждено закругление пути');
 if(o.wildness!==undefined&&(o.solid||!number(o.wildness,0,100)))throw Error('Повреждена неровность контура');
 if(o.stripReverse!==undefined&&(!Array.isArray(o.stripReverse)||o.stripReverse.length>15||o.stripReverse.some(v=>typeof v!=='boolean')))throw Error('Повреждено направление');
 if(o.nodes!==null&&(!Array.isArray(o.nodes)||o.nodes.length<2||o.nodes.length>300||o.nodes.some(p=>!Array.isArray(p)||p.length!==2||p.some(n=>!number(n,-100,100)))))throw Error('Повреждены опоры');
 if(!o.edits||Array.isArray(o.edits)||typeof o.edits!=='object'||Object.entries(o.edits).some(([k,p])=>!/^\d+$/.test(k)||Number(k)>=o.total||!Array.isArray(p)||p.length!==2||p.some(n=>!number(n,-100,100))))throw Error('Повреждены точки');
 if(o.sourceId!==null&&!v.sources.some(s=>s.id===o.sourceId))throw Error('Не найден источник');
 if(o.variant!==undefined&&(!Number.isInteger(o.variant)||o.variant<1||o.variant>3))throw Error('Повреждён вариант объекта');
 if(o.kind==='block'&&/^Объёмный блок( \d+)?$/.test(o.name))o.name=o.name.replace('Объёмный блок','Закрытая зона');o.solid=['tree','rock','block'].includes(o.kind);if(o.solid&&(!number(o.height,.25,1.5)||!['O01','O02','O03','O04','V14','V15','V03','V04','V05','V06','V07','V08','V09','V10'].includes(o.natureId)))throw Error('Повреждена природа');
 if(o.usage!==undefined&&!['all','custom'].includes(o.usage))throw Error('Повреждено распределение диодов');
 if(o.tailMode!==undefined&&!['reserve','off','continue'].includes(o.tailMode))throw Error('Повреждено продолжение');
 if(o.tailNodes!==undefined&&(!Array.isArray(o.tailNodes)||o.tailNodes.length>300||o.tailNodes.some(p=>!Array.isArray(p)||p.length!==2||p.some(n=>!number(n,-100,100)))))throw Error('Повреждены опоры продолжения');
 if(o.density!==undefined&&o.density!==null&&(!number(o.density.from,0,1)||!number(o.density.to,0,1)||o.density.from>=o.density.to||!number(o.density.weight,1,4)))throw Error('Повреждён участок плотности');
 if(o.layers!==undefined&&(!Number.isInteger(o.layers)||!number(o.layers,1,8)))throw Error('Повреждено число контуров');
 if(o.innerRatio!==undefined&&!number(o.innerRatio,.15,.9))throw Error('Повреждена толщина фигуры');
 if(o.fillMode!==undefined&&!['outline','spiral','snake'].includes(o.fillMode))throw Error('Повреждён способ укладки');
 if(o.sides!==undefined&&(!Number.isInteger(o.sides)||!number(o.sides,3,32)))throw Error('Повреждено число сторон');
 if(o.starDepth!==undefined&&!number(o.starDepth,0,.7))throw Error('Повреждена глубина лучей');
 if(o.mapping!==undefined&&(!o.mapping||Array.isArray(o.mapping)||typeof o.mapping!=='object'||!['address','rows','snake','columns','rings','around'].includes(o.mapping.order)||!Number.isInteger(o.mapping.groupSize)||!number(o.mapping.groupSize,1,100)||!['chase','alternate','together'].includes(o.mapping.effect)))throw Error('Повреждена матрица');
 if(o.mapping){const m=o.mapping,hex=c=>typeof c==='string'&&/^#[a-f\d]{6}$/i.test(c);
 if(m.colorMode!==undefined&&!['solid','turns','groups'].includes(m.colorMode))throw Error('Повреждён цвет маппинга');
 if(m.colors!==undefined&&(!Array.isArray(m.colors)||m.colors.length<2||m.colors.length>4||!m.colors.every(hex)))throw Error('Повреждена палитра маппинга');
 for(const [key,min,max] of [['colorCount',2,4],['colorShift',0,3],['patternOffset',0,99],['turnInterval',1,4]])if(m[key]!==undefined&&(!Number.isInteger(m[key])||!number(m[key],min,max)))throw Error('Повреждён рисунок маппинга');
 if(m.colorCount!==undefined&&m.colors!==undefined&&m.colorCount>m.colors.length)throw Error('Недостаточно цветов маппинга');
 for(const key of ['strips','pixelColors'])if(m[key]!==undefined&&(!m[key]||Array.isArray(m[key])||typeof m[key]!=='object'))throw Error('Повреждён маппинг');
 if(Object.entries(m.strips||{}).some(([k,v])=>!/^\d+$/.test(k)||Number(k)>=15||!v||!['forward','reverse'].includes(v.direction)||!Number.isInteger(v.startIndex)||!number(v.startIndex,0,99)||v.startAfterTurn!==undefined&&(!Number.isInteger(v.startAfterTurn)||!number(v.startAfterTurn,0,20))))throw Error('Повреждён обход ленты');
 if(Object.entries(m.pixelColors||{}).some(([k,v])=>!/^\d+$/.test(k)||Number(k)>=1500||!hex(v)))throw Error('Повреждён цвет диода');
 }

 o.usage??=o.active===o.total?'all':'custom';o.tailMode??='off';o.tailNodes??=[];delete o.points;
 if(o.tailMode==='continue'&&!o.tailNodes.length)throw Error('Отсутствует продолжение');
 if(o.stripSources&&Object.values(o.stripSources).some(id=>id!==null&&!v.sources.some(s=>s.id===id)))throw Error('Повреждено назначение ленты');
 }
 if(v.lightSigns!=null)v.lightSigns=validateTreeSigns(v.lightSigns,v.objects);
 return v;
}
