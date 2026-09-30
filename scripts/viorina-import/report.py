#!/usr/bin/env python3
"""Render the import receipt and documented price coverage for owner review."""
import csv,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'.agents/artifacts/viorina-import'

def main():
 receipt=json.loads((OUT/'receipt.json').read_text())
 plan=json.loads((OUT/'plan.json').read_text())
 pricing=plan['pricing_summary']
 imported={p['source_id']:p for p in receipt['products']}
 lines=['# Viorina Deko — результат імпорту BabyKangaroo','',
        f'- Товарів-чернеток: {len(imported)}.',
        f'- Варіативних товарів: {sum(p["type"]=="variable" for p in imported.values())}; простих: {sum(p["type"]=="simple" for p in imported.values())}.',
        f'- Варіацій WooCommerce: {sum(len(p["variation_ids"]) for p in imported.values())}.',
        f'- Джерельних записів: {sum(p["source_records"] for p in imported.values())}.',
        f'- Створених вкладень WordPress: {len(receipt["created_attachment_ids"])}.',
        f'- Валюта: {receipt["currency"]}; розміри: {receipt["dimension_unit"]}; вага: {receipt["weight_unit"]}.',
        f'- Документований роздріб задано для {pricing["retail_set"]} записів; не визначено для {pricing["retail_unresolved"]}.',
        f'- Закупівельну вартість задано для {pricing["cost_set"]} записів; не визначено для {pricing["cost_unresolved"]}.',
        f'- Товарів із зіставленими клітинками пакування: {sum(bool(p["packaging_evidence"]) for p in plan["products"])} (не всі ці клітинки однозначні).',
        f'- Помилок імпорту товарів: {len(receipt["errors"])}; помилок медіа: {len(receipt["image_failures"])}.', '',
        '## Перед публікацією','',
        '- Переглянути джерельні розміри, комплектацію й варіанти. Значення пакування не записувалися як габарити самого товару.',
        '- Заповнити/узгодити відсутній роздріб і собівартість. CSV Old Price не використано як заміну документа.',
        '- Перевірити актуальність запасів: фактичні кількості не переносилися зі знімка вересня. Стандартні значення WooCommerce не доводять наявність постачальника.',
        '- Для варіантів без окремого фото перевірити представлення; для PDF-документів джерела лишаються інструкціями, не фотографіями.',
        '- Адмін-панель товару «Viorina Deko — джерело та перевірка» містить записи пакування, джерельні клітинки, мінімальні ціни, закупівельні вартості та примітки.',
        '- Операційний звіт не замінює візуальний/післяопераційний аудит; такі перевірки не виконувалися відповідно до політики проєкту.', '',
        '## Товари','', '| Товар | ID | Варіацій | Фото | PDF | Записів без окремого фото |','| --- | ---: | ---: | ---: | ---: | ---: |']
 for p in plan['products']:
  r=imported.get(p['source_id'])
  if r:
   lines.append(f'| [{p["name"]}]({r["edit_url"]}) | {r["product_id"]} | {len(r["variation_ids"])} | {r["images"]} | {r["documents"]} | {len(r["missing_variant_images"])} |')
 if receipt['errors'] or receipt['image_failures']:
  lines+=['','## Помилки','','```json',json.dumps({'products':receipt['errors'],'media':receipt['image_failures']},ensure_ascii=False,indent=2),'```']
 (OUT/'REPORT.md').write_text('\n'.join(lines)+'\n')
 with (OUT/'pricing-review.csv').open('w',encoding='utf-8-sig',newline='') as f:
  writer=csv.writer(f);writer.writerow(['product_source_id','variant_source_id','record','retail_UAH','cost_UAH','source_cells','review_notes'])
  for p in plan['products']:
   for v in p['variants']:
    q=v['pricing'];writer.writerow([p['source_id'],v['source_variant'],v['source_record'],q['regular_price'],q['cost'],'; '.join(q['evidence_cells']),' '.join(q['review_notes'])])
 print(json.dumps({'draft_products':len(imported),'variations':sum(len(p['variation_ids']) for p in imported.values()),'attachments_created':len(receipt['created_attachment_ids']),'product_errors':len(receipt['errors']),'media_errors':len(receipt['image_failures']),'retail_set':pricing['retail_set'],'cost_set':pricing['cost_set']},ensure_ascii=False))
if __name__=='__main__':main()
