#!/bin/sh
# What the page says about Podman, asked of the real one. The answers belong in tests/podman-facts.json (pack-facts.mjs).
# ONLY IN A THROWAWAY VIRTUAL MACHINE, as root, with podman, slirp4netns, busybox and an image box:1 that has sh and wget.
# usage: THROWAWAY=yes podman-run.sh      prints "name<tab>answer"
[ "${THROWAWAY:-}" = yes ] || { echo "This removes volumes, containers and networks. Set THROWAWAY=yes on a machine that can be thrown away." >&2; exit 2; }
set -u
say() { printf '%s\t%s\n' "$1" "$2"; }
say server "$(podman version -f '{{.Client.Version}}')"

# A mount further in, under a folder that is mounted with :ro
mkdir -p /srv/top/in; mount -t tmpfs none /srv/top/in
for w in 'inner in/a' 'inner-self a'; do podman run --rm -v /srv/top:/t:ro box:1 sh -c "echo a > /t/${w#* }" 2> /dev/null && say "ro-${w% *}" yes || say "ro-${w% *}" no; done; umount /srv/top/in
was=$(cat /proc/sys/vm/swappiness); podman run --rm -v /:/h:ro box:1 sh -c "echo $((was + 1)) > /h/proc/sys/vm/swappiness" 2> /dev/null; [ "$(cat /proc/sys/vm/swappiness)" = "$was" ] && say ro-root-settings no || say ro-root-settings yes; echo "$was" > /proc/sys/vm/swappiness
podman run --rm -v /srv/top:/t:rro box:1 true 2> /dev/null; say rro "exit $?"; podman run --rm --mount type=BIND,src=/srv/top,dst=/t box:1 true 2> /dev/null; say capitals "exit $?"
say caps-comma "$(podman run --rm --cap-add NET_ADMIN,SYS_TIME box:1 sed -n 's/^CapEff:.0*//p' /proc/self/status)"; say caps "$(podman run --rm box:1 sed -n 's/^CapEff:.0*//p' /proc/self/status)"

# Which volumes prune takes
there() { "$@" > /dev/null 2>&1 && echo kept || echo gone; }
podman volume create spare > /dev/null; podman run -d --name w1 -v named:/n box:1 sleep 5000 > /dev/null; podman volume prune -f > /dev/null; say volume-prune "unused $(there podman volume inspect spare), used $(there podman volume inspect named)"
podman volume create spare > /dev/null; podman system prune -f > /dev/null; say system-prune "unused $(there podman volume inspect spare)"; podman system prune -f --volumes > /dev/null; say system-prune-volumes "unused $(there podman volume inspect spare), used $(there podman volume inspect named)"; podman rm -f -t 0 w1 > /dev/null

# A service on the machine's 127.0.0.1, and who reaches it
mkdir -p /srv/page; echo hello > /srv/page/f; busybox httpd -p 127.0.0.1:9123 -h /srv/page
reach() { n=$1 to=$2; shift 2; [ "$(podman run --rm "$@" box:1 wget -q -T 3 -O - "http://$to:9123/f" 2> /dev/null)" = hello ] && say "loopback-$n" open || say "loopback-$n" closed; }
reach host 127.0.0.1 --network host; reach bridge 127.0.0.1; reach slirp 10.0.2.2 --network slirp4netns; reach slirp-allowed 10.0.2.2 --network slirp4netns:allow_host_loopback=true
