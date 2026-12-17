#!/bin/sh
T=/tmp/owrt-log
mkdir -p "$T"
dmesg > "$T/dmesg.tmp" 2>/dev/null && mv -f "$T/dmesg.tmp" "$T/dmesg.txt"
logread > "$T/messages.tmp" 2>/dev/null && mv -f "$T/messages.tmp" "$T/messages.txt"
date '+%F %T' > "$T/beat.txt"
