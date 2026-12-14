#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
酒水销售管理系统 - HTTP 服务与 REST API 路由引擎
默认监听: http://127.0.0.1:8096
"""

import json
import mimetypes
import os
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, urlparse

import database as db
from excel_exporter import build_xlsx_bytes

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR, "static")
DEFAULT_PORT = int(os.environ.get("PORT", "8096"))


class JiushuiRequestHandler(BaseHTTPRequestHandler):
    server_version = "JiushuiPOS/2.0"

    def log_message(self, fmt, *args):
        # 简洁控制台日志
        pass

    def _send_json(self, data: dict, status: int = 200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _send_bytes(self, body: bytes, content_type: str, filename: str = ""):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        if filename:
            encoded = quote(filename)
            self.send_header("Content-Disposition", f"attachment; filename*=UTF-8''{encoded}")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        qs = {k: v[0] for k, v in parse_qs(parsed.query).items()}

        try:
            if path == "/api/dashboard":
                store = qs.get("store", "总店")
                days = int(qs.get("days", "7"))
                return self._send_json({"ok": True, "data": db.get_dashboard_data(store_name=store, trend_days=days)})

            if path == "/api/products":
                items = db.list_products(
                    search=qs.get("search", ""),
                    category=qs.get("category", ""),
                    stock_filter=qs.get("stock_filter", ""),
                )
                return self._send_json({"ok": True, "data": items})

            if path == "/api/sales":
                orders = db.list_sales_orders(
                    search=qs.get("search", ""),
                    status=qs.get("status", ""),
                    limit=int(qs.get("limit", "100")),
                )
                return self._send_json({"ok": True, "data": orders})

            if path == "/api/held-orders":
                return self._send_json({"ok": True, "data": db.list_held_orders()})

            if path == "/api/purchases":
                orders = db.list_purchase_orders(
                    search=qs.get("search", ""),
                    limit=int(qs.get("limit", "100")),
                )
                return self._send_json({"ok": True, "data": orders})

            if path == "/api/suppliers":
                return self._send_json({"ok": True, "data": db.list_suppliers()})

            if path == "/api/stock-logs":
                return self._send_json({"ok": True, "data": db.list_stock_logs(limit=int(qs.get("limit", "120")))})

            if path == "/api/profit-report":
                days = int(qs.get("days", "30"))
                return self._send_json({"ok": True, "data": db.get_profit_report(days=days)})

            if path == "/api/settings":
                return self._send_json({"ok": True, "data": db.get_settings()})

            if path == "/api/export/all.xlsx":
                return self._handle_export_xlsx(qs.get("type", "all"))

            if path == "/api/backup.db":
                with open(db.DB_PATH, "rb") as f:
                    raw_db = f.read()
                return self._send_bytes(raw_db, "application/octet-stream", "酒水销售管理系统备份.db")

            # 静态文件服务
            return self._serve_static(path)

        except Exception as exc:
            traceback.print_exc()
            return self._send_json({"ok": False, "error": str(exc)}, status=400)

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path

        try:
            body = self._read_json_body()

            if path == "/api/products/save":
                saved = db.save_product(body)
                return self._send_json({"ok": True, "data": saved})

            if path == "/api/products/delete":
                db.delete_product(int(body["id"]))
                return self._send_json({"ok": True})

            if path == "/api/sales/checkout":
                order = db.create_sale_order(body)
                return self._send_json({"ok": True, "data": order})

            if path == "/api/sales/refund":
                order = db.refund_sale_order(int(body["order_id"]), operator=body.get("operator", "管理员"))
                return self._send_json({"ok": True, "data": order})

            if path == "/api/held-orders/hold":
                held = db.hold_cart_order(body)
                return self._send_json({"ok": True, "data": held})

            if path == "/api/held-orders/pop":
                held = db.pop_held_order(int(body["id"]))
                return self._send_json({"ok": True, "data": held})

            if path == "/api/purchases/create":
                po = db.create_purchase_order(body)
                return self._send_json({"ok": True, "data": po})

            if path == "/api/purchases/reverse":
                po = db.reverse_purchase_order(int(body["order_id"]), operator=body.get("operator", "管理员"))
                return self._send_json({"ok": True, "data": po})

            if path == "/api/suppliers/save":
                sup = db.save_supplier(body)
                return self._send_json({"ok": True, "data": sup})

            if path == "/api/inventory/stocktake":
                res = db.perform_stocktake(body)
                return self._send_json({"ok": True, "data": res})

            if path == "/api/settings/save":
                st = db.update_settings(body)
                return self._send_json({"ok": True, "data": st})

            if path == "/api/system/reset":
                db.init_db(force_reset=True)
                return self._send_json({"ok": True, "message": "已恢复初始演示数据"})

            return self._send_json({"ok": False, "error": f"未知接口: {path}"}, status=404)

        except Exception as exc:
            return self._send_json({"ok": False, "error": str(exc)}, status=400)

    def _handle_export_xlsx(self, export_type: str):
        products = db.list_products()
        sales = db.list_sales_orders(limit=300)
        purchases = db.list_purchase_orders(limit=300)
        profit_rep = db.get_profit_report(days=30)

        prod_sheet = (
            "商品库存台账",
            ["商品编码", "条形码", "商品名称", "类型", "规格", "单位", "进货价(元)", "销售价(元)", "毛利率(%)", "当前库存", "预警值", "状态"],
            [
                [
                    p["code"],
                    p["barcode"],
                    p["name"],
                    p["category"],
                    p["spec"],
                    p["unit"],
                    p["cost_price"],
                    p["sale_price"],
                    p["margin_pct"],
                    p["stock"],
                    p["min_stock"],
                    "库存不足" if p["stock_state"] == "critical" else ("预警" if p["stock_state"] == "warning" else "充足"),
                ]
                for p in products
            ],
        )

        sales_sheet = (
            "销售开单流水",
            ["订单编号", "开单时间", "门店", "客户", "支付方式", "件数", "应收总额(元)", "成本(元)", "毛利(元)", "状态"],
            [
                [
                    s["order_no"],
                    s["created_at"],
                    s["store_name"],
                    s["customer_name"],
                    s["payment_method"],
                    s["total_qty"],
                    s["total_amount"],
                    s["total_cost"],
                    s["total_profit"],
                    "已完成" if s["status"] == "completed" else "已退货",
                ]
                for s in sales
            ],
        )

        pur_sheet = (
            "进货入库流水",
            ["采购单号", "入库日期", "供应商", "总数量", "进货总额(元)", "操作员", "状态", "备注"],
            [
                [
                    p["order_no"],
                    p["inbound_date"],
                    p["supplier_name"],
                    p["total_qty"],
                    p["total_amount"],
                    p["operator"],
                    "已入库" if p["status"] == "completed" else "已冲正",
                    p["remark"],
                ]
                for p in purchases
            ],
        )

        profit_sheet = (
            "近30日利润日报",
            ["营业日期", "成交单数", "营业收入(元)", "销售成本(元)", "毛利润(元)"],
            [
                [d["day"], d["orders"], d["revenue"], d["cost"], d["profit"]]
                for d in profit_rep["daily_statements"]
            ],
        )

        if export_type == "products":
            sheets = [prod_sheet]
            fname = "酒水系统_商品库存台账.xlsx"
        elif export_type == "sales":
            sheets = [sales_sheet]
            fname = "酒水系统_销售订单流水.xlsx"
        elif export_type == "purchases":
            sheets = [pur_sheet]
            fname = "酒水系统_进货入库流水.xlsx"
        elif export_type == "profit":
            sheets = [profit_sheet, sales_sheet]
            fname = "酒水系统_财务利润报表.xlsx"
        else:
            sheets = [prod_sheet, sales_sheet, pur_sheet, profit_sheet]
            fname = "酒水销售管理系统_全套经营报表.xlsx"

        xlsx_bytes = build_xlsx_bytes(sheets)
        return self._send_bytes(
            xlsx_bytes,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            fname,
        )

    def _serve_static(self, url_path: str):
        if url_path in ("", "/"):
            url_path = "/index.html"
        safe_rel = os.path.normpath(url_path.lstrip("/"))
        full_path = os.path.join(STATIC_DIR, safe_rel)
        if not os.path.abspath(full_path).startswith(os.path.abspath(STATIC_DIR)) or not os.path.isfile(full_path):
            self.send_error(404, "File Not Found")
            return

        ctype, _ = mimetypes.guess_type(full_path)
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "image/svg+xml"):
            ctype += "; charset=utf-8"

        with open(full_path, "rb") as f:
            content = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(content)


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True


def run_server(port: int = DEFAULT_PORT):
    db.init_db()
    server = ReusableThreadingHTTPServer(("127.0.0.1", port), JiushuiRequestHandler)
    print(f"🍷 酒水销售管理系统已启动: http://127.0.0.1:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n正在关闭服务...", flush=True)
        server.server_close()


if __name__ == "__main__":
    run_server()
