#!/bin/zsh
# 启动 Tauri 调试版 App（后台常驻，日志写到 /tmp/doit-glass-app.log）
unset HTTP_PROXY HTTPS_PROXY http_proxy https_proxy ALL_PROXY all_proxy
cd "$(dirname "$0")/.." || exit 1
APP="$PWD/src-tauri/target/debug/doit-glass"
exec "$APP" > /tmp/doit-glass-app.log 2>&1