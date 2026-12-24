#!/bin/sh
# What is left on the machine when unshare fails and everything is pasted in one go into the shell that is open?
# ONLY IN A THROWAWAY VIRTUAL MACHINE, as root. usage: THROWAWAY=yes hand-fail.sh <folder from hand-cases.mjs all> <root file system> <how>
# how: "stops"  unshare prints an error, as it does without uidmap or with a flag that it does not know
#      "subuid" the real unshare, without a line for root in /etc/subuid (only for walls with users)
#      "taken"  unshare stops, and the group, the bridge and the table belong to somebody else already
#      "screen" as "stops", typed into a terminal of its own (script) instead of a pipe
# Prints "<walls> same, stopped <how often a part said STOPPED>" or what differed. The machine is looked at before the first case and after every one.
[ "${THROWAWAY:-}" = yes ] || { echo "This changes the machine it runs on. Set THROWAWAY=yes on one that can be thrown away." >&2; exit 2; }
set -u
CASES=$1 ROOT=$2 HOW=$3 CG=/sys/fs/cgroup
mkdir -p /srv/demo /tmp/fail /tmp/shim; [ -e /srv/demo/rootfs ] || cp -a "$ROOT" /srv/demo/rootfs
# A stand-in that fails like unshare from util-linux 2.38 does with a flag it cannot read.
printf '#!/bin/sh\necho "unshare: failed to parse the map" >&2\nexit 1\n' > /tmp/shim/unshare
printf '#!/bin/sh\necho "WEB RAN ON THE MACHINE" >> /tmp/fail/ran\n' > /bin/web; chmod 755 /tmp/shim/unshare /bin/web
look() {
  hostname; cat /proc/self/mountinfo; ip -br link; ip addr show | grep -v valid_lft; ip route; nft list ruleset; sysctl net.ipv4.ip_forward net.ipv4.conf.all.accept_redirects
  ls -d $CG/demo $CG/demo/* 2> /dev/null; cat $CG/demo/memory.max 2> /dev/null; ls /; ls /srv/demo/rootfs/dev; cat /tmp/fail/ran 2> /dev/null; touch /tmp/written && echo "the root can be written to"
}
if [ "$HOW" = taken ]; then
  mkdir $CG/demo; echo 77M > $CG/demo/memory.max; ip link add br-demo type bridge; ip addr add 10.99.0.9/24 dev br-demo; nft add table ip demo; nft add chain ip demo mine
fi
echo 0 > /proc/sys/net/ipv4/ip_forward; echo 0 > /proc/sys/net/ipv4/conf/all/accept_redirects
: > /tmp/fail/ran; look > /tmp/fail/a 2>&1
for dir in "$CASES"/*; do
  name=${dir##*/}; : > /tmp/fail/ran
  grep -q unshare "$dir/start" || continue # without namespaces the program belongs on the machine
  [ "$HOW" = subuid ] && ! grep -q map-auto "$dir/start" && continue
  cat "$dir/before" "$dir/start" "$dir/inside" "$dir/network" "$dir/networkBack" "$dir/cleanup" > /tmp/fail/paste
  case $HOW in
    subuid) bash --norc -i < /tmp/fail/paste > /tmp/fail/out 2>&1;;
    screen) { cat /tmp/fail/paste; echo exit; sleep 2; echo exit; sleep 2; } | PATH=/tmp/shim:$PATH timeout 60 script -q -c "bash --norc -i" /dev/null > /tmp/fail/out 2>&1;;
    *) PATH=/tmp/shim:$PATH ${SHELL_UNDER_TEST:-bash --norc} -i < /tmp/fail/paste > /tmp/fail/out 2>&1;;
  esac
  look > /tmp/fail/b 2>&1
  if cmp -s /tmp/fail/a /tmp/fail/b; then echo "$name same, stopped $(grep -c 'nothing after it was run.\{0,1\}$' /tmp/fail/out)"; else echo "$name DIFFERS"; diff /tmp/fail/a /tmp/fail/b | head -20; cat /tmp/fail/out | head -20; mv /tmp/fail/b /tmp/fail/a; fi
done
