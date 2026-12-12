"""Hand-lettered, slanted arcade logotype on a 24-unit grid."""
from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path
def glyph(n):
    im=Image.new('L',(26,26))
    d=ImageDraw.Draw(im)
    def fill(*pts):d.polygon(pts,255)
    def box(x,y,w,h):d.rectangle((x,y,x+w-1,y+h-1),255)
    if n==0:
        fill(1,3,11,0,11,4,1,6)
        box(5,4,4,21); box(0,8,12,3)
        fill(5,10,7,11,1,22,0,22,0,16)
        fill(9,11,12,14,12,19,9,16)
        box(16,0,4,12)
        fill(12,5,14,5,15,12,13,12)
        fill(22,4,25,4,22,11,20,11)
        fill(16,10,19,11,15,21,11,25,10,25,10,21,14,16)
        fill(19,10,21,16,25,20,25,25,24,25,19,20,17,16)
    if n==1:
        fill(8,0,13,0,6,8,0,8,0,7)
        box(8,2,16,4)
        fill(20,5,24,5,21,9,11,15,0,17,0,14,11,11)
        fill(6,8,10,6,15,10,11,12)
        box(4,14,20,3);box(4,16,4,9);box(20,16,4,9);box(5,21,18,3)
    if n==2:
        box(1,5,5,19);box(10,0,5,23);box(19,5,5,20);box(2,19,20,5)
    if n==3:
        fill(8,0,14,0,17,5,11,5)
        box(1,6,23,4)
        fill(16,10,23,10,10,19,4,18)
        fill(0,21,5,16,11,19,16,20,25,20,23,24,13,24,6,21,2,25,0,25)
    if n==4:
        box(4,1,4,11);box(7,5,5,3)
        box(0,10,11,3);box(0,12,4,12);box(7,12,4,11);box(1,19,9,3)
        fill(11,9,24,6,24,9,11,12)
        fill(13,0,17,0,17,11,19,17,22,21,25,18,25,23,22,25,19,24,15,19,13,11)
        fill(19,1,22,1,25,5,21,5)
        fill(21,11,25,11,20,19,12,25,11,25,11,21,17,16)
    return im

mask=Image.new('L',(155,34))
for i in range(5):
    g=glyph(i)
    for j in range(26):
        mask.paste(g.crop((0,j,26,j+1)),(9+i*27+(25-j)//3,j+2))
d=ImageDraw.Draw(mask)
for x,y,w in [(5,8,10),(1,12,11),(6,15,6),(0,21,8),(4,24,3),(144,5,7),(143,9,5),(144,12,9),(144,15,4)]:
    d.rectangle((x,y,x+w-1,y),255)
im=Image.new('RGBA',mask.size)
for off,c in [(4,'#06091c'),(2,'#10152b'),(0,'#070d24')]:
    im.paste(c,(0,off,*[mask.width,mask.height+off]),mask.filter(ImageFilter.MaxFilter(5)))
for off,c in [(4,'#243982'),(3,'#4665b6'),(1,'#091334')]:
    im.paste(c,(0,off,155,34+off),mask)
for y in range(2,28):
    split=90+(25-y)//3
    for x in range(155):
        if mask.getpixel((x,y)):
            c=('#ffffff' if y<15 else '#e2efff' if y<24 else '#b5dcff') if x<split else ('#fff392' if y<4 else '#ffe041' if y<15 else '#ffb216' if y<24 else '#ff8317')
            im.putpixel((x,y),tuple(bytes.fromhex(c[1:]))+(255,))
im.save(Path(__file__).resolve().parents[1]/'public/art/logo.png')
letters={
'A':[14,17,17,31,17,17,17],'K':[17,18,20,24,20,18,17],'I':[31,4,4,4,4,4,31],
'N':[17,25,25,21,19,19,17],'D':[30,17,17,17,17,17,30],'O':[14,17,17,17,17,17,14],
'W':[17,17,17,21,21,21,10],'H':[17,17,17,31,17,17,17],'L':[16,16,16,16,16,16,31]}
sub=Image.new('RGBA',(160,11))
d=ImageDraw.Draw(sub)
for i,l in enumerate("AKINA DOWNHILL"):
    if l==' ':continue
    for y,row in enumerate(letters[l]):
        for x in range(5):
            if row&(16>>x):
                d.point((24+i*8+x+1-y//4,2+y),'#ffdf54')
for i in range(2):
    for j in range(6):
        for k in range(3):
            if (j+k)%2==0:
                x=1+j*3+(2-k)+i*138
                d.rectangle((x,k*3+1,x+2,k*3+3),'#e2edff')
sub.save(Path(__file__).resolve().parents[1]/'public/art/sub.png')
