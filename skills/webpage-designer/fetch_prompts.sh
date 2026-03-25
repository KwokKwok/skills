#!/bin/bash
# 批量获取 designprompts.dev 设计风格提示词（稳定版）
# 核心改进：
# 1) 不再依赖易变化的 ref（@eXX），改用按钮文本点击
# 2) 解析 agent-browser eval 的 JSON 字符串输出，避免 \n 转义污染
# 3) 仅提取 <role> 到 </design-system> 区间，避免导航噪音与重复内容

set -euo pipefail

OUTPUT_DIR="/Users/kwok/Documents/Workspace/airport/my_skills/webpage-designer/prompts"
mkdir -p "$OUTPUT_DIR"

# slug|显示名称|Mode|Typography
STYLES=(
  "monochrome|Monochrome|Light|Serif"
  "bauhaus|Bauhaus|Light|Sans-serif"
  "modern-dark|Modern Dark|Dark|Sans-serif"
  "newsprint|Newsprint|Light|Serif"
  "saas|SaaS|Light|Sans-serif"
  "luxury|Luxury|Light|Serif"
  "terminal|Terminal|Dark|Mono"
  "swiss-minimalist|Swiss Minimalist|Light|Sans-serif"
  "kinetic|Kinetic|Dark|Sans-serif"
  "flat-design|Flat Design|Light|Sans-serif"
  "art-deco|Art Deco|Dark|Sans-serif"
  "material-design|Material Design|Light|Sans-serif"
  "neo-brutalism|Neo Brutalism|Light|Sans-serif"
  "bold-typography|Bold Typography|Dark|Sans-serif"
  "academia|Academia|Light|Serif"
  "cyberpunk|Cyberpunk|Dark|Sans-serif"
  "web3|Web3|Dark|Sans-serif"
  "playful-geometric|Playful Geometric|Light|Sans-serif"
  "minimal-dark|Minimal Dark|Dark|Sans-serif"
  "claymorphism|Claymorphism|Light|Sans-serif"
  "professional|Professional|Light|Serif"
  "botanical|Botanical|Light|Serif"
  "vaporwave|Vaporwave|Dark|Mono"
  "enterprise|Enterprise|Light|Sans-serif"
  "sketch|Sketch|Light|Sans-serif"
  "industrial|Industrial|Light|Sans-serif"
  "neumorphism|Neumorphism|Light|Sans-serif"
  "organic|Organic|Light|Sans-serif"
  "maximalism|Maximalism|Light|Sans-serif"
  "retro|Retro|Light|Sans-serif"
)

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${BLUE}======================================${NC}"
echo -e "${BLUE}  Design Prompts 批量获取工具（稳定版）${NC}"
echo -e "${BLUE}======================================${NC}"
echo ""

existing=0
for style in "${STYLES[@]}"; do
  IFS='|' read -r slug _name _mode _typography <<< "$style"
  if [ -f "$OUTPUT_DIR/${slug}.md" ]; then
    ((existing++))
  fi
done

total=${#STYLES[@]}
remaining=$((total - existing))

echo -e "总风格数: ${GREEN}${total}${NC}"
echo -e "已存在: ${GREEN}${existing}${NC}"
echo -e "待获取: ${YELLOW}${remaining}${NC}"
echo ""

if [ "$remaining" -eq 0 ]; then
  echo -e "${GREEN}所有风格已存在，无需获取。${NC}"
  exit 0
fi

read -p "是否继续获取剩余 ${remaining} 个风格? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
  echo "已取消"
  exit 0
fi

echo ""
echo -e "${BLUE}打开网站并初始化浏览器状态...${NC}"
agent-browser open https://www.designprompts.dev/ > /dev/null
agent-browser wait --load networkidle > /dev/null
sleep 2

success=0
skipped=0
failed=0
batch_count=0
BATCH_SIZE=5
BATCH_DELAY=10
STYLE_DELAY=2

for style in "${STYLES[@]}"; do
  IFS='|' read -r slug name mode typography <<< "$style"
  outfile="$OUTPUT_DIR/${slug}.md"

  if [ -f "$outfile" ]; then
    echo -e "[${GREEN}✓${NC}] ${name} - 已存在，跳过"
    ((skipped++))
    continue
  fi

  echo -e "${BLUE}正在获取: ${name}...${NC}"

  STYLE_NAME="$name" MODE="$mode" TYPOGRAPHY="$typography" OUTFILE="$outfile" python3 <<'PY'
import json
import os
import re
import subprocess
import sys
import time

style_name = os.environ["STYLE_NAME"]
mode = os.environ["MODE"]
typography = os.environ["TYPOGRAPHY"]
outfile = os.environ["OUTFILE"]


def run(cmd, timeout=40):
    return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)


def eval_js(js):
    r = run(["agent-browser", "eval", js])
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip() or "agent-browser eval failed")
    out = r.stdout.strip()
    if not out:
        return ""
    try:
        parsed = json.loads(out)
        return parsed if isinstance(parsed, str) else str(parsed)
    except Exception:
        return out


def click_button_by_text(label):
    label_json = json.dumps(label)
    js = f"""
(() => {{
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const target = norm({label_json});
  const buttons = Array.from(document.querySelectorAll('button'));
  const exact = buttons.find(b => norm(b.textContent) === target);
  const fuzzy = buttons.find(b => norm(b.textContent).includes(target));
  const hit = exact || fuzzy;
  if (!hit) return false;
  hit.click();
  return true;
}})()
"""
    out = eval_js(js).strip().lower()
    return out == "true"


def pick_description(pre_text, fallback):
    bad = {
        "design/prompts", "drop these prompts", "mode", "type", "get prompt",
        "new tab", "prompt.xml", "copy prompt", "press esc to close", "navigate"
    }
    lines = [ln.strip().strip('"') for ln in pre_text.splitlines()]
    for ln in lines:
        lo = ln.lower()
        if len(ln) < 40 or len(ln) > 320:
            continue
        if any(k in lo for k in bad):
            continue
        if re.fullmatch(r"[\W\d_]+", ln):
            continue
        return ln
    return f"{fallback} design style"


try:
    if not click_button_by_text(style_name):
        raise RuntimeError(f"style button not found: {style_name}")

    time.sleep(1.5)
    run(["agent-browser", "wait", "--load", "networkidle"], timeout=45)
    time.sleep(2.5)

    if not click_button_by_text("Get Prompt"):
        raise RuntimeError("Get Prompt button not found")

    time.sleep(3.5)

    body = eval_js("document.body.innerText")
    if len(body) < 1200:
        raise RuntimeError(f"content too short: {len(body)} chars")

    m = re.search(r"<role>[\s\S]*?</design-system>", body)
    if not m:
        raise RuntimeError("cannot locate <role> ... </design-system>")

    prompt_block = m.group(0).strip() + "\n"
    pre_text = body[:m.start()]
    description = pick_description(pre_text, style_name)

    markdown = (
        f"# {style_name}\n\n"
        f"**Description**: {description}\n\n"
        f"**Mode**: {mode}\n"
        f"**Typography**: {typography}\n\n"
        f"---\n\n"
        f"{prompt_block}"
    )

    with open(outfile, "w", encoding="utf-8") as f:
        f.write(markdown)

    print("OK")
except Exception as e:
    print(f"ERROR: {e}", file=sys.stderr)
    sys.exit(1)
PY

  if [ $? -eq 0 ]; then
    echo -e "  ${GREEN}✓ 保存成功${NC}"
    ((success++))
  else
    echo -e "  ${RED}✗ 获取失败${NC}"
    ((failed++))
  fi

  agent-browser press Escape > /dev/null 2>&1 || true
  sleep 0.5

  ((batch_count++))
  if [ $((batch_count % BATCH_SIZE)) -eq 0 ] && [ "$batch_count" -lt "$remaining" ]; then
    echo -e "${YELLOW}--- 已完成 ${batch_count} 个，休息 ${BATCH_DELAY} 秒 ---${NC}"
    sleep "$BATCH_DELAY"
  else
    sleep "$STYLE_DELAY"
  fi
done

echo ""
echo -e "${BLUE}======================================${NC}"
echo -e "${BLUE}  获取完成${NC}"
echo -e "${BLUE}======================================${NC}"
echo -e "成功: ${GREEN}${success}${NC}"
echo -e "跳过: ${YELLOW}${skipped}${NC}"
echo -e "失败: ${RED}${failed}${NC}"
echo -e "输出目录: ${BLUE}${OUTPUT_DIR}${NC}"
