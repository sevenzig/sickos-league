#!/bin/sh
# ensure-gitleaks.sh — install a pinned gitleaks binary under .agents/tools/ (no sudo).
# Sourced or executed by gitleaks-detect.sh and install.sh.
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
tool_dir="$root/.agents/tools"
bin="$tool_dir/gitleaks"
version=8.30.1

if [ -x "$bin" ]; then
  return 0 2>/dev/null || exit 0
fi

mkdir -p "$tool_dir"
os=$(uname -s | tr '[:upper:]' '[:lower:]')
cpu=$(uname -m)
case "$os:$cpu" in
  linux:x86_64) arch=linux_x64 ;;
  linux:aarch64|linux:arm64) arch=linux_arm64 ;;
  darwin:x86_64) arch=darwin_x64 ;;
  darwin:arm64) arch=darwin_arm64 ;;
  *)
    echo "ensure-gitleaks: unsupported $os/$cpu (install gitleaks via pacman/brew and ensure it is on PATH)" >&2
    exit 1
    ;;
esac

tarball="gitleaks_${version}_${arch}.tar.gz"
url="https://github.com/gitleaks/gitleaks/releases/download/v${version}/${tarball}"
tmpdir=$(mktemp -d) || exit 1
trap 'rm -rf "$tmpdir"' EXIT INT TERM

if ! curl -fsSL "$url" -o "$tmpdir/$tarball"; then
  echo "ensure-gitleaks: download failed ($url)" >&2
  echo "ensure-gitleaks: on Arch you can: sudo pacman -S gitleaks" >&2
  exit 1
fi

tar -xzf "$tmpdir/$tarball" -C "$tmpdir" gitleaks
install -m 755 "$tmpdir/gitleaks" "$bin"
echo "ensure-gitleaks: installed $bin (v${version})"