#!/bin/bash
cd "$(dirname "$0")"
PORT="${PORT:-8096}"
echo "正在启动酒水销售管理系统 -> http://127.0.0.1:${PORT}"
exec /usr/bin/env python3 app.py
