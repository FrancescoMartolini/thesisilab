# Rende "vera" una ceralacca liscia: bordo colato irregolare, anello in rilievo, ombre e livello di riflessi.
# Uso: python3 scripts/assets/seal_oval.py <ceralacca_ritagliata.png> public/assets/templates/classic
# Produce seal-oval.webp (cera rosa ombreggiata) e seal-oval-gloss.webp (riflessi, sovrapposti in "screen").
import numpy as np, cv2, sys
from PIL import Image
rng=np.random.default_rng(11)
src=np.array(Image.open(sys.argv[1]).convert('RGBA')).astype(np.float32)
out_dir=sys.argv[2]
P=40; h0,w0=src.shape[:2]; H,W=h0+2*P,w0+2*P
A0=np.zeros((H,W),np.float32); A0[P:P+h0,P:P+w0]=src[...,3]/255
A0=cv2.GaussianBlur(A0,(0,0),1.5); inside=(A0>0.5).astype(np.uint8)
DT=lambda m: cv2.distanceTransform(m,cv2.DIST_L2,cv2.DIST_MASK_PRECISE)
dout=DT(1-inside)
nz=cv2.GaussianBlur(rng.normal(0,1,(H,W)).astype(np.float32),(0,0),22); nz=(nz-nz.min())/(nz.max()-nz.min())
nz2=cv2.GaussianBlur(rng.normal(0,1,(H,W)).astype(np.float32),(0,0),8); nz2=(nz2-nz2.min())/(nz2.max()-nz2.min())
A=((dout<3+15*nz**2.2+3*nz2)|(inside>0)).astype(np.uint8)
A=cv2.morphologyEx(A,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)))
Af=cv2.GaussianBlur(A.astype(np.float32),(0,0),1.0)
d0=DT(inside); dA=DT(A)
ring=np.sqrt(np.clip(1-((d0-22)/22)**2,0,1))
cy,cx=np.argwhere(inside).mean(0); yy,xx=np.mgrid[0:H,0:W]
dome=np.clip(1-(((yy-cy)/(h0/2))**2+((xx-cx)/(w0/2))**2),0,1)
Hin=np.where(d0>22, np.maximum(ring,0.42+0.10*dome), ring)
Hm=np.where(inside>0,Hin,np.clip(dA/14,0,1)**0.7*0.75).astype(np.float32)
Hm=cv2.GaussianBlur(Hm,(0,0),2.6)
Hm+=cv2.GaussianBlur(rng.normal(0,1,(H,W)).astype(np.float32),(0,0),2.2)*0.004
Hm*=np.clip(dA/2.5,0,1)
gy,gx=np.gradient(Hm); k=22.0
n=np.dstack([-gx*k,-gy*k,np.ones_like(Hm)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
L=np.array([-0.45,-0.6,0.66]); L/=np.linalg.norm(L)
diff=np.clip((n*L).sum(2),0,1); Hh=L+np.array([0,0,1.0]); Hh/=np.linalg.norm(Hh)
spec=np.clip((n*Hh).sum(2),0,1)**28
base=np.array([236,206,208],np.float32)/255
rgb=np.clip(base*(0.48+0.62*diff)[...,None]*(1-0.22*np.clip(1-dA/9,0,1))[...,None],0,1)
ys,xs=np.where(Af>0.02); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
Image.fromarray(np.dstack([rgb*255,Af*255]).astype(np.uint8)[y0:y1,x0:x1],'RGBA').save(out_dir+'/seal-oval.webp',quality=92)
Image.fromarray(np.dstack([np.full((H,W,3),255.0),np.clip(spec*1.25,0,1)*Af*255]).astype(np.uint8)[y0:y1,x0:x1],'RGBA').save(out_dir+'/seal-oval-gloss.webp',quality=90)
print(x1-x0,y1-y0)
