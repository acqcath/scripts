#!/bin/sh
set -eu

redsocks -c /etc/redsocks.conf &
redsocks_pid=$!
sleep 1

iptables -t nat -N MATERIALIOUS_WARP 2>/dev/null || true
iptables -t nat -F MATERIALIOUS_WARP

for subnet in \
  0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 \
  169.254.0.0/16 172.16.0.0/12 192.168.0.0/16 198.18.0.0/15 \
  224.0.0.0/4 240.0.0.0/4
do
  iptables -t nat -A MATERIALIOUS_WARP -d "$subnet" -j RETURN
done

iptables -t nat -A MATERIALIOUS_WARP -p tcp -j REDIRECT --to-ports 12345
iptables -t nat -C OUTPUT -p tcp -j MATERIALIOUS_WARP 2>/dev/null || \
  iptables -t nat -A OUTPUT -p tcp -j MATERIALIOUS_WARP

wait "$redsocks_pid"

