#!/bin/sh
# XG-040G-MF (AN7583) 健康采样
# 温区: zone0=bandgap(cpu-thermal, 95C hot/120C crit), zone1=GbE, zone2=CPU die
D=/overlay/owrt-log
mkdir -p "$D" 2>/dev/null
f="$D/health.csv"
[ -f "$f" ] || echo "time,uptime_s,load1,memavail_kb,temp_bgp,temp_gbe,temp_die,conntrack,rx_drop,rpcd_rss,slab_kb" > "$f"
load=$(cut -d' ' -f1 /proc/loadavg)
up=$(cut -d. -f1 /proc/uptime)
mem=$(awk '/MemAvailable/{print $2}' /proc/meminfo)
slab=$(awk '/^Slab:/{print $2}' /proc/meminfo)
t0=$(( $(cat /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo 0) / 1000 ))
t1=$(( $(cat /sys/class/thermal/thermal_zone1/temp 2>/dev/null || echo 0) / 1000 ))
t2=$(( $(cat /sys/class/thermal/thermal_zone2/temp 2>/dev/null || echo 0) / 1000 ))
ct=$(cat /proc/sys/net/netfilter/nf_conntrack_count 2>/dev/null || echo 0)
rxd=$(awk -F: '/lan3/{gsub(/ /,"",$2); n=split($2,a," "); print a[4]+0}' /proc/net/dev)
p=$(pidof rpcd | awk '{print $1}')
rr=$(awk '/VmRSS/{print $2}' /proc/$p/status 2>/dev/null || echo 0)
echo "$(date '+%F %T'),$up,$load,$mem,$t0,$t1,$t2,$ct,$rxd,$rr,$slab" >> "$f"
sync
