#!/bin/sh
set -e

tailscaled --tun=userspace-networking --socks5-server=127.0.0.1:1055 --state=mem: &
until tailscale up --authkey="${TS_AUTHKEY}" --hostname=igmetrix-render; do
  sleep 1
done

socat TCP-LISTEN:5432,fork,reuseaddr SOCKS5-CONNECT:100.115.136.62:5432,socksport=1055 &

exec java -jar /app/app.jar

