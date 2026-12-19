#!/bin/sh
# 2026-12-19 按用户要求：WAN_ONLINE 灯(green:wan-online)改为常亮，不再随 WAN 在线状态变化。
# 开机 rc.local、每 5 分钟 cron、WAN hotplug 都会调用本脚本，保证常亮状态持久。
LED=""
for d in /sys/class/leds/green:wan-online /sys/class/leds/*wan-online* /sys/class/leds/*wan_online*; do
  [ -d "$d" ] && LED="$d" && break
done
[ -n "$LED" ] || exit 0
echo default-on > "$LED/trigger" 2>/dev/null
echo 1 > "$LED/brightness" 2>/dev/null
exit 0
