"""Read cached cell values from a supplier .xlsx without recalculating formulas."""
import re
import zipfile
from xml.etree import ElementTree as ET

NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
REL = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
NUMBER = re.compile(r'-?\d+(\.\d+)?([eE]-?\d+)?')


def load(path):
    """Return {sheet name: {cell ref: value}}; empty cells are omitted."""
    with zipfile.ZipFile(path) as archive:
        strings = []
        if 'xl/sharedStrings.xml' in archive.namelist():
            strings = [''.join(t.text or '' for t in item.findall('.//m:t', NS))
                       for item in ET.fromstring(archive.read('xl/sharedStrings.xml'))]
        rels = {r.attrib['Id']: r.attrib['Target'].lstrip('/') for r in
                ET.fromstring(archive.read('xl/_rels/workbook.xml.rels'))}
        sheets = {}
        for sheet in ET.fromstring(archive.read('xl/workbook.xml')).findall('m:sheets/m:sheet', NS):
            target = rels[sheet.attrib[REL]]
            part = target if target.startswith('xl/') else 'xl/' + target
            cells = {}
            for cell in ET.fromstring(archive.read(part)).findall('m:sheetData/m:row/m:c', NS):
                node = cell.find('m:v', NS)
                value = node.text if node is not None else None
                if cell.attrib.get('t') == 's' and value is not None:
                    value = strings[int(value)]
                elif cell.attrib.get('t') == 'inlineStr':
                    value = ''.join(t.text or '' for t in cell.findall('.//m:t', NS))
                if value is not None and value.strip() != '':
                    cells[cell.attrib['r']] = value
            sheets[sheet.attrib['name'].strip()] = cells
    return sheets


def is_number(value):
    return value is not None and NUMBER.fullmatch(str(value).strip()) is not None


def split_ref(ref):
    match = re.fullmatch(r'([A-Z]+)(\d+)', ref)
    return match.group(1), int(match.group(2))
