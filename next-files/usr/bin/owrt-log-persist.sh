#!/bin/sh
D=/overlay/owrt-log
mkdir -p "$D" 2>/dev/null
[ -f /tmp/owrt-log/dmesg.txt ] && cp -f /tmp/owrt-log/dmesg.txt "$D/dmesg.txt"
[ -f /tmp/owrt-log/messages.txt ] && tail -300 /tmp/owrt-log/messages.txt > "$D/messages.txt"
date '+%F %T' > "$D/beat.txt"
