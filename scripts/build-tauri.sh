#!/bin/zsh
# Tauri 调试构建（无打包）：清代理 + 离线依赖
unset HTTP_PROXY HTTPS_PROXY http_proxy https_proxy ALL_PROXY all_proxy
cd "$(dirname "$0")/.." || exit 1
export CARGO_NET_OFFLINE=true
exec npm run tauri build -- --debug --no-bundle