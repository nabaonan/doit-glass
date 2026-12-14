#!/usr/bin/env bash
# 发版脚本：自动推算下一个版本号 → 同步四份文件版本号（package.json / package-lock.json /
# tauri.conf.json / Cargo.toml / Cargo.lock）→ 提交 → 打 git tag → 推送，
# 触发 release.yml 三平台出包并发布 GitHub Release。
#
# 用法：
#   ./release.sh                   补丁版 +0.0.1：v0.1.0 → v0.1.1（默认）
#   ./release.sh patch             同上，显式指定补丁版
#   ./release.sh minor             次版本 +0.1.0：v0.1.1 → v0.2.0
#   ./release.sh major             主版本 +1.0.0：v0.2.0 → v1.0.0
#   ./release.sh 1.2.3             直接指定完整版本号 → v1.2.3（跳过自增）
#   ./release.sh minor --dry-run   只打印将打的版本，不做任何操作
#   ./release.sh --help            显示用法
#
# 注意事项：
#   - 必须在仓库根目录（doit-glass/）运行，且远端必须能 push（SSH 或 HTTPS 凭据）。
#   - 默认要求工作区干净（有未提交改动会中止），想无视就用 --force。
#   - 版本号以 tag 为准；**没有任何 tag 时**退化为读 package.json 的 version，
#     避免从 v0.0.0 起算导致版本回退（本仓库首次发版即此情况）。
#   - Tauri 应用版本由 src-tauri/tauri.conf.json 读取；Cargo.toml 的 [package]
#     与 Cargo.lock 里 [[package]] doit-glass 的 version 也会一并同步，
#     保证四处版本一致，否则 `tauri build` 会报版本不匹配。
#   - 发版会同时推送 main 与 tag：只推 tag 会让远端的 main 落后一个版本提交，
#     下次开发提交就分叉。

set -euo pipefail

usage() {
    sed -n '2,24p' "$0" | sed 's/^# \{0,1\}//'
    exit 0
}

[[ $# -gt 0 && ( "$1" == "--help" || "$1" == "-h" ) ]] && usage

BUMP="patch"
DRY=""
FORCE=""
EXPLICIT=""
ARGS=()
for a in "$@"; do
    case "$a" in
        patch|minor|major) BUMP="$a" ;;
        --dry-run) DRY=1 ;;
        --force|-f) FORCE=1 ;;
        --help|-h) usage ;;
        v[0-9]*.[0-9]*.[0-9]*|[0-9]*.[0-9]*.[0-9]*) EXPLICIT="$a" ;;
        *) ARGS+=("$a") ;;
    esac
done

if (( ${#ARGS[@]} > 0 )); then
    echo "❌ 无法识别的参数：${ARGS[*]}"
    usage
fi

# 0. 前置：必须仓库根目录
if [[ ! -f package.json || ! -f src-tauri/tauri.conf.json ]]; then
    echo "❌ 请在 doit-glass/ 仓库根目录运行（找不到 package.json / src-tauri/tauri.conf.json）"
    exit 1
fi

# 1. 解析当前版本：优先取最近 tag；没有任何 tag 时读 package.json，
#    否则会从 v0.0.0 起算，把 0.1.0 的项目「发版」成 0.0.1。
CURRENT="$(git describe --tags --abbrev=0 2>/dev/null || true)"
ORIGIN_OF_VERSION="tag $CURRENT"
if [[ -z "$CURRENT" ]]; then
    CURRENT="v$(node -p "require('./package.json').version")"
    ORIGIN_OF_VERSION="package.json（无 tag 基线）"
fi

if [[ "$CURRENT" =~ ^v?([0-9]+)\.([0-9]+)\.([0-9]+)$ ]]; then
    MAJOR="${BASH_REMATCH[1]}"
    MINOR="${BASH_REMATCH[2]}"
    PATCH="${BASH_REMATCH[3]}"
else
    echo "❌ 当前版本（${CURRENT}）不是 vX.Y.Z 格式，无法自动自增"
    echo "   可手动指定：./release.sh 1.0.0"
    exit 1
fi

# 2. 计算新版本号
if [[ -n "$EXPLICIT" ]]; then
    NEW="${EXPLICIT#v}"
elif [[ "$BUMP" == "patch" ]]; then
    PATCH=$((PATCH + 1)); NEW="${MAJOR}.${MINOR}.${PATCH}"
elif [[ "$BUMP" == "minor" ]]; then
    MINOR=$((MINOR + 1)); NEW="${MAJOR}.${MINOR}.0"
else
    MAJOR=$((MAJOR + 1)); NEW="${MAJOR}.0.0"
fi

TAG="v${NEW}"

echo "📦 当前版本：${CURRENT}  ← ${ORIGIN_OF_VERSION}"
if [[ -n "$EXPLICIT" ]]; then
    echo "  下一版本：${TAG}（手动指定）"
else
    echo "  下一版本：${TAG}（${BUMP}）"
fi
if [[ -n "$DRY" ]]; then
    echo "  （dry-run，未做任何操作）"
    exit 0
fi

# 3. 前置检查：工作区干净
if [[ -z "$FORCE" ]]; then
    if [[ -n "$(git status --porcelain)" ]]; then
        echo "❌ 工作区有未提交的改动："
        git status --short
        echo "   先提交或 stash，或用 --force 强制发版。"
        exit 1
    fi
fi

if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null 2>&1; then
    echo "❌ 本地已存在 tag ${TAG}，删掉或用其它版本号："
    echo "   git tag -d ${TAG}"
    exit 1
fi

if git ls-remote --exit-code --tags origin "$TAG" >/dev/null 2>&1; then
    echo "❌ 远端 origin 已存在 tag ${TAG}，换一个版本号。"
    exit 1
fi

# 4. 同步版本号到四份文件（五处字段）
echo "✏️  同步版本号 ${NEW} 到 package.json / package-lock.json / tauri.conf.json / Cargo.toml / Cargo.lock ……"
# npm version 会同时更新 package.json 与 package-lock.json 的根版本
npm version "$NEW" --no-git-tag-version --no-commit-hooks --allow-same-version >/dev/null
python3 - "$NEW" <<'PY'
import json, re, sys
ver = sys.argv[1]

# tauri.conf.json 顶层 version
p = 'src-tauri/tauri.conf.json'
d = json.load(open(p, encoding='utf-8'))
d['version'] = ver
json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
open(p, 'a', encoding='utf-8').write('\n')
print('   tauri.conf.json ->', ver)

# Cargo.toml [package] version（只改第一个 version =，即 [package] 段那条）
p = 'src-tauri/Cargo.toml'
s = open(p, encoding='utf-8').read()
s = re.sub(r'(?m)^version = "[^"]+"$', f'version = "{ver}"', s, count=1)
open(p, 'w', encoding='utf-8').write(s)
print('   Cargo.toml ->', ver)

# Cargo.lock 里 [[package]] name = "doit-glass" 的 version。
# 追加新 version 行后必须「吞掉」紧跟的原 version 行，
# 否则同一块出现两个 version → TOML duplicate key，cargo 直接报错。
p = 'src-tauri/Cargo.lock'
s = open(p, encoding='utf-8').read()
lines = s.split('\n')
out, done, skip = [], False, False
for i, ln in enumerate(lines):
    if skip:
        skip = False
        continue
    if not done and ln == 'name = "doit-glass"' and i + 1 < len(lines) and lines[i + 1].startswith('version'):
        out.append(ln)
        out.append(f'version = "{ver}"')
        done = True
        skip = True          # 跳过原 version 行，避免重复键
        continue
    out.append(ln)
open(p, 'w', encoding='utf-8').write('\n'.join(out))
if not done:
    print('   ⚠️  Cargo.lock 未找到 doit-glass 包条目，跳过（构建时会自动更新）')
else:
    print('   Cargo.lock ->', ver)
PY

# 5. 提交 + 推送分支 + 打 tag 推送
git add package.json package-lock.json src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/Cargo.lock
git commit -m "chore: bump version to ${NEW}"

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
echo "🚀 推送 ${BRANCH} 与标签 ${TAG} ……"
git push origin "HEAD:${BRANCH}"
git tag -a "$TAG" -m "release: $TAG"
git push origin "$TAG"

echo ""
echo "✅ 已推送 ${TAG}，GitHub Actions（release.yml）会自动三平台构建并发布 Release。"
echo "   版本来源：tauri.conf.json / Cargo.toml / Cargo.lock = ${NEW}"
echo "   查看进度：https://github.com/nabaonan/doit-glass/actions"
