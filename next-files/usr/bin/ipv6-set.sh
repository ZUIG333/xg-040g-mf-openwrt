#!/bin/sh
# IPv6 开关：内核始终支持 IPv6；默认关闭（LAN 无 ULA/RA/DHCPv6，无 wan6）
# 用法: ipv6-set.sh on | off | status
#  on  : 恢复 LAN ULA(fd45:317e:bf5f::/48) + RA/DHCPv6 + wan6(dhcpv6，共用 lan4)
#  off : 删除 ULA、关闭 RA/DHCPv6、删除 wan6
# 依赖: odhcp6c（已编入固件）用于 wan6；dnsmasq-full 提供 LAN RA/DHCPv6
case "$1" in
on)
  uci set network.globals.ula_prefix='fd45:317e:bf5f::/48'
  uci set network.wan6=interface
  uci set network.wan6.device='lan4'
  uci set network.wan6.proto='dhcpv6'
  uci set dhcp.lan.ra='server'
  uci set dhcp.lan.dhcpv6='server'
  uci -q delete dhcp.lan.ndp
  uci commit network
  uci commit dhcp
  /etc/init.d/network reload
  /etc/init.d/dnsmasq restart
  echo "IPv6 enabled: LAN ULA + RA/DHCPv6, wan6=dhcpv6 on lan4"
  ;;
off)
  uci -q delete network.wan6
  uci -q delete network.globals.ula_prefix
  uci set dhcp.lan.ra='disabled'
  uci set dhcp.lan.dhcpv6='disabled'
  uci set dhcp.lan.ndp='disabled'
  uci commit network
  uci commit dhcp
  /etc/init.d/network reload
  /etc/init.d/dnsmasq restart
  # network reload 不会主动移除已存在的 ULA 地址，这里立即清掉（下次启动不会再生成）
  for a in $(ip -6 -o addr show dev br-lan scope global 2>/dev/null | awk '{print $4}'); do
    ip -6 addr del "$a" dev br-lan 2>/dev/null
  done
  echo "IPv6 disabled on LAN/WAN (kernel IPv6 support retained)"
  ;;
status)
  echo "ula_prefix=$(uci -q get network.globals.ula_prefix)"
  echo "lan.ra=$(uci -q get dhcp.lan.ra) lan.dhcpv6=$(uci -q get dhcp.lan.dhcpv6) lan.ndp=$(uci -q get dhcp.lan.ndp)"
  echo "wan6=$(uci -q get network.wan6.proto)"
  ;;
*)
  echo "usage: $0 on|off|status"
  exit 1
  ;;
esac
