# where water runs: every hollow filled from its lowest way out, then each metre sent down to the one that filled it
import numpy as np, heapq, numba as nb, time
from numba.typed import List
@nb.njit(cache=True)
def flood(z):
    h,w=z.shape; n=h*w; f=z.ravel().copy(); done=np.zeros(n,np.uint8); to=np.full(n,-1,np.int32); order=np.empty(n,np.int32); k=0
    H=[(np.float32(0),np.int64(0))]; H.pop()
    for i in range(h):
        for j in (0,w-1): H.append((f[i*w+j],np.int64(i*w+j))); done[i*w+j]=1
    for j in range(1,w-1):
        for i in (0,h-1): H.append((f[i*w+j],np.int64(i*w+j))); done[i*w+j]=1
    heapq.heapify(H)
    while H:
        v,c=heapq.heappop(H); order[k]=c; k+=1; y=c//w; x=c%w
        for dy in (-1,0,1):
            for dx in (-1,0,1):
                if dy==0 and dx==0: continue
                Y=y+dy; X=x+dx
                if Y<0 or X<0 or Y>=h or X>=w: continue
                q=Y*w+X
                if done[q]: continue
                done[q]=1; to[q]=c
                if f[q]<v: f[q]=v
                heapq.heappush(H,(f[q],np.int64(q)))
    return to,order,f.reshape(h,w)
@nb.njit(cache=True)
def steer(f,to,order):
    # the steepest way down where there is one; the way the flood came where it is flat
    h,w=f.shape
    for y in range(1,h-1):
        for x in range(1,w-1):
            b=0.0; q=-1
            for dy in (-1,0,1):
                for dx in (-1,0,1):
                    if dy==0 and dx==0: continue
                    s=(f[y,x]-f[y+dy,x+dx])/(1.41421356 if dx and dy else 1.0)
                    if s>b: b=s; q=(y+dy)*w+x+dx
            if q>=0: to[y*w+x]=q
    return to
@nb.njit(cache=True)
def accum(to,order,add):
    a=add.ravel().astype(np.float32).copy()
    for k in range(order.size-1,-1,-1):
        c=order[k]
        if to[c]>=0: a[to[c]]+=a[c]
    return a
def run(z,add=None):
    to,o,f=flood(z.astype('float32')); to=steer(f,to,o); a=accum(to,o,np.ones_like(z,'float32') if add is None else add); return to,f,a.reshape(z.shape)
