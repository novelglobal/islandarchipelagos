# the open surveys (LINZ, CC BY 4.0), read a window at a time. Which ones: surveys.json. The farm's frame: B, the wide country: WB, metres NZTM
import rasterio, numpy as np, sys, os, json, time, concurrent.futures as cf
from rasterio.enums import Resampling as RS
HERE=os.path.dirname(os.path.abspath(__file__))+'/'; SITE=HERE+'../../repo-static/'; SV=json.load(open(HERE+'surveys.json')); B=tuple(SV['farm']); WB=tuple(SV['wide'])
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tiff',GDAL_HTTP_MAX_RETRY='4',GDAL_HTTP_RETRY_DELAY='1')
I='/vsicurl/https://nz-imagery.s3-ap-southeast-2.amazonaws.com/'; E='/vsicurl/https://nz-elevation.s3-ap-southeast-2.amazonaws.com/'
PHOTO=I+SV['photo']+'/rgb/2193/'; DEM=E+SV['laser']+'/dem_1m/2193/'; DSM=E+SV['laser']+'/dsm_1m/2193/'; WDEM=E+SV['laser_wide']+'/dem_1m/2193/'; WDSM=E+SV['laser_wide']+'/dsm_1m/2193/'
OX,OY=1828000,5622000   # the corner of sheet BK35
def sheet(e,n):
  i=int((e-OX)//24000); j=int((OY-n)//36000); L='BK BL BM'.split()[j]; return f'{L}{35+i}',e-OX-24000*i,OY-n-36000*j
def tile(e,n,sc):
  s,x,y=sheet(e,n); w,h={10000:(4800,7200),5000:(2400,3600),1000:(480,720)}[sc]
  return f'{s}_{sc}_{int(y//h)+1:02d}{int(x//w)+1:02d}'
def tiles(l,b_,r,t,sc):
  w,h={10000:(4800,7200),5000:(2400,3600),1000:(480,720)}[sc]; S=set()
  xs=np.arange(l,r+w,w/2); ys=np.arange(b_,t+h,h/2)
  for x in xs:
    for y in ys:
      x_=min(x,r-1); y_=min(y,t-1); S.add(tile(x_,y_,sc))
  return sorted(S)
def one(a):
  pre,n,box,res=a
  try:
    with rasterio.open(pre+n+'.tiff') as d:
      b=d.bounds; l,bo,r,t=max(b.left,box[0]),max(b.bottom,box[1]),min(b.right,box[2]),min(b.top,box[3])
      if r<=l or t<=bo: return None
      w=rasterio.windows.from_bounds(l,bo,r,t,d.transform); h_,w_=round((t-bo)/res),round((r-l)/res)
      return (round((box[3]-t)/res),round((l-box[0])/res),d.read(1,window=w,out_shape=(h_,w_),resampling=RS.average) if d.count==1 else d.read([1,2,3],window=w,out_shape=(3,h_,w_),resampling=RS.average))
  except Exception as e: print(n,str(e)[:90]); return None
def wide(pre,box,res,sc,rgb=0):
  H,W=round((box[3]-box[1])/res),round((box[2]-box[0])/res); o=np.zeros((3,H,W),'uint8') if rgb else np.full((H,W),np.nan,'float32')
  with cf.ThreadPoolExecutor(12) as ex:
    for q in ex.map(one,[(pre,n,box,res) for n in tiles(*box,sc)]):
      if q is None: continue
      y,x,a=q
      if rgb: o[:,y:y+a.shape[1],x:x+a.shape[2]]=a
      else: a=np.where(a<-100,np.nan,a); s=o[y:y+a.shape[0],x:x+a.shape[1]]; s[:]=np.where(np.isfinite(a),a,s)
  return o
if __name__=='__main__':   # python src.py  → everything the other steps read, in the folder it is run from
  t=time.time(); say=lambda n:print(n,round(time.time()-t))
  np.save('dem.npy',wide(DEM,B,1,10000)); np.save('dsm.npy',wide(DSM,B,1,10000)); say('laser')
  h,w_=round((B[3]-B[1])*5),round((B[2]-B[0])*5); o=np.lib.format.open_memmap('p26_5.npy',mode='w+',dtype='uint8',shape=(3,h,w_))
  with cf.ThreadPoolExecutor(3) as ex:
    for j,a in ex.map(lambda j:(j,wide(PHOTO,(B[0],B[3]-(j+1)*200,B[2],B[3]-j*200),.2,5000,1)),range(h//1000)): o[:,j*1000:(j+1)*1000]=a
  say('photo')
  for n,a,b in (('w2',WDEM,DEM),('w2s',WDSM,DSM)): z,f=wide(a,WB,2,10000),wide(b,WB,2,10000); np.save(n+'.npy',np.where(np.isfinite(f),f,z))
  np.save('w2p.npy',wide(PHOTO,WB,2,5000,1)); say('wide')
