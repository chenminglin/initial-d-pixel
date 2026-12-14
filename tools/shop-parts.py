"""Generate the shop's transparent pixel atlas with the cars' voxel projector.

Run: python3 tools/shop-parts.py (NumPy + Pillow, same as garage.py).
Each item is sculpted with colored voxel layers, not rasterized from SVG.
"""
import json
import math
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from garage import color, project, wheel

ROOT = Path(__file__).resolve().parent.parent
CELL_W, CELL_H, COLUMNS = 44, 30, 8

def shade(c, f):
    return ''.join(f'{min(255, round(v * f)):02x}' for v in bytes.fromhex(c))

def rgb(n):
    return f'{n:06x}'

class Model:
    def __init__(self):
        self.v = np.zeros((46, 62, 136, 4), np.uint8)
        self.z, self.y, self.x = np.ogrid[:46, :62, :136]
        self.angle = .65

    def box(self, x, y, z, w, d, h, c):
        self.v[z:z+h, y:y+d, x:x+w] = color(c)

    def block(self, x, y, z, w, d, h, c):
        self.box(x, y, z, w, d, h, c)
        self.box(x+w-1, y, z, 1, d, h-1, shade(c, .61))
        self.box(x, y+d-1, z, w, 1, h-1, shade(c, .78))
        self.box(x, y, z+h-1, w, d, 1, shade(c, 1.18))
        if w > 3 and d > 3:
            self.box(x+1, y+d-1, z+h-2, w-2, 1, 1, shade(c, 1.08))

    def tube(self, x, y, z, length, rad, c, hollow=0):
        dy, dz = self.y - y, self.z - z
        # Axial facets lit from above, with a lighter front lip.
        r2 = dy*dy + dz*dz
        m = (self.x >= x) & (self.x < x+length) & (r2 <= rad*rad)
        for band, f in [(dz < -rad*.45,.58), ((dz >= -rad*.45) & (dz < 1),.79),
                        ((dz >= 1) & (dz < rad*.65),1.07), (dz >= rad*.65,1.32)]:
            self.v[m & band] = color(shade(c,f))
        face = m & (self.x >= x+length-2)
        self.v[face] = color(shade(c,1.34))
        if hollow:
            bore = r2 <= hollow*hollow
            self.v[m & bore & (self.x >= x+length-4)] = 0
            self.v[m & bore & (self.x == x+length-5)] = color('111a2c')

    def disk(self, x, y, z, depth, r, c, accent, teeth=0, hole=0):
        dx, dz = self.x - x, self.z - z
        d2 = dx*dx + dz*dz
        angle = np.arctan2(dz, dx)
        mask = (self.y >= y) & (self.y < y+depth) & (d2 <= r*r)
        if teeth:
            mask &= (d2 <= (r-2)**2) | (np.cos(teeth*angle) > .05)
        self.v[mask & (dz < 0)] = color(shade(c,.63))
        self.v[mask & (dz >= 0)] = color(shade(c,.94))
        self.v[mask & (self.y == y+depth-1)] = color(accent)
        if hole:
            self.v[mask & (d2 <= hole**2)] = 0

    def sprite(self):
        art = project(self.v,self.angle,.49)
        art = art.crop(art.getbbox())
        factor = min((CELL_W-5)/art.width, (CELL_H-6)/art.height, 1.12)
        art = art.resize((round(art.width*factor),round(art.height*factor)),Image.Resampling.NEAREST)
        x,y = (CELL_W-art.width)//2,(CELL_H-art.height)//2-1
        card = Image.new('RGBA',(CELL_W,CELL_H))
        # A narrow hard-edged contact shadow; these remain transparent sprites.
        a = ImageDraw.Draw(card)
        cx, cy = CELL_W//2, min(CELL_H-2,y+art.height-1)
        r = min(16,art.width//2)
        a.rectangle((cx-r+1,cy,cx+r-1,cy+2),fill=(7,13,25,135))
        a.rectangle((cx-r-1,cy+1,cx+r+1,cy+1),fill=(7,13,25,105))
        outline = Image.new('RGBA',art.size,'#101525')
        outline.putalpha(art.getchannel('A'))
        for dx,dy in ((-1,0),(1,0),(0,-1),(0,1)):
            card.alpha_composite(outline,(x+dx,y+dy))
        card.alpha_composite(art,(x,y))
        return card

def paint(m, opt, paints):
    # An uncapped aerosol can: rolled base, colored sleeve, shoulder and nozzle.
    # Light bands sculpt the round can without antialiasing the pixel edges.
    pigment = rgb(paints.get(opt, 0xffb522))
    dx, dy = m.x-67, m.y-30
    r2 = dx*dx + dy*dy
    lit = (dx-dy*.83)/10
    for z, rad in [(2,8), (3,10), (4,10), *[(i,10) for i in range(5,29)],
                   (29,10), (30,9), (31,8), (32,7), (33,5), (34,4)]:
        if z <= 4 or z >= 29:
            base = '8193a9'
        elif z in (7,8,25,26,27):
            base = 'd9e5eb'
        else:
            base = pigment
        for threshold, multiplier in [(-2,.64),(-.4,.83),(.08,1.0),(.51,1.26),(.73,1.43),(1,.91)]:
            part = (m.z==z) & (r2<=rad*rad) & (lit>=threshold)
            m.v[part] = color(shade(base,multiplier))
    # A small technical mark on the sleeve facing the player.
    # The two-tone band identifies the special livery without renaming it.
    front = (r2>=72)&(r2<=100)&(dx+dy>=12)
    if opt == 'livery':
        stripe = np.abs(m.z-16 - (dx-dy)*.54)
        m.v[front & (stripe<4.5)] = color('e3e8eb')
        m.v[front & (stripe<1.65)] = color('253147')
    else:
        m.v[front & (m.z>=11)&(m.z<=12)&(np.abs(dx-dy)<7)] = color(shade(pigment,.48))
    m.box(64,27,34,7,7,4,'cbd9e6')
    m.box(64,27,37,7,7,1,'effafe')
    m.box(70,28,35,1,5,2,'7b8ca3')
    m.box(66,33,35,3,1,2,'374a65')
    m.box(67,33,36,1,1,1,'18253a')

def rims(m, opt, alloys, tire=False):
    # Starting shape and spoke mask use the same wheel stack as the racers.
    m.angle=.42
    if not tire:
        face, shadow, hi = map(rgb,alloys[opt])
        v=wheel(False,0).repeat(2,axis=0).repeat(2,axis=2)
        for old,new in [('526288',face),('2d3957',shadow),('8693af',hi)]:
            v[np.all(v==color(old),axis=-1)]=color(new)
        m.v[0:42,21:30,46:88]=v
        m.v[0:42,30:39,46:88]=v[:,::-1,:]
        # Slim polished lip to pick up the alloy color at small sizes.
        d2=(m.x-66.5)**2+(m.z-20.5)**2
        m.v[(d2>193)&(d2<230)&(m.y==38)&(m.z>=20)]=color(hi)
    else:
        r, depth = (19,25) if opt in ('grip','soft') else (19,21) if opt=='touring' else (18,23)
        d2=(m.x-67)**2+(m.z-20)**2
        angle=np.arctan2(m.z-20,m.x-67)
        for y in range(18,18+depth):
            edge= min(y-18,17+depth-y)
            rad=r-(1.35 if edge==0 else .45 if edge==1 else 0)
            carcass=(d2<=rad**2)&(d2>=(r-7)**2)&(m.y==y)
            m.v[carcass&(m.z>=20)]=color('465164')
            m.v[carcass&(m.z<20)]=color('252e42')
            if 2<=edge and rad>0:
                phase=(y-18)*(.115 if opt in ('touring','progressive') else .07)
                grooves=(np.cos((12 if opt=='drift' else 16)*(angle+phase))>.6)
                if opt=='grip': grooves |= (y-18)%6==2
                if opt=='soft': grooves = (y-18) in (7,17)
                if opt=='allround': grooves = (np.cos(14*(angle-.11*abs(y-29)))>.55) | (y in (24,34))
                if opt=='semislick': grooves = (y-18) in (5,6,16,17)
                if opt=='radial': grooves = (np.cos(18*angle)>.55) | ((y-18)%7==4)
                if opt=='endurance':
                    grooves=(np.cos(13*(angle+.09*abs(y-29)))>.48) | (y==29)
                m.v[carcass&(d2>(r-2)**2)&grooves]=color('151e2f')
        side={'grip':'88c5e3','drift':'db9867','touring':'a7c080','progressive':'76c7b4',
              'endurance':'ffcc51','soft':'fa5167','semislick':'d195fa','radial':'78efff','allround':'a6ec60'}[opt]
        y=17+depth
        m.v[(d2>=(r-3)**2)&(d2<=(r-1.8)**2)&(m.y==y)&(m.z>=20)]=color(side)
        m.v[(d2>=(r-7)**2)&(d2<=(r-5.6)**2)&(m.y==y)]=color('59697e')

def lights(m,opt):
    m.angle=.45
    if opt=='neon':
        # A pair of LED strips in an aluminium channel with short leads.
        for y in (16,36):
            m.block(41,y,6,50,9,8,'536285')
            m.box(43,y+8,8,46,2,4,'8e34ff')
            m.box(43,y+1,14,46,7,1,'7639b6')
            for x in range(44,88,6):
                m.box(x,y+2,15,4,5,1,'e09aff')
                m.box(x,y+9,9,4,2,2,'e77dff')
            m.block(36,y+2,8,5,4,4,'abbbcc')
        return
    if opt=='redtail':
        m.block(43,19,7,48,15,22,'3d4557')
        m.block(44,33,9,46,5,18,'791135')
        for x in (46,61,76):
            m.block(x,38,11,13,3,14,'ff183f')
            m.box(x+2,41,19,9,1,4,'ff7c83')
            m.box(x+2,41,12,9,1,5,'c40029')
        return
    rim,lens,shine={'warm':('e88821','ffac18','ffef99'),
                    'ice':('277dc0','51cfff','d8ffff')}[opt]
    m.block(42,19,6,49,16,24,'465775')
    m.block(43,34,7,47,4,22,'18283c')
    for x,r in ((56,11),(78,9)):
        m.disk(x,37,18,4,r,'9aaac6',rim)
        m.disk(x,41,18,2,r-2,lens,lens)
        m.box(x-5,43,18,9,1,4,shine)
    m.box(44,38,28,45,1,2,lens)

def decal(m,opt):
    # A nearly upright vinyl sheet with a curled lower-right backing corner.
    m.angle=.35
    dx,dz=m.x-67,m.z-21
    folded=dx-dz
    paper=(abs(dx)<=18)&(abs(dz)<=18)&(folded<=26)
    m.v[paper&(m.y>=25)&(m.y<=28)]=color('9caec1')
    face=paper&(m.y==29)
    m.v[face]=color('eef6ff')
    inner=face&(abs(dx)<=16)&(abs(dz)<=16)
    if opt=='stripe':
        m.v[inner]=color('334059')
        stripe=abs(dx-dz*.41)
        m.v[inner&(stripe<=11)]=color('101827')
        m.v[inner&(stripe>=2)&(stripe<=9)]=color('ffbd2e')
    elif opt=='bolt':
        m.v[inner]=color('18263b')
        zig=np.where(dz>=0,dx-.65*dz+5,dx-.65*dz-5)
        width=8-abs(dz)*.33
        m.v[inner&((abs(zig)<=width)|(abs(dz)<=2)&(abs(dx)<10))]=color('ff7121')
        m.v[inner&((abs(zig)<=width-2)|(abs(dz)<=1)&(abs(dx)<9))]=color('ffec22')
    elif opt=='duotone':
        m.v[inner]=color('1f3049')
        stripe=dx-dz*.42
        m.v[inner&(stripe>=-12)&(stripe<=2)]=color('1753cd')
        m.v[inner&(stripe>=4)&(stripe<=9)]=color('fff8e2')
        m.v[inner&(stripe>=10)&(stripe<=12)]=color('48bcff')
    elif opt=='checker':
        m.v[inner&(((dx+16)//8+(dz+16)//8)%2==0)]=color('182137')
    else:
        m.v[inner]=color('3b516c')
        radius=dx*dx+dz*dz
        m.v[inner&(radius<=16**2)]=color('ed3e46')
        m.v[inner&(radius<=13**2)]=color('fff6de')
        seven=((dz>=5)&(dz<=9)&(abs(dx)<=8))|((abs(dx-dz*.6)<=2.7)&(dz>=-10)&(dz<=8))
        m.v[inner&seven]=color('111826')
    for i in range(10):
        m.box(75,30,3+i,1+i,2,1,'b3c6d7' if i<8 else 'f2fdff')

def body(m, opt):
    if opt=='duct':
        m.angle=.88
        for i in range(39):
            # Hood tapers towards the nose, with two banks of inset louvres.
            inset=i//8
            m.box(47+i,6+inset,9-i//9,1,50-2*inset,5,'4f6078')
            m.box(47+i,6+inset,14-i//9,1,50-2*inset,1,'8196b0')
        for y in (14,34):
            for x in (54,64,74):
                z=15-(x-47)//9
                m.box(x,y,z,6,13,3,'131929')
                m.box(x,y,z+3,2,13,1,'667487')
    elif opt=='fog':
        m.angle=.31
        m.block(41,17,4,53,14,6,'344052')
        for x in (54,80):
            m.disk(x,20,19,12,13,'48586c','8898b2')
            m.disk(x,32,19,3,11,'8d6534','ff9933')
            m.disk(x,35,19,1,8,'ffc73c','ffd557')
            m.box(x-5,36,21,9,1,3,'fff9c1')
    elif opt=='wide':
        m.angle=.42
        for y in (13,33):
            for i in range(49):
                t=math.pi*i/48
                x,z=round(67+21*math.cos(t)),round(7+20*math.sin(t))
                m.block(x-4,y,z,9,11,8,'455574')
            for i in range(7):
                t=math.pi*i/6
                x,z=round(67+21*math.cos(t)),round(7+20*math.sin(t))
                m.box(x-1,y+11,z+2,3,2,3,'d0e3eb')
    elif opt=='canards':
        for y in (13,35):
            m.block(49,y,5,6,14,18,'556780')
            for z in (5,16):
                for i in range(28):
                    # Swept blade with polished leading edge and a red end cap.
                    m.box(54+i,y+i//4,z+i//5,1,16-i//3,4,'364862')
                    m.box(54+i,y+i//4,z+i//5+4,1,16-i//3,1,'94b5d6' if i<21 else 'ff414a')
                    if i>=21:m.box(54+i,y+i//4,z+i//5,1,16-i//3,4,'e5374d')
    elif opt=='diffuser':
        m.angle=.94
        m.block(49,6,14,33,48,5,'374357')
        m.box(81,6,17,2,48,2,'f54258')
        for y in (6,17,28,39,50):
            m.block(58,y,4,26,4,10,'7185a0')
            m.box(83,y,4,1,4,10,'b5cada')
    elif opt=='wing':
        m.box(61,12,4,14,36,3,'303b51')
        for y in (15,39):
            m.block(64,y,6,6,6,16,'6a8199')
            m.block(55,y-3,21,26,5,5,'39536d')
        m.block(56,13,24,24,33,3,'5284ab')
        m.box(58,16,27,16,27,1,'7eabcc')
    elif opt=='ducktail':
        for z in range(5,16):
            m.block(48+(z-5)*2,12+(z-5)//4,z,33-(z-5)*2,37-(z-5)//2,1,
                    shade('687c96',.6+(z-5)*.052))
        m.box(73,15,16,7,30,1,'a1b8d5')
        m.box(74,18,17,4,24,1,'c1deea')
    elif opt=='skirt':
        m.block(44,21,5,49,17,5,'333e56')
        m.block(47,24,10,42,10,5,'4f5871')
        m.box(49,34,7,40,3,1,'6f8ca5')
        m.box(48,22,9,44,2,1,'7e95ac')
    else:
        special=opt=='special'
        c='d89a3d' if special else '526c8b'
        m.block(54,12,5,26,39,4,'314057')
        for z in range(9,14 if special else 11):
            m.block(67,13,z,12,36,1,c)
        for y in (12,44):
            m.block(48,y,7,24,7,7,c)
        if special:
            m.box(79,19,11,1,24,3,'233044')
            for y in (22,31,40): m.box(80,y,10,2,2,5,'dca45a')

def tip(m,opt):
    m.angle=.82
    if opt=='stacked':
        m.angle=1.04
        for y,z in ((23,29),(37,12)):
            m.tube(49,y,z,35,9,'8094ac',6)
            m.tube(73,y,z,12,10,'c2d1df',7)
    elif opt=='twincenter':
        m.angle=1.04
        m.tube(42,30,15,20,8,'697a8e')
        for y in (19,41):
            m.tube(56,y,15,26,10,'b2c1cc',7)
            m.tube(77,y,15,8,11,'416fb8',8)
    elif opt=='quad':
        m.angle=1.07
        for y in (8,21,39,52):
            m.tube(51,y,15,24,5,'627893')
            m.tube(70,y,15,13,6,'b8c5d1',4)
    elif opt=='center':
        m.angle=1.0
        m.tube(43,30,15,21,7,'73869b')
        for z in range(6,25):
            bevel=max(0,abs(z-15)-5)
            m.box(61,11+bevel,z,25,38-2*bevel,1,'96afc2' if z<20 else 'cee6ef')
            if 9<=z<=21:
                inset=4+max(0,abs(z-15)-3)
                m.box(85,11+inset,z,1,38-2*inset,1,'111d32')
    elif opt=='carbon':
        m.tube(44,29,15,24,6,'65758f')
        m.block(61,18,9,25,23,13,'38465c')
        m.v[12:19,21:38,83:86]=0
        m.box(82,21,12,1,17,7,'101827')
        m.box(85,20,19,1,19,2,'7b8da2')
        for x in (65,69,73,77,81):
            m.box(x,18,16,1,2,5,'596d84')
    elif opt=='dual':
        for y in (21,39):
            m.tube(45,y,14,38,8,'8b9fb3',5)
            m.tube(68,y,14,15,9,'b4c4d3',6)
    else:
        m.tube(44,30,15,42,10,'879fb5',7)
        m.tube(67,30,15,9,11,'af8c87',7)
        m.tube(76,30,15,6,11,'5959a6',7)
        m.tube(81,30,15,6,11,'458fad',7)

def engine(m,opt):
    m.angle=.62
    fast=opt=='response'
    m.block(47,17,5,41,31,9,'566c87')
    m.block(50,18,14,34,27,8,'8ea2b8')
    if opt=='midrange':
        m.block(49,18,22,36,25,10,'37765d')
        for y in (19,35):m.block(50,y,32,34,7,3,'8cce86')
        for x in (54,62,70,78):
            m.block(x,27,31,5,6,5,'b4cce4')
            m.block(x,43,12,5,9,15,'7790ad')
        m.tube(48,47,15,39,6,'9bafc7',3)
        return
    if opt=='linear':
        m.block(49,18,22,36,19,10,'286eb9')
        for x in range(53,83,6):
            m.block(x,20,32,3,14,2,'a2e9f8')
        m.tube(52,43,23,35,6,'a3b9cc',3)
        m.block(80,19,12,10,10,14,'445572')
        return
    if opt=='torque':
        m.block(49,16,22,36,30,8,'cb8036')
        for x in (51,59,67,75):
            m.block(x,25,29,5,20,5,'ffd785')
            m.block(x,44,12,5,9,20,'9dacc2')
        m.disk(86,32,15,10,10,'54647d','859eb9',0,4)
        return
    if opt=='rev':
        for y in (17,35):
            m.block(49,y,22,36,11,9,'7546b6')
            m.block(51,y+3,31,31,4,2,'dbc2fc')
        for x in (53,62,71,80):
            m.block(x,28,22,6,7,14,'96b7d2')
            m.box(x+1,29,36,4,5,1,'273b57')
        m.tube(74,41,16,17,6,'95a7c1',3)
        return
    m.block(52,20,22,30,23,7,'438e99' if fast else 'b14642')
    for y in (23,29,35):
        m.box(54,y,29,23,2,1,'83c7d3' if fast else 'ef8070')
    for x in (53,60,67,74):
        m.block(x,43,13,4,7,7,'a7b8c8')
    m.tube(68,28,13,23,6,'8fa4bc',2)
    if fast:
        m.block(47,14,22,7,10,8,'4f6681')
        m.block(51,12,28,13,8,4,'62adb7')
    else:
        m.tube(79,38,21,14,8,'b7c8da',4)

def gears(m,opt):
    a,b,c={
        'short':(15,9,'d2a06a'),'long':(10,15,'8fafd2'),
        'close':(13,12,'6abbaf'),'mountain':(16,8,'a69ac6'),
        'overdrive':(8,17,'e79a4f'),'sprint':(17,7,'f5595a'),
        'hill':(14,11,'73ce69')
    }[opt]
    m.angle=.5
    m.disk(54,24,18,8,a,'788da8','bdc8d6',10,4)
    m.disk(54,32,18,2,a-3,'7b91ae','7891b2',0,4)
    m.disk(77,27,16,9,b,'546982',c,9,3)
    m.disk(77,36,16,2,b-3,'758ba6',shade(c,.76),0,3)

def chassis(m,opt):
    if opt=='settled':
        # Two transverse anti-roll bars held by a boxed central subframe.
        m.angle=.57
        for y in (17,43):
            m.tube(41,y,11,52,4,'4d8fcc')
            for x in (42,84):m.tube(x,y,11,8,6,'a1b9c8',3)
        for x in (53,75):m.block(x,13,7,7,35,9,'5a7495')
        m.block(52,23,9,31,15,9,'4bb1c6')
        for x in (55,75):m.block(x,27,18,5,6,2,'cae6f5')
        return
    if opt=='quick':
        m.angle=.44
        for y in (14,42):m.block(41,y,6,52,7,6,'647893')
        for i in range(46):
            for y in (15+round(i*.6),42-round(i*.6)):
                m.box(42+i,y,12,7,6,5,'37ccbb')
                m.box(42+i,y,17,7,6,1,'8cf8d8')
        for x in (42,85):
            for y in (14,42):m.block(x,y,16,7,7,4,'b5d2e5')
        return
    if opt=='compliant':
        m.angle=.47
        for y in (19,40):
            m.tube(45,y,12,44,4,'acbad5')
            for x in range(52,82):
                t=math.tau*x/9
                m.box(x,y+round(7*math.cos(t)),12+round(7*math.sin(t)),2,4,4,'de6968' if math.sin(t)<0 else 'ff9a8d')
            for x in (49,81):m.tube(x,y,13,3,9,'546b87')
        return
    if opt=='stiff':
        m.angle=.43
        m.tube(41,21,12,52,4,'e34054')
        for x in (43,85):
            m.block(x,20,9,6,26,7,'d4384a')
            m.disk(x+3,42,12,6,7,'7898b0','b3cddb',0,3)
        for x in (52,76):m.tube(x,21,12,7,7,'9baec5')
        return
    c={'grip':'6cb5dd','drift':'eea759','balanced':'91c291','lightweight':'9b9bcf'}[opt]
    if opt=='lightweight':
        for y in (20,42):m.block(43,y,6,48,5,7,'566b86')
        for x in (43,62,86):m.block(x,23,6,5,20,6,'778ba7')
        for x in range(47,85):m.box(x,24+((x-47)//2)%21,12,1,4,3,c)
        for x in (44,87):
            for y in (21,43):m.box(x,y,13,3,3,1,'c1c9e5')
    else:
        m.angle=.52
        m.tube(43,22,12,44,4,'a3b6cc')
        m.tube(47,22,12,19,6,'547290')
        m.tube(48,22,12,2,9,'7e97af')
        m.tube(78,22,12,2,9,'7e97af')
        for x in range(50,78):
            for a in range(12):
                th=math.tau*(a/12+x/(5.8 if opt in ('grip','soft') else 7.5 if opt=='balanced' else 9))
                y,z=round(22+8*math.cos(th)),round(12+8*math.sin(th))
                m.box(x,y,z,1,2,2,shade(c,1.12 if z>12 else .73))

def exhaust(m,opt):
    if opt=='touring':
        m.tube(39,28,16,55,5,'94b6c3',3)
        m.block(49,15,7,32,26,18,'466e81')
        for x in (52,74):m.block(x,14,6,4,28,20,'89babb')
        for y in (22,27,32):m.box(57,y,25,16,2,2,'6797a1')
        return
    if opt=='raw':
        m.tube(39,29,14,54,7,'bb8768',5)
        for x in (45,57,69):m.tube(x,29,14,4,8,'844e48',5)
        m.tube(76,29,14,18,10,'b4b7c6',7)
        return
    if opt=='metallic':
        m.tube(41,29,14,53,5,'7c96ac',3)
        m.tube(49,29,14,32,9,'c0d5f8')
        for x in (49,55,74,80):m.tube(x,29,14,3,11,'697da5')
        m.tube(86,29,14,9,7,'a3c7df',4)
        return
    if opt=='dry':
        m.tube(47,29,14,40,5,'a89277',3)
        m.tube(54,29,14,20,10,'414d65')
        m.tube(55,29,14,5,11,'f3a643')
        m.tube(76,29,14,12,8,'b48463',5)
        return
    if opt=='rasp':
        for y in (20,38):
            m.tube(43,y,14,49,5,'8eacc2',3)
            m.tube(53,y,14,25,8,'b65645')
            for x in (55,63,71):m.tube(x,y,14,3,9,'efb06b')
        return
    if opt=='smooth':
        m.tube(42,30,14,52,5,'9aaabc',3)
        for y in (24,36):m.tube(52,y,14,29,10,'518c9e')
        m.block(52,23,5,29,14,19,'75aabb')
        for x in (56,74):m.box(x,20,24,3,19,1,'c3e4e8')
        return
    c={'street':'748da7','race':'b78573','quiet':'88a9ad','resonant':'9a8bb7','deep':'7788b1'}[opt]
    wide=opt in ('quiet','deep')
    m.angle=.85
    m.tube(43,27,14,48,4,'8095ae',2)
    m.tube(48 if wide else 55,27,14,31 if wide else 21,9 if wide else 7,c)
    if opt=='race':
        m.tube(80,27,14,12,7,'bd9782',4)
    elif opt=='resonant':
        m.tube(51,27,14,3,8,'ac9cc8')
        m.tube(63,27,14,3,8,'ac9cc8')
        m.tube(73,27,14,3,8,'ac9cc8')
        m.tube(83,27,14,9,5,'b9a7c6',3)
    elif opt=='deep':
        m.tube(80,27,14,11,6,'93a4cd',4)
    elif opt=='quiet':
        m.tube(50,27,14,2,10,'abc6c9')
        m.tube(75,27,14,2,10,'abc6c9')
    else:
        m.tube(80,27,14,11,5,'9bb4c8',3)

def build():
    data=json.loads(subprocess.check_output([
        'node','--input-type=module','-e',
        "import { EQUIPMENT as items } from './src/garage-economy.js'; "
        "import { paints, alloys } from './src/part-palette.js'; "
        "console.log(JSON.stringify({items:items.map(x=>x.id).sort(),paints,alloys}))"
    ],cwd=ROOT))
    ids=data['items']
    rows=math.ceil(len(ids)/COLUMNS)
    img=Image.new('RGBA',(CELL_W*COLUMNS,CELL_H*rows))
    for i,item in enumerate(ids):
        slot,opt=item.split(':')
        m=Model()
        if slot=='paint':paint(m,opt,data['paints'])
        elif slot in ('wheels','tires'):rims(m,opt,data['alloys'],slot=='tires')
        else:globals()[slot](m,opt)
        img.alpha_composite(m.sprite(),(i%COLUMNS*CELL_W,i//COLUMNS*CELL_H))
    img.save(ROOT/'public/art/shop-parts.png',optimize=True)
    (ROOT/'src/equipment-art.js').write_text(
        '// Generated by tools/shop-parts.py. Keep atlas and cell index together.\n'
        f'export const columns = {COLUMNS}, rows = {rows}\n'
        'export const shopArtIds = Object.freeze('+json.dumps(ids,indent=2)+')\n',
        encoding='utf-8')

if __name__=='__main__':
    build()
