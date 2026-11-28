"""Build the low-poly coast and matching reduced-motion posters (python3, NumPy and Pillow)."""
import json
import math
import random
import struct
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / "assets/world/earth"
OUT.mkdir(parents=True, exist_ok=True)
rng = random.Random(48)
faces = defaultdict(list)
TAU = 2 * math.pi


def ring(group, x, z, levels, colors, sides=12, wobble=.10, turn=0):
    """Faceted strata with one consistent irregular contour from base to rim."""
    shape = [1 + rng.uniform(-wobble,wobble) for _ in range(sides)]
    loops = [[(x + math.cos(turn-i*TAU/sides)*rx*shape[i], y,
               z + math.sin(turn-i*TAU/sides)*rz*shape[i]) for i in range(sides)]
             for y,rx,rz in levels]
    for k,(low,high) in enumerate(zip(loops,loops[1:])):
        for i in range(sides):
            j=(i+1)%sides
            color=colors[min(k,len(colors)-1)]
            faces[group].append(([low[i],low[j],high[j]],color))
            faces[group].append(([low[i],high[j],high[i]],color))
    for i in range(sides):
        faces[group].append(([(x,levels[-1][0],z),loops[-1][i],loops[-1][(i+1)%sides]],colors[-1]))


def rock(group,x,y,z,r,height,color):
    ring(group,x,z,[(y,r*.74,r*.60),(y+height*.68,r,r*.76),(y+height,r*.58,r*.48)],[color],7,.19,rng.random())


def box(group,x,y,z,w,h,d,color):
    ring(group,x,z,[(y,w*.7071,d*.7071),(y+h,w*.7071,d*.7071)],[color],4,0,math.pi/4)


def seam(group,points,width,color):
    for a,b in zip(points,points[1:]):
        dx,dz=b[0]-a[0],b[2]-a[2]
        n=math.hypot(dx,dz)
        sx,sz=-dz*width/n,dx*width/n
        quad=[(p[0]+s*sx,p[1],p[2]+s*sz) for p,s in [(a,-1),(a,1),(b,1),(b,-1)]]
        faces[group].extend([(quad[:3],color),([quad[0],quad[2],quad[3]],color)])


# Basalt shelf, baked geological bands and the volcanic rim.
ring("Coast",0,0,[(-1.5,4.5,3),(-1.23,5.6,3.9),(-.9,5.85,4.12),(-.74,5.78,4.04),
                    (-.54,5.92,4.13),(-.13,5.83,4.08),(0,5.51,3.88)],
     ["#3e4046","#53545b","#bd896b","#625958","#796b63","#958477","#aa9985"],30,.055)
ring("Coast",-1.12,-.77,[(0,3.35,2.68),(.30,3.1,2.43),(.74,2.42,1.98),(1.34,1.96,1.46),
                          (2.28,1.15,.98),(2.72,1.04,.80),(2.73,.72,.54),(2.27,.48,.36)],
     ["#756c66","#83766d","#746b66","#655d5b","#514e51","#a28071","#634e4d","#ff9553"],16,.16)
lava=[(-1.28,2.74,-.04),(-1.10,2.34,.12),(-.90,1.94,.38),(-.95,1.48,.69),
      (-.53,1.08,.79),(-.42,.77,1.15),(.04,.48,1.24),(.48,.26,1.45),(1.2,.12,1.68)]
seam("Fire",lava,.085,"#cb6546")
seam("Fire",[(x,y+.023,z) for x,y,z in lava],.032,"#ffc06e")
for x,z,r,h in [(-3.4,1.22,.88,.72),(-4,-1.15,1,1.02),(2.15,-1.10,1.13,1.86),(2.86,-1.25,.78,1.15),
                 (-2.18,2.20,.61,.60),(3.94,.35,.62,.38),(1.25,2.52,.38,.31)]:
    rock("Coast",x,.015,z,r,h,"#756e69")
for _ in range(42):
    a=rng.random()*TAU
    k=rng.uniform(.70,.95)
    rock("Coast",5.3*k*math.cos(a),.007,3.6*k*math.sin(a),rng.uniform(.07,.24),rng.uniform(.04,.18),rng.choice(["#8e8276","#b3a18b","#776d64"]))
# A shallow cove and broken wave crests in the foreground.
ring("Water",1.38,1.36,[(.034,2.76,1.82),(.072,2.70,1.76),(.076,2.20,1.44),(.082,1.90,1.21)],
     ["#ddd0ac","#a9c7ad","#75b6aa","#59a49f"],24,.15)
for _ in range(14):
    x,z=rng.uniform(-.6,3.4),rng.uniform(.5,2.48)
    seam("Water",[(x,.092,z),(x+.22,.094,z-.04),(x+.38,.092,z-.03)],.016,"#bbdacc")
for x,z in [(.3,2.06),(2.55,1.27),(1.45,.69)]:
    rock("Reef",x,.13,z,.18,.12,"#cf9c72")
    faces["Reef"].append(([(x-.13,.19,z),(x-.37,.28,z-.05),(x-.32,.12,z+.02)],"#cb9774"))
for x,z in [(2.97,.55),(-.41,1.17),(1.15,2.64)]:
    for i in range(4):
        h=rng.uniform(.19,.48)
        ring("Reef",x+i*.11,z+rng.uniform(-.12,.14),[(.08,.09,.08),(.08+h,.06,.06)],["#c59177","#e3b296"],6)
# Rounded-eared otter on a stone beside the water.
rock("Companion",3.05,.08,1.68,.61,.25,"#b9a38b")
rock("Companion",3.04,.32,1.68,.30,.33,"#ab7658")
rock("Companion",3.19,.55,1.74,.24,.26,"#c28f67")
for x in (3.06,3.34):
    rock("Companion",x,.72,1.69,.073,.10,"#9c6e55")
for x in (3.14,3.32):
    rock("Companion",x,.68,1.89,.035,.04,"#39322f")
rock("Companion",3.23,.60,1.91,.095,.085,"#ddba94")
for x,z,h in [(-3.8,-1.3,1.6),(-3.25,-1.95,1.2),(-3.89,.03,1.15),(-2.8,1.53,.89),(3,-1.86,1.34),
              (3.62,-1.18,.98),(4,-.61,.66),(-.4,-2.57,1.2),(.51,-2.75,.8)]:
    ring("Forest",x,z,[(.02,.105,.105),(.48*h,.08,.08)],["#745d49"],6)
    for y,r in [(.26,.41),(.46,.34),(.66,.25)]:
        ring("Forest",x,z,[(y*h,r*h,r*h),((y+.43)*h,.025,.025)],["#52785f","#83a079"],7)
for x,z,scale in [(-2.8,1.18,.85),(-1.85,2.19,.74),(3.20,-.54,.83)]:
    s=scale
    box("Port",x,.03,z,.8*s,.76*s,.67*s,"#d6bd97")
    ring("Port",x,z,[(.74*s,.73*s,.59*s),(1.13*s,.17*s,.14*s)],["#6e737c"],4,0,math.pi/4)
    box("Port",x+.16*s,.19*s,z+.34*s,.19*s,.33*s,.04,"#e7ac69")
box("Station",-.29,.02,2.62,.64,.71,.54,"#d0c0a6")
rock("Station",-.29,.71,2.62,.45,.42,"#94a0ae")
# Separate landing set with a pale mineral shelf, glassy spires and a shuttle.
ring("Landing",0,0,[(-1.52,4.5,3),(-.9,5.7,3.87),(-.64,5.78,3.92),(-.52,5.7,3.86),(0,5.35,3.65)],
     ["#424859","#676179","#bca2a7","#877e94","#bdacb4"],26,.08)
for x,z,r,h in [(-2.4,-.6,.8,1.9),(-3.3,-.05,.49,1.18),(2.85,-1.25,.8,1.48),(3.1,-.4,.4,.82),(-1.7,1.5,.41,.60)]:
    ring("Landing",x,z,[(0,r,r*.7),(h*.68,r*.74,r*.54),(h,.065,.045)],["#988ca5","#c7b6cb"],6,.19)
for i in range(27):
    a=rng.random()*TAU
    rock("Landing",4.7*math.cos(a),.02,3*math.sin(a),rng.uniform(.09,.28),rng.uniform(.12,.3),"#a394a3")
for part in ["Shuttle"]:
    ring(part,.72,.72,[(.14,.42,.42),(.42,.65,.62),(1.46,.54,.50),(2.06,.075,.065)],
         ["#414b58","#e0cdab","#ebdfc8","#c6a786"],10)
    box(part,.73,.94,1.23,.38,.32,.055,"#668e9a")
    for side in (-1,1):
        box(part,.72+side*.74,.38,.74,.77,.10,.54,"#73829b")
        box(part,.72+side*.39,.03,.74,.09,.38,.10,"#555868")

def normal(verts):
    a,b,c=verts
    u=[b[i]-a[i] for i in range(3)]
    v=[c[i]-a[i] for i in range(3)]
    n=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
    length=math.sqrt(sum(x*x for x in n)) or 1
    return tuple(x/length for x in n)

def rgb(color):
    return tuple(int(color[i:i+2],16) for i in (1,3,5))

def glb():
    data=bytearray()
    doc=dict(asset={"version":"2.0"},scene=0,scenes=[{"nodes":[]}],nodes=[],meshes=[],bufferViews=[],accessors=[],
             materials=[{"doubleSided":True,"pbrMetallicRoughness":{"metallicFactor":0,"roughnessFactor":1}}])
    for name,tris in faces.items():
        xyz=[]; normals=[]; colors=[]
        for vertices,color in tris:
            xyz.extend(vertices); normals.extend([normal(vertices)]*3)
            colors.extend([tuple(((v/255+.055)/1.055)**2.4 if v/255>.04045 else v/3294.6 for v in rgb(color))]*3)
        attrs={}
        for key,attr in [("POSITION",xyz),("NORMAL",normals),("COLOR_0",colors)]:
            attrs[key]=len(doc["accessors"])
            offset=len(data)
            for vertex in attr: data.extend(struct.pack("<3f",*vertex))
            doc["bufferViews"].append(dict(buffer=0,byteOffset=offset,byteLength=len(data)-offset,target=34962))
            acc=dict(bufferView=len(doc["bufferViews"])-1,componentType=5126,count=len(attr),type="VEC3")
            if key=="POSITION":
                acc.update(min=list(map(min,zip(*attr))),max=list(map(max,zip(*attr))))
            doc["accessors"].append(acc)
        index=len(doc["meshes"])
        doc["meshes"].append({"primitives":[{"attributes":attrs,"material":0}]})
        doc["nodes"].append(dict(name=name,mesh=index));doc["scenes"][0]["nodes"].append(index)
    doc["buffers"]=[dict(byteLength=len(data))]
    head=json.dumps(doc,separators=(",",":")).encode()
    head+=b" "*(-len(head)%4)
    (OUT/"headland.glb").write_bytes(struct.pack("<4sII",b"glTF",2,len(head)+len(data)+28)
        +struct.pack("<I4s",len(head),b"JSON")+head+struct.pack("<I4s",len(data),b"BIN\0")+data)

# Orthographic illustration from the same triangles, for reduced motion and lost GL contexts.
def poster(name,parts,background):
    w,h=1080,780
    image=Image.new("RGB",(w,h),background)
    shadow=Image.new("RGBA",image.size)
    ImageDraw.Draw(shadow).ellipse((126,425,920,664),fill=(48,42,40,58))
    shadow=shadow.filter(ImageFilter.GaussianBlur(29))
    image.paste(shadow,mask=shadow.getchannel("A"))
    pixels=np.array(image)
    zbuffer=np.full((h,w),-np.inf)
    def project(v):
        x,y,z=v
        return (w*.5+78*(.91*x-.414*z), h*.49+78*(.219*x+.482*z-.849*y))
    for part in parts:
        for verts,color in faces[part]:
            n=normal(verts)
            (ax,ay),(bx,by),(cx,cy)=[project(v) for v in verts]
            area=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
            if abs(area)<.001: continue
            x0=max(0,math.floor(min(ax,bx,cx))); x1=min(w,math.ceil(max(ax,bx,cx))+1)
            y0=max(0,math.floor(min(ay,by,cy))); y1=min(h,math.ceil(max(ay,by,cy))+1)
            if x0>=x1 or y0>=y1: continue
            ys,xs=np.ogrid[y0:y1,x0:x1]
            u=((by-cy)*(xs+.5-cx)+(cx-bx)*(ys+.5-cy))/area
            v=((cy-ay)*(xs+.5-cx)+(ax-cx)*(ys+.5-cy))/area
            a,b,c=[.35*x+.53*y+.77*z for x,y,z in verts]
            depth=u*a+v*b+(1-u-v)*c
            target=zbuffer[y0:y1,x0:x1]
            mask=(u>=0)&(v>=0)&(u+v<=1)&(depth>target)
            target[mask]=depth[mask]
            light=.81+.30*max(0,-.61*n[0]+.74*n[1]+.31*n[2])
            pixels[y0:y1,x0:x1][mask]=[min(255,int(ch*light)) for ch in rgb(color)]
    Image.fromarray(pixels).resize((810,585),Image.Resampling.LANCZOS).save(OUT/(name+".jpg"),quality=88,optimize=True)

glb()
stages=[["Coast","Fire"],["Coast","Water"],["Coast","Water","Reef","Companion"]]
for group in ("Forest","Port","Station"): stages.append([*stages[-1],group])
for i,stage in enumerate(stages): poster("coast-"+str(i),stage,"#e8dfd1")
poster("landing",["Landing","Shuttle"],"#dfdbe3")
# Orbital cutaway: distant planet, scattered stars and photovoltaic wings.
for i in range(100):
    x,y,z=rng.uniform(-8,8),rng.uniform(-4,5),-3.2
    r=rng.uniform(.008,.033)
    faces["Flight"].append(([(x-r,y,z),(x,y+r,z),(x+r,y,z)],"#f6dcab"))
rock("Flight",-3.3,.9,-2.2,1.42,1.85,"#cfa990")
for vertices,color in faces["Shuttle"]:
    faces["Flight"].append(([(1.75*x,1.75*y-1,1.75*z) for x,y,z in vertices],color))
for side in [-1,1]:
    box("Flight",1.25+side*2.05,.16,1.26,2.25,.13,.99,"#5e77a0")
    for i in [-.6,0,.6]:
        box("Flight",1.25+side*2.05+i,.30,1.26,.035,.015,.98,"#b6b3b1")
poster("orbit",["Flight"],"#292d41")
