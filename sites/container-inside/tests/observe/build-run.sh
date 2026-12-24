#!/bin/sh
# Runs the builds of build-cases.mjs with the real docker build, one series after the other, each with an empty build cache.
# ONLY IN A THROWAWAY VIRTUAL MACHINE, as root, with dockerd running and an image box:1 (busybox): it deletes the whole build
# cache, and makes images called node:24 and node:24-slim that are not the real ones. A small script stands in for npm.
# usage: THROWAWAY=yes build-run.sh <folder from build-cases.mjs> [series...] > log        then: node build-parse.mjs log
[ "${THROWAWAY:-}" = yes ] || { echo "This changes the machine it runs on. Set THROWAWAY=yes on one that can be thrown away." >&2; exit 2; }
set -u
cd "$1" || exit 1
shift
[ $# -gt 0 ] || set -- $(ls | sed 's/-.*//' | sort -u)
root=$(mktemp -d)
id=$(docker create box:1 true); docker export "$id" | tar -C "$root" -x; docker rm "$id" > /dev/null
cat > "$root/bin/npm" <<'N'
#!/bin/sh
# The same files in, the same files out.
if [ "$1" = ci ]; then [ -f package.json ] && [ -f package-lock.json ] || { echo "npm error: no package-lock.json"; exit 1; }; mkdir -p node_modules; cat package-lock.json > node_modules/packages; exit 0; fi
if [ "$1 $2" = "run build" ]; then [ -f node_modules/packages ] && [ -f server.js ] || { echo "npm error: nothing to build"; exit 1; }; mkdir -p dist; echo "built from $(cat server.js)" > dist/server.js; exit 0; fi
exit 2
N
chmod +x "$root/bin/npm"
echo "node:x:1001:1001:node:/home:/bin/sh" >> "$root/etc/passwd"; echo "node:x:1001:" >> "$root/etc/group"
tar -C "$root" -c . | docker import - node:24 > /dev/null
touch "$root/slim"; tar -C "$root" -c . | docker import - node:24-slim > /dev/null
echo secret > "$root.token"
for series in "$@"; do
  docker builder prune -af > /dev/null 2>&1
  for build in "$series"-*; do
    echo "B $build"
    docker build --progress=plain --secret id=npmrc,src="$root.token" -t "shop:$build" "$build" > "$root.log" 2>&1
    echo "E $?"
    grep -E '^#[0-9]+ (\[|CACHED|DONE|ERROR|CANCELED)' "$root.log" | grep -v internal
  done
done
rm -rf "$root" "$root.token" "$root.log"
