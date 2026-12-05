"""EGL diagnostic of the actual Three material/water shaders and geometry.
Not browser QA: no PMREM indirect ground lighting, droplets, UI or audio.
"""
from pathlib import Path
setup=Path('tests/shader_check.py').read_text().split("text=Path('core/water-gl.js')")[0]
exec(setup.replace('(0x3057,16,0x3056,16,0x3038)','(0x3057,1200,0x3056,800,0x3038)'))
import numpy as np, math, sys
from PIL import Image
F=C.c_float
# Reuse raw GLES bindings from the earlier diagnostic, without running it.
api=Path('tests/render_offline.py').read_text();exec(api[api.index('genTex='):api.index('sim=program')])
createP=bind(g,'glCreateProgram',U,[]);attach=bind(g,'glAttachShader',None,[U,U]);link=bind(g,'glLinkProgram',None,[U]);getP=bind(g,'glGetProgramiv',None,[U,U,C.POINTER(I)]);logP=bind(g,'glGetProgramInfoLog',None,[U,I,C.POINTER(I),C.c_char_p])
root=Path('tests/output/puddle3d');M=json.loads((root/'matrices.json').read_text());look=M['look'];W=int(os.environ.get('RAIN_RENDER_WIDTH','1200'));H=round(W/1.5)
mat4=bind(g,'glUniformMatrix4fv',None,[I,I,U,C.POINTER(F)]);mat3=bind(g,'glUniformMatrix3fv',None,[I,I,U,C.POINTER(F)]);glEnable=bind(g,'glEnable',None,[U]);glDisable=bind(g,'glDisable',None,[U]);depthFunc=bind(g,'glDepthFunc',None,[U]);drawElements=bind(g,'glDrawElements',None,[U,I,U,ptr]);genVao=bind(g,'glGenVertexArrays',None,[I,C.POINTER(U)]);bindVao=bind(g,'glBindVertexArray',None,[U]);glClearDepth=bind(g,'glClearDepthf',None,[F])
def compile_program(name):
 shaders=[]
 for ext,kind in [('vert',0x8B31),('frag',0x8B30)]:
  shader=create(kind);src=C.c_char_p((root/(name+'.'+ext)).read_bytes());source(shader,1,C.byref(src),None);compile(shader);ok=I();get(shader,0x8B81,C.byref(ok));buf=C.create_string_buffer(24000);log(shader,24000,None,buf);assert ok.value,buf.value.decode();shaders.append(shader)
 p=createP()
 for shader in shaders:attach(p,shader)
 link(p);ok=I();getP(p,0x8B82,C.byref(ok));buf=C.create_string_buffer(24000);logP(p,24000,None,buf);assert ok.value,buf.value.decode();return p
pg=compile_program('ground');pw=compile_program('water');pl=compile_program('leaf') if look.get('leaf') else None;print('Actual ground/water shaders compile and link; leaf:',bool(pl))
def loc(p,n):return uniformLoc(p,n.encode())
def sampler(p,n,tex,unit):active(0x84C0+unit);bindTex(0x0DE1,tex);ui(loc(p,n),unit)
def texmap(name,color=False):
 im=Image.open('assets/puddle3d/'+name+'.webp').convert('RGBA').transpose(Image.Transpose.FLIP_TOP_BOTTOM);t=texture(*im.size);bindTex(0x0DE1,t);raw=C.create_string_buffer(im.tobytes());texImage(0x0DE1,0,0x8C43 if color else 0x8058,*im.size,0,0x1908,0x1401,raw);texParam(0x0DE1,0x2802,0x2901);texParam(0x0DE1,0x2803,0x2901);bind(g,'glGenerateMipmap',None,[U])(0x0DE1);texParam(0x0DE1,0x2801,0x2703);return t
def create_fbo(floating):
 color=texture(W,H,floating=floating);depth=U();genTex(1,C.byref(depth));bindTex(0x0DE1,depth);texImage(0x0DE1,0,0x81A6,W,H,0,0x1902,0x1405,None)
 for k,v in [(0x2801,0x2600),(0x2800,0x2600),(0x2802,0x812F),(0x2803,0x812F)]:texParam(0x0DE1,k,v)
 f=U();genFbo(1,C.byref(f));bindFbo(0x8D40,f);attachTex(0x8D40,0x8CE0,0x0DE1,color,0);attachTex(0x8D40,0x8D00,0x0DE1,depth,0);assert checkFbo(0x8D40)==0x8CD5;return f.value,color,depth.value
refraction,colorTex,depthTex=create_fbo(True);final,_,_=create_fbo(False)
M=json.loads((root/'matrices.json').read_text());look=M['look'];ground=look['ground'];profile={'asphalt':(3,.012,.65,.39),'concrete':(2,.009,.55,.47),'pavers':(2,.028,.65,.38)}[ground]
color=texmap(ground+'-color',True);normalTex=texmap(ground+'-normal');rough=texmap(ground+'-rough');height=texmap(ground+'-height');wet=texture(1,1,bytes([40,40,40,255]));waves=texture(160,160,np.fromfile(root/'waves-float.bin',np.float32).astype(np.float16).tobytes(),True)
if look.get('wetting'):
 wetM=json.loads((root/'wetness.json').read_text());wetA=np.fromfile(root/'wetness.bin',np.uint8);wetRGBA=np.stack([wetA,wetA,wetA,np.full_like(wetA,255)],axis=-1);wet=texture(wetM['width'],wetM['height'],wetRGBA.tobytes())
hdrSize=json.loads((root/'hdr.json').read_text());hdr=np.fromfile(root/'hdr.bin',np.float32).reshape(hdrSize['height'],hdrSize['width'],4);hdr=np.flip(hdr,axis=0).astype(np.float16);env=texture(hdrSize['width'],hdrSize['height'],hdr.tobytes(),True)
M=json.loads((root/'matrices.json').read_text());identity=np.identity(4,dtype=np.float32).flatten();views=M['view'];projection=M['projection']
def uniforms(p,water=False):
 use(p);model=identity.copy();model[13]=look.get('waterLevel',0)+.0005 if water else 0
 for key,value in [('modelMatrix',model),('viewMatrix',views),('modelViewMatrix',views),('projectionMatrix',projection)]:mat4(loc(p,key),1,0,(F*16)(*value))
 mat3(loc(p,'normalMatrix'),1,0,(F*9)(*M['normal']));u3(loc(p,'cameraPosition'),*M['camera']);ui(loc(p,'isOrthographic'),0);u1(loc(p,'toneMappingExposure'),look['exposure'])
 for key,value in [('uGroundTint',look['groundTint']),('uEnvironmentTint',look['environmentTint']),('uArtLightColor',look['lightColor']),('uArtLightPosition',look['lightPosition'])]:u3(loc(p,key),*value)
 u2(loc(p,'uArtLightSize'),*look['lightSize'])
 wind=look.get('wind',{});bind(g,'glUniform4f',None,[I,F,F,F,F])(loc(p,'uWind'),wind.get('amplitude',0),wind.get('angle',0),wind.get('wavelength',.32),wind.get('period',12))
 for key,value in [('uGroundContrast',look.get('groundContrast',.72)),('uRimWetness',.12 if look.get('wetting') else .94),('uGroundSaturation',look['saturation']),('uEnvironmentGain',look['environmentGain']),('uEnvironmentSaturation',look.get('environmentSaturation',1)),('uEnvironmentRotation',look['environmentRotation']),('uArtLightPower',look['lightPower']),('uCanopy',look['canopy']),('uVignette',look['vignette']),('uEaves',1 if look.get('pattern')=='eaves' else 0),('uWaterLevel',look.get('waterLevel',0))]:u1(loc(p,key),value)
 if water:
  for unit,(key,t) in enumerate([('uWave',waves),('uGround',colorTex),('uDepth',depthTex),('uEnvironment',env),('uHeight',height)]):sampler(p,key,t,unit)
  for key,v in [('uRepeat',8/profile[0]),('uRelief',profile[1]),('uNear',.05),('uFar',35),('uTime',look.get('captureTime',4)),('uEnvironmentReady',1),('uWaveStrength',look.get('waveStrength',1))]:u1(loc(p,key),v)
  u2(loc(p,'uResolution'),W,H)
 else:
  for unit,(key,t) in enumerate([('map',color),('normalMap',normalTex),('roughnessMap',rough),('displacementMap',height),('uWet',wet)]):sampler(p,key,t,unit)
  rep=8/profile[0]
  for key in ['mapTransform','normalMapTransform','roughnessMapTransform','displacementMapTransform']:mat3(loc(p,key),1,0,(F*9)(rep,0,0,0,rep,0,0,0,1))
  ns=profile[2]*(1 if look['id']=='study' else look.get('normalScale',.36));u2(loc(p,'normalScale'),ns,ns);u3(loc(p,'diffuse'),1,1,1);u3(loc(p,'emissive'),0,0,0);u3(loc(p,'ambientLightColor'),.045,.045,.045)
  for key,v in [('roughness',.92),('metalness',0),('opacity',1),('uDarken',profile[3]),('displacementScale',profile[1]),('displacementBias',-profile[1]/2)]:u1(loc(p,key),v)
  u3(loc(p,'directionalLights[0].direction'),*M['light']);u3(loc(p,'directionalLights[0].color'),*[v*look['sunPower'] for v in look['sun']])
  u3(loc(p,'hemisphereLights[0].direction'),*M['hemi']);u3(loc(p,'hemisphereLights[0].skyColor'),*[v*look['skyPower'] for v in look['sky']]);u3(loc(p,'hemisphereLights[0].groundColor'),*[v*look['skyPower'] for v in look['groundLight']])
def mesh(p,name):
 vao=U();genVao(1,C.byref(vao));bindVao(vao)
 for key,dim in [('position',3),('normal',3),('uv',2),('color',3)]:
  a=getAttrib(p,key.encode())
  if a<0:continue
  data=(root/(name+'-'+key+'.bin')).read_bytes();buf=U();genBuffer(1,C.byref(buf));bindBuffer(0x8892,buf);bufferData(0x8892,len(data),C.create_string_buffer(data),0x88E4);enable(a);attrib(a,dim,0x1406,0,0,None)
 index=(root/(name+'-index.bin')).read_bytes();buf=U();genBuffer(1,C.byref(buf));bindBuffer(0x8893,buf);bufferData(0x8893,len(index),C.create_string_buffer(index),0x88E4);return vao.value,len(index)//4
vg,ng=mesh(pg,'ground');vw,nw=mesh(pw,'water')
if pl:vl,nl=mesh(pl,'leaf');leafM=json.loads((root/'leaf-matrices.json').read_text())
def draw_leaf(toned):
 if not pl:return
 use(pl)
 for key,value in [('modelMatrix',leafM['model']),('modelViewMatrix',leafM['modelView']),('viewMatrix',views),('projectionMatrix',projection)]:mat4(loc(pl,key),1,0,(F*16)(*value))
 mat3(loc(pl,'normalMatrix'),1,0,(F*9)(*leafM['normal']));u3(loc(pl,'cameraPosition'),*M['camera']);u1(loc(pl,'toneMappingExposure'),look['exposure']);u1(loc(pl,'uApplyTone'),toned)
 for key,v in [('uLeafSkyColor',look['sky']),('uLeafGroundColor',look['groundLight']),('uLeafSunColor',look['sun']),('uLeafSunDirection',[-3,6,-2])]:u3(loc(pl,key),*v)
 u1(loc(pl,'uLeafSkyPower'),look['skyPower']);u1(loc(pl,'uLeafSunPower'),look['sunPower']);bindVao(vl);drawElements(4,nl,0x1405,None)
glEnable(0x0B71);depthFunc(0x0203);glClearDepth(1);viewport(0,0,W,H)
for f,toned in [(refraction,0),(final,1)]:
 bindFbo(0x8D40,f);clearColor(.135,.162,.153,1);clear(0x4000|0x0100);uniforms(pg);u1(loc(pg,'uApplyTone'),toned);bindVao(vg);drawElements(4,ng,0x1405,None);assert err()==0,'ground render failed'
 if toned==0:draw_leaf(0)
uniforms(pw,True);bindVao(vw);drawElements(4,nw,0x1405,None);assert err()==0,'water render failed'
draw_leaf(1);assert err()==0,'leaf render failed'
if '--falling' in sys.argv:
 rain=json.loads((root/'rain.json').read_text());pr=compile_program('rain');use(pr)
 for key,value in [('modelMatrix',identity),('modelViewMatrix',views),('viewMatrix',views),('projectionMatrix',projection)]:mat4(loc(pr,key),1,0,(F*16)(*value))
 u3(loc(pr,'diffuse'),*rain.get('color',[1,1,1]));u1(loc(pr,'opacity'),rain.get('opacity',1))
 u3(loc(pr,'uRainSky'),*look['sky']);u1(loc(pr,'uRainLight'),look['skyPower']);u1(loc(pr,'toneMappingExposure'),look['exposure']);u2(loc(pr,'uRainResolution'),W,H)
 rv=U();genVao(1,C.byref(rv));bindVao(rv);data=(root/'rain-position.bin').read_bytes();rb=U();genBuffer(1,C.byref(rb));bindBuffer(0x8892,rb);bufferData(0x8892,len(data),C.create_string_buffer(data),0x88E4);a=getAttrib(pr,b'position');enable(a);attrib(a,3,0x1406,0,0,None)
 if rain.get('ribbons'):
  for name,dim in [('rainUv',2),('rainRadius',1)]:
   path='rain-uv.bin' if name=='rainUv' else 'rain-radius.bin';data=(root/path).read_bytes();buf=U();genBuffer(1,C.byref(buf));bindBuffer(0x8892,buf);bufferData(0x8892,len(data),C.create_string_buffer(data),0x88E8);a=getAttrib(pr,name.encode());enable(a);attrib(a,dim,0x1406,0,0,None)
   if name=='rainRadius':rr=buf
 glEnable(0x0BE2);bind(g,'glBlendFunc',None,[U,U])(0x0302,0x0303);bind(g,'glDepthMask',None,[U])(0)
 bind(g,'glDrawArrays',None,[U,I,I])(4 if rain.get('ribbons') else 0x0001,0,rain['count']*(6 if rain.get('ribbons') else 2));assert err()==0,'falling-rain render failed'
 glDisable(0x0BE2);bind(g,'glDepthMask',None,[U])(1)
 print('Actual falling-rain geometry and runtime shaders rendered:',rain)
pixels=(C.c_ubyte*(W*H*4))();read(0,0,W,H,0x1908,0x1401,pixels);assert err()==0
suffix=('-stage-'+str(round(look['stage']*100))) if look.get('stage') is not None else '';out=root/(look['id']+suffix+('-falling' if '--falling' in sys.argv else '')+'-egl.png');Image.frombytes('RGBA',(W,H),bytes(pixels)).transpose(Image.Transpose.FLIP_TOP_BOTTOM).save(out);print('Rendered',out)

if '--falling' in sys.argv:
 import subprocess
 seq=root/'falling-sequence';sequence=json.loads((seq/'manifest.json').read_text());movie=root/(look['id']+'-falling.mp4')
 process=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgba','-s',f'{W}x{H}','-r',str(sequence['fps']),'-i','-','-vf','vflip','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',str(movie)],stdin=subprocess.PIPE)
 for n,frame in enumerate(sequence['frames']):
  values=np.fromfile(seq/f'wave-{n}.bin',np.float32).astype(np.float16);raw=C.create_string_buffer(values.tobytes());active(0x84C0);bindTex(0x0DE1,waves);texImage(0x0DE1,0,0x881A,160,160,0,0x1908,0x140B,raw)
  bindFbo(0x8D40,final);glEnable(0x0B71);clearColor(.135,.162,.153,1);clear(0x4000|0x0100);uniforms(pg);u1(loc(pg,'uApplyTone'),1);bindVao(vg);drawElements(4,ng,0x1405,None)
  uniforms(pw,True);u1(loc(pw,'uTime'),frame['time']);bindVao(vw);drawElements(4,nw,0x1405,None)
  use(pr);bindVao(rv);bindBuffer(0x8892,rb);data=(seq/f'rain-{n}.bin').read_bytes();bufferData(0x8892,len(data),C.create_string_buffer(data),0x88E8)
  if rain.get('ribbons'):
   bindBuffer(0x8892,rr);data=(seq/f'radius-{n}.bin').read_bytes();bufferData(0x8892,len(data),C.create_string_buffer(data),0x88E8)
  glEnable(0x0BE2);bind(g,'glDepthMask',None,[U])(0);bind(g,'glDrawArrays',None,[U,I,I])(4 if rain.get('ribbons') else 0x0001,0,frame['count']*(6 if rain.get('ribbons') else 2));glDisable(0x0BE2);bind(g,'glDepthMask',None,[U])(1)
  read(0,0,W,H,0x1908,0x1401,pixels);assert err()==0;process.stdin.write(bytes(pixels))
 process.stdin.close();assert process.wait()==0;print('Saved actual trajectory/water diagnostic',movie)

if '--sequence' in sys.argv:
 import subprocess
 from PIL import ImageDraw
 seq=root/'sequence';meta=json.loads((seq/'manifest.json').read_text());assert meta['look']==look['id'],'Sequence/preset mismatch';destination=Path('docs/puddle3d/looks/'+look['motion']);destination.parent.mkdir(parents=True,exist_ok=True)
 process=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgba','-s',f'{W}x{H}','-r',str(meta['fps']),'-i','-','-vf','vflip','-c:v','libx264','-preset','veryfast','-crf','24','-pix_fmt','yuv420p','-movflags','+faststart',str(destination)],stdin=subprocess.PIPE)
 picks={round(i*(meta["frames"]-1)/5) for i in range(6)};images=[];previous=None;changes=[];baseLook=dict(look)
 for frame in range(meta['frames']):
  values=np.fromfile(seq/f'wave-{frame:04d}.bin',np.float32).astype(np.float16);raw=C.create_string_buffer(values.tobytes());active(0x84C0);bindTex(0x0DE1,waves);texImage(0x0DE1,0,0x881A,160,160,0,0x1908,0x140B,raw)
  if meta.get('lighting'):look={**baseLook,**meta['lighting'][frame]}
  # Changing illumination must refresh the linear refraction prepass as well.
  for target,toned in ([(refraction,0),(final,1)] if meta.get('lighting') else [(final,1)]):
   bindFbo(0x8D40,target);clearColor(.135,.162,.153,1);clear(0x4000|0x0100);uniforms(pg);u1(loc(pg,'uApplyTone'),toned);bindVao(vg);drawElements(4,ng,0x1405,None)
   if toned==0:draw_leaf(0)
  uniforms(pw,True);u1(loc(pw,'uTime'),meta['start']+(frame+1)/meta['fps']);bindVao(vw);drawElements(4,nw,0x1405,None);draw_leaf(1);read(0,0,W,H,0x1908,0x1401,pixels);assert err()==0
  rawbytes=bytes(pixels);process.stdin.write(rawbytes)
  arr=np.frombuffer(rawbytes,np.uint8).astype(np.float32)
  if previous is not None:changes.append(float(np.mean(np.abs(arr-previous))))
  previous=arr
  if frame in picks:
   im=Image.frombytes('RGBA',(W,H),rawbytes).transpose(Image.Transpose.FLIP_TOP_BOTTOM).convert('RGB');im.thumbnail((480,320));images.append((frame,im))
 process.stdin.close();assert process.wait()==0
 sheet=Image.new('RGB',(1440,700),'#152025');drawSheet=ImageDraw.Draw(sheet)
 for index,(frame,im) in enumerate(images):
  x=(index%3)*480;y=(index//3)*350;sheet.paste(im,(x,y));drawSheet.text((x+12,y+326),f'{frame/meta["fps"]:.2f}s - EGL motion diagnostic',fill='#d2d7ce')
 sheet.save(root/(look['id']+'-contact-sheet.jpg'),quality=90)
 (root/(look['id']+'-motion-check.json')).write_text(json.dumps({'frames':meta['frames'],'duration':meta['duration'],'mean_absolute_frame_change':sum(changes)/len(changes),'maximum_frame_change':max(changes),'renderer':'EGL offline','browser_verified':False},indent=2)+'\n')
 print('Motion diagnostic:',destination, 'bytes',destination.stat().st_size)
