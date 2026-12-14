"""Draw six original, model-specific voxel bodies; +x is nose, +y right.

Usage: python3 tools/initial-d-cars.py [--preview /tmp/initial-d-garage.png]
Requires NumPy and Pillow, as does the base project's tools/garage.py.
All type-specific profiles, pixel markings and forms were drawn in code.
"""
import argparse
from math import pi
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from garage import color, project, save, wheel

# Body profiles: (longitudinal position, half width, body surface height).
# Cabin profiles: (position, roof height), sampled separately from deck.
# The left side of each profile is the rear, the right side is the front.
CARS = {
    'ae86': dict(paint='dce5eb', low='242936', trim='202530', start=4, end=132,
                 shape=[(4,23,23),(18,26,25),(36,26,25),(75,26,25),(88,25,24),(115,25,22),(128,24,21),(132,22,20)],
                 roof=[(10,27),(17,31),(25,38),(34,43),(61,44),(67,42),(78,34),(88,25)], axle=(25,109), wide=23.5,
                 pillars=(34,60), mirrors=77, form='liftback'),
    'fc3s': dict(paint='edf0f0', low='b9c3c9', trim='252b37', start=2,end=133,
                 shape=[(2,24,23),(12,27,26),(31,28,25),(76,26,24),(103,27,22),(123,27,20),(133,24,18)],
                 roof=[(10,26),(20,30),(28,37),(36,41),(59,42),(64,39),(78,30),(91,23)], axle=(25,109),wide=24.5,
                 pillars=(32,59), mirrors=77, form='liftback'),
    'fd3s': dict(paint='ffc329',low='d28112',trim='322918',start=1,end=135,
                 shape=[(1,22,21),(9,26,24),(21,29,25),(39,28,24),(60,25,23),(83,25,22),(103,29,22),(119,27,20),(129,24,17),(135,18,15)],
                 roof=[(10,25),(19,28),(28,35),(38,40),(57,41),(63,38),(76,31),(90,22)],axle=(25,109),wide=25.0,
                 pillars=(33,58),mirrors=75,form='bubble'),
    'r32': dict(paint='42474e',low='262a32',trim='171c25',start=0,end=135,
                 shape=[(0,24,24),(8,28,26),(24,29,27),(36,28,25),(74,27,24),(107,28,23),(130,27,22),(135,24,21)],
                 roof=[(27,26),(36,34),(43,40),(53,42),(68,42),(74,37),(83,29),(91,24)],axle=(25,109),wide=25.0,
                 pillars=(43,68), mirrors=80, form='notchback'),
    's13': dict(paint='92b1a5',low='68757a',trim='263139',start=3,end=132,
                 shape=[(3,23,23),(10,25,24),(31,25,24),(56,25,24),(87,25,23),(122,25,22),(132,23,20)],
                 roof=[(32,25),(40,32),(49,41),(58,43),(71,42),(76,37),(85,28),(92,23)],axle=(24,108),wide=22.5,
                 pillars=(49,70), mirrors=82, form='notchback'),
    'eg6': dict(paint='e52e3a', low='a51d2b',trim='262332',start=10,end=126,
                 shape=[(10,22,24),(16,25,26),(30,26,26),(54,25,25),(82,24,23),(113,25,20),(122,24,18),(126,22,17)],
                 roof=[(12,26),(17,32),(22,41),(29,44),(54,44),(65,42),(76,36),(88,26),(93,22)],axle=(30,103),wide=22.5,
                 pillars=(29,60), mirrors=73,form='hatch'),
}

def tint(paint, factor):
    rgb=np.array(color(paint)[:3], dtype=float)
    return tuple(np.clip(rgb*factor+[0,0,1.5],0,255).astype(np.uint8))+(255,)

def car(key, p):
    v=np.zeros((46,62,136,4),np.uint8)
    curve=np.array(p['shape']); roof=np.array(p['roof'])
    start,end=p['start'],p['end']; paint,low,trim=p['paint'],p['low'],p['trim']
    widths=np.interp(np.arange(136),curve[:,0],curve[:,1])
    heights=np.interp(np.arange(136),curve[:,0],curve[:,2])
    def box(x,y,z,l,w,h,c):
        if min(l,w,h)<=0:return
        a=color(c) if isinstance(c,str) else c
        v[max(0,z):max(0,z+h),max(0,y):max(0,y+w),max(0,x):max(0,x+l)]=a
    def band(x,z,l,r,h,c):
        box(x,31-r,z,l,r*2,h,c)
    def side(x,z,n,h,c,sign, extra=0):
        for xx in range(x,x+n):
            r=radius(xx,z)
            box(xx,31-r-extra if sign<0 else 30+r+extra,z,1,1,h,c)
    def radius(x,z):
        r=widths[x]
        if z<7:r-=2
        if z>19:r-=(z-19)*(.55 if key=='fd3s' else .36)
        return round(r)
    # Solid shell tapers across the top and around both bumpers.
    for x in range(start,end+1):
        for z in range(4,round(heights[x])+1):
            r=radius(x,z)
            if z in (4,5):base=trim
            elif key=='ae86' and z<=13:base=trim
            elif key=='s13' and z<=15:base=low
            elif z==13 and key in ('eg6','fc3s','r32'):base=trim
            elif z<9:base=low
            else:base=paint
            factor=(.66+z*.014) if z!=round(heights[x]) else 1.06
            band(x,z,1,r,1,tint(base,factor))
    # Cabin glass wraps around the side, rear and windshield, each with its own
    # calculated rake and real pillars. Roof shoulders travel independently of fenders.
    for x in range(int(roof[0,0]),int(roof[-1,0])+1):
        top=round(np.interp(x,roof[:,0],roof[:,1]))
        bottom=round(heights[x])
        for z in range(bottom+1,top+1):
            r=round(widths[x]-2-(z-bottom)*(.29 if key!='fd3s' else .34))
            if z==bottom+1:
                c=tint(paint,.75)
            elif z>=top-1 and top>=39 and abs(top-round(np.interp(min(x+3,135),roof[:,0],roof[:,1])))<2:
                c=tint(paint,1.11 if z==top else .91)
            elif any(abs(x-a)<=1 for a in p['pillars']):
                c=tint(paint,.70)
            elif z==top or z==top-1:
                c=tint('3b5268', .95+z*.009)
            else:
                c=tint('293d55',.79+(z-bottom)*.025)
            band(x,z,1,max(12,r),1,c)
            if c[0] < 70 and (x + z*2)%37 in range(4) and z>bottom+3:
                for yy in (31-r,30+r):
                    box(x,yy,z,1,1,1,'526d80')
    # Car-length beltline, inset door seams and handles, separate mirror forms.
    for s in (-1,1):
        mx=p['mirrors']; ym=4 if s<0 else 52
        box(mx,ym,23,7,6,2,trim)
        box(mx+1,ym,25,5,6,3,paint)
        box(mx,ym+1,26,1,4,1,'80969f')
        xa=42 if key!='eg6' else 43
        xb=mx+3
        for z in range(15,21):
            for xd in (xa-z//10,xb+(z-15)//4):
                side(xd,z,1,1,tint(paint,.65),s)
        side(xa+4,20,5,1,trim,s)
        if key in ('ae86','eg6','fc3s'):
            side(12 if key!='eg6' else 16,13,end-start-14,1,trim,s)
        side(33,18,25,1,tint(paint,1.035),s)
    # Fascias: the front plate is one sample past the last deck span; rear lives
    # on the opposite plane. The light signatures are deliberately model-specific.
    band(end,8,1,19,7,trim)
    band(end,6,1,21,2,tint(low,.75))
    band(start,7,1,20,7,trim)
    band(start,12,1,7,5,'1a212a')
    box(start,27,11,1,8,3,'aab6b2')
    for y in (28,31,33):
        box(start,y,11,1,1,1,'425561')
    if key in ('ae86','fc3s','fd3s'):
        lift=20 if key=='ae86' else 19 if key=='fc3s' else 16
        for y in (9,42):
            box(end-14,y,lift,9,11,2,trim)
            box(end-13,y+1,lift+2,8,9,2,paint)
            box(end-5,y+1,lift+1,1,9,3,'e8ecce')
            box(end-5,y+2,lift+2,1,7,1,'fffbe4')
            box(end,y,14 if key!='fd3s' else 12,1,9,2,'ee9c40')
    else:
        for y in (8,40):
            z=16 if key!='eg6' else 13
            box(end,y,z,1,14,4,'899caa')
            box(end,y+1,z+1,1,12,2,'eee7c3')
            box(end,y+(0 if y==8 else 10),z+1,1,4,2,'dc9a50')
        band(end,16,1,6,2,trim)
    if key=='fc3s':
        band(start,15,1,23,7,'252d38')
        band(end,10,1,11,4,'14202d')
        for y in (18,27,34,43):
            box(end,y,9,1,1,1,'798790')
    if key in ('r32','fd3s'):
        band(start,15,1,25 if key=='r32' else 22,7,'20222c')
        z0=18 if key=='r32' else 17
        for y in (12,21,40,49):
            for dy in range(-4,5):
                for dz in range(-4,5):
                    d=dy*dy+dz*dz
                    if d<=13:
                        box(start,y+dy,z0+dz,1,1,1,'ff5b48' if d<=8 else '9c252f')
    else:
        for y in (8,39):
            z=16 if key in ('ae86','fc3s') else 15
            box(start,y,z,1,15,5,'7a202c')
            box(start,y+1,z+1,1,13,3,'e75049')
            box(start,y+(1 if y==8 else 11),z+2,1,3,2,'eab168')
            if key=='eg6':
                box(start, y+(1 if y==8 else 11),z+4,1,3,4,'ce3842')
    # Rear deck details. FC spoiler is low; FD and GT-R have visibly separate
    # wing pedestals; hatchback has a small roof lip rather than a wing.
    if key in ('r32','fd3s'):
        z=31 if key=='r32' else 32
        for yy in (13,46):box(7,yy,22,5,4,z-22,low)
        band(4,z,9,26 if key=='r32' else 27,2,paint)
        band(4,z+2,8,25,1,tint(paint,1.09))
        for yy in (4,56):box(4,yy,z-1,8,2,4,low)
    elif key in ('fc3s','s13','ae86'):
        c=paint if key!='ae86' else trim
        band(start+2,round(heights[start])+1,7,23,2,c)
    else:
        band(14,39,8,21,2,low)
        band(13,40,8,21,1,trim)
    if key=='ae86':
        # Hand-pixeled miniatures of 藤原とうふ店, not an imported decal. The
        # five-pixel kanji are symbolic at arcade viewing distance.
        patterns=('01010/11111/01110/11011/01110/10101/10011',
                  '11111/10000/10111/10101/10111/10100/01010',
                  '01000/01000/01110/10000/10000/10001/01110',
                  '01100/00000/01110/00001/00001/00010/01100',
                  '01100/00010/00100/01010/10001/00101/01000',
                  '00100/01111/01000/01010/01111/01001/10111')
        for j,glyph in enumerate(patterns):
            for row,line in enumerate(glyph.split('/')):
                for col,dot in enumerate(line):
                    if dot=='1':side(44+j*6+col,22-row,1,1,'313439',1)
    Z,Y,X=np.ogrid[:46,:62,:136]
    for x in p['axle']:
        d=(X-x)**2+(Z-10)**2
        edge=abs(Y-30.5)>p['wide']-5
        v[(d<151)&(d>=121)&edge&(v[:,:,:,3]>0)]=color('333740' if key!='fd3s' else '774b16')
        v[(d<121)&edge]=0
    return v

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--preview',type=Path)
    output=parser.parse_args().preview
    sheet=Image.new('RGBA',(3*170,6*112),'#192536') if output else None
    for i,(key,p) in enumerate(CARS.items()):
        body=car(key,p)
        save(body,'vehicle-'+key)
        if sheet is not None:
            for x in p['axle']:
                for yy in (31-round(p['wide'])-4,31+round(p['wide'])-4):
                    body[:21,yy:yy+9,x-10:x+11]=wheel(False,0)
            for j,a in enumerate((.62,-.62,2.56)):
                pic=project(body,a,.54).crop((0,37,164,145))
                sheet.alpha_composite(pic,(j*170,i*112))
            ImageDraw.Draw(sheet).text((6,i*112+4),key.upper(),fill='#b5d3e0')
    if sheet is not None:
        sheet.convert('RGB').save(output)

if __name__=='__main__':
    main()
