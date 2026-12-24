#!/bin/sh
# What the kernel really does at memory.max, cpu.max, cpu.weight and pids.max, and which files Docker's flags write.
# ONLY IN A THROWAWAY VIRTUAL MACHINE, as root, with cgroup v2, dockerd running, an image box:1 (busybox) and /data/use
# built with:  gcc -O1 -static -o /data/use use.c        tests/limits-real.json holds the results.
[ "${THROWAWAY:-}" = yes ] || { echo "This changes the machine it runs on. Set THROWAWAY=yes on one that can be thrown away." >&2; exit 2; }
set -u
G=/sys/fs/cgroup
echo "+memory +cpu +pids" > $G/cgroup.subtree_control; mkdir $G/demo
echo "== memory.max 64M"; echo 64M > $G/demo/memory.max
sh -c "echo \$\$ > $G/demo/cgroup.procs; exec /data/use mem 200 4"; echo "exit $?"; cat $G/demo/memory.events $G/demo/memory.peak; echo max > $G/demo/memory.max
for q in 20000 50000 100000; do echo "== cpu.max $q 100000"; mkdir $G/c; echo "$q 100000" > $G/c/cpu.max; sh -c "echo \$\$ > $G/c/cgroup.procs; exec /data/use cpu 5"; cat $G/c/cpu.stat; rmdir $G/c; done
echo "== cpu.weight 100 and 300, two busy processes each on two processors"; for w in 100 300; do mkdir $G/w$w; echo $w > $G/w$w/cpu.weight; done
( for w in 100 300; do for k in 1 2; do sh -c "echo \$\$ > $G/w$w/cgroup.procs; exec /data/use cpu 6" & done; done; wait ); head -1 $G/w100/cpu.stat $G/w300/cpu.stat; rmdir $G/w100 $G/w300
echo "== pids.max 20"; echo 20 > $G/demo/pids.max; sh -c "echo \$\$ > $G/demo/cgroup.procs; exec /data/use forks 40"; cat $G/demo/pids.events; rmdir $G/demo
FILES='cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/memory.low /sys/fs/cgroup/cpu.max /sys/fs/cgroup/cpu.weight /sys/fs/cgroup/pids.max | tr "\n" " "; echo'
for flags in "" "--memory 64m" "--memory 64m --memory-swap 64m --cpus 0.5 --pids-limit 20" "--memory 64m --memory-reservation 32m --cpu-shares 512"; do echo "== docker run $flags"; docker run --rm $flags box:1 sh -c "$FILES"; done
echo "== a container over its memory"; docker run --name oom -v /data/use:/use:ro --memory 64m --memory-swap 64m box:1 /use mem 200 4 | tail -1; docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}' oom; docker rm oom > /dev/null
