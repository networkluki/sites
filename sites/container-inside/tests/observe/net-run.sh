#!/bin/sh
# Real packets to real published ports: every way of publishing, every visitor, every firewall of net.js.
# ONLY IN A THROWAWAY VIRTUAL MACHINE, as root, with dockerd running and an image box:1 that has httpd and wget (busybox).
# usage: THROWAWAY=yes net-run.sh <folder from net-cases.mjs>      prints lines "R <firewall> <publish> <visitor> open|closed"
# It makes this little internet with veth pairs and network namespaces (all addresses are for documentation):
#   client 198.51.100.7, 192.0.2.10, 2001:db8:2::7 -- router -- eth0 of the machine 203.0.113.10, 2001:db8:1::10
#   near 203.0.113.50 on the machine's own link, with a route that sends 127.0.0.1 to the machine
[ "${THROWAWAY:-}" = yes ] || { echo "This changes the machine it runs on. Set THROWAWAY=yes on one that can be thrown away." >&2; exit 2; }
set -u
for x in router client near; do ip netns add $x; done
ip link add name eth0 type veth peer name up0 netns router
ip link add name wan0 type veth peer name eth0 netns client; ip link set dev wan0 netns router
ip link add name nb0 type veth peer name eth0 netns near; ip link set dev nb0 netns router
N="ip netns exec router"; C="ip netns exec client"; E="ip netns exec near"
$N ip link add name lan0 type bridge; for i in up0 nb0; do $N ip link set dev $i master lan0; done; for i in lo up0 nb0 lan0 wan0; do $N ip link set dev $i up; done
$N sysctl -qw net.ipv4.ip_forward=1 net.ipv6.conf.all.forwarding=1
$N ip addr add 203.0.113.1/24 dev lan0; $N ip addr add 198.51.100.1/24 dev wan0; $N ip -6 addr add 2001:db8:1::1/64 dev lan0 nodad; $N ip -6 addr add 2001:db8:2::1/64 dev wan0 nodad; $N ip route add 172.16.0.0/12 via 203.0.113.10
ip addr add 203.0.113.10/24 dev eth0; ip -6 addr add 2001:db8:1::10/64 dev eth0 nodad; ip link set dev eth0 up; ip route add default via 203.0.113.1; ip -6 route add default via 2001:db8:1::1
for x in client near; do ip netns exec $x ip link set dev lo up; ip netns exec $x ip link set dev eth0 up; done
$C ip addr add 198.51.100.7/24 dev eth0; $C ip addr add 192.0.2.10/32 dev eth0; $N ip route add 192.0.2.10/32 via 198.51.100.7; $C ip -6 addr add 2001:db8:2::7/64 dev eth0 nodad; $C ip route add default via 198.51.100.1; $C ip -6 route add default via 2001:db8:2::1
$E ip addr add 203.0.113.50/24 dev eth0; $E ip route add 172.16.0.0/12 via 203.0.113.10
$E sysctl -qw net.ipv4.conf.eth0.route_localnet=1; $E ip route del table local local 127.0.0.0/8 dev lo; $E ip route del table local local 127.0.0.1 dev lo; $E ip route add 127.0.0.1/32 via 203.0.113.10 src 203.0.113.50

H="httpd -f -h /www -p"
docker run -d --name all -p 8080:80 box:1 $H 80 > /dev/null
docker run -d --name local -p 127.0.0.1:8081:80 box:1 $H 80 > /dev/null
docker run -d --name addr -p 203.0.113.10:8082:80 box:1 $H 80 > /dev/null
docker run -d --name none box:1 $H 80 > /dev/null
docker run -d --name host --network host box:1 $H 8083 > /dev/null
docker run -d --name other box:1 sleep 9999 > /dev/null
docker network create two > /dev/null; docker run -d --name far --network two box:1 sleep 9999 > /dev/null
addr() { docker inspect -f '{{.NetworkSettings.Networks.bridge.IPAddress}}' "$1"; }; IPN=$(addr none) IPL=$(addr local)
report() { if [ "$3" = 0 ]; then echo "R $FW $1 $2 open"; else echo "R $FW $1 $2 closed"; fi; }
ask() { p=$1 v=$2 url=$3; shift 3; "$@" -m 2 -sg -o /dev/null "$url" 2> /dev/null; report $p $v $?; }
# A port on 127.0.0.1 is tried in two ways by the neighbour: that address, and straight to the container's. In Docker
# 20.10.24 the second one was answered. The first reached the container too, but its answer did not find the way back here.
near() { p=$1; shift; for url in "$@"; do $E curl -m 2 -sg -o /dev/null "$url" 2> /dev/null && break; done; report $p near $?; }
box() { docker exec "$3" wget -q -T 2 -O /dev/null "$4" 2> /dev/null; report $1 $2 $?; }
for FW in ${FWS:-none input user both fwddrop wrongport origport}; do
  sh "$1/$FW.up" || echo "could not set up $FW"
  for p in all local addr host none; do
    case $p in all) port=8080;; local) port=8081;; addr) port=8082;; host) port=8083;; none) port=80;; esac
    v4=http://203.0.113.10:$port/ v6="http://[2001:db8:1::10]:$port/"; near=$v4 self=http://127.0.0.1:$port/
    [ $p = local ] && near="http://127.0.0.1:$port/ http://$IPL/"; [ $p = addr ] && self=$v4
    [ $p = none ] && { v4=http://$IPN/; near=$v4; self=$v4; v6="http://[2001:db8:1::10]:80/"; }
    ( ask $p inet4 $v4 $C curl & ask $p inet6 "$v6" $C curl & near $p $near & wait )
    ( ask $p admin $v4 $C curl --interface 192.0.2.10 & ask $p self $self curl & box $p box other $v4 & box $p far far $v4 & wait )
  done
  sh "$1/$FW.down" || echo "could not take away $FW"
done
# Docker shuts the forward chain when it is the one that turns forwarding on. On a machine that already forwarded packets it may be open.
if iptables -S FORWARD | grep -q "P FORWARD DROP"; then iptables -P FORWARD ACCEPT; FW=forward-open; near none "http://$IPN/" | sed 's/^R/also/'; iptables -P FORWARD DROP; fi
echo "left over:"; iptables -S DOCKER-USER 2> /dev/null; nft list tables | grep my-
