import {AdditiveBlending,HalfFloatType,ShaderMaterial,UniformsUtils,Vector2,WebGLRenderTarget} from '../../vendor/three/build/three.module.js';
import {FullScreenQuad,Pass} from '../../vendor/three/examples/jsm/postprocessing/Pass.js';
import {CopyShader} from '../../vendor/three/examples/jsm/shaders/CopyShader.js';
import {LuminosityHighPassShader} from '../../vendor/three/examples/jsm/shaders/LuminosityHighPassShader.js';

// Keep the bright cores in the scene buffer and add one half-resolution halo.
export class CompactBloomPass extends Pass{
  constructor(){
    super();
    this.needsSwap=false;
    this.bright=new WebGLRenderTarget(1,1,{type:HalfFloatType,depthBuffer:false});
    this.scratch=this.bright.clone();
    const settings={depthTest:false,depthWrite:false};
    this.extract=new ShaderMaterial({...LuminosityHighPassShader,...settings,uniforms:UniformsUtils.clone(LuminosityHighPassShader.uniforms)});
    this.extract.uniforms.luminosityThreshold.value=.45;
    this.extract.uniforms.smoothWidth.value=.01;
    this.blur=new ShaderMaterial({...settings,vertexShader:CopyShader.vertexShader,uniforms:{
      tDiffuse:{value:null},stepUV:{value:new Vector2()}
    },fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform vec2 stepUV;
      void main(){
        vec4 halo=texture2D(tDiffuse,vUv)*.227027;
        vec2 nearTap=stepUV*1.384615,farTap=stepUV*3.230769;
        halo+=(texture2D(tDiffuse,vUv+nearTap)+texture2D(tDiffuse,vUv-nearTap))*.316216;
        halo+=(texture2D(tDiffuse,vUv+farTap)+texture2D(tDiffuse,vUv-farTap))*.070270;
        gl_FragColor=halo;
      }`
    });
    this.blend=new ShaderMaterial({...CopyShader,...settings,uniforms:UniformsUtils.clone(CopyShader.uniforms),
      transparent:true,premultipliedAlpha:true,blending:AdditiveBlending});
    this.blend.uniforms.opacity.value=.55;
    this.quad=new FullScreenQuad(null);
  }
  setSize(width,height){
    const w=Math.max(1,Math.round(width/2)),h=Math.max(1,Math.round(height/2));
    this.bright.setSize(w,h);this.scratch.setSize(w,h);
  }
  render(renderer,_writeBuffer,readBuffer){
    const autoClear=renderer.autoClear;
    renderer.autoClear=false;
    try{
      this.draw(renderer,this.extract,readBuffer,this.bright);
      this.blur.uniforms.stepUV.value.set(2/this.bright.width,0);
      this.draw(renderer,this.blur,this.bright,this.scratch);
      this.blur.uniforms.stepUV.value.set(0,2/this.bright.height);
      this.draw(renderer,this.blur,this.scratch,this.bright);
      this.draw(renderer,this.blend,this.bright,readBuffer);
    }finally{renderer.autoClear=autoClear;}
  }
  draw(renderer,material,source,target){
    material.uniforms.tDiffuse.value=source.texture;
    this.quad.material=material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }
  dispose(){
    this.bright.dispose();this.scratch.dispose();
    this.extract.dispose();this.blur.dispose();this.blend.dispose();this.quad.dispose();
  }
}
