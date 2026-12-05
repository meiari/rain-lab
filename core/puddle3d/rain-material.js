/** Exposure-integrated, camera-facing rain ribbons. World-space widths retain
 * perspective; subpixel coverage avoids the driver's hard 1px GL_LINES floor.
 * This is a restrained optical approximation, not a fluid/caustic simulation. */
export const rainVertex = `
attribute vec2 rainUv;
attribute float rainRadius;
uniform vec2 uRainResolution;
varying vec2 vRainUv;
varying float vCoverage;
varying float vDistance;
void main(){
 vec4 center=modelViewMatrix*vec4(position,1.);
 vec2 along=(modelViewMatrix*vec4(0.,1.,0.,0.)).xy;
 along=normalize(along+vec2(.00001,0.));
 vec2 across=vec2(along.y,-along.x);
 float pixels=rainRadius*projectionMatrix[1][1]*uRainResolution.y/(2.*max(.05,-center.z));
 float aaPixels=max(.65,pixels);
 vCoverage=min(1.,pixels/aaPixels);
 center.xy+=across*rainUv.x*aaPixels*2.*max(.05,-center.z)/(projectionMatrix[1][1]*uRainResolution.y);
 vRainUv=rainUv;vDistance=-center.z;
 gl_Position=projectionMatrix*center;
}`;
export const rainFragment = `
uniform vec3 uRainSky;
uniform float uRainLight;
varying vec2 vRainUv;
varying float vCoverage;
varying float vDistance;
void main(){
 float across=exp(-3.5*vRainUv.x*vRainUv.x)*(1.-smoothstep(.72,1.,abs(vRainUv.x)));
 float ends=smoothstep(0.,.14,vRainUv.y)*(1.-smoothstep(.55,1.,vRainUv.y));
 // Reflected sky, with a narrow off-center glint rather than emissive white.
 float glint=exp(-36.*pow(vRainUv.x-.25,2.));
 vec3 radiance=uRainSky*(.32+1.15*glint)*uRainLight;
 float alpha=across*ends*vCoverage*.66*exp(-.025*max(0.,vDistance-2.));
 if(alpha<.002)discard;
 gl_FragColor=vec4(radiance,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
