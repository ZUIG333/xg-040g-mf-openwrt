#!/bin/sh
p=$(pidof rpcd | awk '{print $1}')
[ -n "$p" ] || exit 0
rss=$(awk '/VmRSS/{print $2}' /proc/$p/status 2>/dev/null)
[ -n "$rss" ] || exit 0
D=/overlay/owrt-log
mkdir -p "$D" 2>/dev/null
if [ "$rss" -gt 15000 ]; then
  echo "$(date '+%F %T') rpcd rss=${rss}kB -> restart" >> "$D/rpcd.log"
  /etc/init.d/rpcd restart
  sleep 2
  p2=$(pidof rpcd | awk '{print $1}')
  r2=$(awk '/VmRSS/{print $2}' /proc/$p2/status 2>/dev/null)
  echo "$(date '+%F %T') new rss=${r2}kB" >> "$D/rpcd.log"
fi
