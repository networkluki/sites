# Internet map (BGP)

Search for an IP address, a domain, an AS number or a company, and see who owns that part of the internet.

## What it shows

- **Owner:** the AS (autonomous system) that announces the address, its holder, registration country and neighbour count.
- **Paths:** the AS paths that RIPE RIS collectors around the world see to the address block, as a layered graph. The collector in Stockholm (RRC07) is picked by default.
- **Neighbours:** upstream networks (providers and peers) and downstream networks (customers), with names.
- **Address blocks:** the prefixes the AS announces, with the total number of IPv4 addresses.

## How it works

- **Data:** comes from the RIPEstat Data API: `network-info`, `as-overview`, `asn-neighbours`, `announced-prefixes`, `looking-glass`, `rir-stats-country` and `searchcomplete`. All of them allow CORS and need no key.
- **Domains:** are resolved with DNS-over-HTTPS (Cloudflare).
- **Speed:** each section loads on its own, so very large networks (such as Amazon) still show quickly.
- **Security:** a Content-Security-Policy limits network calls to these two services, and everything is escaped before it is shown.
