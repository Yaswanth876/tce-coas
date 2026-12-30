"""Inspect untrusted workbooks in a bounded child process before registration."""
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile
from defusedxml import ElementTree as ET

MAX_EXPANDED = 32 * 1024 * 1024


def check(condition):
    if not condition:
        raise ValueError()


def inspect_xlsx(path):
    from openpyxl.utils.cell import coordinate_to_tuple
    from openpyxl import load_workbook

    with ZipFile(path) as book:
        entries = book.infolist()
        names = {e.filename for e in entries}
        check(len(names) == len(entries) <= 512)
        check({"[Content_Types].xml", "xl/workbook.xml"} <= names)
        check(sum(e.file_size for e in entries) <= MAX_EXPANDED)
        cells = 0
        for entry in entries:
            name = entry.filename.lower()
            check(not name.startswith("/") and ".." not in name and "\\" not in name)
            check(not any(x in name for x in ("vbaproject", "macrosheets", "externallinks",
                                             "embeddings/", "activex/", "connections.xml", ".bin")))
            if not name.endswith((".xml", ".rels")):
                continue
            tree = ET.fromstring(book.read(entry))
            for element in tree.iter():
                tag = element.tag.split("}")[-1]
                check(element.get("TargetMode", "").lower() != "external")
                check("macroenabled" not in element.get("ContentType", "").lower())
                if not name.startswith("xl/worksheets/"):
                    continue
                check(tag not in ("f", "oleObject", "hyperlink"))
                if tag == "c":
                    cells += 1
                    row, col = coordinate_to_tuple(element.attrib["r"])
                    check(cells <= 200000 and row <= 10000 and col <= 512)
                if tag in ("dimension", "mergeCell"):
                    for ref in element.attrib["ref"].split(":"):
                        row, col = coordinate_to_tuple(ref)
                        check(row <= 10000 and col <= 512)
    workbook = load_workbook(path, read_only=True, keep_links=False)
    try:
        check(1 <= len(workbook.worksheets) <= 20 and cells > 0)
        for sheet in workbook:
            for row in sheet.iter_rows(values_only=True):
                for value in row:
                    if isinstance(value, str):
                        check(len(value) <= 2048 and not value.lstrip().startswith("="))
    finally:
        workbook.close()


def inspect_xls(path):
    import xlrd
    data = path.read_bytes()
    check(data.startswith(bytes.fromhex("D0CF11E0A1B11AE1")))
    for marker in ("_VBA_PROJECT", "VBA", "ObjectPool"):
        check(marker.encode("utf-16le") not in data)
    book = xlrd.open_workbook(file_contents=data, on_demand=True)
    try:
        check(1 <= book.nsheets <= 20)
        sheet = book.sheet_by_index(0)
        check(sheet.nrows * sheet.ncols <= 200000 and sheet.nrows > 1)
        check({"Main Exam Code", "Grade"} <= {str(v).strip() for v in sheet.row_values(0)})
    finally:
        book.release_resources()


if __name__ == "__main__":
    try:
        if sys.platform.startswith("linux"):
            import resource
            resource.setrlimit(resource.RLIMIT_AS, (768 << 20, 768 << 20))
        file = Path(json.loads(sys.argv[1])["path"])
        if file.suffix == ".xlsx":
            inspect_xlsx(file)
        else:
            inspect_xls(file)
        print(json.dumps({"status": "ok"}))
    except Exception:
        print(json.dumps({"status": "invalid"}))
