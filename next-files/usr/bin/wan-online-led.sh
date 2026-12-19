#!/bin/sh
# 仅在状态变化时写 LED，探测到任何公网 DNS 可达即视为在线
# MF 的 WAN_ONLINE 灯: led-1 (GPIO7)，sysfs 名以实机 ls /sys/class/leds/ 为准
LED=""
for d in /sys/class/leds/green:wan-online /sys/class/leds/*wan-online* /sys/class/leds/*wan_online*; do
  [ -d "$d" ] && LED="$d" && break
done
[ -n "$LED" ] || exit 0
ok=0
if ip route 2>/dev/null | grep -q '^default'; then
  ping -c 1 -W 2 -q 223.5.5.5 >/dev/null 2>&1 && ok=1
fi
cur=$(cat "$LED/brightness" 2>/dev/null || echo 0)
case "$ok:$cur" in
  1:0) echo 1 > "$LED/brightness"; logger -t wan-led online ;;
  0:1) echo 0 > "$LED/brightness"; logger -t wan-led offline ;;
esac
