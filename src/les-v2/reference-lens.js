// Coordinates are normalized to [-1, 1], with Y pointing up. The center has
// little magnification; the peripheral bow follows the side of the gaze.
export function lensBias(lookX, positionX, reducedMotion) {
  return reducedMotion ? 0 : Math.tanh(lookX * 1.7 + positionX * .12);
}

export const lensShader = /* glsl */ `
  uniform float lensStrength;
  uniform float lensSide;
  uniform bool centeredLens;
  uniform bool immersiveLens;

  vec2 sourceUV(vec2 uv) {
    vec2 p = uv * 2.0 - 1.0;
    vec2 edge = p * p;
    vec2 envelope = 1.0 - edge;
    // Pin the rectangular frame while bending straight lines around the optical axis.
    if(immersiveLens)return uv-.5*.18*lensStrength*p*envelope.x*envelope.y;
    float outerSide = 1.0 + .48 * lensSide * p.x;
    vec2 bend = vec2((centeredLens ? 0.0 : .024 * p.y) + .025 * lensSide + p.x * (.182 * edge.x + .070 * edge.y) * outerSide,
      .049 * (edge.x - .16) + .115 * p.y * edge.x * outerSide + .079 * lensSide * p.x * (.42 + edge.x));
    return uv + .5 * lensStrength * envelope * bend;
  }
`;

function lensOffset(x, y, side, immersive) {
  if(immersive){
    const scale=-.18*(1-x*x)*(1-y*y);
    return {x:x*scale,y:y*scale};
  }
  const shear=side===null?0:.024*y;
  const xx=x*x, yy=y*y, outerSide=1+.48*side*x;
  return {
    x: Math.max(0,1-xx) * (shear+.025*side+x*(.182*xx+.070*yy)*outerSide),
    y: Math.max(0,1-yy) * (.049*(xx-.16)+.115*y*xx*outerSide+.079*side*x*(.42+xx)),
  };
}

// The shader maps display pixels to the source image. Ray picking does the
// same, whereas world-to-screen overlays use the inverse map.
export function lensSourcePoint(x, y, side, immersive=false) {
  const offset = lensOffset(x, y, side, immersive);
  return {x: x + offset.x, y: y + offset.y};
}

export function lensDisplayPoint(x, y, side, immersive=false) {
  if (Math.abs(x) > 1 || Math.abs(y) > 1) return {x, y};
  let displayX = x;
  let displayY = y;
  for (let i = 0; i < 18; i++) {
    const offset = lensOffset(displayX, displayY, side, immersive);
    const nextX=x-offset.x, nextY=y-offset.y;
    if(Math.abs(displayX-nextX)+Math.abs(displayY-nextY)<1e-9) return {x:nextX,y:nextY};
    displayX=nextX;
    displayY=nextY;
  }
  return {x: displayX, y: displayY};
}
