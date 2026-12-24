// The library of example files. Pure. «English|Swedish» in a comment picks the language; everything nft
// reads is the same in both. Every example is loaded with nft in the tests' fixtures.
const BASE_INPUT = `		type filter hook input priority filter; policy drop;`;

const TEXTS = {
  web: `#!/usr/sbin/nft -f
# «A web server: only this file's own table is replaced|En webbserver: bara filens egen tabell byts ut»
table inet filter
delete table inet filter

table inet filter {
	set admin {
		type ipv4_addr
		flags interval
		elements = { 198.51.100.0/24 }
	}

	chain input {
${BASE_INPUT}

		ct state invalid drop
		ct state established,related accept
		iifname "lo" accept

		ip protocol icmp icmp type { echo-request, destination-unreachable, time-exceeded } accept
		icmpv6 type { nd-neighbor-solicit, nd-neighbor-advert, nd-router-advert } accept
		icmpv6 type { echo-request, packet-too-big, time-exceeded, parameter-problem } accept

		ip saddr @admin tcp dport 22 accept comment "SSH"
		tcp dport { 80, 443 } accept
		udp dport 443 accept
	}
}
`,
  debian: `#!/usr/sbin/nft -f
# «Debian's default file: the chains are there, but nothing is stopped|Debians standardfil: kedjorna finns, men inget stoppas»
flush ruleset

table inet filter {
	chain input {
		type filter hook input priority filter;
	}
	chain forward {
		type filter hook forward priority filter;
	}
	chain output {
		type filter hook output priority filter;
	}
}
`,
  lockout: `#!/usr/sbin/nft -f
# «SSH was moved to port 2222, but this file was forgotten|SSH flyttades till port 2222, men den här filen glömdes»
flush ruleset

define SSH = 22
define ADMIN = 198.51.100.7

table inet filter {
	chain input {
${BASE_INPUT}
		ct state established,related accept
		iifname "lo" accept
		meta l4proto { icmp, ipv6-icmp } accept
		ip saddr $ADMIN tcp dport $SSH accept
		tcp dport { 80, 443 } accept
	}
}
`,
  replies: `#!/usr/sbin/nft -f
# «Looks careful, but the server can no longer update itself|Ser försiktigt ut, men servern kan inte längre uppdatera sig»
table inet filter
delete table inet filter

table inet filter {
	chain input {
${BASE_INPUT}
		ct state invalid drop
		meta l4proto { icmp, ipv6-icmp } accept
		tcp dport { 22, 80, 443 } ct state new,established accept
	}
}
`,
  ipv4: `#!/usr/sbin/nft -f
# «Written for iptables once: only IPv4|Skriven för iptables en gång: bara IPv4»
table ip filter
delete table ip filter

table ip filter {
	chain input {
${BASE_INPUT}
		ct state established,related accept
		iif lo accept
		icmp type { echo-request, destination-unreachable, time-exceeded } accept
		tcp dport { 22, 80, 443 } accept
	}
}
`,
  neighbour: `#!/usr/sbin/nft -f
# «IPv6 works for a minute, then no more|IPv6 fungerar en minut, sedan inte»
table inet filter
delete table inet filter

table inet filter {
	chain input {
${BASE_INPUT}
		ct state established,related accept
		iifname "lo" accept
		ip protocol icmp accept
		icmpv6 type echo-request accept
		tcp dport { 22, 80, 443 } accept
	}
}
`,
  order: `#!/usr/sbin/nft -f
# «Grown over the years: some rules are never reached|Har vuxit med åren: vissa regler nås aldrig»
table inet filter
delete table inet filter

table inet filter {
	set blocked {
		type ipv4_addr
		flags interval
		elements = { 203.0.113.128/25, 192.0.2.128-192.0.2.200 }
	}
	set old_admins {
		type ipv4_addr
		elements = { 192.0.2.44 }
	}

	chain input {
${BASE_INPUT}
		ct state established,related accept
		iifname "lo" accept
		meta l4proto { icmp, ipv6-icmp } accept
		tcp dport 80-443 accept
		ip saddr @blocked drop
		tcp dport 443 limit rate 100/second accept
		ip saddr 198.51.100.7 tcp dport 22 accept
		tcp dport 22 drop
		ip saddr 198.51.100.8 tcp dport 22 accept
		oifname "eth0" tcp dport 8443 accept
	}

	chain mail {
		tcp dport { 25, 465, 587 } accept
	}
}
`,
  list: `#!/usr/sbin/nft -f
# «One word too little: compare the two state lines|Klamrar som saknas: jämför de två raderna med state»
table inet filter
delete table inet filter

table inet filter {
	chain input {
${BASE_INPUT}
		iifname "lo" accept
		ct state != established,related tcp dport { 22, 443 } jump fresh
		ct state established,related accept
		meta l4proto { icmp, ipv6-icmp } accept
	}

	chain fresh {
		tcp flags syn / fin,syn,rst,ack accept
		counter drop
	}
}
`,
  twochains: `#!/usr/sbin/nft -f
# «Port 8443 is opened in one table, but closed in another|Port 8443 öppnas i en tabell men är stängd i en annan»
table inet app
delete table inet app
table inet filter
delete table inet filter

table inet app {
	chain input {
		type filter hook input priority filter - 10; policy accept;
		tcp dport 8443 accept
	}
}

table inet filter {
	chain input {
${BASE_INPUT}
		ct state vmap { established : accept, related : accept, invalid : drop }
		iifname "lo" accept
		meta l4proto { icmp, ipv6-icmp } accept
		tcp dport { 22, 443 } accept
	}
}
`,
  banned: `#!/usr/sbin/nft -f
# «A web server next to a table like the one fail2ban makes|En webbserver bredvid en tabell som den fail2ban gör»
table inet filter
delete table inet filter
table inet f2b-table
delete table inet f2b-table

table inet f2b-table {
	set addr-set-sshd {
		type ipv4_addr
		elements = { 203.0.113.77, 203.0.113.80 }
	}
	chain f2b-chain {
		type filter hook input priority filter - 1; policy accept;
		tcp dport 22 ip saddr @addr-set-sshd reject with icmp port-unreachable
	}
}

table inet filter {
	chain input {
${BASE_INPUT}
		ct state established,related accept
		iifname "lo" accept
		meta l4proto { icmp, ipv6-icmp } accept
		tcp dport { 22, 80, 443 } accept
	}
}
`,
  limits: `#!/usr/sbin/nft -f
# «New SSH connections are limited, for each address by itself|Nya SSH-anslutningar begränsas, för varje adress för sig»
table inet filter
delete table inet filter

table inet filter {
	set ssh4 {
		type ipv4_addr
		size 65535
		flags dynamic,timeout
		timeout 10m
	}

	chain input {
${BASE_INPUT}
		ct state established,related accept
		ct state invalid drop
		iifname "lo" accept
		meta l4proto { icmp, ipv6-icmp } limit rate 50/second accept

		tcp dport 22 ct state new add @ssh4 { ip saddr limit rate over 6/minute burst 4 packets } drop
		tcp dport 22 accept
		tcp dport { 80, 443 } accept
		limit rate 5/minute log prefix "dropped: " level info
	}
}
`,
  router: `#!/usr/sbin/nft -f
# «A router with a web server behind it|En router med en webbserver bakom sig»
define WAN = eth0
define LAN = lan0
define WEB = 10.0.0.5

table inet filter
delete table inet filter
table ip nat
delete table ip nat

table inet filter {
	chain input {
${BASE_INPUT}
		ct state vmap { established : accept, related : accept, invalid : drop }
		iifname "lo" accept
		meta l4proto { icmp, ipv6-icmp } accept
		iifname $LAN tcp dport 22 accept
		iifname $LAN udp dport { 53, 67 } accept
	}

	chain forward {
		type filter hook forward priority filter; policy drop;
		ct state vmap { established : accept, related : accept, invalid : drop }
		meta l4proto ipv6-icmp accept
		iifname $LAN oifname $WAN accept
		iifname $WAN ip daddr $WEB tcp dport 80 accept
	}
}

table ip nat {
	chain prerouting {
		type nat hook prerouting priority dstnat; policy accept;
		iifname $WAN tcp dport 8080 dnat to $WEB:80
	}
	chain postrouting {
		type nat hook postrouting priority srcnat; policy accept;
		oifname $WAN masquerade
	}
}
`,
  unknown: `#!/usr/sbin/nft -f
# «Right for nft, but more than this page follows: see what it says|Rätt för nft, men mer än sidan följer: se vad den svarar»
table inet filter
delete table inet filter

table inet filter {
	chain prerouting {
		type filter hook prerouting priority raw; policy accept;
		fib saddr . iif oif missing drop
	}
	chain input {
${BASE_INPUT}
		ct state established,related accept
		iifname "lo" accept
		meta l4proto { icmp, ipv6-icmp } accept
		tcp dport 22 meta hour "08:00"-"17:00" accept
		tcp dport 443 accept
	}
}
`,
  broken: `#!/usr/sbin/nft -f
# «Five mistakes that nft refuses|Fem fel som nft vägrar»
table inet filter
delete table inet filter

table inet filter {
	chain input {
		type filter hook input priority filter; policy deny;
		ct state established,related accept
		iifname lo acept
		tcp dport 80, 443 accept
		tcp dport 22 ip saddr 198.51.100.300 accept
		tcp dport 8443 jump webb
	}

	chain web {
		accept
	}
}
`,
};
export const EXAMPLE_IDS = Object.freeze(Object.keys(TEXTS));
export const DEFAULT_EXAMPLE = "web";
export const isExample = (id) => typeof id === "string" && Object.hasOwn(TEXTS, id);

/** The text of an example in a language. */
export const exampleText = (id, lang) => TEXTS[id].replace(/«([^|»]*)\|([^»]*)»/g, (_, en, sv) => (lang === "sv" ? sv : en));
/** The id of the example a text is, or null if it is the reader's own. */
export const exampleOf = (text) => EXAMPLE_IDS.find((id) => exampleText(id, "en") === text || exampleText(id, "sv") === text) ?? null;
