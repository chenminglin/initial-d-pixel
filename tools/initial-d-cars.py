"""Draw original, model-specific voxel bodies; +x is nose, +y right.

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
    # RPS13 hatch with a swapped PS13 nose; straight brow over the rectangular lights.
    'sileighty': dict(paint='575abd',low='343378',trim='262542',start=4,end=133,
                    shape=[(4,22,24),(11,25,25),(25,27,26),(46,26,25),(83,25,24),(108,26,22),(125,25,22),(133,23,20)],
                    roof=[(12,26),(20,31),(27,37),(37,42),(60,43),(67,39),(79,33),(92,23)],axle=(25,108),wide=23.5,
                    pillars=(35,62),mirrors=79,form='liftback'),
    # Early Lancer saloon: high rear shoulders and fairly upright four-door cabin.
    'evo3': dict(paint='393b42',low='272830',trim='161820',start=0,end=135,
                 shape=[(0,24,25),(9,27,28),(25,28,28),(42,27,26),(85,27,25),(112,28,23),(131,27,22),(135,26,21)],
                 roof=[(27,27),(35,34),(43,42),(51,45),(72,45),(77,40),(87,29),(94,24)],axle=(25,110),wide=24.5,
                 pillars=(42,55,72),mirrors=84,form='saloon'),
    # Short front overhang, long rear haunches and V-section mid-engine buttresses.
    'sw20': dict(paint='514e80',low='34334f',trim='242638',start=6,end=129,
                 shape=[(6,23,23),(12,26,25),(26,27,25),(48,26,23),(79,25,23),(109,26,21),(121,24,18),(129,21,16)],
                 roof=[(38,24),(43,28),(47,37),(53,41),(68,42),(76,37),(85,29),(95,21)],axle=(28,106),wide=23.5,
                 pillars=(47,70),mirrors=85,form='mid-engine'),
    # Long roadster nose and compact aft cabin, with top installed.
    'ap1': dict(paint='324f7e',low='212d51',trim='191e29',start=4,end=134,
                shape=[(4,21,21),(12,24,24),(27,26,24),(46,26,24),(79,26,22),(104,27,22),(124,25,20),(134,22,18)],
                roof=[(32,24),(38,28),(44,37),(50,40),(60,41),(65,37),(74,31),(83,23)],axle=(26,109),wide=23.5,
                pillars=(44,61),mirrors=76,form='roadster'),
    # GC8 Type R's two-door greenhouse, hood scoop and gold alloy wheels.
    'gc8': dict(paint='3154a8',low='20356b',trim='1a2546',start=2,end=134,
                shape=[(2,23,24),(10,26,26),(24,27,27),(45,26,25),(80,26,24),(108,27,23),(129,25,22),(134,23,21)],
                roof=[(26,26),(36,34),(46,42),(58,44),(70,43),(77,37),(87,31),(95,24)],axle=(25,109),wide=24.5,
                pillars=(44,70),mirrors=83,form='notchback'),
    # Kei dimensions: visibly shorter wheelbase/body and a narrow, small cabin.
    'ea11r': dict(paint='c74442',low='8e262b',trim='26212b',start=18,end=119,
                  shape=[(18,16,17),(23,20,20),(37,21,21),(56,21,20),(82,21,18),(106,20,17),(116,18,15),(119,15,13)],
                  roof=[(42,21),(46,24),(52,33),(58,36),(66,36),(70,33),(77,26),(85,19)],axle=(39,98),wide=18,
                  pillars=(50,66),mirrors=81,form='kei'),
    # Fixed-headlight coupe: straighter bonnet and more angular fastback.
    'levin': dict(paint='f1efea',low='343942',trim='1a1d2b',start=5,end=131,
                  shape=[(5,23,24),(22,26,26),(43,25,25),(82,25,24),(105,26,23),(127,24,22),(131,23,22)],
                  roof=[(13,26),(19,29),(31,39),(37,43),(62,43),(67,41),(81,31),(89,24)],axle=(26,108),wide=23.5,
                  pillars=(36,61),mirrors=78,form='fastback'),
    # Short hatch with an almost vertical tailgate, tall roof and short overhang.
    'ek9': dict(paint='ffda23',low='c29122',trim='242232',start=12,end=126,
                shape=[(12,22,25),(24,26,28),(43,26,26),(76,25,24),(98,26,23),(115,25,21),(126,22,17)],
                roof=[(14,28),(17,36),(21,42),(26,45),(57,45),(69,43),(84,32),(96,23)],axle=(29,105),wide=23.5,
                pillars=(23,57),mirrors=76,form='hatch'),
    # A broad-shouldered saloon: compact glasshouse, square tail and high aerofoil.
    'evo4': dict(paint='edeff5',low='b2bbcc',trim='282d41',start=1,end=134,
                 shape=[(1,24,24),(12,27,27),(26,29,28),(42,27,26),(82,27,25),(109,29,24),(127,27,22),(134,24,20)],
                 roof=[(26,28),(37,37),(45,43),(51,44),(71,44),(80,39),(88,31),(96,25)],axle=(24,109),wide=25,
                 pillars=(43,57,74),mirrors=83,form='saloon'),
    # Long low bonnet ahead of a swept screen; raised, cropped rear deck.
    'sxe10': dict(paint='aebdca',low='778598',trim='242c39',start=2,end=134,
                  shape=[(2,23,25),(11,27,28),(26,28,28),(58,26,26),(83,26,24),(109,28,23),(125,26,21),(134,22,18)],
                  roof=[(18,28),(28,36),(39,42),(48,44),(64,44),(71,41),(79,35),(90,24)],axle=(22,110),wide=24.5,
                  pillars=(37,53,69),mirrors=78,form='saloon'),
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
            elif key in ('ae86','levin') and z<=13:base=trim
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
            # Fabric roof/AP1 and removable top/EA11R should read as one solid
            # panel; keep the glass side and windshield uncovered.
            cap = (key=='ap1' and 42<=x<=64) or (key=='ea11r' and 50<=x<=69)
            if cap and z>=top-2 and top>=31:
                c=tint('282a35',1.20 if z==top else .90)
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
    elif key=='eg6':
        band(14,39,8,21,2,low)
        band(13,40,8,21,1,trim)
    if key=='sileighty':
        # 180SX hatch lip and dark tail panel, with the S13's clean, squared nose.
        band(start+2,26,8,23,2,paint)
        band(start,15,1,22,5,'222338')
        for yy in (9,40):
            box(start,yy,16,1,13,3,'bf3b45')
            box(start,yy+1,18,1,11,1,'e98643')
            box(end,yy,16,1,12,4,'888da0')
            box(end,yy+1,17,1,10,2,'efecd5')
        box(start,27,12,1,8,3,'a8aeb5')
        band(end,13,1,5,4,paint)
        band(end,8,1,18,3,'25263d')
    if key=='evo3':
        # CE9A deep teardrop intakes, bright intercooler, angular two-post wing.
        band(end,6,1,23,8,'101721')
        for yy in range(23,40):
            box(end,yy,7,1,1,4,'89909a' if yy%2 else '5b656e')
        for yy in (8,45):
            box(end,yy,8,1,8,4,'25333b')
            box(end,yy+1,9,1,5,2,'a3a3a0')
        for xx in (106,109,112):
            for yy in (21,36):
                box(xx,yy,round(heights[xx]),2,5,1,'111820')
        for yy in (9,49):
            for zz in range(24,35):
                box(5+(zz-24)//4,yy,zz,6,4,1,'2b2e39')
        band(6,34,9,25,3,paint)
        band(6,37,8,24,1,'545762')
        for sign in (-1,1):
            for xx in (29,52,76):
                for zz in range(14,22):side(xx,zz,1,1,'252833',sign)
            for xx in (36,59):side(xx,19,5,2,'656977',sign)
    if key=='sw20':
        # Closed pop-up lids, side engine duct and black rear light garnish.
        band(start,15,1,22,5,'251f32')
        for yy in (9,41):
            box(start,yy,16,1,12,3,'c9444e')
            box(start,yy+1,18,1,10,1,'e28063')
            box(end,yy,16,1,10,3,paint)
            box(end,yy,13,1,10,2,'cda54c')
            for xx in range(end-19,end-8):
                box(xx,yy,round(heights[xx]),1,9,1,'423c69' if xx in (end-19,end-9) else '575183')
        box(start,27,13,1,8,3,'aeb1b2')
        for sign in (-1,1):
            for zz in (15,16,18):
                side(40,zz,11,1,'232233',sign)
            side(41,19,8,1,'78719d',sign)
        for yy in (10,48):box(12,yy,24,5,3,6,trim)
        band(9,30,11,24,2,paint)
        for xx in range(26,42,3):
            box(xx,22,round(heights[xx]),2,18,1,'302b45')
    if key=='ap1':
        # Long thin swept lamps and deep single roadster intake; restrained lip.
        band(end,6,1,19,7,'171c29')
        for yy in (9,42):
            box(end,yy,14,1,12,3,'cfdfd9')
            box(end,yy+1,15,1,9,2,'d6e3df')
            box(end-4,yy+(2 if yy<25 else 1),17,4,3,2,'92a6b4')
        for yy in (9,41):
            box(start,yy,15,1,12,4,'9b293b')
            box(start,yy+2,17,1,8,2,'e25753')
        band(start+3,24,5,21,2,paint)
        for sign in (-1,1):
            side(83,15,7,1,'b8a05c',sign)
    if key=='gc8':
        # Period large STi wing, top-mount intake/scoop and pink grille badge.
        for yy in (9,48):
            for zz in range(24,35):box(5+(zz-24)//4,yy,zz,6,4,1,'293e83')
        band(5,35,10,25,2,paint)
        band(5,37,8,25,1,'4d67ba')
        for xx in range(92,106):
            dz=round(heights[xx])+1
            box(xx,24,dz,1,14,3,'395ab0')
            if xx>=102:box(xx,27,dz+1,1,8,1,'192741')
        band(end,16,1,8,3,'182737')
        box(end,30,17,1,2,1,'e04f77')
        for yy in (10,44):
            box(end,yy,8,1,5,3,'6b768f')
            box(end,yy+1,9,1,3,1,'b9b8a8')
    if key=='ea11r':
        # Replace the much wider generic light strips with paired rounded housings.
        band(end,6,1,17,12,paint)
        band(end,7,1,10,4,'211e27')
        band(start,7,1,16,12,paint)
        box(start,28,10,1,6,3,'c4c7b5')
        for yy in (17,44):
            for dy in range(-4,5):
                for dz in range(-3,4):
                    if dy*dy+dz*dz*1.45<=13:
                        box(end,yy+dy,12+dz,1,1,1,'e8d8ab' if dy*dy+dz*dz<7 else 'a79b96')
                        box(start,yy+dy,15+dz,1,1,1,'e35356' if dy*dy+dz*dz<7 else '8f2a35')
            box(end-3,yy-2,15,3,5,1,'ab8b8f')
        band(start+2,20,4,16,1,'a3383b')
        for yy in (12,45):
            box(81,yy,19,5,5,2,trim)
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
    if key=='levin':
        # Carbon bonnet; keep two white shoulder rails. Inset the heat extractor.
        for x in range(90,end):
            z=round(heights[x])
            band(x,z,1,19,1,'333b4c' if x<127 else '282e3c')
            if x in (98,101,104):
                band(x,z,2,10,1,'101625')
        band(end,15,1,23,7,trim)
        band(end,8,1,16,5,'0b1121')
        band(end,9,1,12,2,'627080')
        band(start,15,1,24,6,trim)
        band(start+1,25,6,22,2,trim)
        for y in (9,39):
            box(end,y,16,1,14,5,'899caa')
            box(end,y+1,17,1,12,3,'eee7c3')
            box(end,y+6,17,1,1,3,'899caa')
            box(end,y,13,1,14,1,'ec9b3b')
            box(start,y,16,1,14,4,'bf3b45')
            box(start,y,19,1,14,1,'e75049')
        for sign in (-1,1):
            side(8,14,120,1,trim,sign)
            side(49,8,33,2,'515c70',sign)
    if key=='ek9':
        v[18:,:,end]=0
        band(12,40,9,23,3,paint)
        band(12,40,2,15,1,'ce3842')
        band(start,15,1,23,7,tint(paint,.91))
        band(start,19,1,5,1,trim)
        band(end,14,1,9,4,trim)
        band(end,10,1,14,3,'151b2b')
        band(end,15,1,1,2,'f2422d')
        band(end-4,4,5,23,2,trim)
        for y in (9,45):
            box(start,y,17,2,8,10,'c9444e')
            box(start,y,20,1,8,3,'e2ded3')
            box(start,y,24,1,8,2,'e75049')
        for y in (10,40):
            for x in range(end-7,end):
                z=round(heights[x])
                box(x,y,z,1,x-end+9,1,'cfdfd9')
            box(end,y,14,1,12,4,'899caa')
            box(end,y+1,15,1,10,2,'efecd5')
        for sign in (-1,1):
            side(44,6,47,3,paint,sign,1)
            side(44,9,46,1,trim,sign)
            for x in (47,51,55):
                side(x,11,2,3,'d73532',sign,1)
    if key in ('evo4','sxe10'):
        for sign in (-1,1):
            for x in ((38,60,87) if key=='evo4' else (35,56,82)):
                side(x,10,1,13,tint(paint,.65),sign)
                if x<70:side(x+4,20,5,2,trim,sign)
            side(42,6,48,2,tint(paint,.75),sign,1)
    if key=='evo4':
        # Two outer fins and a contrasting inset blade, above a raised boot.
        band(3,35,11,26,2,paint)
        band(4,37,9,20,1,trim)
        band(3,34,2,12,1,'ce3842')
        for y in (7,50):
            for z in range(27,36):
                box(8-(z-27)//2,y,z,7,5,1,paint)
        band(end,6,1,24,9,trim)
        band(end,7,1,10,7,'111723')
        for z in (8,10,12):band(end,z,1,9,1,'748193')
        for y in (14,47):
            for j in range(-5,6):
                for h in range(-5,6):
                    d=j*j+h*h
                    if d<=26:
                        box(end,y+j,10+h,1,1,1,'e8d8ab' if d<=11 else 'a79b96' if d<20 else '454a52')
        for x in (102,106,110):
            band(x,round(heights[x]),2,9,1,'262d3d')
        for y in (9,39):
            box(start,y,16,1,14,5,'9b293b')
            box(start,y,18,1,14,2,'e75049')
    if key=='sxe10':
        # Clear-lens rear housings with two inset red circles per side.
        v[19:,:,end]=0
        for y in (9,39):
            box(start,y,14,1,14,8,'b6c5d2')
            outer,inner=(4,10) if y==9 else (9,3)
            for j in range(-3,4):
                for h in range(-3,4):
                    d=j*j+h*h
                    if d<=10:box(start,y+outer+j,18+h,1,1,1,'e35356' if d<6 else '8f2a35')
                    if d<=4:box(start,y+inner+j,17+h,1,1,1,'e75049')
        band(end,13,1,9,6,trim)
        for j in range(-7,8,3):
            box(end,31+j,14,1,1,4,'8d9aab')
        band(end,8,1,15,3,'10182b')
        for y in (10,42):
            for x in range(end-7,end):
                box(x,y,round(heights[x]),1,x-end+8,1,'92a6b4')
            box(end,y,14,1,10,4,'cfdfd9')
            box(end,y+1,15,1,8,2,'d6e3df')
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
    parser.add_argument('--only',nargs='+',choices=CARS,help='Regenerate selected cars only')
    args=parser.parse_args()
    output=args.preview
    selected=args.only or CARS
    sheet=Image.new('RGBA',(3*170,len(selected)*112),'#192536') if output else None
    for i,key in enumerate(selected):
        p=CARS[key]
        body=car(key,p)
        save(body,'vehicle-'+key)
        if sheet is not None:
            for x in p['axle']:
                for yy in (31-round(p['wide'])-4,31+round(p['wide'])-4):
                    model_wheel=wheel(False,0)
                    if key=='gc8':
                        for base,gold in [('526288','887143'),('2d3957','a6864f'),('8693af','cdb572')]:
                            model_wheel[np.all(model_wheel==color(base),axis=-1)]=color(gold)
                    body[:21,yy:yy+9,x-10:x+11]=model_wheel
            for j,a in enumerate((.62,-.62,2.56)):
                pic=project(body,a,.54).crop((0,37,164,145))
                sheet.alpha_composite(pic,(j*170,i*112))
            ImageDraw.Draw(sheet).text((6,i*112+4),key.upper(),fill='#b5d3e0')
    if sheet is not None:
        sheet.convert('RGB').save(output)

if __name__=='__main__':
    main()
