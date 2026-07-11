import sys

from openpyxl import load_workbook

sys.stdout.reconfigure(encoding="utf-8")

workbook = load_workbook(
    "GS_PEMARKAHAN PENARAFAN BINTANG PENGURUSAN PENTADBIRAN UPM 2025_2026.xlsx",
    read_only=True,
    data_only=False,
)

for sheet in workbook.worksheets:
    formulas = sum(
        1
        for row in sheet.iter_rows()
        for cell in row
        if isinstance(cell.value, str) and cell.value.startswith("=")
    )
    print(f"\n==== {sheet.title} (formula cells: {formulas}) ====")
    for row in sheet.iter_rows(min_row=1, max_row=12, values_only=True):
        print(" | ".join("" if value is None else str(value)[:80] for value in row[:15]).rstrip(" |"))
