# the ground, a square at a time: laser shape, laser canopy, and the photograph's own tone in both
#   python ground.py wide | all [-f] | try X Y
import numpy as np, os, sys, shutil, json, time; from scipy import ndimage as ndi; from pyproj import Transformer; from PIL import Image; from multiprocessing import Pool; from scipy.spatial import cKDTree
from src import HERE,SITE,WB
m=json.load(open(SITE+'farm-map.json')); N,W=m['box'][:2]; KX,KY=m['k']; sp=m['box'][2:]; T=Transformer.from_crs(2193,4326,always_xy=True)
K=4; TS=512; nx=int(np.ceil(sp[0]*K/TS)); ny=int(np.ceil(sp[1]*K/TS)); PAD=int(48*K); PAPER=np.array([232,236,226],float); FAR=.55
dem=np.load('dem.npy',mmap_mode='r'); dsm=np.load('dsm.npy',mmap_mode='r'); A=np.load('p26_5.npy',mmap_mode='r'); w=np.load(HERE+'masks.npz'); BED,RUN=w['bed'],w['run']; H,Wd=dem.shape
DO=ndi.distance_transform_edt(~(w['farm']|BED)).astype('float32')
_p=w['path'].astype(float); _p=np.c_[ndi.gaussian_filter1d(_p[:,1],5.5,mode='nearest'),ndi.gaussian_filter1d(_p[:,0],5.5,mode='nearest')]+.5; _t=np.arange(0,len(_p)-1,.25); _q=np.c_[np.interp(_t,np.arange(len(_p)),_p[:,0]),np.interp(_t,np.arange(len(_p)),_p[:,1])]; _w=2.7+ndi.gaussian_filter1d(np.random.default_rng(3).standard_normal(len(_q)),60)*9; TREE=cKDTree(_q)
RICH,DEEP,LIT,WARM=1.35,.82,90.,np.array([1.07,.985,.90]); ST=[(0,(228,231,212)),(10,(222,221,194)),(20,(207,193,157)),(30,(178,152,116)),(45,(152,126,96))]; G=ndi.gaussian_filter
# one sun for everything: where it stood when the photograph was taken, two flights, 42 degrees over the west and 58 over the east
SUN,HIGH=48,44; FLOWN=np.array([[40,40,40,40,40,40,42,58,60,60,60,60],[40,40,40,40,40,40,40,42,58,60,60,60],[40,40,40,40,40,40,42,58,60,60,60,60],[40,40,40,40,42,42,48,58,60,60,60,60],[40,40,40,42,58,60,60,60,60,60,60,60],[40,40,40,40,42,58,60,60,60,60,60,60],[40,40,40,40,42,58,60,60,60,60,60,60],[40,40,40,40,40,42,50,60,60,60,60,60],[40,40,40,40,42,58,60,60,60,60,60,60]],float)
def cast(s,k,az,el,far=48,soft=1.2):   # what a sun at az, el leaves in shade
  a=np.radians(az+180); dx,dy=np.sin(a),-np.cos(a); t=np.tan(np.radians(el)); sh=np.zeros_like(s); h,w=s.shape; st=max(1.,.75*k); d=st
  while d<=far*k:
    x,y=int(round(dx*d)),int(round(dy*d)); d+=st
    if not x and not y: continue
    z=np.full_like(s,-1e9); z[max(0,y):h+min(0,y),max(0,x):w+min(0,x)]=s[max(0,-y):h+min(0,-y),max(0,-x):w+min(0,-x)]; sh=np.maximum(sh,np.clip((z-np.hypot(x,y)/k*t-s)/soft,0,1))
  return sh
def lift(ph,s,chm,k,az):   # the photograph without its own shadows: the ground in them given the light of the ground beside them
  m=np.maximum(cast(s,k,az-5,HIGH-3,55,.6),cast(s,k,az+5,HIGH-3,55,.6)); m=np.maximum(m,ndi.grey_dilation(m,size=int(3*k)|1)); L=np.log(ph+6); l=L.mean(0); gd=(chm<1).astype('float32'); lit=gd*(m<.05)+1e-4
  far=lambda a,q,r:G(a*q,r)/G(q,r); u=np.stack([far(c,lit,9*k) for c in L]); d=u.mean(0)-l; dk=np.clip((G(d,.5*k)-.16)/.18,0,1)*np.clip(m*1.6,0,1)*G(gd,.4*k); q=dk*gd+1e-4
  return np.exp(np.stack([c+dk*np.clip(uu-far(c,q,1.6*k),-.2,1.4) for c,uu in zip(L,u)]))-6
def shade(z,k,ex,el=42,az=SUN):
  gy,gx=np.gradient(z,1/k); a=np.radians(az); e=np.radians(el); L=(np.sin(a)*np.cos(e),np.cos(a)*np.cos(e),np.sin(e)); X,Y=-gx*ex,gy*ex
  return (X*L[0]+Y*L[1]+L[2])/np.sqrt(X*X+Y*Y+1)
def draw(g0,s0,ph,k,fine=1.,water=None,az=SUN,land=None):
  g=G(g0,.45*k); s=G(s0,.35*k); chm=np.clip(s-g,0,80); gs=G(g,2*k if k>1 else 1); deg=np.degrees(np.arctan(np.hypot(*np.gradient(gs,1/k))))
  base=np.stack([np.interp(deg,[d for d,_ in ST],[c[i] for _,c in ST]) for i in range(3)],-1)*(.76+.30*shade(g,k,2.6))[...,None]
  ph=lift(ph,s,chm,k,az); lum=ph.mean(0)+6; L=np.log(lum); ref=G(L,16*k); fi=L-G(L,5*k); mid=G(L,.8*k)-ref; exg=(2*ph[1]-ph[0]-ph[2])/(lum*3)
  flat=np.clip(1-deg/14,0,1); tone=np.clip(1+.24*np.clip(mid,-.6,.6)+(.52-.20*flat)*fine*np.clip(fi,-.55,.55),.45,1.4)[...,None]
  base=(base+np.clip((exg-.05)/.12,-.6,1)[...,None]*np.array([-11,-2,-12.]))*tone
  if land is not None:   # the farm itself, in the photograph's own colour: what grew there the day it was flown
    c=(np.stack([G(q,1.6*k) for q in ph],-1)+4)*WARM; y=c.mean(-1,keepdims=True); c=1+np.tanh((c/y-1)*RICH/.42)*.42*np.array([1,.82,1]); c[...,2]=np.minimum(c[...,2],(c[...,0]+c[...,1])*.375); c=c*(1-np.clip((c[...,0]-c[...,1])/.2,0,1)[...,None]*np.array([.12,.07,.10])); v=np.clip(np.log(y/LIT),-.5,.45); rich=c*(166*np.exp(.55*v))*(.80+.26*shade(g,k,2.2))[...,None]*(1+.30*np.clip(mid,-.5,.5)+.5*fine*np.clip(fi,-.55,.55))[...,None]; base=base+(rich-base)*(land*DEEP)[...,None]
  sh=cast(s,k,SUN,HIGH)
  sh=G(sh,.5*k); a_=np.clip((chm-1.2)/1.6,0,1); a_=a_*a_*(3-2*a_); dark=np.clip((ref+.05-G(L,.35*k))/.35,0,1); a_=a_*np.clip(.35+.9*np.maximum(dark,np.clip((exg-.02)/.08,0,1)),0,1)
  lo,mi,hi=[np.array(v,float) for v in ((160,186,140),(88,128,92),(32,68,56))]; tt=np.clip((chm-2)/32,0,1)[...,None]; col=np.where(tt<.45,lo+(mi-lo)*(tt/.45),mi+(hi-mi)*((tt-.45)/.55)); cr=L-G(L,4*k)
  can=col*(np.clip(.72+.36*shade(s,k,.8,48),.5,1.1)*(1+np.clip(s-G(s,3*k),-4,0)*.05)*np.clip(1+.58*fine*np.clip(cr,-.8,.8),.45,1.5))[...,None]; can*=np.clip((ph.transpose(1,2,0)/lum[...,None])/np.array([.86,1.02,.90]),.85,1.2)**.7
  if water is not None:
    bed,run,tn=water; hs=shade(g,k,2.6); gr=np.array([238,235,224],float)*(.90+.12*hs)[...,None]*np.clip(1+.5*np.clip(fi,-.5,.5)+.22*np.clip(mid,-.7,.4),.5,1.2)[...,None]; wa=np.array([136,168,164],float)*np.clip(1+.35*np.clip(fi,-.5,.5),.7,1.25)[...,None]
    base=base*(1-bed[...,None])+gr*bed[...,None]; run=run*.9; base=base*(1-run[...,None])+wa*run[...,None]; a_=a_*(1-run*.75)
  out=base*(1-a_[...,None])+can*a_[...,None]; out*=(1-sh[...,None]*(1-.6*a_)[...,None]*np.array([.34,.28,.22])); o=out-np.stack([G(out[...,i],.45*k) for i in range(3)],-1); return out+.45*o
def lattice(px0,py0,S,k):   # a square of the page's straight grid, in the survey's metres
  st=np.arange(0,S+64,64); LO,LA=np.meshgrid(W+(px0+st+.5)/k/KX,N-(py0+st+.5)/k/KY); E,Nn=T.transform(LO,LA,direction='INVERSE'); gi=np.arange(S)/64.; II,JJ=np.meshgrid(gi,gi,indexing='ij'); return ndi.map_coordinates(E,[II,JJ],order=1),ndi.map_coordinates(Nn,[II,JJ],order=1)
def block(a):
  bx,by,n=a; px0,py0=bx*TS-PAD,by*TS-PAD; S=n*TS+2*PAD; E,Nn=lattice(px0,py0,S,K); cc=E-1851800-.5; rr=5583000-Nn-.5
  r0,r1=max(0,int(rr.min())-6),min(H,int(rr.max())+7); c0,c1=max(0,int(cc.min())-6),min(Wd,int(cc.max())+7)
  if r1-r0<20 or c1-c0<20: return 0
  Rr=[rr-r0,cc-c0]; sm=lambda M,o=1:ndi.map_coordinates(np.asarray(M[r0:r1,c0:c1],dtype='float32'),Rr,order=o,mode='nearest'); dout=sm(DO)
  if dout.min()>330: return 0
  P5=np.asarray(A[:,r0*5:r1*5,c0*5:c1*5],dtype='float32'); ph=np.stack([ndi.map_coordinates(c,[(rr+.5)*5-.5-r0*5,(cc+.5)*5-.5-c0*5],order=1,mode='nearest') for c in P5])
  bed=np.clip(G(sm(BED.astype('float32')),1.5)*2-.5,0,1); run=np.zeros_like(bed); near=sm(ndi.binary_dilation(RUN,iterations=6).astype('float32'))>.05
  if near.any(): dd,ii=TREE.query(np.c_[cc[near]+.5,rr[near]+.5]); run[near]=np.clip((np.clip(_w[ii],1.6,4.4)-dd)/1.1+.5,0,1)
  out=draw(sm(dem,3),sm(dsm,3),ph,K,1.,(bed,run,None),float(ndi.map_coordinates(FLOWN,[[np.clip(rr.mean()/300-.5,0,8)],[np.clip(cc.mean()/300-.5,0,11)]],order=1)[0]),np.clip(1-(dout-1)/5,0,1)); f=(np.clip(1-(dout-8)/60,0,1)*(1-FAR)+FAR)[...,None]; ed=np.minimum(np.minimum(rr,H-rr),np.minimum(cc,Wd-cc)); al=np.clip(1-(dout-200)/100,0,1)*np.clip((ed-4)/60,0,1)
  im=np.dstack([out*f+PAPER*(1-f),al*255]); np.save(f'tmp/b{bx}_{by}.npy',np.clip(im[PAD:-PAD,PAD:-PAD],0,255).astype('uint8')); return 1
BOX=(-4096,-5120,9216,6144)   # the wide country, page metres
def wideart():
  k=.5; w_,h_=int((BOX[2]-BOX[0])*k),int((BOX[3]-BOX[1])*k); z=np.load('w2.npy'); s=np.load('w2s.npy'); p=np.load('w2p.npy'); o=np.zeros((h_,w_,3),'float32')
  st=64; gy=np.arange(0,h_+st,st); gx=np.arange(0,w_+st,st); LO,LA=np.meshgrid(W+(BOX[0]+(gx+.5)/k)/KX,N-(BOX[1]+(gy+.5)/k)/KY); E,Nn=T.transform(LO,LA,direction='INVERSE'); II,JJ=np.meshgrid(np.arange(h_)/st,np.arange(w_)/st,indexing='ij')
  cc=(ndi.map_coordinates(E,[II,JJ],order=1)-WB[0])/2-.5; rr=(WB[3]-ndi.map_coordinates(Nn,[II,JJ],order=1))/2-.5; sm=lambda M:ndi.map_coordinates(np.asarray(M,dtype='float32'),[rr,cc],order=1,mode='nearest')
  o=draw(sm(z),sm(s),np.stack([sm(c) for c in p]),k,.9); np.save('wideart.npy',np.clip(o*FAR+PAPER*(1-FAR),0,255).astype('uint8')); return o.shape
if __name__=='__main__':
  t=time.time()
  if sys.argv[1]=='wide': print(wideart(),time.time()-t)
  elif sys.argv[1]=='try':
    os.makedirs('tmp',exist_ok=True); x,y=int(sys.argv[2]),int(sys.argv[3]); block((x,y,2)); Image.fromarray(np.load(f'tmp/b{x}_{y}.npy')[...,:3]).save('try.png'); print(time.time()-t)
  else:
    n=3; J=[(x,y,n) for x in range(0,nx,n) for y in range(0,ny,n) if not os.path.exists(f'tmp/b{x}_{y}.npy') or '-f' in sys.argv]; os.makedirs('tmp',exist_ok=True)
    with Pool(4) as p: print(sum(p.imap_unordered(block,J)),len(J),time.time()-t)
