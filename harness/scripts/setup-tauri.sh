#!/usr/bin/env bash
# Run after the existing FGG Node and Rust setup on Debian 13 amd64.
set -euo pipefail
app=$(cd "$(dirname "$0")/../.." && pwd)
cd /workspace/fgg-tools
test -x node_modules/.bin/node && test -x node_modules/.bin/npm && test -x cargo/bin/rustup || {
  echo "FGG Node and Rust tools are required first" >&2
  exit 1
}
if [[ ! -f tauri-current/.ready || ! -r tauri-current/env.sh || ! -x tauri-current/usr/bin/patchelf ]]; then
  mkdir -p packages/{lists/partial,archives/partial}
  echo 'deb [signed-by=/usr/share/keyrings/debian-archive-keyring.gpg] https://deb.debian.org/debian trixie main' > packages/sources.list
  echo 'deb [signed-by=/usr/share/keyrings/debian-archive-keyring.gpg] https://deb.debian.org/debian-security trixie-security main' >> packages/sources.list
  opts=(
    -o Dir::Etc::sourcelist="$PWD/packages/sources.list"
    -o Dir::Etc::sourceparts=-
    -o Dir::State::lists="$PWD/packages/lists"
    -o Dir::Cache="$PWD/packages"
    -o Acquire::Languages=none
  )

  apt-get "${opts[@]}" update
  apt-get "${opts[@]}" -o Debug::NoLocking=true --download-only --no-install-recommends -y install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf libdbus-1-dev libssl-dev
  root=$(mktemp -d "$PWD/tauri.XXXXXXXX")
  for deb in packages/archives/*.deb; do
    dpkg-deb -x "$deb" "$root"
  done
  lib="$root/usr/lib/x86_64-linux-gnu"
  # Some development links point to shared libraries already provided by Debian.
  for link in "$lib"/*.so; do
    [[ -L $link && ! -e $link ]] || continue
    name=$(readlink "$link")
    if [[ $name != */* && -e /usr/lib/x86_64-linux-gnu/$name && ! -L $lib/$name ]]; then
      ln -s "/usr/lib/x86_64-linux-gnu/$name" "$lib/$name"
    fi
  done
  find "$root/usr" -name '*.pc' -type f -exec sed -i "s|=/usr|=$root/usr|g" {} +
  cat > "$root/env.sh" <<'ENV'
export CARGO_HOME=/workspace/fgg-tools/cargo RUSTUP_HOME=/workspace/fgg-tools/rustup
export npm_config_cache=/workspace/fgg-tools/npm-cache
fgg_usr=/workspace/fgg-tools/tauri-current/usr
fgg_lib=$fgg_usr/lib/x86_64-linux-gnu
case ":$PATH:" in
  ":/workspace/fgg-tools/node_modules/.bin:$CARGO_HOME/bin:$fgg_usr/bin:"*) ;;
  *) export PATH="/workspace/fgg-tools/node_modules/.bin:$CARGO_HOME/bin:$fgg_usr/bin:$PATH" ;;
esac
case ":${PKG_CONFIG_PATH:-}:" in
  *:"$fgg_lib/pkgconfig":*) ;;
  *) export PKG_CONFIG_PATH="$fgg_lib/pkgconfig:$fgg_usr/share/pkgconfig${PKG_CONFIG_PATH:+:$PKG_CONFIG_PATH}" ;;
esac
case ":${LD_LIBRARY_PATH:-}:" in
  *:"$fgg_lib":*) ;;
  *) export LD_LIBRARY_PATH="$fgg_lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" ;;
esac
case ":${LIBRARY_PATH:-}:" in
  *:"$fgg_lib":*) ;;
  *) export LIBRARY_PATH="$fgg_lib${LIBRARY_PATH:+:$LIBRARY_PATH}" ;;
esac
export WEBKIT_EXEC_PATH="$fgg_lib/webkit2gtk-4.1"
unset fgg_usr fgg_lib
ENV
  PKG_CONFIG_PATH="$lib/pkgconfig:$root/usr/share/pkgconfig" pkg-config --print-errors --exists 'webkit2gtk-4.1 >= 2.54' gtk+-3.0 ayatana-appindicator3-0.1 librsvg-2.0 dbus-1 openssl
  touch "$root/.ready"
  ln -sfnT "$root" tauri-current
fi
. ./tauri-current/env.sh
node --version
npm --version
cd "$app"
test "$(node -v)" = "v$(node -p "require('./package.json').engines.node")"
test "$(npm -v)" = "$(node -p "require('./package.json').engines.npm")"
patchelf --version
pkg-config --atleast-version=2.54 webkit2gtk-4.1
rustc --version
cargo --version
pkg-config --modversion webkit2gtk-4.1
