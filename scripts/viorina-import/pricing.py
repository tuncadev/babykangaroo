#!/usr/bin/env python3
"""Resolve explicit workbook retail floors and wholesale costs with cell evidence."""
import argparse,json,re
from decimal import Decimal,ROUND_HALF_UP,ROUND_CEILING
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'.agents/artifacts/viorina-import'
KB=Path('/home/strangedenial/Documents/Kangaroo')

def size(text):
 m=re.search(r'(\d{3,4})\s*[*хx×]\s*(\d{3,4})',text,re.I)
 return tuple(map(int,m.groups())) if m else None

def amount(value):
 try:return Decimal(str(value))
 except:return None

def money(value,ceiling=False):
 if value is None:return None
 # Remove Excel binary noise below 0.000001, then never round a genuine retail floor down.
 value=value.quantize(Decimal('.000001'),rounding=ROUND_HALF_UP)
 return str(value.quantize(Decimal('.01'),rounding=ROUND_CEILING if ceiling else ROUND_HALF_UP))

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--csv-fallback',action='store_true');args=parser.parse_args()
 plan=json.loads((OUT/'plan.json').read_text())
 wb=next(w for w in json.loads((KB/'00_Index/workbook-analysis.json').read_text()) if w['path'].startswith('01_Prices'))
 sheets={s['name'].strip():{c['cell']:c for c in s['cells']} for s in wb['sheets']}
 def value(sh,ref):return sheets[sh].get(ref,{}).get('value')
 def pair(sh,row,costcol='G',retailcol='I'):
  return [amount(value(sh,f'{costcol}{row}')),amount(value(sh,f'{retailcol}{row}')),[f'{sh}!{costcol}{row}',f'{sh}!{retailcol}{row}']]
 def mattress(kind,dimension):
  row={'sonya2':6,'sonya2plus':7,'polskij':8,'cover':10}[kind]
  headers={size(str(c['value'])):re.sub(r'\d+','',ref) for ref,c in sheets['МАТРАСИ'].items() if re.fullmatch(r'[A-Z]+5',ref) and size(str(c['value']))}
  col=headers.get(dimension)
  if not col:return [None,None,[]]
  return [amount(value('МАТРАСИ',f'{col}{row}')),amount(value('МАТРАСИ',f'{col}{row+17}')),[f'МАТРАСИ!{col}{row}',f'МАТРАСИ!{col}{row+17}']]
 stats={'records':0,'retail_set':0,'cost_set':0,'retail_unresolved':0,'cost_unresolved':0,'csv_fallback':0}
 for p in plan['products']:
  pid=p['source_id'];sh=p['price_evidence']['sheet']
  for v in p['variants']:
   opts=v['options'];dim=next((size(val) for k,val in opts.items() if 'Розмір' in k and size(val)),None)
   notes=[];refs=[];cost=retail=None
   rows=p['price_evidence']['rows']
   if sh=='МАТРАСИ':
    kind='cover' if pid.startswith('namatracnik') else 'sonya2plus' if 'plus' in pid else 'polskij' if 'polskij' in pid else 'sonya2'
    cost,retail,refs=mattress(kind,dim)
   elif sh=='ШАФИ КУПЕ':
    height=re.search(r'\d+',opts.get('Висота',''));width=re.search(r'\d+',opts.get('Ширина',''))
    if height and width:
     row={1800:6,2000:7,2200:8,2400:9}.get(int(height.group()))
     col={1000:'B',1200:'C',1400:'D',1600:'E',1800:'F',2000:'G',2200:'H',2400:'I'}.get(int(width.group()))
     if row and col:cost=amount(value(sh,f'{col}{row}'));refs=[f'{sh}!{col}{row}']
    notes.append('Аркуш шаф містить лише гуртові ціни; роздрібного мінімуму немає.')
   elif sh=='RICHI':
    notes.append('G23/I23 не мають текстових заголовків ролей цін; потрібне підтвердження.')
   elif sh=='Boy та Princess':
    cost,retail,refs=pair(sh,26 if pid=='krislo-lizhkoboy' else 27,'H','J')
   elif sh=='Ліжко BANTIK':
    row=27 if pid=='lizhko-cloud' else 26 if pid=='lizhko-bantik' else 29
    cost,retail,refs=pair(sh,row,'H','J')
   elif sh in ['Преміум','СПЕЙС','ЕЛІТ'] and pid!='prostiradlo-deko':
    mechanism=next((v for k,v in opts.items() if k in ['Підйомний механізм','Модифікація']), 'Без механізму')
    mech=not mechanism.lower().startswith('без')
    if sh=='ЕЛІТ':
     # Source CSV lists 1550/1750 while workbook bed titles use 1500/1700 sleeping lengths.
     if dim and dim[0] in (1500,1700):row=(69 if dim[0]==1500 else 71)+int(mech)
     else:row=None;notes.append('Розміри ELIT у CSV не збігаються буквально з прайсом; не підміняти 1550/1750 на 1500/1700.')
    else:row=(97 if sh=='Преміум' else 38)+int(mech)
    if row:cost,retail,refs=pair(sh,row,'G','J' if sh!='ЕЛІТ' else 'I')
   else:
    # Choose a named bed row with the exact sleeping size; do not use packaging-only continuation rows.
    candidates=[]
    for row in rows:
     label=str(value(sh,f'A{row}') or value(sh,f'B{row}') or '')
     if dim and size(label)!=dim:continue
     if label and (amount(value(sh,f'G{row}')) is not None or amount(value(sh,f'H{row}')) is not None):candidates.append(row)
    if not candidates and not dim:
     candidates=[r for r in rows if amount(value(sh,f'G{r}')) is not None or amount(value(sh,f'H{r}')) is not None]
    # Rows for extras are selected separately.
    if pid in ['lizhko-bantik','lizhko-cloud']:candidates=candidates[:1]
    if len(candidates)==1:
     row=candidates[0]
     h=amount(value(sh,f'H{row}')) is not None
     cost,retail,refs=pair(sh,row,'H' if h else 'G','J' if h or sh=='Преміум' else 'I')
    else:notes.append('Неоднозначне зіставлення базового рядка прайсу з розміром/комплектацією.')
    if sh=='КІНДЕР-КУЛ':cost=None;notes.append('Заголовок G32 пошкоджений; гуртова роль G потребує підтвердження.')
   extras=[]
   if 'Захисний бортик' in opts and not opts['Захисний бортик'].lower().startswith('без'):
    row=28 if sh=='Ліжко BANTIK' else 42 if sh=='MELISA' else 25 if sh=='Valencia' else 27
    extras.append(pair(sh,row,'H' if sh=='Ліжко BANTIK' else 'G','J' if sh=='Ліжко BANTIK' else 'I'))
   if 'Додати матрац' in opts and not opts['Додати матрац'].lower().startswith('без'):
    actual=dim or ((1700,800) if sh=='ТОКІО' else None)
    # Prefer a documented same-sheet mattress row when available, preserving price conflicts as source context.
    candidates=[]
    for ref,c in sheets[sh].items():
     if ref.startswith('A') and 'матрац' in str(c['value']).lower() and 'соня' in str(c['value']).lower() and size(str(c['value']))==actual:
      candidates.append(int(re.search(r'\d+',ref).group()))
    extra=pair(sh,candidates[0]) if len(candidates)==1 else mattress('sonya2plus',actual)
    if extra[0] is None or extra[1] is None:
     fallback=mattress('sonya2plus',actual)
     extra=[extra[0] if extra[0] is not None else fallback[0],extra[1] if extra[1] is not None else fallback[1],extra[2]+fallback[2]]
    extras.append(extra)
   if 'LED підсвітка' in opts and not opts['LED підсвітка'].lower().startswith('без'):
    extras.append(pair(sh,103 if sh=='Преміум' else 44 if sh=='СПЕЙС' else 75,'G','J' if sh!='ЕЛІТ' else 'I'))
   if 'Подушка' in opts and not opts['Подушка'].lower().startswith('без'):
    extras.append(pair(sh,99 if sh=='Преміум' else 40 if sh=='СПЕЙС' else 73,'G','J' if sh!='ЕЛІТ' else 'I'))
   for ec,er,refs_extra in extras:
    cost=cost+ec if cost is not None and ec is not None else None
    retail=retail+er if retail is not None and er is not None else None
    refs+=refs_extra
   mode='documented_retail'
   if retail is None:
    notes.append('Повний роздріб для цього варіанта не визначено з документів.')
    if args.csv_fallback:
     retail=amount(v['source_fields']['13:Old Price']);mode='csv_fallback';stats['csv_fallback']+=1
   if cost is None:notes.append('Повна закупівельна вартість не визначена; не записувати нуль.')
   v['pricing']={'regular_price':money(retail,True),'cost':money(cost),'mode':mode,'evidence_cells':list(dict.fromkeys(refs)),'review_notes':notes}
   stats['records']+=1;stats['retail_set']+=retail is not None;stats['cost_set']+=cost is not None
 stats['retail_unresolved']=stats['records']-stats['retail_set'];stats['cost_unresolved']=stats['records']-stats['cost_set']
 plan['price_policy']='documented-retail-and-wholesale';plan['pricing_summary']=stats
 (OUT/'plan.json').write_text(json.dumps(plan,ensure_ascii=False,indent=2))
 (OUT/'pricing-summary.json').write_text(json.dumps(stats,indent=2))
 print(json.dumps(stats))
if __name__=='__main__':main()
