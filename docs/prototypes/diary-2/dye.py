"""Draws media/dye.webp: how far dye climbed a sheet of paper dipped from below. Only alpha matters; the app or CSS gives the color."""
import numpy as np, os
from PIL import Image
W,H=780,1688; rng=np.random.default_rng(11)
def noise(cx,cy):
    g=rng.random((cy+3,cx+3)); y=np.linspace(0,cy,H,endpoint=False); x=np.linspace(0,cx,W,endpoint=False)
    yi=y.astype(int); xi=x.astype(int); fy=(y-yi)[:,None]; fx=(x-xi)[None,:]
    fy=fy*fy*fy*(fy*(fy*6-15)+10); fx=fx*fx*fx*(fx*(fx*6-15)+10)
    a=g[yi][:,xi]; b=g[yi][:,xi+1]; c=g[yi+1][:,xi]; d=g[yi+1][:,xi+1]
    return (a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy-.5
def fbm(cx,cy,n=5): return sum(noise(max(1,int(cx*2**k)),max(1,int(cy*2**k)))*.5**k for k in range(n))
y=np.linspace(0,1,H)[:,None]*np.ones((1,W))
a=np.zeros((H,W))
for top,soft,amt,edge in ((.30,.42,.30,.030),(.50,.34,.26,.050),(.70,.26,.24,.060)):
    line=top+fbm(1.4,1,5)*.15+fbm(6,9,4)*.030
    d=y-line
    a+=amt*np.clip(d/soft,0,1)**.8*(d>0)+edge*np.exp(-np.clip(d,0,1)/.012)*(1/(1+np.exp(-d/.0016)))
a*=1+fbm(3,6,5)*.2
fibre=fbm(90,20,2)*.05+fbm(20,120,2)*.03
a=np.clip(a*(1+fibre)+rng.normal(0,.006,(H,W))*(a>.004),0,1)
im=np.zeros((H,W,4),np.uint8); im[...,3]=(a*255).round()
Image.fromarray(im).save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'media/dye.webp'),quality=60,alpha_quality=82,method=6)
print(a.max(),a[-1].mean())

# One day's patch of cloth: an irregular edge above and below, so neighbouring days soak into each other.
H=960; y=np.linspace(0,1,H)[:,None]*np.ones((1,W)); b=np.zeros((H,W))
for inset,soft,amt,edge in ((.05,.22,.42,.035),(.13,.20,.30,.045)):
    up=inset+fbm(1.6,1,5)*.09+fbm(6,5,4)*.02; dn=1-inset+fbm(1.6,1,5)*.09+fbm(6,5,4)*.02
    d=np.minimum(y-up,dn-y)
    b+=amt*np.clip(d/soft,0,1)**.8*(d>0)+edge*np.exp(-np.clip(d,0,1)/.014)*(1/(1+np.exp(-d/.0025)))
b*=1+fbm(3,3,5)*.22
b=np.clip(b*(1+fbm(90,12,2)*.05+fbm(20,70,2)*.03)+rng.normal(0,.006,(H,W))*(b>.004),0,1)
im=np.zeros((H,W,4),np.uint8); im[...,3]=(b*255).round()
Image.fromarray(im).save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'media/band.webp'),quality=60,alpha_quality=80,method=6)
