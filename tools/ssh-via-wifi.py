#!/usr/bin/env python3
# SSH ProxyCommand for macOS: connects over Wi-Fi (en0) even when a VPN captures LAN routes.
# Usage: ssh -o ProxyCommand="python3 tools/ssh-via-wifi.py 192.168.1.12 22" viola@hydrant.local
import socket, sys, os, select
host, port = sys.argv[1], int(sys.argv[2])
s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
s.setsockopt(socket.IPPROTO_IP, 25, socket.if_nametoindex("en0"))  # IP_BOUND_IF
s.connect((host, port))
while True:
    r, _, _ = select.select([0, s], [], [])
    if 0 in r:
        d = os.read(0, 65536)
        if not d: s.shutdown(socket.SHUT_WR)
        else: s.sendall(d)
    if s in r:
        d = s.recv(65536)
        if not d: break
        os.write(1, d)
