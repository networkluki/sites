# Mail detective

Paste the headers of an e-mail to see where it came from and whether the sender can be trusted.

## What it does

The headers are analysed in the browser:

- **Route:** the `Received` chain, read from the bottom up, with the delay between hops.
- **Sender:** `From`, `Reply-To`, `Return-Path` and the subject (RFC 2047 encoded words are decoded).
- **Checks:** the SPF, DKIM and DMARC results from `Authentication-Results`, and whether they align with the From domain.
- **Warning signs:**
  - a brand in the display name that does not match the domain
  - Reply-To pointing to a different domain
  - look-alike or punycode domains
  - urgent wording in the subject
  - mass mailers such as PHPMailer
  - risky top-level domains

## Live DNS checks

Over DNS-over-HTTPS (Cloudflare), the page looks up:

- the SPF record
- the DMARC policy
- the DKIM key named in the signature (an empty key means it has been revoked)
- the MX records

Only these DNS lookups leave the browser.

## Examples

The genuine example uses github.com's real DNS records, so the live checks show real results. The phishing example only uses reserved `.example` domains, which do not exist in DNS.
