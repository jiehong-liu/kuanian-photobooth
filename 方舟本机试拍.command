#!/bin/zsh -f
set -eu
unsetopt bgnice
cd "${0:A:h}"
export PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin:$PATH"
if ! command -v node >/dev/null; then
  print '请先安装 Node.js 22 或以上版本。'
  exit 1
fi
print '跨年照相馆  ·  火山方舟北京  ·  本机试拍'
print '仅限中国大陆使用。请先获得两位成年人分别同意。'
print '仅试调 Seedream 4.0。请先确认安心体验已生效，或 4.0 的剩余可用上限小于剩余免费张数。点击页面确认后才发照片。'
print '请使用项目专用密钥。输入不显示，程序不会保存密钥。直接回车退出。'
read -rs 'ark_key?请粘贴方舟 API Key 并按回车：'
print
[[ -n "$ark_key" ]] || exit 0
print '直接回车只试拍一张。输入 2 可在首张生成后手动重拍一次，重拍另用一张模型额度。'
read -r 'mode?本次最多试拍几张 [1/2，默认 1]？'
options_for_trial=()
if [[ "$mode" == '2' ]]; then
  options_for_trial+=(--one-retake)
fi
print '请保持窗口打开，试拍完按 Control + C 退出。'
export PORT=8274
exec node dev/preview.mjs --ark --open "${options_for_trial[@]}" < <(print -rn -- "$ark_key")
