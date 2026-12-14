#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
酒水销售管理系统 - SQLite3 持久化数据库引擎与真实业务种子数据
"""

import json
import os
import random
import sqlite3
import threading
from datetime import datetime, timedelta

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
DB_PATH = os.path.join(DATA_DIR, "jiushui_sales.db")

_db_lock = threading.RLock()


def get_conn(db_path: str = DB_PATH) -> sqlite3.Connection:
    os.makedirs(os.path.dirname(db_path), exist_ok=True)
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


def _build_128_products():
    """
    构建 128 种真实中国烟酒茶名录。
    前 6 款为核心高频展示单品，严格对齐 UX/UI 设计稿价格、规格与库存特征；
    全库共精确配置 8 款商品处于库存预警 / 库存不足状态（对应顶部「库存预警 8 种」）。
    """
    # 字段: (code, barcode, name, category, spec, unit, cost_price, sale_price, stock, min_stock, pinned, icon_key)
    hero_and_warning = [
        # === 首页「商品库存」核心 5 款 + 「销售开单」第 6 款 ===
        ("YP001", "6901028075756", "中华 (软)", "香烟", "84mm", "条", 65.00, 85.00, 3, 5, 100, "chunghwa_soft"),
        ("YP002", "6901028191753", "芙蓉王 (硬)", "香烟", "84mm", "条", 45.00, 65.00, 12, 5, 99, "furongwang_hard"),
        ("YP003", "6901028317122", "玉溪 (软)", "香烟", "84mm", "条", 40.00, 60.00, 18, 5, 98, "yuxi_soft"),
        ("YP004", "6901382047666", "五粮液", "白酒", "500ml", "瓶", 580.00, 680.00, 5, 8, 97, "wuliangye"),
        ("YP005", "6902952880294", "茅台 53°", "白酒", "500ml", "瓶", 2200.00, 2600.00, 8, 10, 96, "moutai"),
        ("YP006", "6901798135829", "泸州老窖", "白酒", "500ml", "瓶", 380.00, 480.00, 15, 6, 95, "luzhoulaojiao"),

        # === 其余 5 款预警/库存不足商品（连同 中华(软)、五粮液、茅台53° 共计精确 8 种预警） ===
        ("YP007", "6901028075763", "中华 (硬)", "香烟", "84mm", "条", 42.00, 55.00, 2, 5, 88, "chunghwa_hard"),
        ("YP008", "6901028180580", "黄鹤楼 (1916)", "香烟", "84mm", "条", 520.00, 950.00, 1, 3, 87, "huanghelou"),
        ("YP009", "6901028118170", "利群 (新版)", "香烟", "84mm", "条", 140.00, 180.00, 2, 6, 86, "liqun"),
        ("YP010", "6901798151294", "国窖 1573", "白酒", "500ml", "瓶", 780.00, 980.00, 1, 3, 85, "guojiao"),
        ("YP011", "6901028132688", "和天下 (硬)", "香烟", "84mm", "条", 820.00, 1000.00, 3, 5, 84, "hetianxia"),
    ]

    cigarettes = [
        ("南京 (九五)", "84mm", "条", 780.00, 1000.00, 10, 4, "nanjing"),
        ("南京 (炫赫门)", "97mm", "条", 155.00, 200.00, 28, 8, "nanjing"),
        ("南京 (雨花石)", "97mm", "条", 420.00, 530.00, 14, 4, "nanjing"),
        ("南京 (红)", "84mm", "条", 105.00, 135.00, 25, 6, "nanjing"),
        ("黄鹤楼 (软蓝)", "84mm", "条", 155.00, 195.00, 32, 8, "huanghelou"),
        ("黄鹤楼 (硬奇景)", "84mm", "条", 240.00, 300.00, 16, 5, "huanghelou"),
        ("黄鹤楼 (软珍品)", "84mm", "条", 520.00, 650.00, 9, 3, "huanghelou"),
        ("黄鹤楼 (峡谷情细支)", "97mm", "条", 320.00, 420.00, 13, 4, "huanghelou"),
        ("利群 (软红长嘴)", "84mm", "条", 180.00, 230.00, 24, 6, "liqun"),
        ("利群 (阳光橙中支)", "89mm", "条", 360.00, 450.00, 15, 4, "liqun"),
        ("利群 (西子阳光)", "94mm", "条", 250.00, 320.00, 19, 5, "liqun"),
        ("利群 (休闲云端)", "84mm", "条", 760.00, 980.00, 7, 2, "liqun"),
        ("苏烟 (软金砂)", "84mm", "条", 380.00, 480.00, 16, 5, "suyan"),
        ("苏烟 (五星红杉树)", "84mm", "条", 175.00, 220.00, 22, 6, "suyan"),
        ("苏烟 (沉香细支)", "97mm", "条", 680.00, 880.00, 8, 3, "suyan"),
        ("云烟 (软珍品)", "84mm", "条", 185.00, 235.00, 26, 6, "yunyan"),
        ("云烟 (大重九)", "84mm", "条", 780.00, 990.00, 8, 3, "yunyan"),
        ("云烟 (神秘花园)", "97mm", "条", 260.00, 330.00, 15, 4, "yunyan"),
        ("云烟 (紫)", "84mm", "条", 92.00, 120.00, 35, 8, "yunyan"),
        ("荷花 (硬)", "84mm", "条", 260.00, 340.00, 20, 5, "hehua"),
        ("荷花 (双中支)", "89mm", "条", 390.00, 500.00, 14, 4, "hehua"),
        ("荷花 (细支)", "97mm", "条", 330.00, 420.00, 16, 4, "hehua"),
        ("芙蓉王 (硬细支)", "97mm", "条", 210.00, 265.00, 21, 5, "furongwang_hard"),
        ("芙蓉王 (荣耀中支)", "89mm", "条", 320.00, 400.00, 14, 4, "furongwang_hard"),
        ("芙蓉王 (蓝)", "84mm", "条", 280.00, 350.00, 15, 4, "furongwang_hard"),
        ("中华 (双中支)", "89mm", "条", 410.00, 520.00, 17, 5, "chunghwa_hard"),
        ("中华 (金中支)", "89mm", "条", 680.00, 860.00, 9, 3, "chunghwa_soft"),
        ("中华 (细支)", "97mm", "条", 400.00, 500.00, 14, 4, "chunghwa_hard"),
        ("玉溪 (硬)", "84mm", "条", 180.00, 230.00, 23, 6, "yuxi_soft"),
        ("玉溪 (初心)", "84mm", "条", 160.00, 205.00, 20, 5, "yuxi_soft"),
        ("玉溪 (细支清香世家)", "97mm", "条", 215.00, 275.00, 15, 4, "yuxi_soft"),
        ("黄山 (小红方印)", "84mm", "条", 175.00, 220.00, 22, 5, "cig_red"),
        ("黄山 (大红方印)", "84mm", "条", 255.00, 320.00, 14, 4, "cig_red"),
        ("黄山 (徽商新概念细支)", "97mm", "条", 320.00, 400.00, 13, 4, "cig_gold"),
        ("贵烟 (国酒香30)", "84mm", "条", 760.00, 980.00, 7, 2, "cig_gold"),
        ("贵烟 (跨越)", "90mm", "条", 185.00, 235.00, 24, 6, "cig_dark"),
        ("冬虫夏草 (硬)", "84mm", "条", 780.00, 990.00, 6, 2, "cig_gold"),
        ("天子 (金)", "84mm", "条", 165.00, 210.00, 18, 5, "cig_gold"),
        ("天叶 (黄金叶)", "84mm", "条", 800.00, 1000.00, 8, 3, "cig_gold"),
        ("黄金叶 (乐途)", "74mm", "条", 120.00, 155.00, 27, 6, "cig_gold"),
        ("黄金叶 (爱尚)", "84mm", "条", 130.00, 165.00, 22, 5, "cig_red"),
        ("红塔山 (经典100)", "84mm", "条", 85.00, 110.00, 36, 8, "cig_white"),
        ("红塔山 (传奇)", "84mm", "条", 115.00, 145.00, 24, 6, "cig_gold"),
        ("白沙 (精品二代)", "84mm", "条", 90.00, 115.00, 34, 8, "cig_blue"),
        ("七匹狼 (纯境)", "88mm", "条", 130.00, 165.00, 21, 5, "cig_blue"),
        ("七匹狼 (软灰)", "84mm", "条", 170.00, 215.00, 19, 5, "cig_dark"),
        ("双喜 (硬经典1906)", "84mm", "条", 138.00, 175.00, 22, 5, "cig_red"),
        ("泰山 (儒风细支)", "97mm", "条", 240.00, 305.00, 15, 4, "cig_gold"),
        ("泰山 (白将军)", "84mm", "条", 95.00, 125.00, 26, 6, "cig_white"),
        ("长白山 (777)", "97mm", "条", 120.00, 155.00, 29, 6, "cig_red"),
        ("娇子 (宽窄好运)", "84mm", "条", 240.00, 305.00, 16, 4, "cig_dark"),
        ("熊猫 (硬时代版)", "84mm", "条", 680.00, 880.00, 7, 2, "cig_gold"),
    ]

    baijiu = [
        ("茅台 43° 喜宴", "500ml", "瓶", 780.00, 960.00, 12, 4, "moutai"),
        ("茅台王子酒 (酱香经典)", "500ml", "瓶", 195.00, 268.00, 22, 6, "moutai"),
        ("茅台迎宾酒 (紫)", "500ml", "瓶", 135.00, 188.00, 28, 6, "moutai"),
        ("贵州大曲 70年代", "500ml", "瓶", 210.00, 288.00, 16, 4, "moutai"),
        ("五粮液 1618", "500ml", "瓶", 880.00, 1099.00, 9, 3, "wuliangye"),
        ("五粮春 (二代)", "500ml", "瓶", 230.00, 318.00, 18, 5, "wuliangye"),
        ("五粮醇 (红装)", "500ml", "瓶", 98.00, 148.00, 26, 6, "wuliangye"),
        ("剑南春 水晶剑", "500ml", "瓶", 390.00, 488.00, 20, 5, "baijiu_red"),
        ("剑南春 东方红1949", "500ml", "瓶", 920.00, 1180.00, 6, 2, "baijiu_red"),
        ("洋河 梦之蓝 M6+", "550ml", "瓶", 480.00, 820.00, 14, 4, "baijiu_blue"),
        ("洋河 梦之蓝 M3 水晶版", "500ml", "瓶", 360.00, 498.00, 18, 5, "baijiu_blue"),
        ("洋河 梦之蓝 M9", "500ml", "瓶", 1180.00, 1580.00, 6, 2, "baijiu_blue"),
        ("洋河 天之蓝", "520ml", "瓶", 245.00, 338.00, 24, 6, "baijiu_blue"),
        ("洋河 海之蓝", "520ml", "瓶", 118.00, 168.00, 32, 8, "baijiu_blue"),
        ("汾酒 青花20", "500ml", "瓶", 340.00, 458.00, 18, 5, "baijiu_porcelain"),
        ("汾酒 青花30 复兴版", "500ml", "瓶", 760.00, 980.00, 9, 3, "baijiu_porcelain"),
        ("汾酒 玻汾 53°黄盖", "475ml", "瓶", 42.00, 58.00, 48, 12, "baijiu_clear"),
        ("汾酒 老白汾15", "475ml", "瓶", 135.00, 188.00, 22, 5, "baijiu_porcelain"),
        ("习酒 窖藏1988", "500ml", "瓶", 440.00, 598.00, 15, 4, "baijiu_gold"),
        ("习酒 金钻", "500ml", "瓶", 195.00, 268.00, 21, 5, "baijiu_gold"),
        ("习酒 君品", "500ml", "瓶", 730.00, 958.00, 8, 3, "baijiu_gold"),
        ("郎酒 青花郎", "500ml", "瓶", 780.00, 1020.00, 9, 3, "baijiu_blue"),
        ("郎酒 红花郎 (15)", "500ml", "瓶", 450.00, 598.00, 14, 4, "baijiu_red"),
        ("郎酒 红花郎 (10)", "500ml", "瓶", 290.00, 388.00, 19, 5, "baijiu_red"),
        ("古井贡酒 年份原浆古20", "500ml", "瓶", 460.00, 638.00, 14, 4, "baijiu_dark"),
        ("古井贡酒 年份原浆古16", "500ml", "瓶", 310.00, 438.00, 17, 4, "baijiu_dark"),
        ("古井贡酒 年份原浆古8", "500ml", "瓶", 185.00, 258.00, 24, 6, "baijiu_dark"),
        ("古井贡酒 年份原浆古5", "500ml", "瓶", 105.00, 148.00, 28, 6, "baijiu_dark"),
        ("泸州老窖 特曲", "500ml", "瓶", 250.00, 338.00, 18, 5, "luzhoulaojiao"),
        ("泸州老窖 窖龄60年", "500ml", "瓶", 235.00, 318.00, 16, 4, "luzhoulaojiao"),
        ("水井坊 井台", "500ml", "瓶", 390.00, 518.00, 13, 4, "baijiu_clear"),
        ("水井坊 臻酿八号", "500ml", "瓶", 285.00, 378.00, 17, 4, "baijiu_red"),
        ("舍得 品味舍得", "500ml", "瓶", 315.00, 428.00, 15, 4, "baijiu_porcelain"),
        ("舍得 智慧舍得", "500ml", "瓶", 440.00, 588.00, 11, 3, "baijiu_porcelain"),
        ("酒鬼酒 内参", "500ml", "瓶", 720.00, 960.00, 7, 2, "baijiu_gold"),
        ("酒鬼酒 红坛", "500ml", "瓶", 350.00, 468.00, 12, 3, "baijiu_red"),
        ("今世缘 国缘四开", "500ml", "瓶", 380.00, 498.00, 15, 4, "baijiu_blue"),
        ("今世缘 国缘对开", "500ml", "瓶", 220.00, 298.00, 19, 5, "baijiu_blue"),
        ("西凤酒 红西凤", "500ml", "瓶", 760.00, 980.00, 8, 2, "baijiu_red"),
        ("西凤酒 华山论剑20年", "500ml", "瓶", 240.00, 328.00, 16, 4, "baijiu_gold"),
        ("口子窖 20年型", "500ml", "瓶", 330.00, 448.00, 14, 4, "baijiu_dark"),
        ("口子窖 10年型", "500ml", "瓶", 195.00, 268.00, 20, 5, "baijiu_dark"),
        ("迎驾贡酒 洞藏20", "500ml", "瓶", 320.00, 438.00, 15, 4, "baijiu_porcelain"),
        ("牛栏山 珍品陈酿", "500ml", "瓶", 68.00, 98.00, 30, 8, "baijiu_clear"),
    ]

    wines_and_spirits = [
        ("奔富 BIN 407 红酒", "750ml", "瓶", 480.00, 880.00, 16, 4, "wine_red"),
        ("奔富 BIN 389 红酒", "750ml", "瓶", 390.00, 568.00, 18, 4, "wine_red"),
        ("奔富 BIN 128 西拉", "750ml", "瓶", 240.00, 358.00, 20, 5, "wine_red"),
        ("奔富 洛神山庄赤霞珠", "750ml", "瓶", 58.00, 98.00, 36, 8, "wine_red"),
        ("拉菲传奇 波尔多干红", "750ml", "瓶", 85.00, 148.00, 30, 6, "wine_red"),
        ("拉菲传说 梅多克干红", "750ml", "瓶", 145.00, 238.00, 20, 5, "wine_red"),
        ("张裕 解百纳特选级", "750ml", "瓶", 68.00, 118.00, 28, 6, "wine_red"),
        ("长城 桑干酒庄西拉", "750ml", "瓶", 260.00, 398.00, 12, 3, "wine_red"),
        ("木桐嘉棣 波尔多干红", "750ml", "瓶", 110.00, 188.00, 18, 4, "wine_red"),
        ("黄尾袋鼠 西拉红酒", "750ml", "瓶", 45.00, 78.00, 32, 8, "wine_red"),
        ("轩尼诗 VSOP 干邑白兰地", "700ml", "瓶", 410.00, 558.00, 12, 3, "cognac"),
        ("轩尼诗 XO 干邑白兰地", "700ml", "瓶", 1350.00, 1780.00, 6, 2, "cognac"),
        ("马爹利 名士 VSOP", "700ml", "瓶", 420.00, 568.00, 13, 3, "cognac"),
        ("马爹利 蓝带干邑", "700ml", "瓶", 1150.00, 1520.00, 7, 2, "cognac"),
        ("人头马 CLUB 特优香槟干邑", "700ml", "瓶", 580.00, 780.00, 10, 3, "cognac"),
        ("麦卡伦 12年双雪莉桶", "700ml", "瓶", 480.00, 658.00, 9, 3, "cognac"),
        ("芝华士 12年苏格兰威士忌", "700ml", "瓶", 155.00, 228.00, 16, 4, "cognac"),
        ("尊尼获加 黑牌12年", "700ml", "瓶", 165.00, 238.00, 15, 4, "cognac"),
    ]

    beer_and_tea = [
        ("青岛啤酒 经典1903整箱", "500ml×12", "箱", 58.00, 82.00, 35, 8, "beer"),
        ("青岛啤酒 纯生整箱", "500ml×12", "箱", 68.00, 96.00, 28, 6, "beer"),
        ("百威 经典醇正整箱", "500ml×12", "箱", 66.00, 95.00, 30, 6, "beer"),
        ("喜力 经典绿瓶整箱", "500ml×12", "箱", 78.00, 108.00, 24, 6, "beer"),
        ("科罗娜 特级啤酒整箱", "330ml×24", "箱", 135.00, 188.00, 18, 5, "beer"),
        ("雪花 勇闯天涯SuperX整箱", "500ml×12", "箱", 52.00, 75.00, 32, 8, "beer"),
        ("古越龙山 十年陈花雕酒", "500ml", "瓶", 65.00, 98.00, 20, 5, "baijiu_gold"),
        ("会稽山 纯正五年绍兴黄酒", "500ml", "瓶", 35.00, 55.00, 25, 6, "baijiu_gold"),
        ("武夷山大红袍礼盒", "250g", "盒", 195.00, 615.00, 12, 3, "tea_box"),
        ("正山小种特级红茶礼盒", "250g", "盒", 160.00, 368.00, 14, 3, "tea_box"),
        ("西湖龙井明前精品礼盒", "250g", "盒", 280.00, 580.00, 10, 3, "tea_box"),
        ("安溪铁观音浓香礼盒", "500g", "盒", 140.00, 328.00, 15, 4, "tea_box"),
        ("福鼎老白茶七年陈饼礼盒", "350g", "盒", 220.00, 498.00, 11, 3, "tea_box"),
    ]

    result = list(hero_and_warning)
    idx = len(result) + 1

    for name, spec, unit, cost, sale, stock, min_s, icon_k in cigarettes[:-10]:
        code = f"YP{idx:03d}"
        barcode = f"6901028{100000 + idx * 137:06d}"
        result.append((code, barcode, name, "香烟", spec, unit, cost, sale, stock, min_s, 0, icon_k))
        idx += 1

    for name, spec, unit, cost, sale, stock, min_s, icon_k in baijiu:
        code = f"YP{idx:03d}"
        barcode = f"6901798{200000 + idx * 149:06d}"
        result.append((code, barcode, name, "白酒", spec, unit, cost, sale, stock, min_s, 0, icon_k))
        idx += 1

    for name, spec, unit, cost, sale, stock, min_s, icon_k in wines_and_spirits:
        code = f"YP{idx:03d}"
        barcode = f"6920581{300000 + idx * 163:06d}"
        result.append((code, barcode, name, "红酒洋酒", spec, unit, cost, sale, stock, min_s, 0, icon_k))
        idx += 1

    for name, spec, unit, cost, sale, stock, min_s, icon_k in beer_and_tea:
        cat = "茶叶礼盒" if "礼盒" in name else "啤酒黄酒"
        code = f"YP{idx:03d}"
        barcode = f"6930419{400000 + idx * 179:06d}"
        result.append((code, barcode, name, cat, spec, unit, cost, sale, stock, min_s, 0, icon_k))
        idx += 1

    assert len(result) == 128, f"Expected 128 products, got {len(result)}"
    warn_count = sum(1 for r in result if r[8] <= r[9])
    assert warn_count == 8, f"Expected 8 warning products, got {warn_count}"
    return result


def init_db(db_path: str = DB_PATH, force_reset: bool = False):
    with _db_lock:
        if force_reset and os.path.exists(db_path):
            os.remove(db_path)
            for ext in ("-wal", "-shm"):
                if os.path.exists(db_path + ext):
                    os.remove(db_path + ext)

        conn = get_conn(db_path)
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS products (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    code TEXT UNIQUE NOT NULL,
                    barcode TEXT UNIQUE NOT NULL,
                    name TEXT NOT NULL,
                    category TEXT NOT NULL,
                    spec TEXT NOT NULL,
                    unit TEXT NOT NULL DEFAULT '瓶',
                    cost_price REAL NOT NULL,
                    sale_price REAL NOT NULL,
                    stock INTEGER NOT NULL DEFAULT 0,
                    min_stock INTEGER NOT NULL DEFAULT 5,
                    pinned INTEGER NOT NULL DEFAULT 0,
                    icon_key TEXT NOT NULL DEFAULT 'default',
                    custom_image TEXT DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'active',
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS suppliers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT UNIQUE NOT NULL,
                    contact_person TEXT NOT NULL,
                    phone TEXT NOT NULL,
                    category_scope TEXT NOT NULL,
                    address TEXT DEFAULT '',
                    balance REAL NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sales_orders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    order_no TEXT UNIQUE NOT NULL,
                    store_name TEXT NOT NULL DEFAULT '总店',
                    operator TEXT NOT NULL DEFAULT '管理员',
                    customer_name TEXT DEFAULT '散客',
                    payment_method TEXT NOT NULL DEFAULT '微信支付',
                    total_qty INTEGER NOT NULL,
                    subtotal_amount REAL NOT NULL,
                    discount_amount REAL NOT NULL DEFAULT 0,
                    total_amount REAL NOT NULL,
                    total_cost REAL NOT NULL,
                    total_profit REAL NOT NULL,
                    status TEXT NOT NULL DEFAULT 'completed',
                    remark TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sales_items (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    order_id INTEGER NOT NULL,
                    product_id INTEGER NOT NULL,
                    product_name TEXT NOT NULL,
                    unit TEXT NOT NULL,
                    qty INTEGER NOT NULL,
                    cost_price REAL NOT NULL,
                    sale_price REAL NOT NULL,
                    subtotal REAL NOT NULL,
                    profit REAL NOT NULL,
                    FOREIGN KEY (order_id) REFERENCES sales_orders(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS purchase_orders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    order_no TEXT UNIQUE NOT NULL,
                    store_name TEXT NOT NULL DEFAULT '总店',
                    supplier_name TEXT NOT NULL,
                    operator TEXT NOT NULL DEFAULT '管理员',
                    inbound_date TEXT NOT NULL,
                    total_qty INTEGER NOT NULL,
                    total_amount REAL NOT NULL,
                    status TEXT NOT NULL DEFAULT 'completed',
                    remark TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS purchase_items (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    order_id INTEGER NOT NULL,
                    product_id INTEGER NOT NULL,
                    product_name TEXT NOT NULL,
                    unit TEXT NOT NULL,
                    qty INTEGER NOT NULL,
                    cost_price REAL NOT NULL,
                    subtotal REAL NOT NULL,
                    FOREIGN KEY (order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS held_orders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    hold_no TEXT UNIQUE NOT NULL,
                    customer_note TEXT DEFAULT '临时挂单',
                    items_json TEXT NOT NULL,
                    total_qty INTEGER NOT NULL,
                    total_amount REAL NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS stock_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    product_id INTEGER NOT NULL,
                    product_name TEXT NOT NULL,
                    change_type TEXT NOT NULL,
                    delta_qty INTEGER NOT NULL,
                    after_stock INTEGER NOT NULL,
                    ref_no TEXT DEFAULT '',
                    operator TEXT NOT NULL DEFAULT '管理员',
                    remark TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );
                """
            )

            count = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
            if count == 0:
                _seed_initial_data(conn)
            conn.commit()
        finally:
            conn.close()


def _seed_initial_data(conn: sqlite3.Connection):
    now_str = "2026-12-04 16:00:00"
    products_data = _build_128_products()

    conn.executemany(
        """
        INSERT INTO products
        (code, barcode, name, category, spec, unit, cost_price, sale_price, stock, min_stock, pinned, icon_key, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [(*p, now_str) for p in products_data],
    )

    suppliers = [
        ("中国烟草专卖配送中心", "周科长", "0551-62880101", "全品规国标卷烟", "市烟草物流园区1号仓", 0),
        ("宜宾五粮液华东总代", "陈经理", "13805518899", "五粮液系列浓香白酒", "政务区名酒大厦12层", 0),
        ("贵州茅台特约经销商", "林总", "13905519966", "茅台及系列酱香酒", "高新区名优酒业港A栋", 0),
        ("泸州老窖直供服务部", "郑主管", "13721086655", "国窖1573/泸州老窖特曲", "经开区酒水集散中心B3", 0),
        ("中粮名庄荟进口酒业", "苏经理", "18655123388", "奔富/拉菲/轩尼诗/马爹利", "包河区国际商贸城8栋", 0),
        ("华润青岛啤酒批发部", "马师傅", "15955167722", "青岛/百威/喜力/雪花整箱", "瑶海区冷链物流园9号", 0),
        ("闽浙名茶礼盒供应链", "吴掌柜", "13605513322", "大红袍/龙井/白茶礼盒", "蜀山区茶博城2号馆", 0),
    ]
    conn.executemany(
        """
        INSERT INTO suppliers (name, contact_person, phone, category_scope, address, balance, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        [(*s, now_str) for s in suppliers],
    )

    default_settings = {
        "store_name": "总店",
        "branches": json.dumps(["总店", "城东旗舰店", "高新专卖店"], ensure_ascii=False),
        "tobacco_license": "340102109882",
        "food_license": "JY13401040188926",
        "store_phone": "0551-65889900",
        "store_address": "中心城区迎宾大道 188 号烟酒专营总店",
        "receipt_footer": "正宗保真 · 假一赔十 · 欢迎再次光临！",
        "critical_ratio": "0.6",
        "reference_date": "2026-12-04",
    }
    conn.executemany(
        "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
        list(default_settings.items()),
    )

    # 索引商品方便构建精准历史与当日流水
    prod_by_name = {}
    for row in conn.execute("SELECT * FROM products").fetchall():
        prod_by_name[row["name"]] = dict(row)

    # ==========================================================
    # 1. 构建近 89 天 (2026-09-06 ~ 2026-12-03) 历史销售与进货单据
    # 其中最近 7 天严格匹配设计稿「销售趋势」折线形态：
    # 11/28 ~10k, 11/29 ~12k, 11/30 ~15k, 12/01 ~11.2k, 12/02 ~12.8k, 12/03 11,430 (使 12/04 12,860 环比精确 +12.5%!)
    # ==========================================================
    base_date = datetime(2026, 12, 4)
    recent_targets = {
        "2026-11-28": (9850.0, 6920.0, 5500.0),
        "2026-11-29": (12100.0, 8650.0, 6200.0),
        "2026-11-30": (14920.0, 10480.0, 9600.0),
        "2026-12-01": (11250.0, 8180.0, 4800.0),
        "2026-12-02": (13150.0, 9520.0, 7200.0),
        "2026-12-03": (11430.0, 8280.0, 8000.0),  # 12860 / 11430 = +12.51% -> +12.5%! 8000 / 8000 = +0.0%!
    }

    rng = random.Random(20261204)
    sample_prod_A = prod_by_name["洋河 梦之蓝 M6+"]
    sample_prod_B = prod_by_name["奔富 BIN 407 红酒"]
    sample_prod_C = prod_by_name["芙蓉王 (硬)"]

    for days_ago in range(89, 0, -1):
        d = base_date - timedelta(days=days_ago)
        d_str = d.strftime("%Y-%m-%d")
        if d_str in recent_targets:
            rev_target, prof_target, pur_target = recent_targets[d_str]
        else:
            # 周期性周末高峰波动，使 30 天 / 90 天趋势曲线真实自然
            weekday_boost = 1.25 if d.weekday() in (4, 5) else 1.0
            rev_target = round(rng.uniform(8600, 14200) * weekday_boost, 0)
            prof_target = round(rev_target * rng.uniform(0.34, 0.42), 0)
            pur_target = round(rng.uniform(4500, 9800), 0) if days_ago % 2 == 0 else 0.0

        cost_target = round(rev_target - prof_target, 2)
        # 拆分为每天 2 笔汇总历史订单，保证报表与明细均可查询
        rev1 = round(rev_target * 0.55, 2)
        cost1 = round(cost_target * 0.55, 2)
        prof1 = round(rev1 - cost1, 2)

        rev2 = round(rev_target - rev1, 2)
        cost2 = round(cost_target - cost1, 2)
        prof2 = round(rev2 - cost2, 2)

        for seq, (rv, cs, pf, prod_ref, tm) in enumerate(
            [
                (rev1, cost1, prof1, sample_prod_A, "11:25:00"),
                (rev2, cost2, prof2, sample_prod_B, "16:40:00"),
            ],
            start=1,
        ):
            order_no = f"SO{d.strftime('%Y%m%d')}00{seq}"
            qty_est = max(1, int(round(rv / prod_ref["sale_price"])))
            cur = conn.execute(
                """
                INSERT INTO sales_orders
                (order_no, store_name, operator, customer_name, payment_method, total_qty,
                 subtotal_amount, discount_amount, total_amount, total_cost, total_profit, status, remark, created_at)
                VALUES (?, '总店', '管理员', '门店客流', '微信支付', ?, ?, 0, ?, ?, ?, 'completed', '日常零售单', ?)
                """,
                (order_no, qty_est, rv, rv, cs, pf, f"{d_str} {tm}"),
            )
            oid = cur.lastrowid
            conn.execute(
                """
                INSERT INTO sales_items
                (order_id, product_id, product_name, unit, qty, cost_price, sale_price, subtotal, profit)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    oid,
                    prod_ref["id"],
                    f"{prod_ref['name']} 等组合",
                    prod_ref["unit"],
                    qty_est,
                    round(cs / qty_est, 2),
                    round(rv / qty_est, 2),
                    rv,
                    pf,
                ),
            )

        if pur_target > 0:
            po_no = f"PO{d.strftime('%Y%m%d')}001"
            qty_p = max(10, int(round(pur_target / sample_prod_C["cost_price"])))
            cur = conn.execute(
                """
                INSERT INTO purchase_orders
                (order_no, store_name, supplier_name, operator, inbound_date, total_qty, total_amount, status, remark, created_at)
                VALUES (?, '总店', '中国烟草专卖配送中心', '管理员', ?, ?, ?, 'completed', '常规配额补货', ?)
                """,
                (po_no, d_str, qty_p, pur_target, f"{d_str} 10:15:00"),
            )
            poid = cur.lastrowid
            conn.execute(
                """
                INSERT INTO purchase_items
                (order_id, product_id, product_name, unit, qty, cost_price, subtotal)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    poid,
                    sample_prod_C["id"],
                    sample_prod_C["name"],
                    sample_prod_C["unit"],
                    qty_p,
                    round(pur_target / qty_p, 2),
                    pur_target,
                ),
            )

    # ==========================================================
    # 2. 构建今日 (2026-12-04) 精确业务流水：
    # - 今日销售额合计：¥ 12,860.00 (较昨日 11,430.00 -> +12.5%)
    # - 今日进货额合计：¥ 8,000.00  (较昨日 8,000.00  -> +0.0%)
    # - 今日利润合计：  ¥ 4,860.00  (利润率 4860/12860 = 37.8%)
    # - 最新 5 条交易 100% 匹配设计稿「最近交易」时间、类型、商品与金额！
    # ==========================================================
    today_sales_plan = [
        # 早间团购单（凑齐当日累计 ¥12,860.00 销售额 与 ¥4,860.00 毛利）
        ("SO20261204001", "2026-12-04 08:55:00", "茶礼团购客", "支付宝", "武夷山大红袍礼盒", 1),
        ("SO20261204002", "2026-12-04 09:20:00", "商务客户张总", "刷卡支付", "黄鹤楼 (1916)", 2),
        ("SO20261204003", "2026-12-04 09:48:00", "喜宴订购王先生", "微信支付", "洋河 梦之蓝 M6+", 3),
        ("SO20261204004", "2026-12-04 10:12:00", "企业招待采购", "银行转账", "奔富 BIN 407 红酒", 5),
        # 设计稿「最近交易」展示的最新 4 笔销售单
        ("SO20261204005", "2026-12-04 10:45:00", "VIP陈总", "微信支付", "茅台 53°", 1),
        ("SO20261204006", "2026-12-04 11:10:00", "散客", "微信支付", "玉溪 (软)", 2),
        ("SO20261204007", "2026-12-04 14:50:00", "散客", "支付宝", "五粮液", 1),
        ("SO20261204008", "2026-12-04 15:32:00", "散客", "现金支付", "中华 (软)", 1),
    ]

    for order_no, ts, cust, pay_method, pname, qty in today_sales_plan:
        p = prod_by_name[pname]
        sub = round(p["sale_price"] * qty, 2)
        cost = round(p["cost_price"] * qty, 2)
        prof = round(sub - cost, 2)
        cur = conn.execute(
            """
            INSERT INTO sales_orders
            (order_no, store_name, operator, customer_name, payment_method, total_qty,
             subtotal_amount, discount_amount, total_amount, total_cost, total_profit, status, remark, created_at)
            VALUES (?, '总店', '管理员', ?, ?, ?, ?, 0, ?, ?, ?, 'completed', '', ?)
            """,
            (order_no, cust, pay_method, qty, sub, sub, cost, prof, ts),
        )
        oid = cur.lastrowid
        conn.execute(
            """
            INSERT INTO sales_items
            (order_id, product_id, product_name, unit, qty, cost_price, sale_price, subtotal, profit)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (oid, p["id"], p["name"], p["unit"], qty, p["cost_price"], p["sale_price"], sub, prof),
        )
        conn.execute(
            """
            INSERT INTO stock_logs
            (product_id, product_name, change_type, delta_qty, after_stock, ref_no, operator, remark, created_at)
            VALUES (?, ?, '销售出库', ?, ?, ?, '管理员', 'POS收银销售', ?)
            """,
            (p["id"], p["name"], -qty, p["stock"], order_no, ts),
        )

    today_purchase_plan = [
        # 早间名酒入库 ¥5,750.00 + 13:20 芙蓉王(硬)×50 ¥2,250.00 = 今日进货额精确 ¥8,000.00！
        (
            "PO20261204001",
            "2026-12-04 09:05:00",
            "泸州老窖直供服务部",
            "2026-12-04",
            [("泸州老窖", 10, 380.00), ("剑南春 水晶剑", 5, 390.00)],
            "早间白酒补货入库",
        ),
        (
            "PO20261204002",
            "2026-12-04 13:20:00",
            "中国烟草专卖配送中心",
            "2026-12-04",
            [("芙蓉王 (硬)", 50, 45.00)],
            "周四卷烟专卖配额到货",
        ),
    ]

    for po_no, ts, sup, in_date, items, remark in today_purchase_plan:
        t_qty = sum(q for _, q, _ in items)
        t_amt = round(sum(q * cp for _, q, cp in items), 2)
        cur = conn.execute(
            """
            INSERT INTO purchase_orders
            (order_no, store_name, supplier_name, operator, inbound_date, total_qty, total_amount, status, remark, created_at)
            VALUES (?, '总店', ?, '管理员', ?, ?, ?, 'completed', ?, ?)
            """,
            (po_no, sup, in_date, t_qty, t_amt, remark, ts),
        )
        poid = cur.lastrowid
        for pname, q, cp in items:
            p = prod_by_name[pname]
            conn.execute(
                """
                INSERT INTO purchase_items
                (order_id, product_id, product_name, unit, qty, cost_price, subtotal)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (poid, p["id"], p["name"], p["unit"], q, cp, round(q * cp, 2)),
            )
            conn.execute(
                """
                INSERT INTO stock_logs
                (product_id, product_name, change_type, delta_qty, after_stock, ref_no, operator, remark, created_at)
                VALUES (?, ?, '采购入库', ?, ?, ?, '管理员', ?, ?)
                """,
                (p["id"], p["name"], q, p["stock"], po_no, sup, ts),
            )


def _current_business_date(conn: sqlite3.Connection) -> str:
    row = conn.execute("SELECT value FROM settings WHERE key = 'reference_date'").fetchone()
    if row and row["value"]:
        return row["value"]
    return datetime.now().strftime("%Y-%m-%d")


def _now_timestamp_for_business(conn: sqlite3.Connection) -> str:
    ref_date = _current_business_date(conn)
    now_clock = datetime.now().strftime("%H:%M:%S")
    return f"{ref_date} {now_clock}"


def get_dashboard_data(store_name: str = "总店", trend_days: int = 7, db_path: str = DB_PATH) -> dict:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            today_str = _current_business_date(conn)
            today_dt = datetime.strptime(today_str, "%Y-%m-%d")
            yesterday_str = (today_dt - timedelta(days=1)).strftime("%Y-%m-%d")

            # 今日销售与利润
            s_today = conn.execute(
                """
                SELECT COALESCE(SUM(total_amount), 0) AS rev,
                       COALESCE(SUM(total_profit), 0) AS prof,
                       COUNT(*) AS cnt
                FROM sales_orders
                WHERE status = 'completed' AND substr(created_at, 1, 10) = ?
                """,
                (today_str,),
            ).fetchone()

            s_yest = conn.execute(
                """
                SELECT COALESCE(SUM(total_amount), 0) AS rev,
                       COALESCE(SUM(total_profit), 0) AS prof
                FROM sales_orders
                WHERE status = 'completed' AND substr(created_at, 1, 10) = ?
                """,
                (yesterday_str,),
            ).fetchone()

            # 今日进货
            p_today = conn.execute(
                """
                SELECT COALESCE(SUM(total_amount), 0) AS amt, COUNT(*) AS cnt
                FROM purchase_orders
                WHERE status = 'completed' AND substr(created_at, 1, 10) = ?
                """,
                (today_str,),
            ).fetchone()

            p_yest = conn.execute(
                """
                SELECT COALESCE(SUM(total_amount), 0) AS amt
                FROM purchase_orders
                WHERE status = 'completed' AND substr(created_at, 1, 10) = ?
                """,
                (yesterday_str,),
            ).fetchone()

            today_sales = round(float(s_today["rev"]), 2)
            yest_sales = round(float(s_yest["rev"]), 2)
            sales_growth = round(((today_sales - yest_sales) / yest_sales) * 100, 1) if yest_sales > 0 else 100.0

            today_purchase = round(float(p_today["amt"]), 2)
            yest_purchase = round(float(p_yest["amt"]), 2)
            purchase_growth = (
                round(((today_purchase - yest_purchase) / yest_purchase) * 100, 1) if yest_purchase > 0 else 0.0
            )

            today_profit = round(float(s_today["prof"]), 2)
            profit_margin = round((today_profit / today_sales) * 100, 1) if today_sales > 0 else 0.0

            inv_summary = conn.execute(
                """
                SELECT COUNT(*) AS total_skus,
                       COALESCE(SUM(CASE WHEN stock <= min_stock THEN 1 ELSE 0 END), 0) AS warn_skus,
                       COALESCE(SUM(stock * cost_price), 0) AS total_stock_cost
                FROM products
                WHERE status = 'active'
                """
            ).fetchone()

            # 销售趋势 (7 / 30 / 90 天)
            trend_days = trend_days if trend_days in (7, 30, 90) else 7
            start_dt = today_dt - timedelta(days=trend_days - 1)
            start_str = start_dt.strftime("%Y-%m-%d")

            daily_sales_rows = conn.execute(
                """
                SELECT substr(created_at, 1, 10) AS day,
                       COALESCE(SUM(total_amount), 0) AS sales,
                       COALESCE(SUM(total_profit), 0) AS profit
                FROM sales_orders
                WHERE status = 'completed' AND substr(created_at, 1, 10) BETWEEN ? AND ?
                GROUP BY substr(created_at, 1, 10)
                """,
                (start_str, today_str),
            ).fetchall()
            sales_map = {r["day"]: (round(r["sales"], 2), round(r["profit"], 2)) for r in daily_sales_rows}

            daily_pur_rows = conn.execute(
                """
                SELECT substr(created_at, 1, 10) AS day,
                       COALESCE(SUM(total_amount), 0) AS purchase
                FROM purchase_orders
                WHERE status = 'completed' AND substr(created_at, 1, 10) BETWEEN ? AND ?
                GROUP BY substr(created_at, 1, 10)
                """,
                (start_str, today_str),
            ).fetchall()
            pur_map = {r["day"]: round(r["purchase"], 2) for r in daily_pur_rows}

            trend_series = []
            for i in range(trend_days):
                d = start_dt + timedelta(days=i)
                ds = d.strftime("%Y-%m-%d")
                sv, pv = sales_map.get(ds, (0.0, 0.0))
                pur_v = pur_map.get(ds, 0.0)
                trend_series.append(
                    {
                        "date": ds,
                        "label": d.strftime("%m/%d"),
                        "sales": sv,
                        "profit": pv,
                        "purchase": pur_v,
                    }
                )

            # 首页「商品库存」精选列表（按 pinned 优先级展示前 5 款核心烟酒）
            featured_products = [
                dict(r)
                for r in conn.execute(
                    """
                    SELECT * FROM products
                    WHERE status = 'active'
                    ORDER BY pinned DESC, id ASC
                    LIMIT 5
                    """
                ).fetchall()
            ]

            # 首页「销售开单」快捷商品池（前 24 款高频商品 + 搜索支持全库 128 款）
            pos_quick_products = [
                dict(r)
                for r in conn.execute(
                    """
                    SELECT * FROM products
                    WHERE status = 'active'
                    ORDER BY pinned DESC, id ASC
                    LIMIT 24
                    """
                ).fetchall()
            ]

            # 首页「库存预警」列表（核心高频商品优先展示）
            warnings = []
            for r in conn.execute(
                """
                SELECT * FROM products
                WHERE status = 'active' AND stock <= min_stock
                ORDER BY pinned DESC, (CAST(stock AS REAL) / CASE WHEN min_stock = 0 THEN 1 ELSE min_stock END) ASC
                LIMIT 8
                """
            ).fetchall():
                item = dict(r)
                # 低于或等于预警值 65% 判定为「库存不足」，否则为「预警」
                item["alert_level"] = "critical" if item["stock"] <= max(1, int(item["min_stock"] * 0.65)) else "warning"
                item["alert_text"] = "库存不足" if item["alert_level"] == "critical" else "预警"
                warnings.append(item)

            # 首页「最近交易」混合销售与进货最新动态
            recent_tx = [
                dict(r)
                for r in conn.execute(
                    """
                    SELECT * FROM (
                        SELECT so.created_at AS tx_time,
                               substr(so.created_at, 6, 11) AS short_time,
                               '销售' AS tx_type,
                               'sale' AS tx_kind,
                               so.order_no AS order_no,
                               (
                                   SELECT si.product_name || ' × ' || si.qty
                                   FROM sales_items si
                                   WHERE si.order_id = so.id
                                   ORDER BY si.id ASC
                                   LIMIT 1
                               ) || (
                                   CASE WHEN (SELECT COUNT(*) FROM sales_items si2 WHERE si2.order_id = so.id) > 1
                                        THEN ' 等' ELSE '' END
                               ) AS summary,
                               so.total_amount AS amount
                        FROM sales_orders so
                        WHERE so.status = 'completed'

                        UNION ALL

                        SELECT po.created_at AS tx_time,
                               substr(po.created_at, 6, 11) AS short_time,
                               '进货' AS tx_type,
                               'purchase' AS tx_kind,
                               po.order_no AS order_no,
                               (
                                   SELECT pi.product_name || ' × ' || pi.qty
                                   FROM purchase_items pi
                                   WHERE pi.order_id = po.id
                                   ORDER BY pi.id ASC
                                   LIMIT 1
                               ) || (
                                   CASE WHEN (SELECT COUNT(*) FROM purchase_items pi2 WHERE pi2.order_id = po.id) > 1
                                        THEN ' 等' ELSE '' END
                               ) AS summary,
                               po.total_amount AS amount
                        FROM purchase_orders po
                        WHERE po.status = 'completed'
                    )
                    ORDER BY tx_time DESC
                    LIMIT 6
                    """
                ).fetchall()
            ]

            suppliers = [
                dict(r) for r in conn.execute("SELECT * FROM suppliers ORDER BY id ASC").fetchall()
            ]
            held_count = conn.execute("SELECT COUNT(*) FROM held_orders").fetchone()[0]

            return {
                "business_date": today_str,
                "store_name": store_name,
                "kpis": {
                    "today_sales": today_sales,
                    "sales_growth": sales_growth,
                    "today_purchase": today_purchase,
                    "purchase_growth": purchase_growth,
                    "today_profit": today_profit,
                    "profit_margin": profit_margin,
                    "total_skus": inv_summary["total_skus"],
                    "warn_skus": inv_summary["warn_skus"],
                    "total_stock_cost": round(float(inv_summary["total_stock_cost"]), 2),
                },
                "trend_days": trend_days,
                "trend_series": trend_series,
                "featured_products": featured_products,
                "pos_quick_products": pos_quick_products,
                "warnings": warnings,
                "recent_transactions": recent_tx[:5],
                "suppliers": suppliers,
                "held_count": held_count,
            }
        finally:
            conn.close()


def list_products(search: str = "", category: str = "", stock_filter: str = "", db_path: str = DB_PATH) -> list:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            clauses = ["status = 'active'"]
            params = []
            if search:
                kw = f"%{search.strip()}%"
                clauses.append("(name LIKE ? OR barcode LIKE ? OR code LIKE ? OR spec LIKE ?)")
                params.extend([kw, kw, kw, kw])
            if category and category != "全部":
                clauses.append("category = ?")
                params.append(category)
            if stock_filter == "warning":
                clauses.append("stock <= min_stock")
            elif stock_filter == "critical":
                clauses.append("stock <= MAX(1, CAST(min_stock * 0.6 AS INTEGER))")
            elif stock_filter == "normal":
                clauses.append("stock > min_stock")

            where_sql = " AND ".join(clauses)
            rows = conn.execute(
                f"""
                SELECT * FROM products
                WHERE {where_sql}
                ORDER BY pinned DESC, id ASC
                """,
                params,
            ).fetchall()

            items = []
            for r in rows:
                d = dict(r)
                margin = round(((d["sale_price"] - d["cost_price"]) / d["sale_price"]) * 100, 1) if d["sale_price"] > 0 else 0
                d["margin_pct"] = margin
                if d["stock"] <= max(1, int(d["min_stock"] * 0.6)):
                    d["stock_state"] = "critical"
                elif d["stock"] <= d["min_stock"]:
                    d["stock_state"] = "warning"
                else:
                    d["stock_state"] = "normal"
                items.append(d)
            return items
        finally:
            conn.close()


def save_product(payload: dict, db_path: str = DB_PATH) -> dict:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            now_str = _now_timestamp_for_business(conn)
            pid = payload.get("id")
            name = (payload.get("name") or "").strip()
            if not name:
                raise ValueError("商品名称不能为空")

            category = (payload.get("category") or "白酒").strip()
            spec = (payload.get("spec") or "500ml").strip()
            unit = (payload.get("unit") or ("条" if category == "香烟" else "瓶")).strip()
            cost_price = round(float(payload.get("cost_price", 0)), 2)
            sale_price = round(float(payload.get("sale_price", 0)), 2)
            stock = int(payload.get("stock", 0))
            min_stock = int(payload.get("min_stock", 5))
            barcode = (payload.get("barcode") or "").strip()
            custom_image = payload.get("custom_image") or ""
            icon_key = payload.get("icon_key") or ("cig_red" if category == "香烟" else "baijiu_red")

            if cost_price < 0 or sale_price < 0:
                raise ValueError("价格不能为负数")

            if pid:
                old = conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone()
                if not old:
                    raise ValueError("未找到指定商品")
                if not barcode:
                    barcode = old["barcode"]
                conn.execute(
                    """
                    UPDATE products
                    SET name = ?, barcode = ?, category = ?, spec = ?, unit = ?,
                        cost_price = ?, sale_price = ?, stock = ?, min_stock = ?,
                        custom_image = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        name,
                        barcode,
                        category,
                        spec,
                        unit,
                        cost_price,
                        sale_price,
                        stock,
                        min_stock,
                        custom_image if custom_image else old["custom_image"],
                        now_str,
                        pid,
                    ),
                )
                if stock != old["stock"]:
                    conn.execute(
                        """
                        INSERT INTO stock_logs
                        (product_id, product_name, change_type, delta_qty, after_stock, ref_no, operator, remark, created_at)
                        VALUES (?, ?, '档案调整', ?, ?, 'EDIT', '管理员', '编辑商品库存调整', ?)
                        """,
                        (pid, name, stock - old["stock"], stock, now_str),
                    )
                conn.commit()
                return dict(conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone())
            else:
                max_id = conn.execute("SELECT COALESCE(MAX(id), 0) FROM products").fetchone()[0] + 1
                code = f"YP{max_id:03d}"
                if not barcode:
                    barcode = f"6908888{100000 + max_id:06d}"
                cur = conn.execute(
                    """
                    INSERT INTO products
                    (code, barcode, name, category, spec, unit, cost_price, sale_price, stock, min_stock, pinned, icon_key, custom_image, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
                    """,
                    (code, barcode, name, category, spec, unit, cost_price, sale_price, stock, min_stock, icon_key, custom_image, now_str),
                )
                new_id = cur.lastrowid
                if stock > 0:
                    conn.execute(
                        """
                        INSERT INTO stock_logs
                        (product_id, product_name, change_type, delta_qty, after_stock, ref_no, operator, remark, created_at)
                        VALUES (?, ?, '期初建档', ?, ?, ?, '管理员', '新增商品初始库存', ?)
                        """,
                        (new_id, name, stock, stock, code, now_str),
                    )
                conn.commit()
                return dict(conn.execute("SELECT * FROM products WHERE id = ?", (new_id,)).fetchone())
        finally:
            conn.close()


def delete_product(product_id: int, db_path: str = DB_PATH):
    with _db_lock:
        conn = get_conn(db_path)
        try:
            conn.execute("UPDATE products SET status = 'archived' WHERE id = ?", (product_id,))
            conn.commit()
        finally:
            conn.close()


def create_sale_order(payload: dict, db_path: str = DB_PATH) -> dict:
    """
    创建销售开单并原子扣减商品库存、记录库存变动流水
    """
    items = payload.get("items") or []
    if not items:
        raise ValueError("购物清单为空，请先选择商品")

    with _db_lock:
        conn = get_conn(db_path)
        try:
            now_str = _now_timestamp_for_business(conn)
            date_compact = now_str[:10].replace("-", "")
            seq = conn.execute(
                "SELECT COUNT(*) FROM sales_orders WHERE order_no LIKE ?",
                (f"SO{date_compact}%",),
            ).fetchone()[0] + 1
            order_no = f"SO{date_compact}{seq:03d}"

            store_name = payload.get("store_name") or "总店"
            operator = payload.get("operator") or "管理员"
            customer_name = (payload.get("customer_name") or "散客").strip()
            payment_method = payload.get("payment_method") or "微信支付"
            discount_amount = max(0.0, round(float(payload.get("discount_amount") or 0), 2))
            remark = (payload.get("remark") or "").strip()

            resolved_items = []
            total_qty = 0
            subtotal_amount = 0.0
            total_cost = 0.0

            for it in items:
                pid = int(it["product_id"])
                qty = int(it["qty"])
                if qty <= 0:
                    raise ValueError("销售数量必须大于 0")
                prod = conn.execute("SELECT * FROM products WHERE id = ? AND status = 'active'", (pid,)).fetchone()
                if not prod:
                    raise ValueError(f"商品不存在 (ID={pid})")
                if prod["stock"] < qty:
                    raise ValueError(f"「{prod['name']}」当前库存仅剩 {prod['stock']} {prod['unit']}，不足开单数量 {qty} {prod['unit']}")

                unit_price = round(float(it.get("sale_price", prod["sale_price"])), 2)
                line_sub = round(unit_price * qty, 2)
                line_cost = round(prod["cost_price"] * qty, 2)
                line_profit = round(line_sub - line_cost, 2)

                total_qty += qty
                subtotal_amount = round(subtotal_amount + line_sub, 2)
                total_cost = round(total_cost + line_cost, 2)
                resolved_items.append((prod, qty, unit_price, line_sub, line_profit))

            total_amount = max(0.0, round(subtotal_amount - discount_amount, 2))
            total_profit = round(total_amount - total_cost, 2)

            cur = conn.execute(
                """
                INSERT INTO sales_orders
                (order_no, store_name, operator, customer_name, payment_method, total_qty,
                 subtotal_amount, discount_amount, total_amount, total_cost, total_profit, status, remark, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)
                """,
                (
                    order_no,
                    store_name,
                    operator,
                    customer_name,
                    payment_method,
                    total_qty,
                    subtotal_amount,
                    discount_amount,
                    total_amount,
                    total_cost,
                    total_profit,
                    remark,
                    now_str,
                ),
            )
            order_id = cur.lastrowid

            for prod, qty, unit_price, line_sub, line_profit in resolved_items:
                new_stock = prod["stock"] - qty
                conn.execute(
                    "UPDATE products SET stock = ?, updated_at = ? WHERE id = ?",
                    (new_stock, now_str, prod["id"]),
                )
                conn.execute(
                    """
                    INSERT INTO sales_items
                    (order_id, product_id, product_name, unit, qty, cost_price, sale_price, subtotal, profit)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        order_id,
                        prod["id"],
                        prod["name"],
                        prod["unit"],
                        qty,
                        prod["cost_price"],
                        unit_price,
                        line_sub,
                        line_profit,
                    ),
                )
                conn.execute(
                    """
                    INSERT INTO stock_logs
                    (product_id, product_name, change_type, delta_qty, after_stock, ref_no, operator, remark, created_at)
                    VALUES (?, ?, '销售出库', ?, ?, ?, ?, ?, ?)
                    """,
                    (prod["id"], prod["name"], -qty, new_stock, order_no, operator, payment_method, now_str),
                )

            conn.commit()
            return get_sale_order_detail(order_id, db_path=db_path)
        finally:
            conn.close()


def get_sale_order_detail(order_id: int, db_path: str = DB_PATH) -> dict:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            order = conn.execute("SELECT * FROM sales_orders WHERE id = ?", (order_id,)).fetchone()
            if not order:
                raise ValueError("销售单不存在")
            d = dict(order)
            d["items"] = [
                dict(r)
                for r in conn.execute("SELECT * FROM sales_items WHERE order_id = ? ORDER BY id ASC", (order_id,)).fetchall()
            ]
            return d
        finally:
            conn.close()


def refund_sale_order(order_id: int, operator: str = "管理员", db_path: str = DB_PATH) -> dict:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            order = conn.execute("SELECT * FROM sales_orders WHERE id = ?", (order_id,)).fetchone()
            if not order:
                raise ValueError("订单不存在")
            if order["status"] == "refunded":
                raise ValueError("该订单已退货冲正")

            now_str = _now_timestamp_for_business(conn)
            items = conn.execute("SELECT * FROM sales_items WHERE order_id = ?", (order_id,)).fetchall()
            for it in items:
                prod = conn.execute("SELECT * FROM products WHERE id = ?", (it["product_id"],)).fetchone()
                if prod:
                    new_stock = prod["stock"] + it["qty"]
                    conn.execute("UPDATE products SET stock = ?, updated_at = ? WHERE id = ?", (new_stock, now_str, prod["id"]))
                    conn.execute(
                        """
                        INSERT INTO stock_logs
                        (product_id, product_name, change_type, delta_qty, after_stock, ref_no, operator, remark, created_at)
                        VALUES (?, ?, '销售退货', ?, ?, ?, ?, '退货加回库存', ?)
                        """,
                        (prod["id"], prod["name"], it["qty"], new_stock, order["order_no"], operator, now_str),
                    )

            conn.execute("UPDATE sales_orders SET status = 'refunded' WHERE id = ?", (order_id,))
            conn.commit()
            return get_sale_order_detail(order_id, db_path=db_path)
        finally:
            conn.close()


def list_sales_orders(search: str = "", status: str = "", limit: int = 100, db_path: str = DB_PATH) -> list:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            clauses = ["1=1"]
            params = []
            if search:
                kw = f"%{search.strip()}%"
                clauses.append(
                    "(order_no LIKE ? OR customer_name LIKE ? OR EXISTS (SELECT 1 FROM sales_items si WHERE si.order_id = sales_orders.id AND si.product_name LIKE ?))"
                )
                params.extend([kw, kw, kw])
            if status:
                clauses.append("status = ?")
                params.append(status)

            rows = conn.execute(
                f"""
                SELECT * FROM sales_orders
                WHERE {' AND '.join(clauses)}
                ORDER BY created_at DESC, id DESC
                LIMIT ?
                """,
                (*params, limit),
            ).fetchall()

            result = []
            for r in rows:
                d = dict(r)
                d["items"] = [
                    dict(it)
                    for it in conn.execute("SELECT * FROM sales_items WHERE order_id = ?", (d["id"],)).fetchall()
                ]
                result.append(d)
            return result
        finally:
            conn.close()


def hold_cart_order(payload: dict, db_path: str = DB_PATH) -> dict:
    items = payload.get("items") or []
    if not items:
        raise ValueError("当前没有可挂单的商品")
    with _db_lock:
        conn = get_conn(db_path)
        try:
            now_str = _now_timestamp_for_business(conn)
            hold_no = f"HD{datetime.now().strftime('%H%M%S')}{random.randint(10,99)}"
            total_qty = sum(int(i["qty"]) for i in items)
            total_amount = round(sum(float(i["sale_price"]) * int(i["qty"]) for i in items), 2)
            note = (payload.get("customer_note") or "前台临时挂单").strip()
            cur = conn.execute(
                """
                INSERT INTO held_orders (hold_no, customer_note, items_json, total_qty, total_amount, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (hold_no, note, json.dumps(items, ensure_ascii=False), total_qty, total_amount, now_str),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM held_orders WHERE id = ?", (cur.lastrowid,)).fetchone()
            return dict(row)
        finally:
            conn.close()


def list_held_orders(db_path: str = DB_PATH) -> list:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            rows = conn.execute("SELECT * FROM held_orders ORDER BY id DESC").fetchall()
            out = []
            for r in rows:
                d = dict(r)
                d["items"] = json.loads(d["items_json"])
                out.append(d)
            return out
        finally:
            conn.close()


def pop_held_order(hold_id: int, db_path: str = DB_PATH) -> dict:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            row = conn.execute("SELECT * FROM held_orders WHERE id = ?", (hold_id,)).fetchone()
            if not row:
                raise ValueError("挂单记录不存在")
            d = dict(row)
            d["items"] = json.loads(d["items_json"])
            conn.execute("DELETE FROM held_orders WHERE id = ?", (hold_id,))
            conn.commit()
            return d
        finally:
            conn.close()


def create_purchase_order(payload: dict, db_path: str = DB_PATH) -> dict:
    items = payload.get("items") or []
    if not items:
        raise ValueError("请至少添加一项进货商品")

    with _db_lock:
        conn = get_conn(db_path)
        try:
            now_str = _now_timestamp_for_business(conn)
            inbound_date = (payload.get("inbound_date") or now_str[:10]).strip()
            supplier_name = (payload.get("supplier_name") or "中国烟草专卖配送中心").strip()
            store_name = payload.get("store_name") or "总店"
            operator = payload.get("operator") or "管理员"
            remark = (payload.get("remark") or "").strip()

            date_compact = inbound_date.replace("-", "")
            seq = conn.execute(
                "SELECT COUNT(*) FROM purchase_orders WHERE order_no LIKE ?",
                (f"PO{date_compact}%",),
            ).fetchone()[0] + 1
            order_no = f"PO{date_compact}{seq:03d}"

            # 如果用户输入了新供应商名称，自动补充到供应商档案
            sup_exists = conn.execute("SELECT id FROM suppliers WHERE name = ?", (supplier_name,)).fetchone()
            if not sup_exists:
                conn.execute(
                    """
                    INSERT INTO suppliers (name, contact_person, phone, category_scope, address, balance, created_at)
                    VALUES (?, '业务经理', '13800000000', '综合烟酒供货', '系统自动建档', 0, ?)
                    """,
                    (supplier_name, now_str),
                )

            resolved = []
            total_qty = 0
            total_amount = 0.0

            for it in items:
                pid = int(it["product_id"])
                qty = int(it["qty"])
                if qty <= 0:
                    raise ValueError("进货数量必须大于 0")
                prod = conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone()
                if not prod:
                    raise ValueError(f"商品不存在 (ID={pid})")
                cost_price = round(float(it.get("cost_price", prod["cost_price"])), 2)
                sub = round(cost_price * qty, 2)
                total_qty += qty
                total_amount = round(total_amount + sub, 2)
                resolved.append((prod, qty, cost_price, sub))

            # 若入库日期为当前营业日，使用当前营业时间戳计入今日进货额
            created_ts = now_str if inbound_date == now_str[:10] else f"{inbound_date} {datetime.now().strftime('%H:%M:%S')}"

            cur = conn.execute(
                """
                INSERT INTO purchase_orders
                (order_no, store_name, supplier_name, operator, inbound_date, total_qty, total_amount, status, remark, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)
                """,
                (order_no, store_name, supplier_name, operator, inbound_date, total_qty, total_amount, remark, created_ts),
            )
            order_id = cur.lastrowid

            for prod, qty, cost_price, sub in resolved:
                new_stock = prod["stock"] + qty
                conn.execute(
                    "UPDATE products SET stock = ?, cost_price = ?, updated_at = ? WHERE id = ?",
                    (new_stock, cost_price, now_str, prod["id"]),
                )
                conn.execute(
                    """
                    INSERT INTO purchase_items
                    (order_id, product_id, product_name, unit, qty, cost_price, subtotal)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (order_id, prod["id"], prod["name"], prod["unit"], qty, cost_price, sub),
                )
                conn.execute(
                    """
                    INSERT INTO stock_logs
                    (product_id, product_name, change_type, delta_qty, after_stock, ref_no, operator, remark, created_at)
                    VALUES (?, ?, '采购入库', ?, ?, ?, ?, ?, ?)
                    """,
                    (prod["id"], prod["name"], qty, new_stock, order_no, operator, supplier_name, created_ts),
                )

            conn.commit()
            po = dict(conn.execute("SELECT * FROM purchase_orders WHERE id = ?", (order_id,)).fetchone())
            po["items"] = [
                dict(r) for r in conn.execute("SELECT * FROM purchase_items WHERE order_id = ?", (order_id,)).fetchall()
            ]
            return po
        finally:
            conn.close()


def reverse_purchase_order(order_id: int, operator: str = "管理员", db_path: str = DB_PATH) -> dict:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            po = conn.execute("SELECT * FROM purchase_orders WHERE id = ?", (order_id,)).fetchone()
            if not po:
                raise ValueError("采购单不存在")
            if po["status"] == "reversed":
                raise ValueError("该采购单已冲正退回")

            now_str = _now_timestamp_for_business(conn)
            items = conn.execute("SELECT * FROM purchase_items WHERE order_id = ?", (order_id,)).fetchall()
            for it in items:
                prod = conn.execute("SELECT * FROM products WHERE id = ?", (it["product_id"],)).fetchone()
                if prod:
                    if prod["stock"] < it["qty"]:
                        raise ValueError(f"「{prod['name']}」当前库存已不足以冲正退回 ({prod['stock']} < {it['qty']})")
                    new_stock = prod["stock"] - it["qty"]
                    conn.execute("UPDATE products SET stock = ?, updated_at = ? WHERE id = ?", (new_stock, now_str, prod["id"]))
                    conn.execute(
                        """
                        INSERT INTO stock_logs
                        (product_id, product_name, change_type, delta_qty, after_stock, ref_no, operator, remark, created_at)
                        VALUES (?, ?, '采购退回', ?, ?, ?, ?, '进货单冲正扣回', ?)
                        """,
                        (prod["id"], prod["name"], -it["qty"], new_stock, po["order_no"], operator, now_str),
                    )

            conn.execute("UPDATE purchase_orders SET status = 'reversed' WHERE id = ?", (order_id,))
            conn.commit()
            return dict(conn.execute("SELECT * FROM purchase_orders WHERE id = ?", (order_id,)).fetchone())
        finally:
            conn.close()


def list_purchase_orders(search: str = "", limit: int = 100, db_path: str = DB_PATH) -> list:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            clauses = ["1=1"]
            params = []
            if search:
                kw = f"%{search.strip()}%"
                clauses.append(
                    "(order_no LIKE ? OR supplier_name LIKE ? OR EXISTS (SELECT 1 FROM purchase_items pi WHERE pi.order_id = purchase_orders.id AND pi.product_name LIKE ?))"
                )
                params.extend([kw, kw, kw])

            rows = conn.execute(
                f"""
                SELECT * FROM purchase_orders
                WHERE {' AND '.join(clauses)}
                ORDER BY created_at DESC, id DESC
                LIMIT ?
                """,
                (*params, limit),
            ).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                d["items"] = [
                    dict(it)
                    for it in conn.execute("SELECT * FROM purchase_items WHERE order_id = ?", (d["id"],)).fetchall()
                ]
                out.append(d)
            return out
        finally:
            conn.close()


def list_suppliers(db_path: str = DB_PATH) -> list:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            rows = conn.execute(
                """
                SELECT s.*,
                       COALESCE((SELECT SUM(total_amount) FROM purchase_orders po WHERE po.supplier_name = s.name AND po.status = 'completed'), 0) AS total_purchased,
                       COALESCE((SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_name = s.name AND po.status = 'completed'), 0) AS order_count
                FROM suppliers s
                ORDER BY s.id ASC
                """
            ).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()


def save_supplier(payload: dict, db_path: str = DB_PATH) -> dict:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            now_str = _now_timestamp_for_business(conn)
            name = (payload.get("name") or "").strip()
            if not name:
                raise ValueError("供应商名称不能为空")
            contact = (payload.get("contact_person") or "联系人").strip()
            phone = (payload.get("phone") or "").strip()
            scope = (payload.get("category_scope") or "综合烟酒").strip()
            address = (payload.get("address") or "").strip()
            sid = payload.get("id")
            if sid:
                conn.execute(
                    "UPDATE suppliers SET name=?, contact_person=?, phone=?, category_scope=?, address=? WHERE id=?",
                    (name, contact, phone, scope, address, sid),
                )
                conn.commit()
                return dict(conn.execute("SELECT * FROM suppliers WHERE id=?", (sid,)).fetchone())
            else:
                cur = conn.execute(
                    """
                    INSERT INTO suppliers (name, contact_person, phone, category_scope, address, balance, created_at)
                    VALUES (?, ?, ?, ?, ?, 0, ?)
                    """,
                    (name, contact, phone, scope, address, now_str),
                )
                conn.commit()
                return dict(conn.execute("SELECT * FROM suppliers WHERE id=?", (cur.lastrowid,)).fetchone())
        finally:
            conn.close()


def perform_stocktake(payload: dict, db_path: str = DB_PATH) -> dict:
    """
    库存盘点调整：输入实盘库存，自动计算盘盈/盘亏并写入流水
    """
    adjustments = payload.get("adjustments") or []
    operator = payload.get("operator") or "管理员"
    remark = (payload.get("remark") or "定期实地盘点").strip()
    if not adjustments:
        raise ValueError("未提交任何盘点变更项")

    with _db_lock:
        conn = get_conn(db_path)
        try:
            now_str = _now_timestamp_for_business(conn)
            ref_no = f"ST{now_str[:10].replace('-', '')}{datetime.now().strftime('%H%M%S')}"
            changed = 0
            for adj in adjustments:
                pid = int(adj["product_id"])
                actual_stock = int(adj["actual_stock"])
                if actual_stock < 0:
                    raise ValueError("实盘库存不能小于 0")
                prod = conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone()
                if not prod:
                    continue
                delta = actual_stock - prod["stock"]
                if delta == 0:
                    continue
                ctype = "盘盈入库" if delta > 0 else "盘亏出库"
                conn.execute("UPDATE products SET stock = ?, updated_at = ? WHERE id = ?", (actual_stock, now_str, pid))
                conn.execute(
                    """
                    INSERT INTO stock_logs
                    (product_id, product_name, change_type, delta_qty, after_stock, ref_no, operator, remark, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (pid, prod["name"], ctype, delta, actual_stock, ref_no, operator, remark, now_str),
                )
                changed += 1
            conn.commit()
            return {"ref_no": ref_no, "changed_count": changed}
        finally:
            conn.close()


def list_stock_logs(limit: int = 120, db_path: str = DB_PATH) -> list:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            rows = conn.execute(
                "SELECT * FROM stock_logs ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()


def get_profit_report(days: int = 30, db_path: str = DB_PATH) -> dict:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            today_str = _current_business_date(conn)
            today_dt = datetime.strptime(today_str, "%Y-%m-%d")
            days = days if days in (1, 7, 30, 90) else 30
            start_dt = today_dt - timedelta(days=days - 1)
            start_str = start_dt.strftime("%Y-%m-%d")

            summary = conn.execute(
                """
                SELECT COALESCE(SUM(total_amount), 0) AS revenue,
                       COALESCE(SUM(total_cost), 0) AS cost,
                       COALESCE(SUM(total_profit), 0) AS profit,
                       COUNT(*) AS order_count
                FROM sales_orders
                WHERE status = 'completed' AND substr(created_at, 1, 10) BETWEEN ? AND ?
                """,
                (start_str, today_str),
            ).fetchone()

            pur_sum = conn.execute(
                """
                SELECT COALESCE(SUM(total_amount), 0) AS purchase_total
                FROM purchase_orders
                WHERE status = 'completed' AND substr(created_at, 1, 10) BETWEEN ? AND ?
                """,
                (start_str, today_str),
            ).fetchone()

            revenue = round(float(summary["revenue"]), 2)
            cost = round(float(summary["cost"]), 2)
            profit = round(float(summary["profit"]), 2)
            order_count = int(summary["order_count"])
            margin = round((profit / revenue) * 100, 1) if revenue > 0 else 0.0
            avg_ticket = round(revenue / order_count, 2) if order_count > 0 else 0.0

            # 品类毛利构成
            cat_rows = conn.execute(
                """
                SELECT COALESCE(p.category, '综合烟酒') AS category,
                       COALESCE(SUM(si.subtotal), 0) AS revenue,
                       COALESCE(SUM(si.profit), 0) AS profit,
                       COALESCE(SUM(si.qty), 0) AS qty
                FROM sales_items si
                JOIN sales_orders so ON so.id = si.order_id
                LEFT JOIN products p ON p.id = si.product_id
                WHERE so.status = 'completed' AND substr(so.created_at, 1, 10) BETWEEN ? AND ?
                GROUP BY COALESCE(p.category, '综合烟酒')
                ORDER BY profit DESC
                """,
                (start_str, today_str),
            ).fetchall()

            # 单品毛利排行 TOP 12
            top_products = conn.execute(
                """
                SELECT si.product_name,
                       COALESCE(p.category, '白酒') AS category,
                       SUM(si.qty) AS sold_qty,
                       ROUND(SUM(si.subtotal), 2) AS revenue,
                       ROUND(SUM(si.profit), 2) AS profit
                FROM sales_items si
                JOIN sales_orders so ON so.id = si.order_id
                LEFT JOIN products p ON p.id = si.product_id
                WHERE so.status = 'completed' AND substr(so.created_at, 1, 10) BETWEEN ? AND ?
                GROUP BY si.product_name
                ORDER BY profit DESC
                LIMIT 12
                """,
                (start_str, today_str),
            ).fetchall()

            # 每日损益明细
            daily_rows = conn.execute(
                """
                SELECT substr(created_at, 1, 10) AS day,
                       COUNT(*) AS orders,
                       ROUND(SUM(total_amount), 2) AS revenue,
                       ROUND(SUM(total_cost), 2) AS cost,
                       ROUND(SUM(total_profit), 2) AS profit
                FROM sales_orders
                WHERE status = 'completed' AND substr(created_at, 1, 10) BETWEEN ? AND ?
                GROUP BY substr(created_at, 1, 10)
                ORDER BY day DESC
                """,
                (start_str, today_str),
            ).fetchall()

            return {
                "days": days,
                "start_date": start_str,
                "end_date": today_str,
                "summary": {
                    "revenue": revenue,
                    "cost": cost,
                    "profit": profit,
                    "margin": margin,
                    "order_count": order_count,
                    "avg_ticket": avg_ticket,
                    "purchase_total": round(float(pur_sum["purchase_total"]), 2),
                },
                "category_breakdown": [dict(r) for r in cat_rows],
                "top_products": [dict(r) for r in top_products],
                "daily_statements": [dict(r) for r in daily_rows],
            }
        finally:
            conn.close()


def get_settings(db_path: str = DB_PATH) -> dict:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            rows = conn.execute("SELECT key, value FROM settings").fetchall()
            out = {r["key"]: r["value"] for r in rows}
            if "branches" in out:
                try:
                    out["branches"] = json.loads(out["branches"])
                except Exception:
                    out["branches"] = ["总店", "城东旗舰店", "高新专卖店"]
            return out
        finally:
            conn.close()


def update_settings(payload: dict, db_path: str = DB_PATH) -> dict:
    with _db_lock:
        conn = get_conn(db_path)
        try:
            for k, v in payload.items():
                if isinstance(v, (list, dict)):
                    v = json.dumps(v, ensure_ascii=False)
                conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (str(k), str(v)))
            conn.commit()
            return get_settings(db_path=db_path)
        finally:
            conn.close()
