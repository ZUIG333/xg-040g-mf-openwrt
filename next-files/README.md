# next-files — 写入固件 files/ 的文件（XG-040G-MF，2026-12-18）

由 workflow 的 “Install custom files (UI + scripts only)” 步按名复制，不整体拷贝。

| 本目录 | 固件内路径 | 权限 |
|---|---|---|
| www/luci-static/resources/view/status/include/10_system.js | /www/luci-static/resources/view/status/include/10_system.js | 644 |
| usr/share/rpcd/acl.d/luci-mod-status-index.json | /usr/share/rpcd/acl.d/luci-mod-status-index.json | 644 |
| usr/bin/owrt-health.sh | /usr/bin/owrt-health.sh | 755 |
| usr/bin/owrt-log-snap.sh | /usr/bin/owrt-log-snap.sh | 755 |
| usr/bin/owrt-log-persist.sh | /usr/bin/owrt-log-persist.sh | 755 |
| usr/bin/rpcd-guard.sh | /usr/bin/rpcd-guard.sh | 755 |
| usr/bin/wan-online-led.sh | /usr/bin/wan-online-led.sh | 755 |

与 MD 版的差异：
- `owrt-health.sh`：温区按 MF 实际语义修正 —— zone0=bandgap（cpu-thermal 保护 trip 所在）、zone1=GbE、zone2=CPU die；列名 temp_cpu,temp_die → temp_bgp,temp_gbe,temp_die。上机后用 `/sys/class/thermal/thermal_zone*/type` 确认。
- `wan-online-led.sh`：LED 名按 `green:wan-online` 优先、`*wan-online*`/`*wan_online*` 兜底查找；MF 的 WAN_ONLINE 灯为 led-1(GPIO7)，sysfs 实机确认。
- 不带 20_memory.js / status/index.js；不带旧温度 CGI/菜单；不带 version 后缀；不含任何 uci-defaults 站点配置（192.168.5.1 / LAN1=WAN 待上机看到默认 /etc/config/network 后再单独写）。
- 未编入 mihomo 核心：刷后在路由器上单独放入 /etc/openclash/core/clash_meta（chmod 755）。
