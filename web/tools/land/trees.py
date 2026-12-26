# every tree on the farm: the tops of the canopy, each with the ground its crown covers
import numpy as np, json; from scipy import ndimage as ndi; from skimage.segmentation import watershed; from skimage.draw import polygon; from pyproj import Transformer; from src import HERE,SITE
dem=np.load('dem.npy'); dsm=np.load('dsm.npy'); A=np.load('p26_5.npy',mmap_mode='r'); P=np.stack([A[c].reshape(2800,5,3900,5).mean((1,3)) for c in range(3)]).astype('float32'); chm=np.clip(dsm-dem,0,60); lum=P.mean(0)+1; exg=(2*P[1]-P[0]-P[2])/(3*lum)
s=ndi.gaussian_filter(chm,.7); M=np.load(HERE+'masks.npz'); bl=M['roof']; infarm=M['farm']
pk=np.zeros_like(s,bool)
for lo,hi,r in ((2.2,6,1),(6,14,2),(14,24,3),(24,70,4)):
  y,x=np.ogrid[-r:r+1,-r:r+1]; m=ndi.maximum_filter(s,footprint=x*x+y*y<=r*r+.5); pk|=(s==m)&(s>=lo)&(s<hi)
mask=(s>1.6); lab,n=ndi.label(pk); w=watershed(-s,lab,mask=mask); print('tops',n)
A=ndi.sum(np.ones_like(s),w,np.arange(1,n+1)); H=ndi.maximum(chm,w,np.arange(1,n+1)); C=ndi.center_of_mass(pk,lab,np.arange(1,n+1)); G=ndi.mean(exg,w,np.arange(1,n+1)); B=ndi.mean(bl,w,np.arange(1,n+1)); L=ndi.mean(lum,w,np.arange(1,n+1))
T=[(c[1]+.5,c[0]+.5,float(h),float(np.sqrt(a/np.pi)),float(g),float(l)) for c,h,a,g,b,l in zip(C,H,A,G,B,L) if a>=3 and b<.3 and h<55]
m=json.load(open(SITE+'farm-map.json')); K=m['k']; Bx=m['box']; T_=Transformer.from_crs(2193,4326,always_xy=True)
def pg(x,y): lo,la=T_.transform(1851800+np.asarray(x,float),5583000-np.asarray(y,float)); return (lo-Bx[1])*K[0],(Bx[0]-la)*K[1]
def dec(p): return np.cumsum(np.array(p,float).reshape(-1,2),0)/10
# 6 bytes a tree: x, y in tenths of a metre, height in quarter metres, crown radius in tenths; the pinetum's own are its own
t=np.array(T,'float32'); X,Y=pg(t[:,0],t[:,1]); pin=dec([p for p in m['pads'] if p.get('u')=='pinetum'][0]['p']); G=np.zeros((2900,3900),bool); r,c=polygon(pin[:,1],pin[:,0],G.shape); G[r,c]=1
i=(np.clip(Y,0,2899).astype(int),np.clip(X,0,3899).astype(int)); k=infarm[np.clip(t[:,1],0,2799).astype(int),np.clip(t[:,0],0,3899).astype(int)]&~G[i]&(t[:,2]>=3)&(t[:,4]>.015)&(X>0)&(Y>0)
t,X,Y=t[k],X[k],Y[k]; o=np.lexsort((X,Y//50)); a=np.zeros(len(t),dtype=[('x','<u2'),('y','<u2'),('h','u1'),('r','u1')]); a['x']=np.round(X[o]*10); a['y']=np.round(Y[o]*10); a['h']=np.clip(np.round(t[o,2]*4),0,255); a['r']=np.clip(np.round(t[o,3]*10),0,255); a.tofile(SITE+'farm-trees.bin'); print('trees',len(a),a.nbytes)
