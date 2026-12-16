#!/bin/sh
# 以本機 /loop 的身份執行 gh / git 指令（見 .claude/loop.md「身份」一節）。
#
#   .claude/loop-as.sh gh issue comment 8 --body-file -
#   .claude/loop-as.sh git push -u origin claude/issue-8
#
# 有 ~/.config/claude-loop/env（或 $CLAUDE_LOOP_ENV 指定的檔案）時，載入其中的 bot 設定：
#   GH_TOKEN=github_pat_...            # bot 帳號的 token（需有此 repo 的 Contents / Issues / Pull requests 寫入權限）
#   GIT_AUTHOR_NAME=...  GIT_AUTHOR_EMAIL=...
#   GIT_COMMITTER_NAME=... GIT_COMMITTER_EMAIL=...
# gh 會改用 GH_TOKEN；git push 改用 gh 的 credential helper（同樣讀 GH_TOKEN），不會用到鑰匙圈裡的個人帳號。
# 這個檔案放在 repo 外，token 不會進 git。沒有這個檔案時，照常使用目前 gh 登入的帳號。
set -e
ENV_FILE="${CLAUDE_LOOP_ENV:-$HOME/.config/claude-loop/env}"
if [ -f "$ENV_FILE" ]; then
  set -a
  . "$ENV_FILE"
  set +a
  if [ "$1" = git ]; then
    shift
    exec git -c credential.helper= -c 'credential.helper=!gh auth git-credential' "$@"
  fi
fi
exec "$@"
