# TLS 1.3 step by step

Shows how HTTPS agrees on secret keys, with real cryptography in the browser through Web Crypto.

## What it computes

- **Key exchange:** ephemeral ECDHE key pairs on P-256. Both sides compute the shared secret, and you see that it is the same.
- **Key schedule:** HKDF-Extract and HKDF-Expand-Label with the RFC 8446 labels (`derived`, `c hs traffic`, `s hs traffic`, `finished`, `c ap traffic`, `s ap traffic`) over a running transcript hash.
- **Server identity:** a demo CA signs the server certificate (ECDSA P-256), and CertificateVerify signs the transcript with the server's key. The client checks both.
- **Encryption:** Finished HMACs on both sides, then AES-128-GCM records with per-record nonces (IV XOR sequence number).
- **Eavesdropper:** an optional panel shows what someone on the network sees.
- **Man-in-the-middle:** swaps the key share and presents a certificate from "Mallory CA". The certificate check fails and the handshake is aborted.

## Simplifications

Messages are encoded as JSON instead of real TLS bytes, and there is a single cipher suite. Every key and check is still computed for real.
