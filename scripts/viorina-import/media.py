#!/usr/bin/env python3
"""Fetch only supplier-listed images and create 1200px WebP media for import."""
import hashlib,io,json,time,urllib.request,urllib.parse
from concurrent.futures import ThreadPoolExecutor,as_completed
from pathlib import Path
from PIL import Image,ImageOps,ImageCms
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'.agents/artifacts/viorina-import'

def fetch(url):
 key=hashlib.sha256(url.encode()).hexdigest()
 target=OUT/'media'/f'{key}.webp'
 document=target.with_suffix('.pdf')
 if document.exists():return url,{'path':str(document),'sha256':hashlib.sha256(document.read_bytes()).hexdigest(),'kind':'document','extension':'pdf','status':'ready'}
 if target.exists():
  with Image.open(target) as im:width,height=im.size
  return url,{'path':str(target),'sha256':hashlib.sha256(target.read_bytes()).hexdigest(),'width':width,'height':height,'kind':'image','extension':'webp','status':'ready'}
 error=''
 for attempt in range(3):
  try:
   request=urllib.request.Request(url.replace('http://','https://',1),headers={'User-Agent':'BabyKangarooSupplierImport/1.0'})
   with urllib.request.urlopen(request,timeout=35) as response:
    if urllib.parse.urlparse(response.geturl()).hostname!='e-c.storage.googleapis.com':raise ValueError('Unexpected redirected host')
    data=response.read(25*1024*1024+1)
   if len(data)>25*1024*1024:raise ValueError('Image exceeds 25MB limit')
   if data.startswith(b'%PDF-'):
    document.write_bytes(data)
    return url,{'path':str(document),'sha256':hashlib.sha256(data).hexdigest(),'kind':'document','extension':'pdf','status':'ready'}
   with Image.open(io.BytesIO(data)) as source:
    image=ImageOps.exif_transpose(source)
    alpha=image.convert('RGBA').getchannel('A') if 'A' in image.getbands() or 'transparency' in image.info else None
    icc=image.info.get('icc_profile')
    if icc:image=ImageCms.profileToProfile(image,ImageCms.ImageCmsProfile(io.BytesIO(icc)),ImageCms.createProfile('sRGB'),outputMode='RGB')
    else:image=image.convert('RGB')
    if alpha is not None:image.putalpha(alpha)
    image.thumbnail((1200,1200),Image.Resampling.LANCZOS)
    image.save(target,'WEBP',quality=82,method=6)
    width,height=image.size
   return url,{'path':str(target),'sha256':hashlib.sha256(target.read_bytes()).hexdigest(),'width':width,'height':height,'kind':'image','extension':'webp','status':'ready'}
  except Exception as exc:
   error=str(exc)
   time.sleep(attempt+1)
 return url,{'status':'failed','error':error}

def main():
 plan=json.loads((OUT/'plan.json').read_text());results={}
 with ThreadPoolExecutor(max_workers=8) as pool:
  futures=[pool.submit(fetch,url) for url in plan['image_urls']]
  for n,future in enumerate(as_completed(futures),1):
   url,item=future.result();results[url]=item
   if n%100==0:print(f'Prepared {n}/{len(futures)} supplier images',flush=True)
 (OUT/'media.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
 print(json.dumps({'ready':sum(i['status']=='ready' for i in results.values()),'failed':sum(i['status']!='ready' for i in results.values()),'documents':sum(i.get('kind')=='document' for i in results.values()),'unique_content':len({i['sha256'] for i in results.values() if i['status']=='ready'})},ensure_ascii=False))
if __name__=='__main__':main()
