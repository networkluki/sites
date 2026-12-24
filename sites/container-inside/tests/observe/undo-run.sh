#!/bin/sh
# Does the way back that comes by itself come, also when the connection is broken, and can it be called off?
# ONLY IN A THROWAWAY VIRTUAL MACHINE, as root: it puts up a chain that refuses nearly everything. Takes about five minutes.
# usage: THROWAWAY=yes undo-run.sh <folder from net-cases.mjs>      prints lines "timer-<when> there | gone | says so | silent"
[ "${THROWAWAY:-}" = yes ] || { echo "This changes the machine it runs on. Set THROWAWAY=yes on one that can be thrown away." >&2; exit 2; }
set -u
there() { nft list table inet my-filter > /dev/null 2>&1 && echo there || echo gone; }
mkfifo /tmp/typed /tmp/typed2
# A shell on a terminal of its own, as in a login over SSH: what is typed comes through the pipe.
login() { setsid script -q -c "bash --norc -i" /dev/null < $1 > $2 2>&1 & T=$!; }
grep -v "^set -e" "$1/input.up" > /tmp/up # "set -e" would end the shell at the first word that fails
login /tmp/typed /tmp/screen; exec 7> /tmp/typed; sleep 3; cat "$1/timer.set" /tmp/up >&7; sleep 5; echo "timer-set $(there)"
kill -9 $T; exec 7>&-; # the terminal is gone, as when the connection breaks
sleep 130; echo "timer-hung-up $(there)"
# Too late: the time has run out, and calling it off has to show that the rules are gone.
login /tmp/typed /tmp/screen; exec 7> /tmp/typed; sleep 3; cat "$1/timer.stop" >&7; sleep 3; grep -q "No such file or directory" /tmp/screen && echo "timer-too-late says so" || echo "timer-too-late silent"
# Set twice, and called off in another window.
cat "$1/timer.set" /tmp/up "$1/timer.set" >&7; sleep 5; echo "timer-twice $(pgrep -xcf 'sh -c sleep 120; nft delete table inet my-filter')"
login /tmp/typed2 /tmp/screen2; exec 8> /tmp/typed2; sleep 3; cat "$1/timer.stop" >&8; sleep 3; grep -q "dport 22" /tmp/screen2 && echo "timer-off-shows the rules" || echo "timer-off-shows nothing"
sleep 135; echo "timer-called-off $(there)"
sh "$1/input.down"; echo "timer-after $(there)"
