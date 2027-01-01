#!/usr/bin/env python3
"""X-Helper 商店发布包零依赖构建脚本。

功能：
1. 校验 manifest.json 可解析、所有引用资源存在、PNG 图标尺寸与声明一致。
2. 校验 docs/module-registry.md 与 src/ 文件集严格一致。
3. 校验上帝模块体积基线（src/content.js <= 729943B, src/workbench.js <= 1060517B）。
4. 仅打包运行期所需文件（manifest.json、LICENSE、icons/、_locales/、src/），
   并自动剥离开发固定字段 `key`（Chrome Web Store 正式包禁含），输出 x-helper-v{version}.zip。
"""
import json
import os
import re
import struct
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INCLUDE_DIRS = ("icons", "_locales", "src")
INCLUDE_FILES = ("LICENSE",)
GOD_BASELINE = {
    "src/content.js": 729943,
    "src/workbench.js": 1060517,
}


def png_size(path: Path):
    data = path.read_bytes()
    if len(data) < 24 or data[1:4] != b"PNG":
        return None
    w, h = struct.unpack(">II", data[16:24])
    return w, h


def collect_refs(manifest: dict):
    refs = set()
    if manifest.get("background", {}).get("service_worker"):
        refs.add(manifest["background"]["service_worker"])
    if manifest.get("options_page"):
        refs.add(manifest["options_page"])
    if manifest.get("action", {}).get("default_popup"):
        refs.add(manifest["action"]["default_popup"])
    for p in manifest.get("icons", {}).values():
        refs.add(p)
    for p in manifest.get("action", {}).get("default_icon", {}).values():
        refs.add(p)
    for cs in manifest.get("content_scripts", []):
        refs.update(cs.get("js", []))
        refs.update(cs.get("css", []))
    for war in manifest.get("web_accessible_resources", []):
        refs.update(war.get("resources", []))
    return sorted(refs)


def main():
    manifest_path = ROOT / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    version = manifest["version"]
    problems = []

    # 1. manifest refs & icon dims
    for ref in collect_refs(manifest):
        if not (ROOT / ref).exists():
            problems.append(f"[缺失] manifest 引用不存在: {ref}")
    for section in ("icons",):
        for sz, rel in manifest.get(section, {}).items():
            fp = ROOT / rel
            if fp.exists():
                wh = png_size(fp)
                if wh != (int(sz), int(sz)):
                    problems.append(f"[尺寸] {rel}: 声明 {sz}x{sz} 实际 {wh}")
    for sz, rel in manifest.get("action", {}).get("default_icon", {}).items():
        fp = ROOT / rel
        if fp.exists():
            wh = png_size(fp)
            if wh != (int(sz), int(sz)):
                problems.append(f"[尺寸] action {rel}: 声明 {sz}x{sz} 实际 {wh}")

    # 2. _locales JSON validity
    for msg in sorted((ROOT / "_locales").glob("*/messages.json")):
        try:
            json.loads(msg.read_text(encoding="utf-8"))
        except Exception as e:
            problems.append(f"[损坏] {msg.relative_to(ROOT)}: {e}")

    # 3. module-registry.md sync
    reg_path = ROOT / "docs" / "module-registry.md"
    if reg_path.exists():
        reg = set(re.findall(r"^\| (src/[^ |]+) \|", reg_path.read_text(encoding="utf-8"), re.M))
        disk = {
            p.relative_to(ROOT).as_posix()
            for p in (ROOT / "src").rglob("*")
            if p.is_file()
        }
        unreg = sorted(disk - reg)
        stale = sorted(reg - disk)
        if unreg:
            problems.append(f"[登记] src 未登记: {', '.join(unreg)}")
        if stale:
            problems.append(f"[登记] 过期条目: {', '.join(stale)}")

    # 4. God-module byte ceiling
    for rel, base in GOD_BASELINE.items():
        sz = (ROOT / rel).stat().st_size
        if sz > base:
            problems.append(f"[体积] {rel} {sz}B > 基线 {base}B")

    if problems:
        print("校验未通过：")
        for p in problems:
            print(" ", p)
        sys.exit(1)

    # 5. Strip dev-only `key` and package clean store zip
    store_manifest = dict(manifest)
    stripped_key = "key" in store_manifest
    store_manifest.pop("key", None)

    out_zip = ROOT / f"x-helper-v{version}.zip"
    file_count = 0
    raw_bytes = 0
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        mb = json.dumps(store_manifest, ensure_ascii=False, indent=2).encode("utf-8")
        zf.writestr("manifest.json", mb)
        file_count += 1
        raw_bytes += len(mb)

        for rel in INCLUDE_FILES:
            fp = ROOT / rel
            if fp.exists():
                zf.write(fp, rel)
                file_count += 1
                raw_bytes += fp.stat().st_size

        for d in INCLUDE_DIRS:
            dp = ROOT / d
            for fp in sorted(dp.rglob("*")):
                if not fp.is_file():
                    continue
                if fp.name.startswith(".") or fp.suffix in (".map", ".bak"):
                    continue
                arc = fp.relative_to(ROOT).as_posix()
                zf.write(fp, arc)
                file_count += 1
                raw_bytes += fp.stat().st_size

    zip_bytes = out_zip.stat().st_size
    print(f"OK: {out_zip.name}")
    print(f"  stripped dev key : {stripped_key}")
    print(f"  files packed     : {file_count}")
    print(f"  raw size         : {raw_bytes/1024/1024:.2f} MB")
    print(f"  compressed zip   : {zip_bytes/1024/1024:.2f} MB")


if __name__ == "__main__":
    main()
