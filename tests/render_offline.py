"""Render the actual water shaders against actual generated plates via EGL.
Diagnostic fixture, not a browser screenshot or a claim about UI rendering.
"""
exec(open('tests/shader_check.py').read().replace('(0x3057,16,0x3056,16,0x3038)','(0x3057,960,0x3056,640,0x3038)'))
from PIL import Image
import random, math
random.seed(24)
F=C.c_float
# GLES functions used by the same passes as WaterGL.
genTex=bind(g,'glGenTextures',None,[I,C.POINTER(U)]);bindTex=bind(g,'glBindTexture',None,[U,U]);texImage=bind(g,'glTexImage2D',None,[U,I,I,I,I,I,U,U,ptr]);texParam=bind(g,'glTexParameteri',None,[U,U,I]);active=bind(g,'glActiveTexture',None,[U])
genFbo=bind(g,'glGenFramebuffers',None,[I,C.POINTER(U)]);bindFbo=bind(g,'glBindFramebuffer',None,[U,U]);attachTex=bind(g,'glFramebufferTexture2D',None,[U,U,U,U,I]);checkFbo=bind(g,'glCheckFramebufferStatus',U,[U]);viewport=bind(g,'glViewport',None,[I,I,I,I]);clearColor=bind(g,'glClearColor',None,[F,F,F,F]);clear=bind(g,'glClear',None,[U]);use=bind(g,'glUseProgram',None,[U]);draw=bind(g,'glDrawArrays',None,[U,I,I]);uniformLoc=bind(g,'glGetUniformLocation',I,[U,C.c_char_p]);u1=bind(g,'glUniform1f',None,[I,F]);ui=bind(g,'glUniform1i',None,[I,I]);u2=bind(g,'glUniform2f',None,[I,F,F]);u3=bind(g,'glUniform3f',None,[I,F,F,F]);u4=bind(g,'glUniform4fv',None,[I,I,C.POINTER(F)])
genBuffer=bind(g,'glGenBuffers',None,[I,C.POINTER(U)]);bindBuffer=bind(g,'glBindBuffer',None,[U,U]);bufferData=bind(g,'glBufferData',None,[U,C.c_ssize_t,ptr,U]);enable=bind(g,'glEnableVertexAttribArray',None,[U]);attrib=bind(g,'glVertexAttribPointer',None,[U,I,U,U,I,ptr]);getAttrib=bind(g,'glGetAttribLocation',I,[U,C.c_char_p]);read=bind(g,'glReadPixels',None,[I,I,I,I,U,U,ptr]);err=bind(g,'glGetError',U,[])
def texture(w,h,data=None, floating=False):
 t=U();genTex(1,C.byref(t));bindTex(0x0DE1,t);texParam(0x0DE1,0x2801,0x2601);texParam(0x0DE1,0x2800,0x2601);texParam(0x0DE1,0x2802,0x812F);texParam(0x0DE1,0x2803,0x812F)
 raw=C.create_string_buffer(data) if data else None
 texImage(0x0DE1,0,0x881A if floating else 0x8058,w,h,0,0x1908,0x140B if floating else 0x1401,raw);return t.value
def imageTex(name):
 im=Image.open('tests/output/'+name+'.png').convert('RGBA');return texture(*im.size,im.tobytes())
def fbo(tex):
 f=U();genFbo(1,C.byref(f));bindFbo(0x8D40,f);attachTex(0x8D40,0x8CE0,0x0DE1,tex,0);assert checkFbo(0x8D40)==0x8CD5;clearColor(0,0,0,1);clear(0x4000);return f.value
def program(v,f):
 p=createP();attach(p,compiled[v]);attach(p,compiled[f]);link(p);return p
sim=program('QUAD_VERT','SIM_FRAG');render=program('QUAD_VERT','RENDER_FRAG')
fixture=json.loads(Path('tests/output/material-fixture.json').read_text()) if Path('tests/output/material-fixture.json').exists() else {}
b=U();genBuffer(1,C.byref(b));bindBuffer(0x8892,b);verts=(F*6)(-1,-1,3,-1,-1,3);bufferData(0x8892,C.sizeof(verts),verts,0x88E4)
def quad(p):
 use(p);a=getAttrib(p,b'aPos');bindBuffer(0x8892,b);enable(a);attrib(a,2,0x1406,0,0,None)
def loc(p,n):return uniformLoc(p,n.encode())
def sampler(p,n,tex,unit):
 active(0x84C0+unit);bindTex(0x0DE1,tex);ui(loc(p,n),unit)
sw,sh=326,218
states=[texture(sw,sh,floating=True),texture(sw,sh,floating=True)];fbos=[fbo(t) for t in states]
bg,env,mask=map(imageTex,['background','environment','mask']);current=0
maskImage=Image.open('tests/output/mask.png').convert('RGBA')
for frame in range(240):
 quad(sim);viewport(0,0,sw,sh);u2(loc(sim,'uTexel'),1/sw,1/sh);u2(loc(sim,'uSize'),sw,sh);u1(loc(sim,'uTension'),.38);u1(loc(sim,'uDamping'),.989)
 sampler(sim,'uState',states[current],0);sampler(sim,'uMask',mask,1)
 drops=[]
 if random.random()<.8:
  x,y=random.random(),random.random()
  if maskImage.getpixel((int(x*959),int(y*639)))[0]>100:drops=[x,y,.004*sh,-random.uniform(.047,.085)]
 ui(loc(sim,'uDropCount'),len(drops)//4)
 if drops:u4(loc(sim,'uDrops[0]'),1,(F*4)(*drops))
 bindFbo(0x8D40,fbos[1-current]);draw(4,0,3);current=1-current
assert err()==0,'simulation GL error'
bindFbo(0x8D40,fbos[current]);field=(F*(sw*sh*4))();read(0,0,sw,sh,0x1908,0x1406,field);assert err()==0
assert all(math.isfinite(v) for v in field),'nonfinite wave field'
print('Wave height min/max',min(field[0::4]),max(field[0::4]))
bindFbo(0x8D40,0);viewport(0,0,960,640);quad(render)
for n,v in {'uNormalScale':14,'uRefract':.03,'uDispersion':.03,'uReflect':1,'uF0':.18,'uEnvScale':.22,'uSpecPower':170,'uSpecIntensity':.45,'uCaustic':.25,'uExposure':1,'uRoughness':fixture.get('roughness',.22),'uTime':4}.items():u1(loc(render,n),v)
u2(loc(render,'uTexel'),1/sw,1/sh);u2(loc(render,'uEnvTile'),1,1);u2(loc(render,'uEnvOffset'),0,0)
for n,v in {'uViewDir':[0,.91,.41],'uLightDir':[-.4,-.66,.64],'uWaterTint':[.8,.85,.9],'uFlash':[0,0,0]}.items():
 if n in ['uViewDir','uLightDir']:
  length=math.sqrt(sum(x*x for x in v));v=[x/length for x in v]
 u3(loc(render,n),*v)
for unit,(name,t) in enumerate([('uState',states[current]),('uBackground',bg),('uEnv',env),('uMask',mask)]):sampler(render,name,t,unit)
draw(4,0,3);pixels=(C.c_ubyte*(960*640*4))();read(0,0,960,640,0x1908,0x1401,pixels);assert err()==0,'render GL error'
Image.frombytes('RGBA',(960,640),bytes(pixels)).transpose(Image.Transpose.FLIP_TOP_BOTTOM).save('tests/output/puddle-shader-offline.png')
print('PASS: actual shader render and finite wave field. Output tests/output/puddle-shader-offline.png')
