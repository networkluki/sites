# Battleship P2P

Battleship played directly between two browsers over a WebRTC data channel. There is no game server.

## Connecting

- **Signalling:** the offer, with its ICE candidates, is compressed (deflate-raw) and encoded as base64url in a link (`#join=…`), and a QR code is drawn as well. The friend opens the link and sends back an answer code.
- **STUN:** Cloudflare's server (`stun:stun.cloudflare.com:3478`) finds each player's public address. There is no TURN server, so very strict NATs can fail; the page explains why.
- **What the page shows:** the ICE candidates it gathered and the kind of connection that was made.

## Fair play

At the start, each player sends a SHA-256 commitment of their ship layout plus a random salt. At the end, both reveal the layout and salt. Each side checks the hash and checks that every reported hit and miss matches the layout.

## Also included

- **Chat:** messages over the same data channel.
- **Computer opponent:** hunts on a checkerboard pattern, then targets around a hit.
