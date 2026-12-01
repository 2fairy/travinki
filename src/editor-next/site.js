// Keep the original drawing coordinates; only the site's rectangle changes.
export const UNIT=75,ORIGIN={x:525,y:282.5},DEFAULT_SITE={width:200,depth:200};
export const SITE={left:ORIGIN.x-7500,right:ORIGIN.x+7500,top:ORIGIN.y-7500,bottom:ORIGIN.y+7500};
export function siteBounds({width,depth}=DEFAULT_SITE){return {left:ORIGIN.x-width*UNIT/2,right:ORIGIN.x+width*UNIT/2,top:ORIGIN.y-depth*UNIT/2,bottom:ORIGIN.y+depth*UNIT/2}}
export function setSite(site=DEFAULT_SITE){Object.assign(SITE,siteBounds(site))}
export function growSiteTo(left,top,right=left,bottom=top){
 if(![left,top,right,bottom].every(Number.isFinite))return false;
 const halfWidth=Math.max((SITE.right-ORIGIN.x)/UNIT,Math.abs(left-ORIGIN.x)/UNIT+20,Math.abs(right-ORIGIN.x)/UNIT+20);
 const halfDepth=Math.max((SITE.bottom-ORIGIN.y)/UNIT,Math.abs(top-ORIGIN.y)/UNIT+20,Math.abs(bottom-ORIGIN.y)/UNIT+20);
 const site={width:Math.ceil(halfWidth/10)*20,depth:Math.ceil(halfDepth/10)*20};
 // ponytail: 10 km per axis bounds SVG/JSON coordinates; use tiled exports if larger sites become real.
 if(site.width>10000||site.depth>10000)return false;
 if(site.width*UNIT===SITE.right-SITE.left&&site.depth*UNIT===SITE.bottom-SITE.top)return false;
 setSite(site);return true;
}
export function currentSite(){return {width:(SITE.right-SITE.left)/UNIT,depth:(SITE.bottom-SITE.top)/UNIT}}
export function validSite(site){return site&&Number.isInteger(site.width)&&Number.isInteger(site.depth)&&site.width>=20&&site.depth>=20&&site.width<=10000&&site.depth<=10000}
export function gridStep(metresPerPixel){return metresPerPixel>1?20:metresPerPixel>.3?10:metresPerPixel>.12?5:1;}
