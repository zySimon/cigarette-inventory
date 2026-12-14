#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
纯 Python 标准库零依赖 OpenXML (.xlsx) 报表导出引擎
支持多工作表、数字与字符串自动识别、表头加粗配色与列宽自适应
"""

import io
import zipfile
from xml.sax.saxutils import escape


def _col_letter(idx: int) -> str:
    """1-based column index -> Excel column letters (A, B, ..., Z, AA, ...)"""
    letters = ""
    while idx > 0:
        idx, rem = divmod(idx - 1, 26)
        letters = chr(65 + rem) + letters
    return letters


def build_xlsx_bytes(sheets: list) -> bytes:
    """
    sheets: list of (sheet_title: str, headers: list[str], rows: list[list[Any]])
    Returns raw .xlsx binary bytes.
    """
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        # [Content_Types].xml
        sheet_overrides = "\n".join(
            f'  <Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            for i in range(1, len(sheets) + 1)
        )
        zf.writestr(
            "[Content_Types].xml",
            f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
{sheet_overrides}
</Types>""",
        )

        # _rels/.rels
        zf.writestr(
            "_rels/.rels",
            """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>""",
        )

        # xl/workbook.xml
        wb_sheets = "\n".join(
            f'    <sheet name="{escape(title[:31])}" sheetId="{i}" r:id="rId{i}"/>'
            for i, (title, _, _) in enumerate(sheets, start=1)
        )
        zf.writestr(
            "xl/workbook.xml",
            f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
{wb_sheets}
  </sheets>
</workbook>""",
        )

        # xl/_rels/workbook.xml.rels
        wb_rels = [
            f'  <Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>'
            for i in range(1, len(sheets) + 1)
        ]
        wb_rels.append(
            f'  <Relationship Id="rId{len(sheets) + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
        )
        zf.writestr(
            "xl/_rels/workbook.xml.rels",
            f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
{chr(10).join(wb_rels)}
</Relationships>""",
        )

        # xl/styles.xml (0=default, 1=crimson header bold white, 2=currency/number)
        zf.writestr(
            "xl/styles.xml",
            """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="PingFang SC"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="PingFang SC"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFC81E1E"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE5E7EB"/></left>
      <right style="thin"><color rgb="FFE5E7EB"/></right>
      <top style="thin"><color rgb="FFE5E7EB"/></top>
      <bottom style="thin"><color rgb="FFE5E7EB"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="4" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
  </cellXfs>
</styleSheet>""",
        )

        # Worksheets
        for s_idx, (_, headers, rows) in enumerate(sheets, start=1):
            col_widths = [max(12, len(str(h)) * 2 + 4) for h in headers]
            for r in rows[:200]:
                for c_idx, val in enumerate(r):
                    if c_idx < len(col_widths):
                        col_widths[c_idx] = min(42, max(col_widths[c_idx], len(str(val or "")) + 6))

            cols_xml = "\n".join(
                f'    <col min="{i}" max="{i}" width="{w}" customWidth="1"/>'
                for i, w in enumerate(col_widths, start=1)
            )

            xml_rows = []
            # Header row
            h_cells = []
            for c_idx, h_text in enumerate(headers, start=1):
                ref = f"{_col_letter(c_idx)}1"
                h_cells.append(f'<c r="{ref}" s="1" t="inlineStr"><is><t>{escape(str(h_text))}</t></is></c>')
            xml_rows.append(f'    <row r="1" ht="24" customHeight="1">{"".join(h_cells)}</row>')

            # Data rows
            for r_idx, row_vals in enumerate(rows, start=2):
                d_cells = []
                for c_idx, val in enumerate(row_vals, start=1):
                    ref = f"{_col_letter(c_idx)}{r_idx}"
                    if isinstance(val, (int, float)) and not isinstance(val, bool):
                        style_id = "2" if isinstance(val, float) else "0"
                        d_cells.append(f'<c r="{ref}" s="{style_id}"><v>{val}</v></c>')
                    else:
                        txt = escape(str("" if val is None else val))
                        d_cells.append(f'<c r="{ref}" s="0" t="inlineStr"><is><t>{txt}</t></is></c>')
                xml_rows.append(f'    <row r="{r_idx}" ht="20">{"".join(d_cells)}</row>')

            zf.writestr(
                f"xl/worksheets/sheet{s_idx}.xml",
                f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
{cols_xml}
  </cols>
  <sheetData>
{chr(10).join(xml_rows)}
  </sheetData>
</worksheet>""",
            )

    return buf.getvalue()
