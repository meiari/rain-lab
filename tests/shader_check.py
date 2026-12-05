"""Compile/link actual ES 3 shaders in a headless EGL context. Not browser QA."""
import ctypes as C, re, json, os
from pathlib import Path
os.environ.setdefault('EGL_PLATFORM', 'surfaceless')
e=C.CDLL('libEGL.so.1')
def bind(lib, name, restype, args):
 f=getattr(lib,name);f.restype=restype;f.argtypes=args;return f
ptr=C.c_void_p; I=C.c_int; U=C.c_uint
getDisplay=bind(e,'eglGetDisplay',ptr,[ptr]); initialize=bind(e,'eglInitialize',U,[ptr,C.POINTER(I),C.POINTER(I)])
d=getDisplay(None);major=I();minor=I();assert initialize(d,C.byref(major),C.byref(minor)), 'No EGL display'
assert bind(e,'eglBindAPI',U,[U])(0x30A0)
choose=bind(e,'eglChooseConfig',U,[ptr,C.POINTER(I),C.POINTER(ptr),I,C.POINTER(I)])
attrs=(I*11)(0x3033,1,0x3040,0x40,0x3024,8,0x3023,8,0x3022,8,0x3038);config=ptr();count=I()
assert choose(d,attrs,C.byref(config),1,C.byref(count)) and count.value
surface=bind(e,'eglCreatePbufferSurface',ptr,[ptr,ptr,C.POINTER(I)])(d,config,(I*5)(0x3057,16,0x3056,16,0x3038))
context=bind(e,'eglCreateContext',ptr,[ptr,ptr,ptr,C.POINTER(I)])(d,config,None,(I*3)(0x3098,3,0x3038))
assert context and bind(e,'eglMakeCurrent',U,[ptr,ptr,ptr,ptr])(d,surface,surface,context)
g=C.CDLL('libGL.so.1')
create=bind(g,'glCreateShader',U,[U]);source=bind(g,'glShaderSource',None,[U,I,C.POINTER(C.c_char_p),C.POINTER(I)]);compile=bind(g,'glCompileShader',None,[U]);get=bind(g,'glGetShaderiv',None,[U,U,C.POINTER(I)]);log=bind(g,'glGetShaderInfoLog',None,[U,I,C.POINTER(I),C.c_char_p])
text=Path('core/water-gl.js').read_text();shaders=dict(re.findall(r'const (\w+) = `([\s\S]*?)`;',text));compiled={}
for name in ['QUAD_VERT','SIM_FRAG','RENDER_FRAG','DROP_VERT','DROP_FRAG']:
 shader=create(0x8B31 if name.endswith('VERT') else 0x8B30);src=C.c_char_p(shaders[name].encode());source(shader,1,C.byref(src),None);compile(shader);ok=I();get(shader,0x8B81,C.byref(ok));buf=C.create_string_buffer(8192);log(shader,8192,None,buf)
 assert ok.value, name+': '+buf.value.decode();compiled[name]=shader
createP=bind(g,'glCreateProgram',U,[]);attach=bind(g,'glAttachShader',None,[U,U]);link=bind(g,'glLinkProgram',None,[U]);getP=bind(g,'glGetProgramiv',None,[U,U,C.POINTER(I)]);logP=bind(g,'glGetProgramInfoLog',None,[U,I,C.POINTER(I),C.c_char_p])
for v,f in [('QUAD_VERT','SIM_FRAG'),('QUAD_VERT','RENDER_FRAG'),('DROP_VERT','DROP_FRAG')]:
 p=createP();attach(p,compiled[v]);attach(p,compiled[f]);link(p);ok=I();getP(p,0x8B82,C.byref(ok));buf=C.create_string_buffer(8192);logP(p,8192,None,buf);assert ok.value,buf.value.decode()
getString=bind(g,'glGetString',C.c_char_p,[U])
print(json.dumps({'result':'PASS','compiled':list(compiled),'linked_programs':3,'renderer':getString(0x1F01).decode(),'version':getString(0x1F02).decode(),'limitation':'Offline EGL validation, not browser rendering or mobile performance validation'},indent=2))
