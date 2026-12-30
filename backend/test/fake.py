"""Synthetic workbooks only. No production input or credentials."""
from pathlib import Path
import sys
from openpyxl import Workbook, load_workbook

root = Path(sys.argv[1])
if len(sys.argv) > 2:
    result = load_workbook(root / "download.xlsx", data_only=True)
    assert len(result.worksheets) >= 3
    sheet = result.worksheets[1]
    assert sheet["C8"].value == "Synthetic One" and sheet["C9"].value == "Synthetic Two"
    assert sheet["E8"].value == 8 and sheet["BD8"].value == 20
    assert any(c.value is not None for c in sheet[8][79:85])
    sys.exit()

book = Workbook()
table = book.active
table.append(["Register", "Student", None, None, None, None, "1", "2"])
table.append([])
table.append([None] * 6 + ["CO1", "CO2"])
table.append([None] * 6 + [10, 10])
table.append(["000000001", "Synthetic One", None, None, None, None, 8, 9])
table.append(["000000002", "Synthetic Two", None, None, None, None, 7, 6])
book.save(root / "cat.xlsx")
table["G5"], table["H5"] = 20, 20
book.save(root / "assignment.xlsx")
table["B5"] = "=1+1"
book.save(root / "formula.xlsx")
book = Workbook()
book.active.append(["Main Exam Code", "Grade"])
book.active.append(["FAKE101", "A"])
book.active.append(["FAKE101", "U"])
book.save(root / "terminal.xlsx")
