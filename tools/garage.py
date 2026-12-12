"""Original horizontal voxel slices. Coordinates +x nose, +y right, +z up."""
from pathlib import Path
from math import sin, cos, pi
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'public/art'
INK='080c20'
GLASS='101a3c'
def color(s):
    return tuple(bytes.fromhex(s))+(255,)

def chassis(gt):
    v=np.zeros((46,62,136,4),np.uint8)
    dark,shade,paint,light,shine=(('9a3c16','dc610f','ffa812','ffe143','fff5a2') if gt else
                                ('394673','687fad','a0b8dd','dceaff','ffffff'))
    def bar(z,h,x,l,y,w,c):
        v[z:z+h,y:y+w,x:x+l]=color(c)
    def slab(z,h,x,l,r,c):
        bar(z,h,x,l,31-r,r*2,c)
    # underbody, skirts and bumpers
    slab(4,8,3,130,24,INK)
    for z in range(5,26):
        for x in range(136):
            r=27-min(4,max(0,4-x, x-130))
            r-=max(0,z-21)//2
            if gt:
                r+=int(max(0,3-abs(x-25)/6,3-abs(x-109)/6))
                r-=max(0,x-119)//6
                if z>22-(x-90)*.095 and x>90: continue
            elif z>23 and x>87 or z>21 and x>123: continue
            c=paint if z>14 else (shade if gt else '182340')
            if z in (5,6,14): c=dark if gt else INK
            if z==13:c=light if gt else '43537b'
            if z>=20:c=light
            if z==20:c=shine
            if z<=10 and x<4:c='11182e'
            slab(z,1,x,1,r,c)
    slab(5,2,4,129,28,dark if gt else '19203e')
    slab(7,1,38,58,28,light if gt else '526183')
    slab(4,1,38,58,28,INK)
    for x in range(88,130):
        z=round(22-(x-90)*.095) if gt else (23 if x<124 else 21)
        slab(z,1,x,1,22,light)
        slab(z,1,x,1,19,paint if gt else 'c0d3ee')
        slab(z,1,x,1,16,light)
    # wraparound greenhouse, roof and glass highlights
    for z in range(24,41):
        i=z-24
        back=int((6+i*1.92) if gt else (3+i*1.69))
        front=int(95-i*1.39)
        r=25-int(i*.30)
        slab(z,1,back,front-back+1,r,INK)
        if 1<i<16:
            slab(z,1,back,front-back+1,r-2,GLASS)
            for x in range(back+2,front-2):
                glass='14244c' if x<51 else '192e57'
                if i>=11: glass='203968'
                if 61<x+i*.45<67 or 69<x+i*.45<71: glass='315082'
                if 42<x<45 or 47<x<51:glass=INK
                if x<back+4:glass=shade if gt else INK
                if x>=front-4:glass=shade
                slab(z,1,x,1,r,glass)
            for y in range(34):
                c='192957' if i<12 else '2b487a'
                if 7<y+i*.9<13 or 14<y+i*.9<16:c='416298'
                if 18<y-i*.8<21:c='243c6b'
                bar(z,1,back,2,14+y,1,c)
                bar(z,1,front-1,2,14+y,1,c)
            if not gt and i in (2,3): slab(z,1,back,1,13,'ed2535')
        slab(z,1,back,front-back+1,r-3 if i in (0,1,16) else 0,light)
    slab(41,1,34 if gt else 31,38 if gt else 41,20,shine)
    slab(42,1,36 if gt else 33,34 if gt else 37,18,light)
    for y in (12,49): bar(42,1,34,35,y,1,shade)
    # door seams, mirrors, window sills
    for side in (-1,1):
        y=31+side*26-(side>0)
        for x in (45,83):
            bar(15,6,x,1,y-(side<0),2,shade)
        bar(18,2,47,6,y-(side<0),2,INK)
        bar(24,2,77,7,0 if side<0 else 55,7,INK)
        bar(25,3,78,5,0 if side<0 else 57,5,paint if gt else '273358')
        bar(27,1,78,5,0 if side<0 else 57,5,light)
        # raised headlamps
        y=9 if side<0 else 43
        z=20 if gt else 23
        bar(z,4,113,11,y,10,INK)
        bar(z+4,1,114,10,y,10,light)
        bar(z+1,3,124,1,y+1,8,'fffde3')
        bar(13,3,133,3,y,8,'ff9626')
        bar(14,1,135,1,y+1,6,'fff6b4')
    slab(12,6,135,1,11,INK)
    slab(7,4,135,1,17,'0b1128')
    # rear fascia
    slab(13,10,0,3,23,INK)
    slab(10,5,0,2,24,'1f2947' if not gt else shade)
    slab(12,1,0,2,24,'485581' if not gt else light)
    slab(5,3,0,3,21,INK)
    slab(9,6,0,1,6,INK)
    slab(10,4,0,1,5,'b4c8de')
    for y in (27,29,30,32,34): bar(11,2,0,1,y,1,'33436b')
    for s in (-1,1):
        if gt:
            for y in (31+12*s,31+20*s):
                for yy in range(-3,4):
                    for zz in range(-3,4):
                        d=yy*yy+zz*zz
                        if d<=10: bar(18+zz,1,0,1,y+yy,1,'ff172f' if d>3 else 'ffab74')
        else:
            y=8 if s<0 else 39
            bar(15,6,0,2,y,15,'920b34')
            bar(17,4,0,2,y,15,'ff1530')
            bar(19,2,0,1,y+1,13,'ff8460')
            bar(15,2,0,1,y+3,9,'e62d4b')
            bar(18,3,0,1,y+(0 if s<0 else 12),3,'ffad42')
            bar(16,5,1,4,4 if s<0 else 56,2,'f32638')
    bar(4,3,0,4,13,5,'586383')
    bar(4,2,0,1,14,3,INK)
    if gt:
        for y in (11,48): bar(23,10,6,4,y,3,dark)
        slab(32,2,1,10,28,shade)
        slab(34,1,1,10,28,light)
        for y in (2,58):bar(30,6,0,12,y,2,paint)
    else:
        slab(24,2,0,6,26,'1e2c4a')
        slab(26,1,0,6,26,'57688b')
    Z,Y,X=np.ogrid[:46,:62,:136]
    for x in (25,109):
        gap=((X-x)**2+(Z-10)**2)
        rim=(gap<153)&(abs(Y-30.5)>18)&(v[:,:,:,3]>0)
        v[rim]=color(dark if gt else '273458')
        v[(gap<127)&(abs(Y-30.5)>18)]=0
    return v

def wheel(gt,phase):
    z,y,x=np.indices((21,9,21))
    d=(z-10)**2+(x-10)**2
    v=np.zeros((*d.shape,4),np.uint8)
    v[d<=105]=color('090c1b')
    v[(d<=91)&(z>13)]=color('192038')
    v[d<57]=color('c3cee2' if gt else '526288')
    v[d<43]=color('0b1122')
    v[(d<43)&(np.cos(6*np.arctan2(z-10,x-10)+phase*pi/2)>.28)]=color('7786aa' if gt else '2d3957')
    v[d<6]=color('8693af')
    return v

def save(v,name):
    h,l,w,_=v.shape
    Image.fromarray(v.transpose(1,0,2,3).reshape(l,h*w,4)).save(OUT/(name+'.png'))

def project(v,angle,pitch,scale=1):
    # Software orthographic preview with per-sample depth ordering.
    z,y,x=np.where(v[:,:,:,3]>0)
    rgba=v[z,y,x]
    x=x-67.5;y=y-30.5
    u=x*cos(angle)-y*sin(angle)
    d=x*sin(angle)+y*cos(angle)
    p=pitch;q=(1-p*p)**.5
    ix=np.floor(u*scale+82*scale+.4999).astype(int)
    iy=np.floor((d*p-z*q+93)*scale+.4999).astype(int)
    a=np.argsort(d*q+z*p)
    pixels=np.zeros((172*scale,164*scale,4),np.uint8)
    for j in range(scale):
        for k in range(scale):
            pixels[iy[a]+j,ix[a]+k]=rgba[a]
    # Fill subpixel pinholes from the nearest visible neighbour.
    holes=(pixels[:,:,3]==0)
    neighbours=[np.roll(pixels,i,axis=j) for i in (1,-1) for j in (0,1)]
    holes &= sum(im[:,:,3]>0 for im in neighbours)>=3
    for im in neighbours:
        k=holes & (im[:,:,3]>0)
        pixels[k]=im[k]
    return Image.fromarray(pixels)

if __name__=='__main__':
    sheet=Image.new('RGBA',(4*164,4*148),'#32466b')
    for gt,name in enumerate(('snow','sun')):
        v=chassis(gt)
        save(v,name)
        for f in range(4):save(wheel(gt,f),name+str(f))
        for x in (25,109):
            for y in (3,50):v[:21,y:y+9,x-10:x+11]=wheel(gt,0)
        for i in range(8):
            pic=project(v,i*pi/4,.56)
            sheet.alpha_composite(pic,(i%4*164,(gt*2+i//4)*148))
        hero=project(v,-.62 if not gt else -.81,.285)
        hero.save(OUT/(name+'-grid.png'))
    sheet.save(ROOT/'checks/garage.png')
