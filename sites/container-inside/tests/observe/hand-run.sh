#!/bin/sh
# Runs the scripts of hand-cases.mjs for real and writes down what the process and the machine see.
# ONLY IN A THROWAWAY VIRTUAL MACHINE, as root: with walls switched off the scripts touch the machine itself.
# usage: THROWAWAY=yes hand-run.sh <folder with cases> <a small root file system> > runs.txt
# Needs unshare, nsenter, setpriv (util-linux), ip (iproute2), nft, pgrep, cgroup v2 with "+memory +cpu +pids"
# in /sys/fs/cgroup/cgroup.subtree_control, a process called sshd, /srv/secret (mode 600) and a shared memory segment.
[ "${THROWAWAY:-}" = yes ] || { echo "This changes the machine it runs on. Set THROWAWAY=yes on one that can be thrown away." >&2; exit 2; }
CASES=$1 ROOT=$2
cat > /bin/web <<'W'
#!/bin/sh
# the "program" in the container: waits until the network is there, looks around, waits until the machine has looked
read go <&9
{ echo "@ps"; ps -e -o pid,user,comm; echo "\$\$ $$"
echo "@name"; hostname
echo "@net"; ip -br addr
echo "@files"; ls /; echo "--"; cat /srv/secret; touch /test && echo touched
echo "@user"; id -u; cat /proc/self/uid_map
echo "@limits"; cat /proc/self/cgroup; cat /sys/fs/cgroup/pids.max
echo "@rights"; grep -E 'CapEff|CapBnd|NoNewPrivs|Seccomp:' /proc/self/status
echo "@ipc"; ipcs -m
echo "@ping"; ping -c 1 -W 2 203.0.113.1 > /dev/null 2>&1 && echo out ok; } >&8 2>&1
echo done >&8
read go <&9
W
chmod 755 /bin/web; cp /bin/web "$ROOT/bin/web"
for dir in "$CASES"/*; do
  echo 0 > /proc/sys/net/ipv4/ip_forward; echo 0 > /proc/sys/net/ipv4/conf/all/accept_redirects # the kernel turns the second on with the first off
  name=${dir##*/}; rm -rf /srv/demo /test /tmp/hand; mkdir -p /srv/demo /tmp/hand; cp -a "$ROOT" /srv/demo/rootfs; mkfifo /tmp/hand/go; exec 9<>/tmp/hand/go; : > /tmp/hand/in
  echo "=== $name"
  sh -c '
    exec 7>&2
    . "$1/before"
    exec 9<>/tmp/hand/go 8>/tmp/hand/in
    '"$(cat "$dir/start")"' < "$1/inside"
    exec 8>&- 9>&-
    . "$1/cleanup"
  ' run "$dir" 2>/tmp/hand/err &
  i=0; while ! pgrep -xn web > /dev/null; do i=$((i + 1)); [ $i -gt 60 ] && break; sleep 0.2; done
  # The second window: one shell for "network" and, when the program has ended, "networkBack".
  mkfifo /tmp/hand/two; sh -c '. "$1/network"; echo ready > /tmp/hand/ready; read go < /tmp/hand/two; . "$1/networkBack"' two "$dir" > /tmp/hand/net 2>&1 &
  while [ ! -e /tmp/hand/ready ]; do sleep 0.1; done
  echo go > /tmp/hand/go
  i=0; while ! grep -q '^done' /tmp/hand/in; do i=$((i + 1)); [ $i -gt 60 ] && break; sleep 0.2; done
  cat /tmp/hand/in; PID=$(pgrep -xn web)
  echo "@@ps"; ps -e -o pid,user,comm | grep -E 'web|sshd'; echo "@@name"; hostname; echo "@@net"; ip -br addr
  echo "@@files"; stat -c '%u %n' /srv/demo/rootfs/test /test 2>&1; echo "@@user"; ps -o uid,comm -C web
  echo "@@limits"; cat /sys/fs/cgroup/demo/memory.max /sys/fs/cgroup/demo/cpu.max /sys/fs/cgroup/demo/pids.max 2>&1
  echo "@@rights"; grep -E 'CapEff|NoNewPrivs|Seccomp:' "/proc/$PID/status"; echo "@@ipc"; ipcs -m
  echo go > /tmp/hand/go; while pgrep -xn web > /dev/null; do sleep 0.1; done; echo go > /tmp/hand/two; wait
  echo "@@after"; ip -br link | grep demo; ls -d /sys/fs/cgroup/demo 2>/dev/null; cat /tmp/hand/err; grep -v "^net.ipv4.\(ip_forward\|conf.all.accept_redirects\) = " /tmp/hand/net; echo "ip_forward $(cat /proc/sys/net/ipv4/ip_forward) accept_redirects $(cat /proc/sys/net/ipv4/conf/all/accept_redirects)"; nft list tables; hostname host
done
