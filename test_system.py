#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
自动化系统自检套件：验证 UX/UI 指标数据对齐、进销存原子事务及 Excel 报表导出
"""

import os
import tempfile
import zipfile

import database as db
from excel_exporter import build_xlsx_bytes


def run_tests():
    with tempfile.TemporaryDirectory() as tmpdir:
        test_db = os.path.join(tmpdir, "test_jiushui.db")
        db.init_db(db_path=test_db, force_reset=True)

        # 1. 验证首页仪表盘与设计稿 100% 数值对齐
        dash = db.get_dashboard_data(store_name="总店", trend_days=7, db_path=test_db)
        k = dash["kpis"]
        assert k["today_sales"] == 12860.00, f"Expected 12860.00, got {k['today_sales']}"
        assert k["sales_growth"] == 12.5, f"Expected +12.5%, got {k['sales_growth']}"
        assert k["today_purchase"] == 8000.00, f"Expected 8000.00, got {k['today_purchase']}"
        assert k["purchase_growth"] == 0.0, f"Expected 0.0%, got {k['purchase_growth']}"
        assert k["today_profit"] == 4860.00, f"Expected 4860.00, got {k['today_profit']}"
        assert k["profit_margin"] == 37.8, f"Expected 37.8%, got {k['profit_margin']}"
        assert k["total_skus"] == 128, f"Expected 128 SKUs, got {k['total_skus']}"
        assert k["warn_skus"] == 8, f"Expected 8 warning SKUs, got {k['warn_skus']}"
        assert len(dash["trend_series"]) == 7
        assert len(dash["featured_products"]) == 5
        assert len(dash["recent_transactions"]) == 5

        # 2. 验证销售开单结算扣库存与实时指标刷新 (模拟设计稿底部 ¥765.00 开单)
        products = db.list_products(db_path=test_db)
        by_name = {p["name"]: p for p in products}
        p_ch = by_name["中华 (软)"]
        p_wl = by_name["五粮液"]

        sale = db.create_sale_order(
            {
                "store_name": "总店",
                "operator": "管理员",
                "payment_method": "微信支付",
                "items": [
                    {"product_id": p_ch["id"], "qty": 1, "sale_price": 85.0},
                    {"product_id": p_wl["id"], "qty": 1, "sale_price": 680.0},
                ],
            },
            db_path=test_db,
        )
        assert sale["total_amount"] == 765.00
        assert sale["total_profit"] == 120.00

        after_prods = {p["name"]: p for p in db.list_products(db_path=test_db)}
        assert after_prods["中华 (软)"]["stock"] == p_ch["stock"] - 1
        assert after_prods["五粮液"]["stock"] == p_wl["stock"] - 1

        # 3. 验证退货冲正自动恢复库存
        refunded = db.refund_sale_order(sale["id"], db_path=test_db)
        assert refunded["status"] == "refunded"
        restored_prods = {p["name"]: p for p in db.list_products(db_path=test_db)}
        assert restored_prods["中华 (软)"]["stock"] == p_ch["stock"]

        # 4. 验证挂单与取单
        held = db.hold_cart_order(
            {"items": [{"product_id": p_ch["id"], "name": p_ch["name"], "unit": "条", "sale_price": 85.0, "qty": 2}]},
            db_path=test_db,
        )
        assert held["total_amount"] == 170.0
        popped = db.pop_held_order(held["id"], db_path=test_db)
        assert len(popped["items"]) == 1
        assert len(db.list_held_orders(db_path=test_db)) == 0

        # 5. 验证进货入库自动增加库存 (模拟设计稿右下角 ¥4,250.00 提交入库)
        p_fr = by_name["芙蓉王 (硬)"]
        p_yx = by_name["玉溪 (软)"]
        po = db.create_purchase_order(
            {
                "supplier_name": "中国烟草专卖配送中心",
                "inbound_date": "2026-12-04",
                "items": [
                    {"product_id": p_fr["id"], "qty": 50, "cost_price": 45.0},
                    {"product_id": p_yx["id"], "qty": 50, "cost_price": 40.0},
                ],
            },
            db_path=test_db,
        )
        assert po["total_amount"] == 4250.00
        after_pur = {p["name"]: p for p in db.list_products(db_path=test_db)}
        assert after_pur["芙蓉王 (硬)"]["stock"] == p_fr["stock"] + 50
        assert after_pur["玉溪 (软)"]["stock"] == p_yx["stock"] + 50

        # 6. 验证库存盘点与利润统计报表
        st_res = db.perform_stocktake(
            {"adjustments": [{"product_id": p_ch["id"], "actual_stock": 10}]},
            db_path=test_db,
        )
        assert st_res["changed_count"] == 1
        rep = db.get_profit_report(days=30, db_path=test_db)
        assert rep["summary"]["revenue"] > 100000

        # 7. 验证 .xlsx 生成器结构完整性
        xlsx = build_xlsx_bytes([("测试表", ["名称", "价格"], [["茅台 53°", 2600.0]])])
        assert len(xlsx) > 500
        with zipfile.ZipFile(os.path.join(tmpdir, "out.xlsx"), "w") as _:
            pass
        out_path = os.path.join(tmpdir, "verify.xlsx")
        with open(out_path, "wb") as f:
            f.write(xlsx)
        with zipfile.ZipFile(out_path, "r") as zf:
            names = zf.namelist()
            assert "xl/workbook.xml" in names
            assert "xl/worksheets/sheet1.xml" in names

        print("✅ 全部 7 大模块核心逻辑、UX/UI 指标数据对齐与 Excel 导出验证通过！")


if __name__ == "__main__":
    run_tests()
