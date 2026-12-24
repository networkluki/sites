// The words of nftables that the page knows: types with their named values, selectors, hooks and
// priorities. The numbers are those that `nft describe` prints (version 1.0.9). Pure data.

const list = (text) => Object.freeze(text.trim().split(/\s+/));
const table = (text) => Object.freeze(Object.assign(Object.create(null), Object.fromEntries(list(text).map((pair) => { const [name, value] = pair.split("="); return [name, Number(value)]; }))));

export const TCP_FLAGS = table("fin=1 syn=2 rst=4 psh=8 ack=16 urg=32 ecn=64 cwr=128");
export const CT_STATES = table("invalid=1 established=2 related=4 new=8 untracked=64");
export const CT_STATUS = table("expected=1 seen-reply=2 assured=4 confirmed=8 snat=16 dnat=32 dying=512");
export const ICMP_TYPES = table("echo-reply=0 destination-unreachable=3 source-quench=4 redirect=5 echo-request=8 router-advertisement=9 router-solicitation=10 time-exceeded=11 parameter-problem=12 timestamp-request=13 timestamp-reply=14 info-request=15 info-reply=16 address-mask-request=17 address-mask-reply=18");
export const ICMP_CODES = table("net-unreachable=0 host-unreachable=1 prot-unreachable=2 port-unreachable=3 frag-needed=4 net-prohibited=9 host-prohibited=10 admin-prohibited=13");
export const ICMP6_TYPES = table("destination-unreachable=1 packet-too-big=2 time-exceeded=3 parameter-problem=4 echo-request=128 echo-reply=129 mld-listener-query=130 mld-listener-report=131 mld-listener-done=132 mld-listener-reduction=132 nd-router-solicit=133 nd-router-advert=134 nd-neighbor-solicit=135 nd-neighbor-advert=136 nd-redirect=137 router-renumbering=138 ind-neighbor-solicit=141 ind-neighbor-advert=142 mld2-listener-report=143");
export const ICMP6_CODES = table("no-route=0 admin-prohibited=1 addr-unreachable=3 port-unreachable=4 policy-fail=5 reject-route=6");
export const ICMPX_CODES = table("no-route=0 port-unreachable=1 host-unreachable=2 admin-prohibited=3");
const ETHER_TYPES = table("ip=2048 arp=2054 ip6=34525 8021q=33024 8021ad=34984 vlan=33024");
const PKT_TYPES = table("host=0 unicast=0 broadcast=1 multicast=2 other=3");
const NF_PROTOS = table("ipv4=2 ipv6=10");

/** Protocol names that nft knows on its own or that both Debian and Arch have in /etc/protocols. */
export const PROTOCOLS = table("icmp=1 igmp=2 ipencap=4 tcp=6 egp=8 udp=17 dccp=33 ipv6=41 gre=47 esp=50 ah=51 icmpv6=58 ipv6-icmp=58 ospf=89 ipip=94 pim=103 comp=108 ipcomp=108 vrrp=112 l2tp=115 sctp=132 udplite=136");
/** A choice of service names from /etc/services. nft looks names up in that file on the server. */
export const SERVICES = table("ftp-data=20 ftp=21 ssh=22 telnet=23 smtp=25 domain=53 bootps=67 bootpc=68 tftp=69 http=80 kerberos=88 pop3=110 sunrpc=111 auth=113 nntp=119 ntp=123 netbios-ns=137 netbios-dgm=138 netbios-ssn=139 imap2=143 snmp=161 snmp-trap=162 bgp=179 ldap=389 https=443 microsoft-ds=445 submissions=465 isakmp=500 syslog=514 dhcpv6-client=546 dhcpv6-server=547 rtsp=554 submission=587 ipp=631 ldaps=636 domain-s=853 rsync=873 imaps=993 pop3s=995 openvpn=1194 l2f=1701 radius=1812 radius-acct=1813 nfs=2049 mysql=3306 svn=3690 ipsec-nat-t=4500 sip=5060 sip-tls=5061 xmpp-client=5222 mdns=5353 postgresql=5432 amqps=5671 amqp=5672 redis=6379 http-alt=8080 git=9418");
/** Transport protocols that nft has a header description for: two different ones in a rule conflict. */
export const PROTO_WORD = Object.freeze({ 1: "icmp", 2: "igmp", 6: "tcp", 17: "udp", 33: "dccp", 47: "gre", 50: "esp", 51: "ah", 58: "icmpv6", 108: "comp", 132: "sctp", 136: "udplite" });

/**
 * The types of values. bits: width; mask: a list "a,b" means "any of these bits"; names: the named
 * values; text: compared as text (interface names).
 */
export const TYPES = Object.freeze({
  ipv4_addr: { bits: 32, fam: 4 },
  ipv6_addr: { bits: 128, fam: 6 },
  inet_service: { bits: 16, names: SERVICES, open: "service" },
  inet_proto: { bits: 8, names: PROTOCOLS, open: "protocol", fold: true },
  ifname: { text: true },
  iface_index: { text: true, index: true },
  mark: { bits: 32, names: Object.create(null) },
  ct_state: { bits: 32, mask: true, names: CT_STATES },
  ct_status: { bits: 32, mask: true, names: CT_STATUS },
  tcp_flag: { bits: 8, mask: true, names: TCP_FLAGS },
  icmp_type: { bits: 8, names: ICMP_TYPES },
  icmp_code: { bits: 8, names: ICMP_CODES },
  icmpv6_type: { bits: 8, names: ICMP6_TYPES },
  icmpv6_code: { bits: 8, names: ICMP6_CODES },
  nf_proto: { bits: 8, names: NF_PROTOS },
  ether_type: { bits: 16, names: ETHER_TYPES },
  pkt_type: { bits: 8, names: PKT_TYPES },
});
/** Types that exist in nft but that the page does not compute with. */
export const OTHER_TYPES = new Set(list("ether_addr arphrd classid uid gid devgroup realm ct_dir ct_label time hour day dscp ecn boolean string integer cgroupsv2 ct_event fib_addrtype hbh_type ll_addr ether_type arp_op dccp_pkttype mh_type nat_flags iface_type packet_type igmp_type time_type icmpx_code"));

/**
 * What a rule can look at. net: only for this IP version; l4: only for this protocol; field: the
 * packet's field; ports: only if the protocol has ports at that place.
 */
export const SELECTORS = Object.freeze({
  "ip saddr": { type: "ipv4_addr", net: 4, field: "saddr" },
  "ip daddr": { type: "ipv4_addr", net: 4, field: "daddr" },
  "ip protocol": { type: "inet_proto", net: 4, field: "proto", l4key: true },
  "ip6 saddr": { type: "ipv6_addr", net: 6, field: "saddr" },
  "ip6 daddr": { type: "ipv6_addr", net: 6, field: "daddr" },
  "ip6 nexthdr": { type: "inet_proto", net: 6, field: "nexthdr", l4key: true }, // the first header only
  "tcp sport": { type: "inet_service", l4: 6, field: "sport" },
  "tcp dport": { type: "inet_service", l4: 6, field: "dport" },
  "tcp flags": { type: "tcp_flag", l4: 6, field: "flags" },
  "udp sport": { type: "inet_service", l4: 17, field: "sport" },
  "udp dport": { type: "inet_service", l4: 17, field: "dport" },
  "udplite sport": { type: "inet_service", l4: 136, field: "sport" },
  "udplite dport": { type: "inet_service", l4: 136, field: "dport" },
  "sctp sport": { type: "inet_service", l4: 132, field: "sport" },
  "sctp dport": { type: "inet_service", l4: 132, field: "dport" },
  "dccp sport": { type: "inet_service", l4: 33, field: "sport" },
  "dccp dport": { type: "inet_service", l4: 33, field: "dport" },
  "th sport": { type: "inet_service", ports: true, field: "sport" },
  "th dport": { type: "inet_service", ports: true, field: "dport" },
  "icmp type": { type: "icmp_type", l4: 1, icmp: 4, field: "icmpType" },
  "icmp code": { type: "icmp_code", l4: 1, icmp: 4, field: "icmpCode" },
  "icmpv6 type": { type: "icmpv6_type", l4: 58, icmp: 6, field: "icmpType" },
  "icmpv6 code": { type: "icmpv6_code", l4: 58, icmp: 6, field: "icmpCode" },
  "meta iif": { type: "iface_index", field: "iif" },
  "meta iifname": { type: "ifname", field: "iif" },
  "meta oif": { type: "iface_index", field: "oif" },
  "meta oifname": { type: "ifname", field: "oif" },
  "meta l4proto": { type: "inet_proto", field: "proto", l4key: true },
  "meta nfproto": { type: "nf_proto", field: "nfproto" },
  "meta protocol": { type: "ether_type", field: "ethertype" },
  "meta pkttype": { type: "pkt_type", field: "pkttype" },
  "meta mark": { type: "mark", field: "mark" },
  "ct state": { type: "ct_state", field: "ctState" },
  "ct status": { type: "ct_status", field: "ctStatus" },
  "ct mark": { type: "mark", field: "ctMark" },
});
/** Selectors that nft knows and the page does not compute: the rule may or may not match. First word → second words. */
export const KNOWN_SELECTORS = Object.freeze({
  ip: list("version hdrlength dscp ecn length id frag-off ttl checksum"),
  ip6: list("version dscp ecn flowlabel length hoplimit"),
  tcp: list("sequence ackseq doff reserved window checksum urgptr"),
  udp: list("length checksum"),
  udplite: list("csumcov checksum"),
  sctp: list("vtag checksum"),
  icmp: list("checksum id sequence mtu gateway"),
  icmpv6: list("checksum id sequence mtu parameter-problem param-problem max-delay packet-too-big taddr daddr"),
  ether: list("saddr daddr type"),
  vlan: list("id cfi dei pcp type"),
  esp: list("spi sequence"),
  ah: list("nexthdr hdrlength reserved spi sequence"),
  comp: list("nexthdr flags cpi"),
  meta: list("length priority iiftype oiftype iifkind oifkind skuid skgid nftrace rtclassid secmark cpu iifgroup oifgroup cgroup time day hour random sdif sdifname ibrname obrname ibriport obriport ibrpvid ibrvproto ibrhwaddr"),
  ct: list("direction expiration helper l3proto protocol zone id bytes packets avgpkt label proto-src proto-dst"),
});
/** Where some fields stand: [header, first byte, bytes]. Old nft joins two "!=" about neighbours: see compile.js. */
export const SPOTS = Object.freeze({
  "ip ttl": ["net", 8, 1], "ip protocol": ["net", 9, 1], "ip checksum": ["net", 10, 2],
  "ip6 length": ["net", 4, 2], "ip6 nexthdr": ["net", 6, 1], "ip6 hoplimit": ["net", 7, 1],
  ...Object.fromEntries(["tcp", "udp", "udplite", "sctp", "dccp", "th"].flatMap((w) => [[`${w} sport`, ["th", 0, 2]], [`${w} dport`, ["th", 2, 2]]])),
  "udp length": ["th", 4, 2], "udplite csumcov": ["th", 4, 2], "tcp flags": ["th", 13, 1], "tcp window": ["th", 14, 2],
  ...Object.fromEntries(["icmp", "icmpv6"].flatMap((w) => [[`${w} type`, ["th", 0, 1]], [`${w} code`, ["th", 1, 1]], [`${w} checksum`, ["th", 2, 2]]])),
});
export const L4_OF_WORD = Object.freeze({ tcp: 6, udp: 17, udplite: 136, sctp: 132, dccp: 33, icmp: 1, icmpv6: 58, esp: 50, ah: 51, comp: 108 });
/** Meta keys that may be written without "meta". */
export const BARE_META = new Set(list("mark nftrace iif iifname iiftype oif oifname oiftype skuid skgid rtclassid ibriport obriport ibrname obrname pkttype cpu iifgroup oifgroup cgroup"));
/** Words that begin a statement or an expression in nft but are outside the page's subset. */
export const OTHER_STATEMENTS = new Set(list("queue tproxy synproxy dup fwd meter flow socket fib rt osf numgen jhash symhash exthdr hbh rt0 rt2 srh dst mh frag vxlan geneve gre gretap arp igmp dccp quota last ipsec xfrm xt secmark time day hour nftables tunnel @ ether vlan esp ah comp"));

export const HOOKS = Object.freeze(["prerouting", "input", "forward", "output", "postrouting"]);
export const FAMILIES = Object.freeze(["ip", "ip6", "inet", "arp", "bridge", "netdev"]);
export const PRIORITIES = Object.freeze({ raw: -300, mangle: -150, dstnat: -100, filter: 0, security: 50, srcnat: 100 });
/** The hooks where each kind of chain may sit (families ip, ip6 and inet). */
export const CHAIN_TYPES = Object.freeze({ filter: HOOKS, nat: Object.freeze(["prerouting", "input", "output", "postrouting"]), route: Object.freeze(["output"]) });
export const LOG_LEVELS = new Set(list("emerg alert crit err warn notice info debug audit"));
export const TIME_UNITS = Object.freeze({ second: 1, minute: 60, hour: 3600, day: 86400, week: 604800 });
export const MAX_DEPTH = 16; // the kernel's limit for chains inside chains (NFT_JUMP_STACK_SIZE)

/** The name of a value, for a text about a packet: nameOf("icmp_type", 8) → "echo-request". */
export function nameOf(type, value) {
  const { names } = TYPES[type];
  for (const name in names) if (names[name] === value) return name;
  return String(value);
}
/** The bits of a value as names: 18 → "syn,ack". */
export function bitNames(names, value) {
  const out = Object.keys(names).filter((name) => value & names[name]);
  return out.length ? out.join(",") : "0";
}
