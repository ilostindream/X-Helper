#!/bin/bash
# D040 分片同步：本地 load-this-folder → Stone 电脑 load-this-folder。
# 背景：整包 tgz 传输曾被代理限速拖死挂 17 分钟。固化口径：
#   1. 先本地生成校验 load-this-folder（超时 120s）；
#   2. 远端逐文件 SHA-256 与本地比对，只传变更文件（分片）；
#   3. 每文件 scp 超时 90s、最多重试 3 次，任一最终失败即非零退出；
#   4. 传完远端哈希回读全量比对，不一致非零退出；
#   5. 不删远端任何文件（只覆盖同名），不留传输包。
# 用法：bash tools/sync-pc-chunked.sh
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SSH_PC="$HOME/workspace/tools/ssh-pc.sh"
SCP_OPTS=(-i "$HOME/.ssh/id_ed25519" -o IdentitiesOnly=yes -o BatchMode=yes
  -o StrictHostKeyChecking=accept-new -o ConnectTimeout=30
  -o ProxyCommand="python3 $HOME/workspace/tools/proxy_connect.py %h %p")
REMOTE_HOST="Administrator@100.119.82.65"
JUNCTION='C:\xh-legacy-load'

cd "$ROOT" || exit 1
echo "[1/4] 本地生成 load-this-folder"
timeout 120 node tools/sync-load-directory.js || { echo "本地生成失败/超时"; exit 1; }

echo "[2/4] 远端哈希清单（junction $JUNCTION）"
timeout 90 "$SSH_PC" "powershell -NoProfile -Command \"\$d=(Resolve-Path E:\\workbuddy\\*\\X-Helper-legacy\\load-this-folder).Path; if (-not (Test-Path '$JUNCTION')) { New-Item -ItemType Junction -Path '$JUNCTION' -Target \$d | Out-Null }; Get-ChildItem '$JUNCTION' -Recurse -File | ForEach-Object { \$rel=\$_.FullName.Substring('$JUNCTION'.Length+1).Replace('\\','/'); \$h=(Get-FileHash \$_.FullName -Algorithm SHA256).Hash.ToLower(); Write-Output (\$rel+'|'+\$h) }\"" > /tmp/xh-remote-hashes.txt || { echo "远端清单失败"; exit 1; }

CHANGED=$(timeout 30 python3 - <<'PY'
import hashlib, os
local = {}
for base, _, files in os.walk('load-this-folder'):
    for f in files:
        p = os.path.join(base, f)
        rel = os.path.relpath(p, 'load-this-folder')
        local[rel] = hashlib.sha256(open(p, 'rb').read()).hexdigest()
remote = {}
for line in open('/tmp/xh-remote-hashes.txt', encoding='utf-8', errors='ignore'):
    line = line.strip()
    if '|' in line:
        rel, h = line.rsplit('|', 1)
        remote[rel.strip()] = h.strip()
print('\n'.join(sorted(r for r, h in local.items() if remote.get(r) != h)))
import sys
print(f"local={len(local)} remote={len(remote)}", file=sys.stderr)
PY
) || { echo "比对失败"; exit 1; }

if [ -z "$CHANGED" ]; then echo "[3/4] 无变更，跳过传输"; else
  echo "[3/4] 分片传输变更文件："; echo "$CHANGED"
  while IFS= read -r rel; do
    [ -n "$rel" ] || continue
    dir=$(dirname "$rel")
    if [ "$dir" != "." ]; then
      timeout 60 "$SSH_PC" "powershell -NoProfile -Command \"New-Item -ItemType Directory -Force -Path '$JUNCTION\\${dir//\//\\}' | Out-Null\"" </dev/null || exit 1
    fi
    ok=0
    for try in 1 2 3; do
      if timeout 90 scp "${SCP_OPTS[@]}" "load-this-folder/$rel" "$REMOTE_HOST:C:/xh-legacy-load/$rel" </dev/null; then ok=1; break; fi
      echo "  重试 $try: $rel"
    done
    [ "$ok" = 1 ] || { echo "传输失败: $rel"; exit 1; }
  done <<< "$CHANGED"
fi

echo "[4/4] 远端哈希回读全量比对"
timeout 90 "$SSH_PC" "powershell -NoProfile -Command \"Get-ChildItem '$JUNCTION' -Recurse -File | ForEach-Object { \$rel=\$_.FullName.Substring('$JUNCTION'.Length+1).Replace('\\','/'); \$h=(Get-FileHash \$_.FullName -Algorithm SHA256).Hash.ToLower(); Write-Output (\$rel+'|'+\$h) }\"" > /tmp/xh-remote-hashes2.txt || { echo "回读失败"; exit 1; }
timeout 30 python3 - <<'PY'
import hashlib, os, sys
local = {}
for base, _, files in os.walk('load-this-folder'):
    for f in files:
        p = os.path.join(base, f)
        local[os.path.relpath(p, 'load-this-folder')] = hashlib.sha256(open(p, 'rb').read()).hexdigest()
remote = {}
for line in open('/tmp/xh-remote-hashes2.txt', encoding='utf-8', errors='ignore'):
    if '|' in line:
        rel, h = line.strip().rsplit('|', 1)
        remote[rel.strip()] = h.strip()
bad = [r for r, h in local.items() if remote.get(r) != h]
print(f"本地 {len(local)} 文件，远端 {len(remote)} 文件，不一致 {len(bad)}: {bad}")
sys.exit(1 if bad else 0)
PY
