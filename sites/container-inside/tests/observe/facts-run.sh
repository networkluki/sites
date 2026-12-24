#!/bin/sh
# The page's claims about what is lost, what is in the way, where secrets can be read and what a reloaded firewall
# does, tried in a real Docker. Prints "name<TAB>what happened". Results: tests/docker-facts.json, for three versions.
# ONLY IN A THROWAWAY VIRTUAL MACHINE, as root, with dockerd running and an image box:1 with a small Linux. It removes
# every volume, every stopped container and all firewall rules, so it asks for THROWAWAY=yes and an empty Docker.
# usage: THROWAWAY=yes facts-run.sh [docker-compose]
[ "${THROWAWAY:-}" = yes ] || { echo "This removes volumes, containers and firewall rules. Set THROWAWAY=yes on a machine that can be thrown away." >&2; exit 2; }
[ -z "$(docker ps -aq; docker volume ls -q)" ] || { echo "This Docker has containers or volumes. Nothing was done." >&2; exit 2; }
set -u
mkdir -p /srv/data /srv/own; echo old > /srv/data/f; chown 1000:1000 /srv/own
say() { printf '%s\t%s\n' "$1" "$2"; }
run() { docker run --rm "$@" 2> /dev/null; }
# f name flags... -- command: "yes" if the command inside succeeds
f() { n=$1; shift; a=; while [ "$1" != -- ]; do a="$a $1"; shift; done; shift; if run $a box:1 sh -c "$1" > /tmp/out; then say "$n" yes; else say "$n" no; fi; }
cap() { n=$1; shift; say "$n" "$(run "$@" box:1 grep CapEff /proc/self/status | cut -f2)"; }
there() { if "$@" > /dev/null 2>&1; then echo kept; else echo gone; fi; }
say server "$(docker version -f '{{.Server.Version}} {{.Server.APIVersion}}')"

cap caps-default; cap caps-drop --cap-drop ALL; cap caps-privileged-drop --privileged --cap-drop ALL; cap caps-privileged-drop-one --privileged --cap-drop CHOWN; cap caps-all-drop-all --cap-add ALL --cap-drop ALL; cap caps-all-drop-one --cap-add ALL --cap-drop SYS_ADMIN
cap caps-both --cap-add NET_ADMIN --cap-drop NET_ADMIN; cap caps-drop-missing --cap-drop SYS_ADMIN; cap caps-user --user 1000; cap caps-user-added --user 1000 --cap-add NET_ADMIN; cap caps-privileged-user --privileged --user 1000
for u in :1000 +0 00 0:1000 -0 1000:0 root:1000 nobody; do say "user-$u" "$(run --user=$u box:1 id -u || echo refused)"; done
say net-none "$(run --network none box:1 sh -c 'ls /sys/class/net' | tr '\n' ' ')"

# What is there already
docker run -d --name other box:1 sleep 5000 > /dev/null; docker run -d --name other box:1 true > /dev/null 2>&1; say name-taken "exit $?"
run --network missing box:1 true; say network-missing "exit $?"
run -v /srv/missing:/x box:1 true; say folder-made "$(stat -c '%u:%g %a' /srv/missing)"
run --mount type=bind,src=/srv/missing2,dst=/x box:1 true; say mount-missing "exit $?"
f user-root-folder --user 1000 -v /srv/data:/d -- 'touch /d/a'; f user-own-folder --user 1000 -v /srv/own:/d -- 'touch /d/a'; f user-new-volume --user 1000 -v fresh:/d -- 'touch /d/a'
f tmpfs-user-new --user 1000 --tmpfs /new -- 'touch /new/a'; f tmpfs-user-old --user 1000 --tmpfs /etc -- 'touch /etc/a'; f tmpfs-user-uid --user 1000 --tmpfs /etc:uid=1000 -- 'touch /etc/a'
run -v /srv:/h:r0 box:1 true; say mode-unknown "exit $?"; run -v /srv:/h:U box:1 true; say mode-U "exit $?"; docker run --rm --restart always box:1 true > /dev/null 2>&1; say rm-restart "exit $?"
f mount-capitals --mount type=BIND,SRC=/srv/data,DST=/d -- 'cat /d/f'
mkdir -p /srv/rel/x; cd /srv/rel; run -v ./x:/x box:1 true; say relative-volume "exit $?"; run --mount type=bind,src=./x,dst=/x box:1 true; say relative-mount "exit $?"; cd /
docker run --rm --kernel-memory 50m box:1 true > /dev/null 2> /tmp/err; say kernel-memory "exit $?"
docker run --rm --use-api-socket box:1 true > /dev/null 2> /tmp/err; grep -q "unknown flag" /tmp/err && say api-socket-flag unknown || say api-socket-flag known

# What is lost
docker run -d --name w1 -v named:/n -v /anon box:1 sh -c '[ -e /layer ] || echo first > /layer; sleep 5000' > /dev/null; sleep 1; docker restart -t 0 w1 > /dev/null; say layer-restart "$(docker exec w1 cat /layer)"
unused() { docker volume ls -qf dangling=true | tr "\n" " "; }; docker volume create spare > /dev/null; docker run -d --name w2 -v kept:/n box:1 sleep 5000 > /dev/null; docker stop -t 0 w2 > /dev/null; docker volume rm fresh > /dev/null 2>&1; say volumes-unused "$(unused)"; docker rm -f w2 > /dev/null; docker volume rm spare kept > /dev/null
n() { docker volume ls -q | wc -l; }; docker volume rm fresh > /dev/null 2>&1; say volumes-before $(n); docker rm -f w1 > /dev/null; say volumes-after-rm $(n); docker volume prune -f > /dev/null; say volumes-after-prune "$(docker volume ls -q | tr '\n' ' ')"
docker volume create named > /dev/null; docker volume prune -a -f > /dev/null 2>&1; say volume-prune-all "exit $?, $(n) left"
docker volume create named > /dev/null; docker run --name stopped box:1 touch /mine; docker container prune -f > /dev/null; say container-prune "stopped $(there docker inspect stopped), running $(there docker inspect other), volume $(there docker volume inspect named)"
docker run --name stopped box:1 touch /mine; docker system prune -f > /dev/null; say system-prune "stopped $(there docker inspect stopped), running $(there docker inspect other), volume $(there docker volume inspect named)"
docker system prune -f --volumes > /dev/null; say system-prune-volumes "volume $(there docker volume inspect named)"; docker volume rm named > /dev/null 2>&1
run -v /anon -v kept:/k box:1 true; say volumes-after---rm "$(docker volume ls -q | tr '\n' ' ')"; docker volume rm kept > /dev/null
docker run -d --name t1 --tmpfs /tmp box:1 sh -c '[ -e /tmp/a ] && echo kept || echo empty; touch /tmp/a; sleep 5000' > /dev/null; sleep 1; docker restart -t 0 t1 > /dev/null; sleep 1; say tmpfs-restart "$(docker logs t1 | tail -1)"

# Prune while two containers use a volume each, one of them stopped. The other mount inside a folder with :ro
docker run -d --name w1 -v named:/n -v /anon box:1 sleep 5000 > /dev/null; docker run -d --name w2 -v kept:/n box:1 sleep 5000 > /dev/null; docker stop -t 0 w2 > /dev/null
docker volume create spare > /dev/null; docker volume prune -f > /dev/null; say volumes-after-prune-used "$(docker volume ls -q | grep -v '^[0-9a-f]\{64\}$' | sort | tr '\n' ' ')"; docker rm -f w1 w2 > /dev/null; docker volume rm spare > /dev/null 2>&1
docker volume create named > /dev/null; docker system prune -f > /dev/null; say system-prune-plain "$(docker volume ls -q | grep -c named)"
mkdir -p /srv/top/in; mount -t tmpfs none /srv/top/in; for w in 'inner in/a' 'inner-self a'; do docker run --rm -v /srv/top:/t:ro box:1 sh -c "echo a > /t/${w#* }" 2> /dev/null && say "ro-${w% *}" yes || say "ro-${w% *}" no; done; umount /srv/top/in
was=$(cat /proc/sys/vm/swappiness); docker run --rm -v /:/h:ro box:1 sh -c "echo $((was + 1)) > /h/proc/sys/vm/swappiness" 2> /dev/null; [ "$(cat /proc/sys/vm/swappiness)" = "$was" ] && say ro-root-settings no || say ro-root-settings yes; echo "$was" > /proc/sys/vm/swappiness
docker run --rm -p published=8111,target=80,ip=127.0.0.1 box:1 true > /dev/null 2>&1; say publish-long "exit $?"; docker run --rm --network host -p 8112:80 box:1 true > /dev/null 2>&1; say host-publish "exit $?"
docker run --rm --cap-add BPF box:1 true > /dev/null 2>&1; say cap-bpf "exit $?"; docker run --rm --security-opt writable-cgroups=true box:1 true > /dev/null 2>&1; say writable-cgroups "exit $?"

# Where secrets can be read
docker run -d --name e1 -e DB_PASSWORD=example1 box:1 sleep 5000 > /dev/null; echo DB_PASSWORD=example2 > /tmp/env; docker run -d --name e2 --env-file /tmp/env box:1 sleep 5000 > /dev/null
say env-inspect "$(docker inspect -f '{{index .Config.Env 0}}' e1)"; say env-file-inspect "$(docker inspect -f '{{index .Config.Env 0}}' e2)"; say env-proc "$(tr '\0' '\n' < /proc/$(docker inspect -f '{{.State.Pid}}' e1)/environ | grep DB_)"
docker run -e DB_PASSWORD=example3 box:1 sleep 15 & sleep 5; ps -e -o args | grep -q '[e]xample3' && say env-ps yes || say env-ps no
docker run -d --name c1 box:1 sleep 5001 > /dev/null; ps -e -o args | grep -q '^[s]leep 5001' && say command-ps yes || say command-ps no
mkdir -p /tmp/b; printf 'FROM box:1\nARG TOKEN\nRUN true\nENV KEY=example5\n' > /tmp/b/Dockerfile
for kit in 0 1; do DOCKER_BUILDKIT=$kit docker build -q --build-arg TOKEN=example4 -t ba:$kit /tmp/b > /dev/null 2>&1; docker history --no-trunc --format '{{.CreatedBy}}' ba:$kit > /tmp/h; say history-$kit "arg $(grep -c example4 /tmp/h), env $(grep -c example5 /tmp/h)"; done
printf 'FROM box:1\nRUN --mount=type=secret,id=t grep -q example7 /run/secrets/t\n' > /tmp/b/Dockerfile; echo example7 > /tmp/t; docker build --secret id=t,src=/tmp/t -t bs:1 /tmp/b > /dev/null 2>&1; say secret-build "exit $?"
DOCKER_BUILDKIT=1 docker build --secret id=t,src=/tmp/t -t bs:1 /tmp/b > /dev/null 2>&1; say secret-build-kit "exit $?, seen $(docker save bs:1 2> /dev/null | grep -ac example7)"
echo example6 > /srv/token; chmod 400 /srv/token; f file-root --user 1000 -v /srv/token:/t:ro -- 'cat /t'; chown 1000 /srv/token; f file-own --user 1000 -v /srv/token:/t:ro -- 'cat /t'; docker run --name s1 -v /srv/token:/t:ro box:1 true; docker inspect s1 | grep -q example6 && say file-inspect yes || say file-inspect no

if [ -n "${1:-}" ]; then
  dc() { "$1" --ansi never $2 > /dev/null 2>&1; }; mkdir -p /tmp/p; cd /tmp/p
  printf 'services:\n  web:\n    image: box:1\n    command: sh -c "[ -e /layer ] || echo first > /layer; sleep 5000"\n    environment:\n      LEVEL: ${LEVEL:-1}\n    volumes: ["data:/v"]\nvolumes:\n  data:\n' > compose.yaml
  dc "$1" "up -d"; docker exec p-web-1 touch /mine /v/mine; dc "$1" "restart -t 0"; docker exec p-web-1 test -e /mine && say compose-restart kept || say compose-restart lost
  export LEVEL=2; dc "$1" "up -d -t 0"; docker exec p-web-1 test -e /mine && say compose-changed-layer kept || say compose-changed-layer lost; docker exec p-web-1 test -e /v/mine && say compose-changed-volume kept || say compose-changed-volume lost
  dc "$1" "down -t 0"; docker volume ls -q | grep -q p_data && say compose-down-volume kept || say compose-down-volume lost; dc "$1" "down -v"; docker volume ls -q | grep -q p_data && say compose-down-v-volume kept || say compose-down-v-volume lost
fi

# The firewall: a rule that is typed twice, the chain for IPv6, and a file that starts with "flush ruleset"
R='-i eth0 -p tcp --dport 8080 -j DROP'; iptables -I DOCKER-USER $R; iptables -I DOCKER-USER $R; iptables -D DOCKER-USER $R; say rule-twice-left "$(iptables -S DOCKER-USER | grep -c 8080)"; iptables -D DOCKER-USER $R
ip6tables -S DOCKER-USER > /dev/null 2> /tmp/err; say docker-user-6 "exit $?, $(sed 's/.*: //; q' /tmp/err)"
own() { printf '%stable inet my-docker {\n chain forward {\n type filter hook forward priority filter; policy accept;\n tcp dport 8080 drop\n }\n}\n' "$1" > /tmp/r; nft -f /tmp/r; }
own ''; own ''; say table-twice "$(nft list table inet my-docker | grep -c dport)"; nft delete table inet my-docker
docker run -d --name p1 --restart always -p 8099:80 box:1 httpd -f -h /www -p 80 > /dev/null; sleep 1
rules() { echo "DNAT $(iptables -t nat -S 2> /dev/null | grep -c 'DNAT.*:80'), way out $(iptables -t nat -S 2> /dev/null | grep -c 'MASQUERADE'), DOCKER-USER $(iptables -S DOCKER-USER > /dev/null 2>&1 && echo there || echo gone)"; }
say rules-before "$(rules)"; own ''; say rules-own-file "$(rules)"; own 'flush ruleset
'; say rules-flushed "$(rules)"
docker run -d --name p2 -p 8098:80 box:1 sleep 5000 > /dev/null 2>&1; say publish-after-flush "exit $?"
