import {windGLSL} from './wind-field.js';
export const artGLSL = `
uniform vec3 uGroundTint,uEnvironmentTint,uArtLightColor,uArtLightPosition;
uniform vec2 uArtLightSize;
uniform float uGroundContrast,uRimWetness,uGroundSaturation,uEnvironmentSaturation,uEnvironmentGain,uEnvironmentRotation,uArtLightPower,uCanopy,uVignette,uEaves,uWaterLevel;
float artGroundShade(vec2 p){
 float leaves=sin(p.x*1.6+p.y*.8)*sin(p.y*2.7-p.x*.5)*.5+.5;
 float penumbra=smoothstep(.28,.8,leaves)*smoothstep(-1.7,1.8,-p.x+p.y*.6);
 float vignette=1.-uVignette*smoothstep(.8,4.2,length(p*vec2(.85,1.)));
 float spill=exp(-dot(p-uArtLightPosition.xz,p-uArtLightPosition.xz)/3.2)*min(uArtLightPower*.008,.18);
 float shelter=1.-smoothstep(-.90,-.60,p.x+p.y*.25);
 return (1.-uCanopy*penumbra)*(1.-uEaves*shelter*.15)*vignette+spill;
}
vec3 reflectedArtLight(vec3 ray,vec3 p){
 float t=(uArtLightPosition.y-p.y)/max(ray.y,.001);
 vec2 hit=p.xz+ray.xz*t-uArtLightPosition.xz;
 vec2 q=abs(hit)-uArtLightSize;
 float card=exp(-dot(max(q,vec2(0.)),max(q,vec2(0.)))/.016);
 float mullion=1.-.78*exp(-pow(hit.x/.020,2.));
 float crossbar=1.-.60*exp(-pow((hit.y+.045)/.025,2.));
 float unequal=mix(.55,1.,smoothstep(-.015,.025,hit.x));
 float foliage=1.-.35*exp(-pow((hit.x+.09+sin(hit.y*8.)*.028)/.033,2.));
 return uArtLightColor*uArtLightPower*card*mullion*crossbar*unequal*foliage;
}
`;
export const terrainGLSL = `
float basin(vec2 p){
 float a=atan(p.y/1.18,p.x/1.95);
 float r=1.+.10*sin(a*3.+.7)+.055*sin(a*5.-1.1)+.024*sin(a*9.+.2);
 float d=(length(p/vec2(1.95,1.18))-r)*1.3+.021*sin(p.x*16.+p.y*7.)*sin(p.y*13.-p.x*6.);
 return .038*tanh(d*2.7);
}
vec2 surfaceUV(vec2 p){return vec2(p.x,-p.y)/8.+.5;}
float groundHeight(vec2 p){return basin(p)+(texture2D(uHeight,surfaceUV(p)*uRepeat).r-.5)*uRelief;}
`;
export const waterVertex = `
uniform sampler2D uWave,uHeight;uniform float uWaveStrength,uTime,uRepeat,uRelief,uWaterLevel;varying vec3 vWorld;varying vec2 vWaterUv;varying vec4 vScreen;
${terrainGLSL}
${windGLSL}
void main(){
 vWaterUv=uv;vec3 p=position;p.y+=(texture2D(uWave,uv).r-.5)*.012*uWaveStrength;
 if(uWind.x>0.)p.y+=windSurface(p.xz,uTime,max(0.,uWaterLevel-groundHeight(p.xz))).x;
 vWorld=(modelMatrix*vec4(p,1.)).xyz;vScreen=projectionMatrix*viewMatrix*vec4(vWorld,1.);gl_Position=vScreen;
}`;
export const waterFragment = `
uniform sampler2D uWave,uGround,uDepth,uEnvironment,uHeight;
uniform vec2 uResolution;uniform float uNear,uFar,uTime,uRepeat,uRelief,uEnvironmentReady,uWaveStrength;
varying vec3 vWorld;varying vec2 vWaterUv;varying vec4 vScreen;
${terrainGLSL}
${artGLSL}
${windGLSL}
float perspectiveDepth(float d){return uNear*uFar/((uFar-uNear)*d-uFar);}
vec3 environment(vec3 dir){
 vec2 uv=vec2((atan(dir.z,dir.x)+uEnvironmentRotation)*.15915494+.5,asin(clamp(dir.y,-1.,1.))*.31830989+.5);
 uv.x=fract(uv.x);vec2 spread=vec2(.0014,.0024);
 vec3 photo=texture2D(uEnvironment,uv).rgb*.36;
 photo+=(texture2D(uEnvironment,uv+vec2(spread.x,0.)).rgb+texture2D(uEnvironment,uv-vec2(spread.x,0.)).rgb)*.12;
 photo+=(texture2D(uEnvironment,uv+vec2(0.,spread.y)).rgb+texture2D(uEnvironment,uv-vec2(0.,spread.y)).rgb)*.12;
 photo+=(texture2D(uEnvironment,uv+spread).rgb+texture2D(uEnvironment,uv-spread).rgb)*.08;
 photo=mix(vec3(dot(photo,vec3(.2126,.7152,.0722))),photo,uEnvironmentSaturation)*uEnvironmentTint*uEnvironmentGain;
 return mix(mix(vec3(.17,.22,.25),vec3(1.1,1.25,1.35),smoothstep(-.1,.85,dir.y)),photo,uEnvironmentReady);
}
void main(){
 float terrain=groundHeight(vWorld.xz),depth=max(0.,uWaterLevel-terrain);
 if(depth<.00025)discard;
 vec4 wave=texture2D(uWave,vWaterUv);
 vec2 slopes=(wave.gb-.5)*.22*uWaveStrength;
 slopes+=windSurface(vWorld.xz,uTime,depth).yz;
 // Sub-millimetre capillary motion, suppressed at contact with the ground.
 float edge=smoothstep(0.,.007,depth);
 slopes+=vec2(sin(vWorld.x*79.+vWorld.z*43.+uTime*9.),cos(vWorld.z*86.-vWorld.x*49.-uTime*7.))*.0005*edge;
 vec3 N=normalize(vec3(-slopes.x,1.,-slopes.y));vec3 V=normalize(cameraPosition-vWorld);
 float cosine=max(0.,dot(N,V));float fresnel=.02037+.97963*pow(1.-cosine,5.);
 vec2 screen=vScreen.xy/vScreen.w*.5+.5;
 vec3 viewSlope=mat3(viewMatrix)*vec3(-slopes.x,0.,-slopes.y);
 vec2 refractedUV=clamp(screen+viewSlope.xy*min(depth*.9,.023)/max(cosine,.25),vec2(.002),vec2(.998));
 float sceneZ=perspectiveDepth(texture2D(uDepth,refractedUV).r);
 float waterZ=(viewMatrix*vec4(vWorld,1.)).z;
 if(sceneZ>waterZ-.001)refractedUV=screen;
 vec3 bottom=texture2D(uGround,refractedUV).rgb;
 float travel=depth/max(cosine,.2);vec3 transmission=exp(-vec3(2.8,1.35,.8)*travel);
 vec3 ray=reflect(-V,N);
 vec3 reflected=environment(ray)+reflectedArtLight(ray,vWorld);
 if(uEaves>.5){
  vec2 roofHit=vWorld.xz+ray.xz*(2.5-vWorld.y)/max(ray.y,.05);
  float roof=1.-smoothstep(-.73,-.68,roofHit.x+roofHit.y*.25);
  reflected=mix(reflected,vec3(.065,.075,.085)*uEnvironmentGain,roof*.96);
 }
 // A shallow water body remains clear; absorption is metre based, never a blue fill.
 vec3 color=bottom*transmission*(1.-fresnel)+reflected*fresnel;
 color+=vec3(.10,.15,.14)*(1.-transmission)*.08;
 // Gentle contact interpolation stops the water plane from becoming a cutout.
 color=mix(bottom,color,smoothstep(.00025,.010,depth));
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
