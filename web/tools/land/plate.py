# the pinetum's own plate, from the same squares as the farm, so near and far are one drawing: repo-static/pinetum-art.webp. After tiles.py
import json,numpy as np; from PIL import Image; from scipy import ndimage as ndi; from src import SITE
m=json.load(open(SITE+'farm-map.json')); N,W=m['box'][:2]; KX,KY=m['k']; n,w,s,e=json.load(open(SITE+'pinetum-lidar.json'))['ground']; PW,PH=Image.open(SITE+'pinetum-art.webp').size
x0,x1,y0,y1=(w-W)*KX,(e-W)*KX,(N-n)*KY,(N-s)*KY; T=128; a,b,c,d=int(x0//T),int(x1//T)+1,int(y0//T),int(y1//T)+1; big=Image.new('RGB',((b-a)*512,(d-c)*512),(232,236,226))
for x in range(a,b):
  for y in range(c,d): big.paste(Image.open(SITE+f'farm-t/4-{x}-{y}.webp'),((x-a)*512,(y-c)*512))
im=np.asarray(big.resize((PW,PH),Image.LANCZOS,box=((x0-a*T)*4,(y0-c*T)*4,(x1-a*T)*4,(y1-c*T)*4)),'float32')
yy,xx=np.mgrid[0:PH,0:PW]; f=np.clip(np.minimum(np.minimum(xx,PW-1-xx),np.minimum(yy,PH-1-yy))/140,0,1); f=(f*f*(3-2*f))[...,None]
Image.fromarray(np.clip(im*f+np.array([232,236,226],'float32')*(1-f),0,255).astype('uint8')).save(SITE+'pinetum-art.webp',quality=66,method=6); print(PW,PH)
