#!/usr/bin/python3 -I
"""Asks the real nft and the real kernel again, and rewrites the files that the unit tests compare with.

    python3 sites/nftables-lab/tests/regenerate.py texts     nft-check.json: nft -c -f, then nft -f, on every text
    python3 sites/nftables-lab/tests/regenerate.py packets   kernel-traces.json: real packets, the kernel's trace
    python3 sites/nftables-lab/tests/regenerate.py logins    connections.json: real TCP logins to a listening socket
    python3 sites/nftables-lab/tests/regenerate.py answers   connections.json: answers and later packets after NAT
    python3 sites/nftables-lab/tests/regenerate.py strangers strangers.json: who gets in with what a sender can choose
    python3 sites/nftables-lab/tests/regenerate.py neighbours  networks.json: logins over IPv6 when nobody remembers anybody
    python3 sites/nftables-lab/tests/regenerate.py timed     networks.json: logins before and after elements time out

Everything happens in a user and network namespace of its own (unshare -rn); the script refuses to go on in the
namespace it was started from, so the firewall of the computer is never touched. It needs node, nft and unshare,
and for all but "texts" also ip (iproute2) and a kernel with nf_tables, nf_conntrack and tun. Cases for IPv6 are left as
they are where the kernel has no IPv6, and so is a case that the running kernel cannot send.
"""
import atexit
import ctypes
import errno
import fcntl
import ipaddress
import json
import os
import platform
import re
import select
import shutil
import socket
import struct
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
TEXTS = os.path.join(HERE, "nft-check.json")
TRACES = os.path.join(HERE, "kernel-traces.json")
CONNECTIONS = os.path.join(HERE, "connections.json")
STRANGERS = os.path.join(HERE, "strangers.json")
NETWORKS = os.path.join(HERE, "networks.json")
NFT = shutil.which("nft") or "/usr/sbin/nft"
IP = os.environ.get("IP") or shutil.which("ip") or "/sbin/ip"
IP_LIBS = os.environ.get("IP_LIBS", "")  # LD_LIBRARY_PATH for a copy of ip outside the system
DEVICES = ["eth0", "eth1", "wan", "lan", "wg0", "docker0"]
HAS6 = os.path.exists("/proc/sys/net/ipv6")
NAMESPACE = "NFTABLES_LAB_OUTSIDE"  # the namespace the script was started from


def own_namespace():
    """Starts the script again in a namespace of its own, and makes sure that it is one."""
    here = os.readlink("/proc/self/ns/net")
    outside = os.environ.get(NAMESPACE)
    if outside is None:
        # node reads the cases outside: it needs nothing from the network.
        cases = subprocess.run(["node", os.path.join(HERE, "cases.mjs"), sys.argv[1]], capture_output=True, text=True, check=True).stdout
        done = subprocess.run(["unshare", "-rn", sys.executable, "-I", os.path.abspath(__file__), sys.argv[1]], input=cases, text=True, env={**os.environ, NAMESPACE: here})
        sys.exit(done.returncode)
    if here == outside:
        sys.exit("refusing: this is not a namespace of its own")
    return json.load(sys.stdin)


def run(args, text=None, check=False):
    env = {**os.environ, "LD_LIBRARY_PATH": IP_LIBS} if args[0] == IP and IP_LIBS else None
    done = subprocess.run(args, input=text, text=True, capture_output=True, timeout=60, env=env, errors="replace")
    if check and done.returncode:
        sys.exit("%s: %s" % (" ".join(args), done.stderr))
    return done


def make_devices():
    """The interfaces are TUN devices: what is written to them comes in as if from the network."""
    made = {}
    for name in DEVICES:
        fd = os.open("/dev/net/tun", os.O_RDWR | os.O_NONBLOCK)
        fcntl.ioctl(fd, 0x400454CA, struct.pack("16sH22x", name.encode(), 0x0001 | 0x1000))
        made[name] = fd
    return made


def nft_version():
    return re.search(r"v([\d.]+)", run([NFT, "--version"]).stdout).group(1)


# --- texts -------------------------------------------------------------------------------------------------------


def check_texts(site):
    with open(TEXTS, encoding="utf-8") as f:
        old = json.load(f)
    make_devices()

    def accepted(text):
        run([NFT, "flush", "ruleset"], check=True)
        return run([NFT, "-c", "-f", "-"], text).returncode == 0 and run([NFT, "-f", "-"], text).returncode == 0

    groups, moved = {}, 0
    known = {t for g in old["groups"].values() for t in g["accepted"]}
    for name, group in old["groups"].items():
        new = {"accepted": [], "refused": []}
        for text in site if name == "site" else group["accepted"] + group["refused"]:
            verdict = "accepted" if accepted(text) else "refused"
            new[verdict].append(text)
            moved += name != "site" and (verdict == "accepted") != (text in known)
        groups[name] = new
        print(name, len(new["accepted"]), "accepted", len(new["refused"]), "refused")
    print("changed since last time:", moved)
    about = {**old, "nft": nft_version(), "kernel": re.match(r"[\d.]+", platform.release()).group(0), "groups": groups}
    with open(TEXTS, "w", encoding="utf-8") as f:
        f.write(json.dumps(about, ensure_ascii=False, separators=(",", ":")).replace('","', '",\n"') + "\n")


# --- packets -----------------------------------------------------------------------------------------------------
# A packet gets into the kernel through a TUN device, or through a raw socket for packets the server sends itself.
# Its way is chosen by the type of service, so that one address can be both the server's own and a stranger's.
# Chains before and after all others mark the test packet and see whether it came through.

TOS_IN = 0x04
TOS_OUT = dict(zip(DEVICES, [0x08, 0x0C, 0x10, 0x14, 0x18, 0x1C]))
TTL_FOR_MARK = {1: 101, 2: 102, 5: 103, 16: 104, 255: 105, 4096: 106}
TEST_ID, OTHER_ID = 0xBEEF, 0x1111
BURST = 300  # packets that empty a rate limit before the one that counts
ICMP, TCP, UDP, ICMP6, SCTP, UDPLITE = 1, 6, 17, 58, 132, 136


def set_up_network():
    def sysctl(path, value):
        try:
            with open("/proc/sys/net/" + path, "w", encoding="ascii") as f:
                f.write(str(value))
        except OSError as e:
            print("sysctl", path, e, file=sys.stderr)

    tun = make_devices()
    run([IP, "link", "set", "lo", "up"], check=True)
    sysctl("ipv4/ip_forward", 1)
    if HAS6:
        sysctl("ipv6/conf/all/forwarding", 1)
        sysctl("ipv6/conf/all/accept_dad", 0)
        sysctl("ipv6/conf/default/accept_dad", 0)
    for name in ["all", "default", *DEVICES, "lo"]:
        for key, value in (("rp_filter", 0), ("accept_local", 1), ("route_localnet", 1), ("send_redirects", 0)):
            sysctl("ipv4/conf/%s/%s" % (name, key), value)
        if HAS6 and name in DEVICES:
            sysctl("ipv6/conf/%s/addr_gen_mode" % name, 1)
    for i, name in enumerate(DEVICES):
        run([IP, "link", "set", name, "up"], check=True)
        run([IP, "addr", "add", "198.18.%d.1/32" % i, "dev", name], check=True)
        if HAS6:
            run([IP, "-6", "addr", "add", "2001:2:%d::1/128" % i, "dev", name, "nodad"], check=True)
            run([IP, "-6", "addr", "add", "fe80::2/64", "dev", name, "nodad"], check=True)
    for family in ["-4", "-6"] if HAS6 else ["-4"]:
        run([IP, family, "route", "add", "local", "default", "dev", "lo", "table", "100"], check=True)
        for i, name in enumerate(DEVICES):
            run([IP, family, "rule", "add", "pref", str(10 + i), "iif", name, "tos", hex(TOS_IN), "lookup", "100"], check=True)
            run([IP, family, "route", "add", "default", "dev", name, "table", str(201 + i)], check=True)
            for j, source in enumerate(DEVICES):
                run([IP, family, "rule", "add", "pref", str(100 + 10 * i + j), "iif", source, "tos", hex(TOS_OUT[name]), "lookup", str(201 + i)], check=True)
            run([IP, family, "rule", "add", "pref", str(1000 + i), "oif", name, "lookup", str(201 + i)], check=True)
    sysctl("netfilter/nf_conntrack_tcp_be_liberal", 1)
    return tun


def checksum(data):
    data += b"\0" * (len(data) % 2)
    total = sum(struct.unpack("!%dH" % (len(data) // 2), data))
    while total >> 16:
        total = (total & 0xFFFF) + (total >> 16)
    return ~total & 0xFFFF


def crc32c(data):
    crc = 0xFFFFFFFF
    for byte in data:
        crc ^= byte
        for _ in range(8):
            crc = (crc >> 1) ^ (0x82F63B78 if crc & 1 else 0)
    return crc ^ 0xFFFFFFFF


def transport(p, source, target, inner):
    proto = p["proto"]

    def pseudo(length):
        return source + target + (struct.pack("!BBH", 0, proto, length) if p["fam"] == 4 else struct.pack("!IHBB", length, 0, 0, proto))

    if proto == TCP:
        h = struct.pack("!HHIIBBHHH", p["sport"], p["dport"], 1000, 2000 if p["flags"] & 16 else 0, 5 << 4, p["flags"], 65535, 0, 0)
        return h[:16] + struct.pack("!H", checksum(pseudo(len(h)) + h)) + h[18:]
    if proto in (UDP, UDPLITE):
        h = struct.pack("!HHHH", p["sport"], p["dport"], 12, 0) + b"data"
        return h[:6] + struct.pack("!H", checksum(pseudo(len(h)) + h) or 0xFFFF) + h[8:]
    if proto == SCTP:
        h = struct.pack("!HHII", p["sport"], p["dport"], 0, 0) + struct.pack("!BBHIIHHI", 1, 0, 20, 1, 65535, 1, 1, 1)
        return h[:8] + struct.pack("<I", crc32c(h)) + h[12:]
    if proto == ICMP:
        h = struct.pack("!BBHHH", p["icmpType"], p["icmpCode"], 0, 7, 1) + (inner or b"payload!" * 3)
        return h[:2] + struct.pack("!H", checksum(h)) + h[4:]
    if proto == ICMP6:
        h = struct.pack("!BBHI", p["icmpType"], p["icmpCode"], 0, 0) + (inner or (target if p["icmpType"] in (135, 136) else b"") + b"\0" * 24)
        return h[:2] + struct.pack("!H", checksum(pseudo(len(h)) + h)) + h[4:]
    return b"\0" * 16


def build(p, ident, inner=b""):
    source, target = (ipaddress.ip_address(p[k]).packed for k in ("saddr", "daddr"))
    body = transport(p, source, target, inner)
    ttl = TTL_FOR_MARK.get(p.get("mark") or 0, 255 if p["proto"] == ICMP6 else 64)
    tos = {"in": TOS_IN, "fwd": TOS_OUT.get(p.get("oif"), 0)}.get(p["path"], 0)
    if p["fam"] == 4:
        h = struct.pack("!BBHHHBBH", 0x45, tos, 20 + len(body), ident, 0, ttl, p["proto"], 0) + source + target
        return h[:10] + struct.pack("!H", checksum(h)) + h[12:] + body
    return struct.pack("!IHBB", 0x60000000 | (tos << 20) | ident, len(body), p["proto"], ttl) + source + target + body


def attribute(kind, data):
    return struct.pack("HH", 4 + len(data), kind) + data + b"\0" * (-len(data) % 4)


def attributes(data):
    out, i = {}, 0
    while i + 4 <= len(data):
        length, kind = struct.unpack_from("HH", data, i)
        if length < 4:
            break
        out[kind & 0x3FFF] = data[i + 4 : i + length]
        i += (length + 3) & ~3
    return out


class Kernel:
    NESTED = 0x8000
    BEFORE = "ip id %d ip ttl %d meta mark set %d\nip6 flowlabel %d ip6 hoplimit %d meta mark set %d\n"
    AROUND = "table inet zz_h {\nchain first_pre {\ntype filter hook prerouting priority -900;\n%s}\nchain first_out {\ntype filter hook output priority -900;\n%s}\nchain last_in {\ntype filter hook input priority 900000;\ncounter\n}\nchain last_post {\ntype filter hook postrouting priority 900000;\ncounter\n}\n}\n"

    def __init__(self):
        self.tun = set_up_network()
        self.raw = {}
        self.log = socket.socket(socket.AF_NETLINK, socket.SOCK_RAW, 12)
        self.log.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 1 << 22)
        self.log.bind((0, 1 << 8))  # the group NFNLGRP_NFTRACE
        self.log.setblocking(False)
        self.conntrack = socket.socket(socket.AF_NETLINK, socket.SOCK_RAW, 12)
        self.conntrack.bind((0, 0))
        first = "".join(self.BEFORE % (TEST_ID, ttl, mark, TEST_ID, ttl, mark) for mark, ttl in TTL_FOR_MARK.items())
        first += "ip id %d meta nftrace set 1\nip6 flowlabel %d meta nftrace set 1\n" % (TEST_ID, TEST_ID)
        self.around = self.AROUND % (first, first)
        self.handles = {}

    def load(self, text):
        run([NFT, "flush", "ruleset"], check=True)
        run([NFT, "-f", "-"], text, check=True)
        self.handles, count = {}, {}
        for item in json.loads(run([NFT, "-a", "-j", "list", "ruleset"]).stdout)["nftables"]:
            if "rule" in item:
                r = item["rule"]
                chain = (r["family"], r["table"], r["chain"])
                self.handles[(r["table"], r["handle"])] = (r["chain"], count.get(chain, 0))
                count[chain] = count.get(chain, 0) + 1
        run([NFT, "-f", "-"], self.around, check=True)

    # Connections: made, or all forgotten.
    def ask(self, kind, flags, family, body):
        message = struct.pack("BBH", family, 0, 0) + body
        self.conntrack.send(struct.pack("IHHII", 16 + len(message), (1 << 8) | kind, flags, 1, 0) + message)
        answer = self.conntrack.recv(65536)
        return struct.unpack_from("i", answer, 16)[0] if struct.unpack_from("H", answer, 4)[0] == 2 else 0

    def forget(self):
        if self.ask(2, 1 | 4, 0, b""):
            sys.exit("conntrack cannot be emptied")

    def flow(self, p, back=False):
        source, target, sport, dport = p["saddr"], p["daddr"], p.get("sport") or 0, p.get("dport") or 0
        if back:
            source, target, sport, dport = target, source, dport, sport
        source, target = ipaddress.ip_address(source).packed, ipaddress.ip_address(target).packed
        a = attribute(1, source) + attribute(2, target) if p["fam"] == 4 else attribute(3, source) + attribute(4, target)
        b = attribute(1, bytes([p["proto"]]))
        if p["proto"] in (ICMP, ICMP6):
            kind = p["icmpType"]
            kind = {8: 0, 0: 8, 128: 129, 129: 128}.get(kind, kind) if back else kind
            at, ident = (4, 7) if p["proto"] == ICMP else (7, 0)
            b += attribute(at, struct.pack("!H", ident)) + attribute(at + 1, bytes([kind])) + attribute(at + 2, b"\0")
        else:
            b += attribute(2, struct.pack("!H", sport)) + attribute(3, struct.pack("!H", dport))
        return attribute(1 | self.NESTED, a) + attribute(2 | self.NESTED, b)

    def connect(self, p, master=None):
        """With a master the connection is one that was expected: its first packet is "related"."""
        body = attribute(1 | self.NESTED, self.flow(p)) + attribute(2 | self.NESTED, self.flow(p, True))
        body += attribute(7, struct.pack("!I", 600)) + attribute(3, struct.pack("!I", 8 if master else 2 | 4 | 8))
        if master:
            body += attribute(14 | self.NESTED, self.flow(master))
        if p["proto"] == TCP:
            loose = struct.pack("BB", 0x0A, 0x0A)
            state = attribute(1, bytes([3])) + attribute(4, loose) + attribute(5, loose)
            body += attribute(4 | self.NESTED, attribute(1 | self.NESTED, state))
        family = socket.AF_INET if p["fam"] == 4 else socket.AF_INET6
        return self.ask(0, 1 | 4 | 0x400 | 0x200, family, body) == 0

    def prepare(self, p):
        """The connection the packet belongs to. Returns (it worked, the packet inside an ICMP error)."""
        icmp = p["proto"] in (ICMP, ICMP6)
        if p["ct"] == "related" and icmp:
            inner = {"fam": p["fam"], "saddr": p["daddr"], "daddr": p["saddr"], "proto": UDP, "sport": 4321, "dport": 53, "path": ""}
            return self.connect(inner), build(inner, OTHER_ID)
        if p["ct"] == "related":
            master = {"fam": p["fam"], "saddr": p["saddr"], "daddr": p["daddr"], "proto": TCP, "sport": 45678, "dport": 21}
            return self.connect(master) and self.connect(p, master), b""
        if p["ct"] == "established":
            first = p
            if icmp and p["icmpType"] in (0, 129):  # a reply: the question went the other way
                first = {**p, "saddr": p["daddr"], "daddr": p["saddr"], "icmpType": {0: 8, 129: 128}[p["icmpType"]]}
            return self.connect(first), b""
        return True, b""

    def send(self, p, data):
        if p["path"] in ("in", "fwd"):
            os.write(self.tun[p["iif"]], data)
            return
        device = "lo" if p["path"] == "lo" else p["oif"]
        key = (p["fam"], device)
        if key not in self.raw:
            s = socket.socket(socket.AF_INET if p["fam"] == 4 else socket.AF_INET6, socket.SOCK_RAW, socket.IPPROTO_RAW)
            s.setsockopt(socket.SOL_SOCKET, socket.SO_BINDTODEVICE, device.encode() + b"\0")
            s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            if p["fam"] == 4:
                s.setsockopt(socket.SOL_IP, socket.IP_HDRINCL, 1)
            self.raw[key] = s
        try:
            self.raw[key].sendto(data, (p["daddr"], 0) if p["fam"] == 4 else (p["daddr"], 0, 0, 0))
        except OSError as e:
            if e.errno != errno.EPERM:  # the packet was dropped on its way out
                raise

    def trace(self, wait=0.0):
        """What the kernel says about the marked packet: [(table, chain, type, handle, verdict)]."""
        out, end = [], time.time() + wait
        while True:
            try:
                data = self.log.recv(1 << 18)
            except BlockingIOError:
                if time.time() >= end:
                    return out
                time.sleep(0.0005)
                continue
            i = 0
            while i + 16 <= len(data):
                length, kind = struct.unpack_from("IH", data, i)
                if kind == (10 << 8) | 17:
                    a = attributes(data[i + 20 : i + length])
                    verdict = a.get(16) if struct.unpack("!I", a[4])[0] == 1 else attributes(a.get(5, b"")).get(1)  # a policy has its own field
                    handle = struct.unpack("!Q", a[3])[0] if 3 in a else 0
                    out.append((a[1][:-1].decode(), a[2][:-1].decode(), struct.unpack("!I", a[4])[0], handle, struct.unpack("!i", verdict)[0] if verdict else None))
                i += (length + 3) & ~3

    def empty(self):
        for fd in self.tun.values():
            try:
                while os.read(fd, 65536):
                    pass
            except BlockingIOError:
                pass
        self.trace()

    def verdict(self, p, burst):
        """["pass" or "block", ["table chain index", ...]], or None if the packet could not be sent."""
        self.forget()
        self.empty()
        worked, inner = self.prepare(p)
        if not worked:
            return None
        for _ in range(burst):
            self.send(p, build(p, OTHER_ID, inner))
            self.forget()
            self.prepare(p)
        self.empty()
        data = build(p, TEST_ID, inner)
        if p["ct"] == "invalid" and p["path"] in ("in", "fwd") and p["proto"] in (TCP, UDP):
            at = (20 if p["fam"] == 4 else 40) + (16 if p["proto"] == TCP else 6)  # a wrong checksum is always invalid
            data = data[:at] + bytes([data[at] ^ 0x55, data[at + 1] ^ 0x12]) + data[at + 2 :]
        return self.traced(p, data)

    def traced(self, p, data):
        self.send(p, data)
        lines = self.trace(0.004 if p["path"] == "lo" else 0.0) or self.trace(0.02)
        rules, blocked, came = [], False, set()
        for table, chain, kind, handle, verdict in lines:
            if table == "zz_h":
                came.add(chain)
                continue
            if kind == 3 and (table, handle) in self.handles:
                rules.append("%s %s %d" % ((table,) + self.handles[(table, handle)]))
            blocked = blocked or (verdict == 0 and kind in (1, 3))
        if blocked:
            return ["block", rules]
        return ["pass", rules] if ("last_in" if p["path"] in ("in", "lo") else "last_post") in came else None


    def known(self, first):
        """The connection of a packet: (addresses and ports of the answers, whether one was seen), or None."""
        self.conntrack.send(struct.pack("IHHII", 20, (1 << 8) | 1, 1 | 0x300, 1, 0) + struct.pack("BBH", 0, 0, 0))
        found = None

        def ends(data):
            a = attributes(data)
            ip, ports = attributes(a[1]), attributes(a[2])
            address = [str(ipaddress.ip_address(ip.get(i) or ip[i + 2])) for i in (1, 2)]
            return address + [struct.unpack("!H", ports.get(i, b"\0\0"))[0] for i in (2, 3)]

        while True:
            data, i = self.conntrack.recv(1 << 18), 0
            while i + 16 <= len(data):
                length, kind = struct.unpack_from("IH", data, i)
                if kind == 3:  # NLMSG_DONE
                    return found
                a = attributes(data[i + 20 : i + length])
                if ends(a[1]) == [first["saddr"], first["daddr"], first["sport"], first["dport"]]:
                    found = (ends(a[2]), bool(struct.unpack("!I", a[3])[0] & 2))
                i += (length + 3) & ~3

    def answers(self, first):
        """Sends the first packet of a connection for real, then an answer to it, then a later packet.
        [addresses and ports of the answer, its verdict, the later packet's verdict], or None."""
        self.forget()
        self.empty()
        self.send(first, build(first, OTHER_ID))
        self.empty()
        known = self.known(first)
        if known is None:
            return None
        (source, target, sport, dport), _ = known
        way = {"in": {"path": "out", "oif": first.get("iif")}, "out": {"path": "in", "iif": first.get("oif")}, "fwd": {"path": "fwd", "iif": first.get("oif"), "oif": first.get("iif")}}
        back = {"fam": first["fam"], "proto": first["proto"], "saddr": source, "daddr": target, "sport": sport, "dport": dport, "flags": 18, **way[first["path"]]}
        out = [known[0], self.traced(back, build(back, TEST_ID)), None]
        self.empty()
        known = self.known(first)
        if known and known[1]:
            later = {**first, "flags": 16}
            out[2] = self.traced(later, build(later, TEST_ID))
        return out


def write_connections(old, moved, count, what):
    release = re.match(r"[\d.]+(-\d+)?", platform.release()).group(0)
    print(count, what, "on Linux", release, "- changed since last time:", moved)
    old["nft"] = nft_version()
    old["kernels"] = sorted({c["kernel"] for c in old["logins"] + old["answers"]})
    with open(CONNECTIONS, "w", encoding="utf-8") as f:
        f.write(json.dumps(old, ensure_ascii=False, separators=(",", ":")).replace('},{"kernel"', '},\n{"kernel"') + "\n")


def send_answers():
    with open(CONNECTIONS, encoding="utf-8") as f:
        old = json.load(f)
    kernel, release, moved, count = Kernel(), re.match(r"[\d.]+(-\d+)?", platform.release()).group(0), 0, 0
    for case in old["answers"]:
        if not HAS6 and case["first"][0]["fam"] == 6:
            continue
        kernel.load(case["text"])
        got = [kernel.answers(p) for p in case["first"]]
        count += len(got)
        moved += sum(a != b for a, b in zip(got, case["got"]))
        case.update(kernel=release, got=got)
    write_connections(old, moved, count, "connections")


# --- logins ------------------------------------------------------------------------------------------------------
# A small TCP client writes its packets to a TUN device and talks to a real listening socket of the kernel. Counters
# before and after all other chains tell how many packets came through.

FLOOD = 60  # packets of each kind that try to use up the rate limits
LISTEN = [22, 80, 2222]
COUNTERS = """table inet zz_h {
counter in0 { }
counter in1 { }
counter out0 { }
counter out1 { }
chain a { type filter hook prerouting priority -900000; iifname "eth0" meta l4proto tcp counter name in0; }
chain b { type filter hook input priority 900000; iifname "eth0" meta l4proto tcp counter name in1; }
chain c { type filter hook output priority -900000; meta l4proto tcp tcp flags & rst == 0 counter name out0; }
chain d { type filter hook postrouting priority 900000; meta l4proto tcp tcp flags & rst == 0 oifname "eth0" counter name out1; }
}
"""


class Client:
    def __init__(self):
        def sysctl(path, value):
            with open("/proc/sys/net/" + path, "w", encoding="ascii") as f:
                f.write(str(value))

        self.fd = make_devices()["eth0"]
        run([IP, "link", "set", "lo", "up"], check=True)
        run([IP, "link", "set", "eth0", "up"], check=True)
        for address in ("192.0.2.10/24", "203.0.113.5/32", "10.1.0.5/32"):
            run([IP, "addr", "add", address, "dev", "eth0"], check=True)
        run([IP, "link", "set", "eth1", "up"], check=True)
        run([IP, "addr", "add", "10.0.0.1/24", "dev", "eth1"], check=True)
        run([IP, "route", "add", "default", "dev", "eth0"], check=True)
        if HAS6:
            for name in ("all", "default"):
                sysctl("ipv6/conf/%s/accept_dad" % name, 0)
                sysctl("ipv6/conf/%s/forwarding" % name, 1)
            for address in ("2001:db8:1::10/64", "2001:db8:5::5/128"):
                run([IP, "-6", "addr", "add", address, "dev", "eth0", "nodad"], check=True)
            run([IP, "-6", "route", "add", "default", "dev", "eth0"], check=True)
        for name in ("all", "default", "eth0", "eth1"):
            sysctl("ipv4/conf/%s/rp_filter" % name, 0)
        sysctl("ipv4/ip_forward", 1)
        sysctl("ipv4/tcp_invalid_ratelimit", 0)
        self.conntrack = socket.socket(socket.AF_NETLINK, socket.SOCK_RAW, 12)
        self.conntrack.bind((0, 0))

    def send(self, c, flags, seq, ack, data=b"", sport=None):
        source, target = (ipaddress.ip_address(c[k]).packed for k in ("saddr", "daddr"))
        options = b"\x02\x04\x05\x00" if flags & 2 else b""
        h = struct.pack("!HHIIBBHHH", sport or c["sport"], c["port"], seq, ack & 0xFFFFFFFF, (20 + len(options)) // 4 << 4, flags, 64000, 0, 0) + options + data
        six = len(source) == 16
        pseudo = source + target + (struct.pack("!IHBB", len(h), 0, 0, TCP) if six else struct.pack("!BBH", 0, TCP, len(h)))
        h = h[:16] + struct.pack("!H", checksum(pseudo + h)) + h[18:]
        if six:
            os.write(self.fd, struct.pack("!IHBB", 0x60000000, len(h), TCP, 64) + source + target + h)
            return
        ip = struct.pack("!BBHHHBBH", 0x45, 0, 20 + len(h), 0, 0x4000, 64, TCP, 0) + source + target
        os.write(self.fd, ip[:10] + struct.pack("!H", checksum(ip)) + ip[12:] + h)

    def read(self, c):
        """The packets that the server sent to this client: [(flags, sequence number, data)]."""
        out = []
        while True:
            try:
                b = os.read(self.fd, 65536)
            except BlockingIOError:
                return out
            six = b[0] >> 4 == 6
            if b[6 if six else 9] != TCP:
                continue
            source, target = (b[8:24], b[24:40]) if six else (b[12:16], b[16:20])
            p = b[40:] if six else b[(b[0] & 15) * 4 :]
            sport, dport, seq, _, offset, flags = struct.unpack("!HHIIBB", p[:14])
            if [source, target, sport, dport] == [ipaddress.ip_address(c["daddr"]).packed, ipaddress.ip_address(c["saddr"]).packed, c["port"], c["sport"]]:
                out.append((flags, seq, p[(offset >> 4) * 4 :]))

    @staticmethod
    def counts():
        listed = json.loads(run([NFT, "-j", "list", "counters", "table", "inet", "zz_h"]).stdout)["nftables"]
        return {o["counter"]["name"]: o["counter"]["packets"] for o in listed if "counter" in o}

    def since(self, before):
        now = self.counts()
        return {k: now[k] - before[k] for k in now}

    def login(self, c):
        """What a login does under the rules in c: see the test for the meaning of the keys."""
        run([NFT, "flush", "ruleset"], check=True)
        self.conntrack.send(struct.pack("IHHII", 20, (1 << 8) | 2, 1 | 4, 1, 0) + struct.pack("BBH", 0, 0, 0))
        self.conntrack.recv(65536)
        run([NFT, "-f", "-"], c["text"], check=True)
        run([NFT, "-f", "-"], COUNTERS, check=True)
        self.read(c)
        servers = [self.listen(":" in c["saddr"], port) for port in LISTEN]
        try:
            return self.talk(c, servers)
        finally:
            for s in servers:  # half-open connections go with them
                s.close()

    @staticmethod
    def listen(six, port):
        s = socket.socket(socket.AF_INET6 if six else socket.AF_INET, socket.SOCK_STREAM)
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        if six:
            s.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
        s.bind(("", port))
        s.listen(1000)
        s.setblocking(False)
        return s

    @staticmethod
    def accept(servers):
        for s in servers:
            try:
                made, _ = s.accept()
            except BlockingIOError:
                continue
            made.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            made.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))
            made.setblocking(False)
            return made
        return None

    def talk(self, c, servers):
        out, seq, ack, session = {}, 1001, 0, None
        before = self.counts()
        self.send(c, 2, seq - 1, 0)
        out["syn"] = self.since(before)["in1"] > 0
        answer = [seen for flags, seen, _ in self.read(c) if flags & 0x12 == 0x12]
        out["answer"] = bool(answer)
        works = False
        if answer:
            ack = answer[0] + 1
            self.send(c, 16, seq, ack)
            session = self.accept(servers)
            out["ack"] = session is not None
            self.send(c, 24, seq, ack, b"c")
            session = session or self.accept(servers)
            if session:
                try:
                    came = session.recv(100) == b"c"
                    session.send(b"s")
                except OSError:
                    came = False
                works = came and any(data for _, _, data in self.read(c))
        out["works"] = works
        before = self.counts()
        for i in range(FLOOD):  # new logins in a row, from other ports
            self.send(c, 2, seq - 1, 0, sport=1024 + (c["sport"] + 997 * (i + 1)) % 64000)
        n = self.since(before)
        out["news"], out["newsBack"] = [FLOOD, n["in1"]], [n["out0"], n["out1"]]
        self.read(c)
        if works:
            before = self.counts()
            for _ in range(FLOOD):  # old data in the open session, so that each packet is answered at once
                self.send(c, 24, seq, ack + 1, b"c")
            n = self.since(before)
            out["more"], out["back"] = [n["in0"], n["in1"]], [n["out0"], n["out1"]]
            self.read(c)
            before, ack = self.counts(), ack + 1
            for _ in range(FLOOD):  # data from the server, and an acknowledgement for each
                try:
                    session.send(b"s")
                except OSError:
                    break
                ack = max([ack] + [at + len(data) for _, at, data in self.read(c) if data])
                self.send(c, 16, seq + 1, ack)
            n = self.since(before)
            out["data"] = [n["out0"], n["out1"]]
        while session:
            session.close()
            session = self.accept(servers)
        return out


def log_in():
    with open(CONNECTIONS, encoding="utf-8") as f:
        old = json.load(f)
    client, release, moved, count = Client(), re.match(r"[\d.]+(-\d+)?", platform.release()).group(0), 0, 0
    for case in old["logins"]:
        if not HAS6 and ":" in case["saddr"]:
            continue
        got = client.login(case)
        count += 1
        moved += got != case["got"]
        case.update(kernel=release, got=got)
    write_connections(old, moved, count, "logins")


# --- strangers ---------------------------------------------------------------------------------------------------
# Frames written to a TAP device, as from another computer on the network. A knock gets in if the listening TCP socket
# answers with syn and ack, or if the UDP socket receives the data. Everything here is what a sender chooses freely.

KNOCK_PORT = 47123  # a port that no rule is meant to open
MAC = bytes.fromhex("020000000099")
HERE_ADDRESS = {4: "192.0.2.10", 6: "2001:db8:1::10"}
THERE_ADDRESS = {4: "192.0.2.77", 6: "2001:db8:1::77"}
GROUP = {4: "224.0.0.251", 6: "ff02::fb"}
GROUP_MAC = {4: "01005e0000fb", 6: "3333000000fb"}


def knocks(fam, proto):
    """name: how the packet differs from an ordinary one, from a high port to the server's own address"""
    out = {"plain": {}, **{f"sport {p}": {"sport": p} for p in (0, 53, 80, 123, 443)}}
    if proto == 6:
        out |= {f"flag {name}": {"flags": 2 | bit} for name, bit in (("psh", 8), ("urg", 32), ("ecn", 64), ("cwr", 128))}
    else:
        out |= {"broadcast": {"to": b"\xff" * 6}, "group": {"group": True}}
    if fam == 6:
        out |= {f"header {h}": {"header": h} for h in (0, 43, 44, 60)}
    return out


class Stranger(Kernel):
    def __init__(self):
        for name in ("default", "all"):
            if HAS6:
                with open(f"/proc/sys/net/ipv6/conf/{name}/accept_dad", "w", encoding="ascii") as f:
                    f.write("0")
        self.conntrack = socket.socket(socket.AF_NETLINK, socket.SOCK_RAW, 12)
        self.conntrack.bind((0, 0))
        self.fd = os.open("/dev/net/tun", os.O_RDWR | os.O_NONBLOCK)
        fcntl.ioctl(self.fd, 0x400454CA, struct.pack("16sH22x", b"eth0", 0x1002))  # TUNSETIFF: TAP, no extra header
        run([IP, "link", "set", "lo", "up"], check=True)
        run([IP, "link", "set", "eth0", "up"], check=True)
        self.mac = bytes.fromhex(run([IP, "link", "show", "dev", "eth0"]).stdout.split("link/ether ")[1].split()[0].replace(":", ""))
        self.sockets, self.sport = {}, 40000
        for fam in (4, 6) if HAS6 else (4,):
            kind = socket.AF_INET if fam == 4 else socket.AF_INET6
            run([IP, "addr", "add", f"{HERE_ADDRESS[fam]}/{24 if fam == 4 else 64}", "dev", "eth0", *(["nodad"] if fam == 6 else [])], check=True)
            run([IP, "neigh", "replace", THERE_ADDRESS[fam], "lladdr", MAC.hex(":"), "dev", "eth0", "nud", "permanent"], check=True)
            for proto, how in ((6, socket.SOCK_STREAM), (17, socket.SOCK_DGRAM)):
                s = self.sockets[fam, proto] = socket.socket(kind, how)
                if fam == 6:
                    s.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
                s.bind(("", KNOCK_PORT))
                if proto == 6:
                    s.listen(64)
            group = socket.inet_pton(kind, GROUP[fam])
            if fam == 4:
                s.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, group + socket.inet_aton(HERE_ADDRESS[4]))
            else:
                s.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_JOIN_GROUP, group + struct.pack("I", socket.if_nametoindex("eth0")))

    def frame(self, fam, proto, sport, flags=2, seq=1000, to=None, group=False, header=None):
        kind = socket.AF_INET if fam == 4 else socket.AF_INET6
        source = socket.inet_pton(kind, THERE_ADDRESS[fam])
        target = socket.inet_pton(kind, GROUP[fam] if group else HERE_ADDRESS[fam])
        if proto == 6:
            body = struct.pack("!HHIIBBHHH", sport, KNOCK_PORT, seq, 0, 5 << 4, flags, 64000, 0, 0)
        else:
            body = struct.pack("!HHHH", sport, KNOCK_PORT, 13, 0) + b"knock"
        pseudo = source + target + (struct.pack("!BBH", 0, proto, len(body)) if fam == 4 else struct.pack("!IHBB", len(body), 0, 0, proto))
        at = 16 if proto == 6 else 6
        body = body[:at] + struct.pack("!H", checksum(pseudo + body) or 0xFFFF) + body[at + 2:]
        first = (to or bytes.fromhex(GROUP_MAC[fam]) if to or group else self.mac) + MAC
        if fam == 4:
            ip = struct.pack("!BBHHHBBH", 0x45, 0, 20 + len(body), 1, 0x4000, 64, proto, 0) + source + target
            return first + b"\x08\x00" + ip[:10] + struct.pack("!H", checksum(ip)) + ip[12:] + body
        if header is not None:  # options (0 and 60), routing (43) or a fragment that is the whole packet (44)
            more = {43: b"\0" * 6, 44: b"\0\0\0\0\0\x4d"}.get(header, b"\x01\x04\0\0\0\0")
            body = struct.pack("!BB", proto, 0) + more + body
        return first + b"\x86\xdd" + struct.pack("!IHBB", 6 << 28, len(body), proto if header is None else header, 64) + source + target + body

    def knock(self, fam, proto, sport=None, **how):
        self.sport += 1
        sport = self.sport if sport is None else sport
        listening = self.sockets[fam, proto]
        self.forget()  # no knock may live on a connection that another one made
        self.read()
        if proto == 17:
            listening.settimeout(0)
            try:
                while listening.recv(99):
                    pass
            except BlockingIOError:
                pass
        os.write(self.fd, self.frame(fam, proto, sport, **how))
        if proto == 17:
            listening.settimeout(0.1)
            try:
                return listening.recv(99) == b"knock"
            except TimeoutError:
                return False
        time.sleep(0.05)
        answered = any(p[:4] == struct.pack("!HH", KNOCK_PORT, sport) and p[13] & 0x12 == 0x12 for p in self.read())
        os.write(self.fd, self.frame(fam, proto, sport, flags=4, seq=1001))  # reset: no half open connection is left behind
        return answered

    def read(self):
        """the TCP segments that the server has sent since the last time"""
        out = []
        while True:
            try:
                p = os.read(self.fd, 4096)
            except BlockingIOError:
                return out
            if p[12:14] == b"\x08\x00" and p[23] == 6:
                out.append(p[34:])
            elif p[12:14] == b"\x86\xdd" and p[20] == 6:
                out.append(p[54:])


def let_in():
    with open(STRANGERS, encoding="utf-8") as f:
        old = json.load(f)
    stranger, release, moved, count = Stranger(), re.match(r"[\d.]+(-\d+)?", platform.release()).group(0), 0, 0
    for case in old["cases"]:
        run([NFT, "flush", "ruleset"], check=True)
        run([NFT, "-f", "-"], case["text"], check=True)
        for fam in (4, 6) if HAS6 else (4,):
            for proto, name in ((6, "tcp"), (17, "udp")):
                tried = knocks(fam, proto)
                got = [k for k, how in tried.items() if stranger.knock(fam, proto, **how)]
                now = {"kernel": release, "in": got, "out": [k for k in tried if k not in got]}
                count += len(tried)
                moved += got != case["got"].get(f"{name}{fam}", {}).get("in")
                case["got"][f"{name}{fam}"] = now
    run([NFT, "flush", "ruleset"], check=True)
    old["nft"] = nft_version()
    print(count, "knocks on Linux", release, "- lists changed since last time:", moved)
    with open(STRANGERS, "w", encoding="utf-8") as f:
        f.write(json.dumps(old, ensure_ascii=False, separators=(",", ":")).replace('},{"text"', '},\n{"text"') + "\n")


# --- networks ----------------------------------------------------------------------------------------------------
# The server is this namespace, and the other computers are namespaces of their own. The logins are ordinary TCP
# connections between them, so the kernels themselves look for their neighbours.

class Computer:
    def __init__(self):
        self.life = subprocess.Popen(["unshare", "-n", "sleep", "infinity"])
        atexit.register(self.life.kill)
        here = os.readlink("/proc/self/ns/net")
        for _ in range(500):
            if os.readlink(f"/proc/{self.life.pid}/ns/net") != here:
                break
            time.sleep(0.02)
        else:
            sys.exit("no namespace for the other computer")
        self.net = os.open(f"/proc/{self.life.pid}/ns/net", os.O_RDONLY)

    def inside(self, act):
        libc, here = ctypes.CDLL(None, use_errno=True), os.open("/proc/self/ns/net", os.O_RDONLY)
        if libc.setns(self.net, 0x40000000):  # CLONE_NEWNET
            sys.exit("cannot enter the namespace of the other computer")
        try:
            return act()
        finally:
            if libc.setns(here, 0x40000000):
                sys.exit("cannot go back to the server's namespace")
            os.close(here)

    def ip(self, line):
        return self.inside(lambda: ip(line))

    def setting(self, name, value):
        return self.inside(lambda: setting(name, value))

    def cable(self, name, own_name):
        ip(f"link add {name} type veth peer name {own_name} netns {self.life.pid}")


def ip(line):
    return run([IP, *line.split()], check=True).stdout


def setting(name, value):
    with open(f"/proc/sys/net/{name}", "w", encoding="ascii") as f:
        f.write(value)


def cut(s):
    """Ends a connection with a reset: nothing of it is sent again during the next test."""
    s.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))
    s.close()


def talks(client, server, wait=1.0):
    """Do both ends hear each other?"""
    for a, b in ((client, server), (server, client)):
        a.settimeout(wait)
        b.settimeout(wait)
        try:
            a.send(b"?")
            if b.recv(9) != b"?":
                return False
        except OSError:
            return False
    return True


def listener(kind):
    s = socket.socket(kind, socket.SOCK_STREAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind(("", 22))
    s.listen(16)
    return s


def visits(listening, tries, wait):
    """tries: (computer, address). One connection for each, at the same time: the pairs (client, server), or None."""
    clients = []
    for computer, address in tries:
        s = computer.inside(lambda: socket.socket(listening.family, socket.SOCK_STREAM))
        s.setblocking(False)
        s.connect_ex((address, 22))
        clients.append(s)
    got, end = {}, time.monotonic() + wait
    while len(got) < len(clients) and time.monotonic() < end:
        if select.select([listening], [], [], max(0.0, end - time.monotonic()))[0]:
            server, _ = listening.accept()
            got[server.getpeername()[:2]] = server
    pairs = []
    for s in clients:
        server = got.pop(s.getsockname()[:2], None)
        if server is None:
            cut(s)
        pairs.append(server and (s, server))
    for server in got.values():
        cut(server)
    return pairs


def write_networks(old, moved, count, what):
    release = re.match(r"[\d.]+(-\d+)?", platform.release()).group(0)
    old["nft"] = nft_version()
    old["kernels"] = sorted({c["kernel"] for k in ("neighbours", "timed") for c in old[k]})
    print(count, what, "on Linux", release, "- changed since last time:", moved)
    with open(NETWORKS, "w", encoding="utf-8") as f:
        f.write(json.dumps(old, ensure_ascii=False, separators=(",", ":")).replace('},{"kernel"', '},\n{"kernel"') + "\n")


def network_cases(which, ask):
    with open(NETWORKS, encoding="utf-8") as f:
        old = json.load(f)
    release, moved = re.match(r"[\d.]+(-\d+)?", platform.release()).group(0), 0
    for case in old[which]:
        run([NFT, "flush", "ruleset"], check=True)
        got = ask(case["text"])
        moved += got != case.get("got")
        case.update(kernel=release, got=got)
    run([NFT, "flush", "ruleset"], check=True)
    write_networks(old, moved, len(old[which]), which)


def search_neighbours():
    """
    Three cables between the server and a router, so that no login can teach another one an address. far: the admin is
    behind the router, which has only a link-local address on that cable; global: the router has a global address too;
    near: the admin is on the cable. Before each login, everybody forgets all addresses.
    """
    if not HAS6:
        sys.exit("this kernel has no IPv6: networks.json is left as it is")
    router, admin = Computer(), Computer()
    for on in (setting, router.setting, admin.setting):
        for name in ("all", "default"):
            on(f"ipv6/conf/{name}/accept_dad", "0")
        on("ipv6/conf/default/accept_ra", "0")
    router.setting("ipv6/conf/all/forwarding", "1")
    ip("link set lo up")
    router.inside(lambda: ip(f"link add out type veth peer name eth0 netns {admin.life.pid}"))
    router.ip("addr add 2001:db8:ffff::1/64 dev out nodad")
    router.ip("link set out up")
    admin.ip("addr add 2001:db8:ffff::7/64 dev eth0 nodad")
    admin.ip("link set eth0 up")
    admin.ip("-6 route add default via 2001:db8:ffff::1")
    for i, net in enumerate(("2001:db8:1::", "2001:db8:1::1:", "2001:db8:1::2:")):
        router.cable(f"eth{i}", f"r{i}")
        ip(f"addr add {net}10/112 dev eth{i} nodad")
        ip(f"link set eth{i} up")
        if i:
            router.ip(f"addr add {net}1/112 dev r{i} nodad")
        router.ip(f"link set r{i} up")
    time.sleep(2)
    link = re.search(r"inet6 (fe80::\S+)/", router.ip("-6 addr show dev r0")).group(1)
    router.ip(f"-6 route replace 2001:db8:1::/112 dev r0 src {link}")
    # The answers go back through the cable that the question came by.
    ip(f"-6 route add 2001:db8:ffff::/64 via {link} dev eth0")
    for table, address, via in ((10, "2001:db8:1::10", f"{link} dev eth0"), (11, "2001:db8:1::1:10", "2001:db8:1::1:1 dev eth1")):
        ip(f"-6 route add 2001:db8:ffff::/64 via {via} table {table}")
        ip(f"-6 rule add from {address} lookup {table}")
    ways = {"far": (admin, "2001:db8:1::10"), "global": (admin, "2001:db8:1::1:10"), "near": (router, "2001:db8:1::2:10")}

    def once(wait):
        time.sleep(0.1)
        ip("-6 neigh flush all")
        router.ip("-6 neigh flush all")
        listening = listener(socket.AF_INET6)
        pairs = visits(listening, list(ways.values()), wait)
        got = [name for name, pair in zip(ways, pairs) if pair and talks(*pair, wait=wait)]
        for pair in pairs:
            for s in pair or ():
                cut(s)
        cut(listening)
        return got

    if once(5) != list(ways):
        sys.exit("the network does not work without rules")

    def ask(text):
        run([NFT, "-f", "-"], text, check=True)
        got = once(4)
        if len(got) < len(ways) and once(6) != got:
            sys.exit("two tries, two answers:\n" + text)
        return got

    network_cases("neighbours", ask)


def outlast_elements():
    """In the texts, elements time out after two seconds. first and later: does a login get in; open: does the first one go on?"""
    admin = Computer()
    admin.cable("eth0", "eth0")
    ip("link set lo up")
    ip("addr add 10.0.0.1/24 dev eth0")
    ip("link set eth0 up")
    admin.ip("addr add 10.0.0.2/24 dev eth0")
    admin.ip("link set eth0 up")

    def ask(text):
        for _ in range(5):
            listening = listener(socket.AF_INET)
            run([NFT, "-f", "-"], text, check=True)
            start = time.monotonic()
            one = visits(listening, [(admin, "10.0.0.1")], 0.3)[0]
            first = bool(one) and talks(*one, wait=0.3)
            quick = time.monotonic() - start < 1.5
            time.sleep(max(0.0, start + 2.4 - time.monotonic()))
            still = first and talks(*one, wait=0.3)
            two = visits(listening, [(admin, "10.0.0.1")], 0.3)[0]
            got = {"first": first, "later": bool(two) and talks(*two, wait=0.3), "open": still}
            for s in (*(one or ()), *(two or ()), listening):
                cut(s)
            run([NFT, "flush", "ruleset"], check=True)
            if quick:
                return got
        sys.exit("this computer is too busy to measure two seconds")

    network_cases("timed", ask)


def send_packets(cases):
    with open(TRACES, encoding="utf-8") as f:
        old = json.load(f)
    kernel, release, moved, sent = Kernel(), re.match(r"[\d.]+(-\d+)?", platform.release()).group(0), 0, 0
    for case, known in zip(cases, old["cases"]):
        if not HAS6 and any(p["fam"] == 6 for p in case["packets"]):
            continue  # one kernel for a whole case
        full = case.get("limits") == "full"
        again = full or re.search(r"limit|add @|update @|ct count", case["text"])
        kernel.load(case["text"])
        for i, (p, line) in enumerate(zip(case["packets"], known["packets"])):
            if i and again:
                kernel.load(case["text"])  # rate limits and sets start afresh for each packet
            answer = kernel.verdict(p, BURST if full else 0)
            if answer is None:
                print("not sent:", line[0], file=sys.stderr)
                continue
            sent += 1
            if answer != line[1:]:
                moved += 1
                print("changed:", line, "->", answer, file=sys.stderr)
                line[1:] = answer
        known["kernel"] = release
    old["nft"] = nft_version()
    old["kernels"] = sorted({c["kernel"] for c in old["cases"]})
    print(sent, "packets sent on Linux", release, "- changed since last time:", moved)
    with open(TRACES, "w", encoding="utf-8") as f:
        f.write(json.dumps(old, ensure_ascii=False, separators=(",", ":")).replace('},{"kernel"', '},\n{"kernel"') + "\n")


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in ("texts", "packets", "logins", "answers", "strangers", "neighbours", "timed"):
        sys.exit(__doc__)
    given = own_namespace()
    if sys.argv[1] == "texts":
        check_texts(given)
    elif sys.argv[1] == "packets":
        send_packets(given)
    elif sys.argv[1] == "logins":
        log_in()
    elif sys.argv[1] == "strangers":
        let_in()
    elif sys.argv[1] == "neighbours":
        search_neighbours()
    elif sys.argv[1] == "timed":
        outlast_elements()
    else:
        send_answers()
