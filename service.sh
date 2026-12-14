#!/bin/bash
cd "$(dirname "$0")"
PID_FILE="data/server.pid"
LOG_FILE="data/server.log"
PORT="${PORT:-8096}"
mkdir -p data

case "$1" in
  start)
    if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
      echo "服务已在运行中 (PID: $(cat "$PID_FILE")) -> http://127.0.0.1:${PORT}"
      exit 0
    fi
    PORT="$PORT" nohup /usr/bin/env python3 app.py > "$LOG_FILE" 2>&1 &
    echo $! > "$PID_FILE"
    echo "酒水销售管理系统后台服务已启动 (PID: $!) -> http://127.0.0.1:${PORT}"
    ;;
  stop)
    if [ -f "$PID_FILE" ]; then
      PID="$(cat "$PID_FILE")"
      kill "$PID" 2>/dev/null && echo "已停止服务 (PID: $PID)"
      rm -f "$PID_FILE"
    else
      echo "未检测到运行中的 PID 文件"
    fi
    ;;
  status)
    if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
      echo "运行中 (PID: $(cat "$PID_FILE")) -> http://127.0.0.1:${PORT}"
    else
      echo "未运行"
    fi
    ;;
  restart)
    "$0" stop
    sleep 0.5
    "$0" start
    ;;
  *)
    echo "用法: $0 {start|stop|status|restart}"
    exit 1
    ;;
esac
