# where water gathers, from the laser's ground: every line that drains enough land, and whether it has cut a bed
import numpy as np, time; from flow import *; from scipy import ndimage as ndi; from PIL import Image
t=time.time(); z=np.load('w2.npy'); z=np.where(np.isfinite(z),z,np.nanmin(z)); d=ndi.gaussian_filter(z,.6).astype('float32'); to,f,a=run(d); a*=4
print(time.time()-t); np.save('w2acc.npy',a.astype('float32')); np.save('w2to.npy',to); np.save('w2fill.npy',f.astype('float32')); print(np.percentile(a,[99,99.9]),a.max()/1e4)
# how far each line has cut below the ground beside it
r=ndi.percentile_filter
m=ndi.uniform_filter(d,9); cut=m-ndi.minimum_filter(d,3); np.save('w2cut.npy',cut.astype('float32')); print(time.time()-t)
import numpy as np, pickle, json; from scipy import ndimage as ndi; from skimage.measure import approximate_polygon
a=np.load('w2acc.npy'); to=np.load('w2to.npy'); cut=np.load('w2cut.npy'); fil=np.load('w2fill.npy'); h,w=a.shape; dem=np.load('dem.npy'); WB=(1848000,5590000)
ff=lambda r,c:(WB[0]+(c+.5)*2-1851800,5583000-(WB[1]-(r+.5)*2))   # frame metres
A=a.ravel(); X=ff(0,np.arange(w))[0]; Y=ff(np.arange(h),0)[1]
near=((X[None,:]>-150)&(X[None,:]<3950)&(Y[:,None]>-150)&(Y[:,None]<2950)); wide=((X[None,:]>-2900)&(X[None,:]<9300)&(Y[:,None]>-5000)&(Y[:,None]<6000))
T=np.where(near,25000,250000); on=((a>=T)&wide).ravel(); idx=np.flatnonzero(on); print('cells',idx.size)
# the biggest feeder of each cell goes on with its name; the others end there
best={}; 
for c in idx:
  d=to[c]
  if d>=0 and on[d] and (d not in best or A[best[d]]<A[c]): best[d]=c
heads=[c for c in idx if c not in best]; done=set(); S=[]
main={v:k for k,v in best.items()}
for c in heads:
  p=[c]
  while p[-1] in main: p.append(main[p[-1]])
  e=to[p[-1]]
  if e>=0: p.append(e)          # its last step into the one it joins
  S.append(np.array(p))
print('lines',len(S))
C=cut.ravel(); out=[]; dm=ndi.gaussian_filter(dem,.6)
for p in S:
  r,c=np.divmod(p,w); L=len(p)*2
  x,y=ff(r,c); q=np.c_[x,y].astype(float); inn=(q[:,0]>-150)&(q[:,0]<3950)&(q[:,1]>-150)&(q[:,1]<2950); nr=inn.mean()>.3
  if L<(60 if nr else 500): continue
  s=np.c_[ndi.gaussian_filter1d(q[:,0],2.2,mode='nearest'),ndi.gaussian_filter1d(q[:,1],2.2,mode='nearest')]; s[0]=q[0]; s[-1]=q[-1]
  if nr:  # settle into the lowest of the metre ground
    t=np.gradient(s,axis=0); t/=np.hypot(*t.T)[:,None]+1e-9; n=np.c_[-t[:,1],t[:,0]]; k=np.arange(-3,3.1,.5); z=np.stack([ndi.map_coordinates(dm,[s[:,1]+n[:,1]*o-.5,s[:,0]+n[:,0]*o-.5],order=1,mode='nearest') for o in k],1)+np.abs(k)*.03
    s=s+n*ndi.gaussian_filter1d(k[z.argmin(1)],3,mode='nearest')[:,None]; s=np.c_[ndi.gaussian_filter1d(s[:,0],1.4,mode='nearest'),ndi.gaussian_filter1d(s[:,1],1.4,mode='nearest')]
  g=approximate_polygon(s,.7 if nr else 3); out.append(dict(P=g,ha=A[p[-2]]/1e4,cut=float(np.median(C[p])),cmax=float(np.percentile(C[p],80)),L=float(np.hypot(*np.diff(g,axis=0).T).sum()),near=bool(nr),ac=A[p]/1e4))
out.sort(key=lambda o:-o['ha']); pickle.dump(out,open('streams.pkl','wb')); print(len(out),sum(o['near'] for o in out),sum(len(o['P']) for o in out)); print([(round(o['ha'],1),round(o['cut'],2),round(o['L'])) for o in out if o['near']][:60])
import json; from pyproj import Transformer; from src import SITE
m=json.load(open(SITE+'farm-map.json')); K=m['k']; Bx=m['box']; T_=Transformer.from_crs(2193,4326,always_xy=True)
def pg(x,y): lo,la=T_.transform(1851800+np.asarray(x,float),5583000-np.asarray(y,float)); return (lo-Bx[1])*K[0],(Bx[0]-la)*K[1]
def enc(P): q=np.round(np.asarray(P)*10).astype(int); q=q[np.r_[True,np.any(np.diff(q,axis=0)!=0,axis=1)]]; return [int(v) for v in np.r_[q[:1],np.diff(q,axis=0)].ravel()]
# [catchment in tenths of a hectare, cut into the ground 1 or wet only after rain 0, on the farm 1 or beyond it 0, its line downhill]
S=[[int(o['ha']*10),int(o['cut']>.35),int(o['near']),enc(np.c_[pg(o['P'][:,0],o['P'][:,1])])] for o in out]; S.sort(key=lambda s:(-s[2],-s[0])); m['stream']=S
json.dump(m,open(SITE+'farm-map.json','w'),separators=(',',':'),ensure_ascii=False); print('streams',len(S))
