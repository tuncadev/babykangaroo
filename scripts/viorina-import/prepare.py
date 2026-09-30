#!/usr/bin/env python3
"""Build source-backed WooCommerce drafts; do not infer prices or live inventory."""
import csv, hashlib, html, json, re
from collections import defaultdict
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
KB=Path('/home/strangedenial/Documents/Kangaroo')
OUT=ROOT/'.agents/artifacts/viorina-import'

def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def text(value):return html.unescape(re.sub('<[^>]*>',' ',value))

# Explicit source-family relationships, not automatic fuzzy product matching.
FAMILIES={
'puf-kubo':('Пуф',[8],'Poufs'), 'puf-mini':('Пуф',[4],'Poufs'), 'puf-bono':('Пуф',[5],'Poufs'),
'puf-maxi':('Пуф',[6],'Poufs'),'puf-oreo':('Пуф',[7],'Poufs'),
'tumba-prilizhkova':('Ліжко BANTIK',[29],'Bedside tables'),
'prilizhkova-tumba':('Двоспальні ліжка',[63],'Bedside tables'),
'lizhko-cloud':('Ліжко BANTIK',[27,28],'Beds/Children'),
'lizhko-bantik':('Ліжко BANTIK',[26,28],'Beds/Children'),
'stil-pismovij-chester':('Стіл Chester',[28,29],'Desks'),
'penal-drajv':('Комплектуючі Драйв',[20],'Room collections/Драйв'),
'stelazh-t2-drajv':('Комплектуючі Драйв',[19],'Room collections/Драйв'),
'stelazh-drajv':('Комплектуючі Драйв',[18],'Room collections/Драйв'),
'komod-3-drajv':('Комплектуючі Драйв',[17],'Room collections/Драйв'),
'nastinna-polichka-drajv':('Комплектуючі Драйв',[16],'Room collections/Драйв'),
'shafa-drajv':('Комплектуючі Драйв',[15],'Room collections/Драйв'),
'dvospalne-lizhko-tiramisu':('Двоспальні ліжка',[119,120,121],'Beds/Double'),
'dvospalne-lizhko-quattro':('Двоспальні ліжка',[98,99,100],'Beds/Double'),
'dvospalne-lizhko-street':('Двоспальні ліжка',[109,110,111],'Beds/Double'),
'dvospalne-lizhko-insta':('Двоспальні ліжка',[72,73],'Beds/Double'),
'dvospalne-lizhko-bueno':('Двоспальні ліжка',[130,131,132],'Beds/Double'),
'dvospalne-lizhko-mirali':('Двоспальні ліжка',[85,86],'Beds/Double'),
'lizhko-tokio':('ТОКІО',[29],'Beds/Children/TOKIO'),
'krislo-lizhkoboy':('Boy та Princess',[26,27,28],'Beds/Children/BOY'),
'stil-london':('LONDON',[31,32],'Desks/London'),
'krislo-princess':('Boy та Princess',[26,27,28],'Beds/Children/Princess'),
'lizhko-dvospalne-podium':('Двоспальні ліжка',[61,62],'Beds/Double/PODIUM'),
'krislo-rozkladne-richi':('RICHI',[23],'Chair beds/Richi'),
'lizhko-dvospalne-palermo':('Двоспальні ліжка',[49,50,51],'Beds/Double/Palermo'),
'lizhko-brooklyn':('BROOKLYN',[25,26],'Beds/Children/Brooklyn'),
'lizhko-dvospalne-line':('Двоспальні ліжка',[21,22,23],'Beds/Double/Велюр Line Vertikal'),
'rio-dusty-rose':('RІО',[22],'Chair beds'),
'lizhko-odnospalne-bedroom3':('БЕД-РУМ',[6],'Room collections/BED-ROOM'),
'stil-pismovij-bed-room-3':('БЕД-РУМ',[5],'Desks/БР3'),
'prostiradlo-deko':('Преміум',[100],'Beds/Car beds/ELIT/Descriptions/Простирадло Деко'),
'namatracnik-vodoneproneknij-elit':('МАТРАСИ',[10,27],'Mattresses'),
'matrac-sonya-2-70mm':('МАТРАСИ',[6,23],'Mattresses/Viorina-DEKO'),
'matrac-sonya-2plus':('МАТРАСИ',[7,24],'Mattresses/Viorina-DEKO'),
'matrac-polskij':('МАТРАСИ',[8,25],'Mattresses/Viorina-DEKO'),
'dvospalne-lizhko-oscar-plus':('Двоспальні ліжка',[37,38],'Beds/Double/Oscar та Oscar Plus'),
'bed-room-5-u-bilomu-korpusi':('БЕД-РУМ',[7],'Room collections/BED-ROOM'),
'bed-room-5-korpus-taho':('БЕД-РУМ',[7],'Room collections/BED-ROOM'),
'bed-room-3':('БЕД-РУМ',[4],'Room collections/BED-ROOM'),
'valencia':('Valencia',[23,24],'Beds/Children/Valencia'),
'smart':('SMART',[53],'Chair beds/SMART'),
'malyatko':('МАЛЯТКО',[27],'Chair beds/Малятко'),
'melisa':('MELISA',[41],'Beds/Children/Melisa'),
'kinder-cool':('КІНДЕР-КУЛ',[33,34,35],'Beds/Children/KinderCool'),
'velyur':('Двоспальні ліжка',[8,9,10],'Beds/Double/ВЕЛЮР'),
'lizhko-sofia':('Sofia',[25,26],'Beds/Children/SOFIA'),
}

def family(pid):
 if pid in FAMILIES:return FAMILIES[pid]
 if pid.startswith('space'):return 'СПЕЙС',[38,39],'Beds/Car beds/SPACE'
 if pid.startswith('lizhko-avtomobil-elit'):return 'ЕЛІТ',[69,70,71,72],'Beds/Car beds/ELIT'
 if pid.startswith('lizhko-avtomobil-premium'):return 'Преміум',[97,98],'Beds/Car beds/PREMIUM'
 if pid.startswith('shafa-kupe-'):return 'ШАФИ КУПЕ',[4,5,6,7,8,9],'Wardrobes/КУПЕ'
 if 'teenager' in pid or pid in ['stil-pismovij','stil-pismovij-korpus-taho']:
  row=34 if 'kutovij' in pid else 36 if pid.startswith('komod') else 35 if pid.startswith('shafa') else 33
  return 'TEENAGER',[row],'Room collections/Teenager'
 raise ValueError('Unmapped source product: '+pid)


def main():
 source=next((KB/'03_Catalogues').glob('*.csv'))
 with source.open(encoding='utf-8-sig',newline='') as f:reader=csv.reader(f,delimiter=';');headers=next(reader);rows=list(reader)
 grouped=defaultdict(list)
 for n,r in enumerate(rows,1):
  if len(r)!=30:raise ValueError(f'Record {n} has {len(r)} columns')
  grouped[r[0]].append((n,r))
 wb=next(w for w in json.loads((KB/'00_Index/workbook-analysis.json').read_text()) if w['path'].startswith('01_Prices'))
 sheets={s['name'].strip():s for s in wb['sheets']}
 docs=json.loads((KB/'00_Index/document-text.json').read_text())
 products=[];all_urls=set()
 for pid,records in grouped.items():
  sheet,selected_rows,folder=family(pid)
  cells=sheets[sheet]['cells']
  evidence=[c for c in cells if int(re.search(r'\d+',c['cell']).group()) in selected_rows]
  packaging=[c for c in evidence if re.match(r'^(K|L|M|N|J)\d+$',c['cell']) and isinstance(c['value'],str) and any(x in c['value'].lower() for x in ['кг','місц','місць','пак','габар','упаков'])]
  if sheet=='ШАФИ КУПЕ':packaging=[c for c in evidence if c['cell']==('J6' if '4h' in pid else 'J5')]
  warnings=[]
  if pid in ['krislo-lizhkoboy','krislo-princess']:warnings.append('Пакування N27/N28 неоднозначне між BOY/Princess та сусідніми рядками; не застосовувати до доставки без уточнення.')
  if pid=='dvospalne-lizhko-oscar-plus':warnings.append('Пакування M37/M38 розділено між рядками розмірів; потрібне уточнення комплектації місць.')
  if not packaging:warnings.append('Окремі підтверджені габарити пакування не знайдені в зіставлених рядках прайсу.')
  prefix='04_Products/'+folder+'/'
  # Broad category mappings must not attach descriptions for unrelated models.
  narrow=folder not in ['Beds/Children','Beds/Double','Chair beds','Desks','Mattresses']
  relevant=[d for d in docs if narrow and d['path'].startswith(prefix) and d['path'].endswith('.docx')]
  if 'BED-ROOM' in folder:
   number='5' if '5-' in pid else '3'
   relevant=[d for d in relevant if 'ROOM '+number in d['path'] or 'ROOM'+number in d['path']]
  if folder in ['Beds/Car beds/ELIT','Beds/Car beds/PREMIUM','Beds/Car beds/SPACE']:
   relevant=[d for d in relevant if 'Простирадло' not in d['path']]
  # Exact source options are the native WooCommerce variation attributes.
  attribute_names=[];variants=[];combo_seen=set()
  for n,r in records:
   options={}
   for opt in r[25:]:
    if not opt.strip():continue
    key,sep,value=opt.partition(':')
    if not sep or not key.strip() or not value.strip():raise ValueError(f'Malformed option record {n}: {opt}')
    key=key.strip();value=value.strip()
    if key in options:raise ValueError(f'Duplicate option label in record {n}')
    options[key]=value
    if key not in attribute_names:attribute_names.append(key)
   combo=tuple(sorted(options.items()))
   if combo in combo_seen:raise ValueError(f'Duplicate variation options: {pid}')
   combo_seen.add(combo)
   urls=re.findall(r'\]\((https?://[^)]+)\)',r[18])
   for u in urls:
    if not u.startswith('http://e-c.storage.googleapis.com/') and not u.startswith('https://e-c.storage.googleapis.com/'):raise ValueError('Unexpected image host')
   all_urls.update(urls)
   variants.append({'source_record':n,'source_variant':r[1],'supplier_sku':r[11],'sku':f'VD-{pid}-{r[1]}','options':options,'images':urls,'description_html':r[4],'source_fields':dict(zip([f'{i+1}:{h}' for i,h in enumerate(headers)],r))})
  attributes=[{'name':name,'values':list(dict.fromkeys(v['options'].get(name,'') for v in variants))} for name in attribute_names]
  if any('' in a['values'] for a in attributes):raise ValueError(f'Incomplete variant options {pid}')
  r=records[0][1]
  categories=list(dict.fromkeys(c.strip() for _,row in records for c in row[14].splitlines() if c.strip()))
  if not categories:
   if 'puf' in pid:categories=['Пуфи']
   elif 'dvospal' in pid:categories=['Двоспальні ліжка']
   elif 'tumba' in pid:categories=['Приліжкові тумби']
   else:categories=['Дитячі ліжка']
  description_text=text(r[4])
  dimensional_lines=[s.strip() for s in re.split(r'[\n\r]+',description_text) if re.search(r'(габар|розмір|ширин|висот|довжин|глибин|ваг|навантаж|пакува|місц)',s,re.I) and s.strip()]
  products.append({'source_id':pid,'name':r[3],'sku':f'VD-{pid}','type':'variable' if len(variants)>1 else 'simple','categories':categories,'description_html':r[4],'attributes':attributes,'variants':variants,'source_dimensions_text':dimensional_lines,'supplier_documents':relevant,'price_evidence':{'workbook':wb['path'],'sheet':sheet,'rows':selected_rows,'cells':evidence},'packaging_evidence':packaging,'warnings':warnings,'knowledge_folder':folder})
 plan={'source_csv':str(source),'source_sha256':sha(source),'price_workbook':str(KB/wb['path']),'price_sha256':sha(KB/wb['path']),'status':'draft','price_policy':'unset','live_stock_policy':'do_not_infer','products':products,'image_urls':sorted(all_urls)}
 OUT.mkdir(parents=True,exist_ok=True)
 (OUT/'plan.json').write_text(json.dumps(plan,ensure_ascii=False,indent=2))
 print(json.dumps({'products':len(products),'records':sum(len(p['variants']) for p in products),'variable_products':sum(p['type']=='variable' for p in products),'unique_image_urls':len(all_urls),'products_with_packaging_evidence':sum(bool(p['packaging_evidence']) for p in products)},ensure_ascii=False))

if __name__=='__main__':main()
