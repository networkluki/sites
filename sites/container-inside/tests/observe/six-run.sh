#!/bin/sh
# Do the answers of a DHCPv6 server and the questions of a multicast router get past the page's input chain?
# ONLY IN A THROWAWAY VIRTUAL MACHINE, as root, after net-run.sh, which leaves its "router" on the other side of eth0.
# usage: THROWAWAY=yes six-run.sh <the folder that net-cases.mjs wrote>
# Prints "six-<which> <dhcpv6 | mld> <came in | dropped>", for the page's rules and for the same without the two parts.
[ "${THROWAWAY:-}" = yes ] || { echo "This changes the machine it runs on. Set THROWAWAY=yes on one that can be thrown away." >&2; exit 2; }
cat > /tmp/six.py <<'P'
import socket, sys
kind, to = (sys.argv[1:] + [""])[:2]
if kind == "listen":
    s = socket.socket(socket.AF_INET6, socket.SOCK_DGRAM); s.bind(("::", 546)); s.settimeout(5)
    try: print("came in" if s.recvfrom(100)[1][0].startswith("fe80") else "from somewhere else")
    except socket.timeout: print("dropped")
elif kind == "dhcpv6":
    s = socket.socket(socket.AF_INET6, socket.SOCK_DGRAM); s.bind(("::", 547)); s.sendto(b"reply", (to, 546, 0, socket.if_nametoindex("lan0")))
else:  # a multicast router asks who listens
    s = socket.socket(socket.AF_INET6, socket.SOCK_RAW, socket.IPPROTO_ICMPV6); s.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_MULTICAST_HOPS, 1)
    s.sendto(bytes([130]) + bytes(23), ("ff02::1", 0, 0, socket.if_nametoindex("lan0")))
P
link=$(ip -6 addr show dev eth0 scope link | sed -n 's/.*inet6 \([^/]*\).*/\1/p' | head -n 1)
sed 's/, mld-listener-query//;/dport 546/d' "$1/input.up" > /tmp/without.up
for which in with without; do
  if [ $which = with ]; then sh "$1/input.up"; else sh /tmp/without.up; fi
  printf 'table inet my-count {\n  chain input {\n    type filter hook input priority 10;\n    icmpv6 type mld-listener-query counter\n  }\n}\n' | nft -f -
  python3 /tmp/six.py listen > /tmp/six.out & sleep 2
  ip netns exec router python3 /tmp/six.py dhcpv6 "$link"; ip netns exec router python3 /tmp/six.py mld; wait $!
  echo "six-$which dhcpv6 $(cat /tmp/six.out)"
  echo "six-$which mld $(nft list table inet my-count | grep -q 'packets [1-9]' && echo came in || echo dropped)"
  nft delete table inet my-count; nft delete table inet my-filter
done
