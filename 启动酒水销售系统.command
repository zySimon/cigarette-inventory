#!/bin/bash
cd "$(dirname "$0")"
./service.sh start
sleep 0.6
open "http://127.0.0.1:8096"
