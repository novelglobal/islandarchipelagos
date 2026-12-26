# the drawing cut into squares, five levels, into ./tiles; --put moves them into the site and the list into farm-map.json
import numpy as np,os,shutil,json,sys,time; from PIL import Image; from multiprocessing import Pool; from scipy import ndimage as ndi
from src import SITE; TS=512; OUT='tiles'; Q=[60,56,50,46,40]; PAPER=np.array([232,236,226],'float32'); BOX=(-3584,-5120,9216,6144)
m=json.load(open(SITE+'farm-map.json')); W_,H_=m['box'][2:]
V=None
def z4(a):   # one 128 m square at 4 px a metre: the farm drawn over the wider country
  x,y=a; bx,by=x//3*3,y//3*3; f=f'tmp/b{bx}_{by}.npy'
  if not os.path.exists(f): return None
  b=np.load(f,mmap_mode='r'); q=b[(y-by)*TS:(y-by+1)*TS,(x-bx)*TS:(x-bx+1)*TS]
  if q.shape[:2]!=(TS,TS): q=np.pad(q,((0,TS-q.shape[0]),(0,TS-q.shape[1]),(0,0)))
  return np.asarray(q,'float32')
def under(x0,y0,n,k):  # the wide drawing under it, k px a metre
  g=WIDE; Y=(y0+(np.arange(n)+.5)/k-BOX[1])*.5-.5; X=(x0+(np.arange(n)+.5)/k-BOX[0])*.5-.5; yy,xx=np.meshgrid(Y,X,indexing='ij'); return np.stack([ndi.map_coordinates(g[...,c],[yy,xx],order=1,mode='nearest') for c in range(3)],-1)
def save(im,z,x,y): p=f'{OUT}/{z}-{x}-{y}.webp'; Image.fromarray(np.clip(im+.5,0,255).astype('uint8')).save(p,quality=Q[z],method=6); return z,x,y,os.path.getsize(p)
def four(a):
  q=z4(a); 
  if q is None or q[...,3].max()<8: return None
  x,y=a; al=q[...,3:]/255; im=q[...,:3]*al
  if al.min()<1: im=im+under(x*128,y*128,TS,4)*(1-al)
  np.save(f'{OUT}/_{x}_{y}.npy',np.clip(im,0,255).astype('uint8')); return save(im,4,x,y)
if __name__=='__main__':
  t=time.time(); shutil.rmtree(OUT,1); os.makedirs(OUT); w=np.load('wideart.npy')[:,256:].astype('float32'); h_,w_=w.shape[:2]; e=np.minimum(np.minimum(np.arange(h_)[:,None],h_-1-np.arange(h_)[:,None]),np.minimum(np.arange(w_)[None],w_-1-np.arange(w_)[None])); f=np.clip(e/220,0,1)[...,None]; f=f*f*(3-2*f); WIDE=w*f+PAPER*(1-f); r=[]
  with Pool(4) as p: r+=[q for q in p.map(four,[(x,y) for y in range(23) for x in range(31)],8) if q]
  lv={(x,y):np.load(f'{OUT}/_{x}_{y}.npy') for z,x,y,_ in r}
  for z in (3,2,1,0):
    k=.25*2**z; q=TS/k; up={}
    keys={(x>>1,y>>1) for x,y in lv} if z>1 else {(x,y) for x in range(int(BOX[0]//q),int(-(-BOX[2]//q))) for y in range(int(BOX[1]//q),int(-(-BOX[3]//q)))}
    for x,y in sorted(keys):
      im=under(x*q,y*q,TS,k) if k>=.5 else np.stack([np.asarray(Image.fromarray(under(x*q,y*q,TS*2,k*2)[...,c]).resize((TS,TS),Image.BOX)) for c in range(3)],-1)
      if q*x>=BOX[2] or q*y>=BOX[3]: continue
      ex=(x*q+(np.arange(TS)+.5)/k); ey=(y*q+(np.arange(TS)+.5)/k); im[(ey<BOX[1])|(ey>BOX[3])]=PAPER; im[:,(ex<BOX[0])|(ex>BOX[2])]=PAPER
      if z>=1 or 1:
        for i in (0,1):
          for j in (0,1):
            c=lv.get((2*x+i,2*y+j))
            if c is not None: im[j*256:j*256+256,i*256:i*256+256]=np.asarray(Image.fromarray(c).resize((256,256),Image.BOX if z>1 else Image.BOX))
      up[(x,y)]=np.clip(im,0,255).astype('uint8'); r.append(save(im,z,x,y))
    lv=up
  for f in os.listdir(OUT):
    if f[0]=='_': os.remove(OUT+'/'+f)
  tl={}; has={}
  for z in range(5):
    l=[q for q in r if q[0]==z]; xs=[q[1] for q in l]; ys=[q[2] for q in l]; b=[min(xs),min(ys),max(xs),max(ys)]; s={(q[1],q[2]) for q in l}; tl[str(z)]=b; has[str(z)]=[''.join('1' if (x,y) in s else '0' for x in range(b[0],b[2]+1)) for y in range(b[1],b[3]+1)]; print(z,b,len(l),sum(q[3] for q in l)//1024,'KB')
  print(time.time()-t)
  if '--put' in sys.argv:
    d=SITE+'farm-t/'; [os.remove(d+f) for f in os.listdir(d) if f.endswith('.webp')]; [shutil.copy(OUT+'/'+f,d+f) for f in os.listdir(OUT)]; m['tiles']=tl; m['has']=has; m['tv']=m.get('tv',1)+1; json.dump(m,open(SITE+'farm-map.json','w'),separators=(',',':'),ensure_ascii=False)
