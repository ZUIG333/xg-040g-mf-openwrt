# XG-040G-MF UBI OpenWrt 自编译仓库（r39457 / 6.18.67 + OpenClash + Argon）

> 2026-12-18 建立。本目录只含构建所需文件，不含凭据、镜像、日志。
> GitHub Actions 流水线；构建产物：`openwrt-airoha-an7583-nokia_xg-040g-mf-ubi-squashfs-sysupgrade.itb`（+ preloader/bl31/initramfs-recovery）。

## 锁点（不追新）

| 组件 | 版本 | 说明 |
|---|---|---|
| OpenWrt | commit `b7322004e906c668b195669b495a017eae85dd40`（snapshot r39457，内核 6.18.67，2026-12-17 08:20 CST） | 与官方 snapshot 同源；已含 MF 修复：热敏 402-06/07、RX ring 182、EN8811H LED 786、switch 端口 DTS、I2C 兼容 |
| luci-app-openclash | `v0.48.002` | 最新稳定；DEPENDS 自动拉 ruby/ruby-yaml/kmod-tun 等 |
| mihomo 核心 | `v1.19.35`（刷后单独放，**不编入**） | 与 0.48.002 默认 TUN stack `mips` 兼容（1.19.31+）；MD 也未编入 |
| luci-theme-argon | `v3.2.2` | 已内置 Argon Config；不再安装独立 luci-app-argon-config（3.0 起为空迁移包） |

## 目录

```
.github/workflows/build.yml          Actions 流水线
config/nokia_xg-040g-mf-ubi.config   .config 基线
patches/602-airoha-an7583-kernel-config.append   追加 7 个内核符号（无行号依赖，直接 >>）
scripts/apply_ramoops.py             ENABLE_RAMOOPS=true 时向 an7583.dtsi 插入 ramoops 节点
scripts/apply_thermal_fix.py         热敏 DTS 修复：chip_scu 绑定 an7583-chip-scu + #thermal-sensor-cells + 热区引用改 &chip_scu
next-files/                          状态页 UI + ACL + 5 个监测脚本
```

## 2026-12-18 上机后的修订（run 50098600391 首版实测）

首版镜像刷入实机（r39457 / 6.18.67）后验证：
- ✅ 正常：UBI/overlay 挂载、2.5G lan1(EN8811H) 加载、看门狗 timeout 30 可用（max_timeout 85）、LED `green:wan-online` 存在、`cpu-thermal` 的 cooling device（cpufreq-cpu0）已注册、fit 卷由 sysupgrade 按镜像大小重建（181 LEB=21.9 MiB；无固定上限，UBI 总 247.8 MiB）、0x9f000000-0x9f57ffff 为普通 System RAM（可放 ramoops）。
- ❌ **热敏驱动无设备可绑（已在本版修复）**：12-01 上游 93296dc4e8 把热敏驱动换成 upstream 版后 match 表为 `airoha,an7583-chip-scu`，而 an7583.dtsi 仍是 `airoha,en7581-chip-scu` + 子节点 `thermal` → /sys/class/thermal 无 thermal_zone*，95°C 降频/120°C 保护失效。修复见 scripts/apply_thermal_fix.py（保留 en7581-chip-scu 串供 pinctrl fallback 用；删除子节点、热区引用改 &chip_scu 0..2）。
- ✅ **USB xhci-mtk probe -22（已定位，本版 917 补丁修复）**：根因是 12-01 上游刷新 clk 补丁时，把 `916-phy-airoha-fix-AN7583-USB-SerDes-mode-setup.patch` 里的 `clk-en7523.c` 段弄丢了（只剩 phy 段）。`usb_add_hcd()` 先以 `PHY_MODE_USB_HOST_SS` 调 set_mode，失败后回退 `PHY_MODE_USB_HOST`；AN7583 U3 PHY（916 已接受 HOST）把它原样转给 SerDes PHY，而 `en7581_serdes_phy_set_mode()` 只接受 `USB_DEVICE / USB_DEVICE_SS`，返回 `-EINVAL` → `usb_add_hcd` 失败 → probe `-22`（与 dmesg 完全吻合：无 "xHCI Host Controller" 行）。`patches/917-airoha-serdes-accept-usb-host-modes.patch` 给 USB1/USB2 两个分支补上 `PHY_MODE_USB_HOST / PHY_MODE_USB_OTG`；已用 6.18.67 源码 + 16 个 clk 补丁按序重放验证可干净应用。刷后 `dmesg | grep xhci` 应出现 "xHCI Host Controller / new USB bus registered"，`lsusb` 可用。不影响软路由/OpenClash 用途。
- 本轮同时开启 `ENABLE_RAMOOPS=true`（0x9f000000，1 MiB）、`FIT_LIMIT_MB` 收紧到 24，并在构建后新增 DTB 断言（chip-scu 绑定 + 3 个 thermal-sensors + 95000 trip + ramoops）。

## 灯光（2026-12-18 用户确认：按 MD 逻辑）
- `/usr/bin/wan-online-led.sh`（已有）：有默认路由且 ping 通 223.5.5.5 → 点亮 `green:wan-online`，否则灭。
- `/etc/hotplug.d/iface/99-wan-online-led`：`INTERFACE=wan` 的 ifup/ifupdate/ifdown 时 `sleep 3` 后跑一次。
- `/etc/init.d/wan-online-led`（2026-12-19 起）：procd 常驻循环，每 5 分钟调用一次 `wan-online-led.sh`（替代原 crontab 条目——busybox crond 每次执行都会写一条 `cron.err` 日志，每天 288 条占满日志环）。`/etc/crontabs/root` 不再有活动条目。
- `/etc/rc.local`：开机跑一次 + 服务未启用时兜底 `enable`。MF 看门狗 max 85s 无需 MD 的 20s 降级，故未写 ubus watchdog。
- 其它灯（green:wan / red:wan / green:power）不改：power 默认亮，其余 trigger=none（与 MD 一致）。

## 2026-12-19 加固与整理（下版镜像生效；设备端已同步）

- `next-files/etc/uci-defaults/99-xg-mf-harden`：只监听 LAN 侧，缩小暴露面（root 仍为空密码）
  - dropbear `DirectInterface='lan'`（SO_BINDTODEVICE 绑 br-lan，不再监听 WAN）
  - uhttpd `listen_http/listen_https` 仅 `192.168.5.1:80/443`（**唯一保留的个人化设置：后台管理地址**）
  - dnsmasq `notinterface='wan'`（只监听 lo 与 br-lan，不再监听 WAN IP:53）
- `next-files/etc/uci-defaults/99-xg-mf-openclash-overwrite`：首启给 OpenClash 覆写脚本追加两条 `ruby_edit`
  - 规则集 `oc-cn-domain` 刷新间隔 12h → 24h
  - 关闭 mihomo 内置 NTP（`time.apple.com` 在 fake-ip 下解析为 198.18.x.x，每 30 分钟告警 `Sync time failed`；系统 busybox ntpd 已正常同步）
  - 注意：OpenClash 0.48.002 的覆写安全校验不认 Ruby 3.4 的 `:INTEGER` 节点，数值参数须写成 `'86400'.to_i`
- `next-files/etc/init.d/wan-online-led` + `99-xg-mf-wanled`：procd 周期检测服务（每 5 分钟），替换 crontab 条目。
- **隐私**：本仓库不含任何凭据/节点/密码/内网地址；`/etc/openclash` 不编入镜像；刷机后 mihomo 核心与节点配置需自行放置。

## USB 网卡驱动（2026-12-19 二轮调研定稿：17 个包）

首版镜像内置 13 个 USB 网卡包（usbnet + rtl8152 / asix / ax88179 / aqc111 / cdc-ether / cdc-ncm / rndis / dm9601 / smsc95xx / sr9700 / lan78xx / ipheth），上机 `lsmod` 全部加载。
二轮复核后：**补 5 个、移除 1 个（aqc111）、回移植 1 个 usbnet 修复** → 共 17 个包（基础 usbnet + 11 常用 + 5 补齐）。新增 5 个（mainline、纯模块、无新依赖，约 70KB 未压缩）：

| 新增包 | 模块 | 覆盖芯片 |
|---|---|---|
| kmod-usb-net-cdc-eem | cdc_eem | CDC Ethernet Emulation Model 设备 |
| kmod-usb-net-cdc-subset | cdc_subset | 非标准 CDC 设备（厂商私有子集） |
| kmod-usb-net-mcs7830 | mcs7830 | MOSCHIP MCS7830/7832 USB 10/100 网卡 |
| kmod-usb-net-smsc75xx | smsc75xx | SMSC LAN7500/7515 USB 千兆网卡/扩展坞 |
| kmod-usb-net-rtl8150 | rtl8150 | 老式 Realtek RTL8150 USB 10/100 网卡 |

**移除 `kmod-usb-net-aqc111`**（AQC111U/AQC112U 5G USB 网卡，如 QNAP QNA-UC5G1T）：用途极窄、社区反馈过热/大流量后掉线（需私有 flag 才稳），2026-11-17 的端序/克隆 skb 修正仍在 net-next 未进稳定版；MF 双核 A53 也跑不动 5G。workflow 已加禁选断言。

**保留 `kmod-usb-net-asix-ax88179`**：AX88179/AX88178A 极常见。论坛「AX88179B 识别不建接口」案例已查明原因——AX88179B 默认走 USB 配置 #2 = CDC-NCM（`cdc_ncm` 驱动），该用户的自定义镜像没装 `cdc_ncm`；24.10.5 正常正是因为它用了 `cdc_ncm`。本固件同时含 `cdc_ncm` + `cdc_ether`，AX88179A/B 可直接用（vendor 模式 #1 由 `ax88179_178a` 接管）；上游 net-next 正给 `ax88179_178a` 加 AX88179A 原生支持。

**usbnet 核心（必选，所有 USB 网卡依赖）**：2026-12-02 报告的 `set_rx_mode()` 竞态（USB 网卡桥接入 br-lan 后重插/开机时 promisc 更新可能丢失）已在 2026-12-10 合入 netdev/net main（`90184cf628a9`，Cc stable），但**不在 6.18.67**。本仓库 `patches/918-usbnet-fix-lost-rx-mode-updates.patch` 已按 6.18.67 源码重基（仅第 3 处上下文 `test_bit (` 空格差异），workflow 构建前 `patch --dry-run` 校验；本地对 v6.18.67 原版 `usbnet.c` 干跑通过。

明确不编入：USB 串口（ch341/cp210x/pl2303/ftdi）、WWAN 模块（qmi-wwan/cdc-mbim/hso/huawei-cdc-ncm/sierrawireless）、已淘汰的 USB1.1 网卡（pegasus/kaweth/kalmia/pl/usb-net2280）、NTFS/UAS。

调研要点（2026-12-19 检索）：
- r8152：OpenWrt generic 补丁自带 RTL8153C/D、RTL8156A/B（2.5G）支持（2022 年 commit 210c534c 起对所有 target 生效）；本机 r8152.ko 含 8156 字串。
- r8152 CVE-2026-23188（suspend/resume 死锁）影响 6.13–6.18.9，已在 6.18.10 修复；本锁点 6.18.67 不受影响（且设备无 suspend）。
- 已知未合入项：2026-12-02/03 提交的 usbnet `set_rx_mode()` 竞态修复（影响“USB 网卡桥接入 br-lan 时 promisc 更新丢失”）尚未进入 6.18.67；暂不回移植（补丁仍在 net 评审队列），如遇桥下不通可临时 `ip link set dev <if> promisc on`。
- AX88179B（0b95:1790）的“识别不建接口”案例结论：该自定义镜像缺 `cdc_ncm`（设备默认配置 #2 为 CDC-NCM）；本固件含 cdc_ncm/cdc_ether，无此问题。
- 本锁点 generic backport 还自带 r8152 的 RTL8157(5G)/2500baseT EEE 等新补丁（`740-747-*`），r8152 维护活跃。
- 手机 USB 共享网络：安卓（rndis_host/cdc_ncm）与 iPhone（ipheth）驱动首版已在，无需新增。

## 与 MD 版的关键差异

1. 目标：`airoha/an7583`，`CONFIG_TARGET_airoha_an7583_DEVICE_nokia_xg-040g-mf-ubi=y`；不需要 600 SkyHigh 补丁（MF 是 GigaDevice，且 6.18 驱动自带 GD5F2GM7UExxG）。
2. 602 改为“追加”而非 diff 补丁 —— an7583/config-6.18 行号与 an7581 不同，追加无上下文风险。
3. 601 改为 `scripts/apply_ramoops.py` 幂等插入，且由 env `ENABLE_RAMOOPS` 门控，**默认关闭**（0x9f000000 先在 MF 实机 /proc/iomem 确认）。
4. 镜像阈值 `FIT_LIMIT_MB=40` 为占位，待 ubinfo 实测 fit 卷 data_bytes 后收紧。
5. 删包：e2fsprogs、kmod-usb-storage-uas、odhcp6c、odhcpd-ipv6only（均显式 not set 并断言）；USB 网卡驱动 11 个、nano 等全部保留。
6. 不装 luci-app-argon-config；断言 ruby、ruby-yaml 存在，断言被删包不存在。
7. 不编入 mihomo 核心：workflow 断言 `openwrt/files/etc/openclash` 不存在。
8. `owrt-health.sh` 温度列按 MF 温区语义改为 bandgap/GbE/die；`wan-online-led.sh` LED 名兜底查找。

## 刷后

- **首启默认（已编进镜像，`next-files/etc/uci-defaults/99-xg-mf-network`）**：**lan4（千兆交换口）= WAN**（DHCP 客户端；不用 2.5G lan1 做 WAN，避开 EN8811H 的线材敏感/偶发问题）；lan1(2.5G) / lan2 / lan3 组成 br-lan；管理地址 **192.168.5.1/24**（PC/LAN 口接 lan1-3，DHCP 可自动拿 192.168.5.x 或静态设 192.168.5.2/24）。r39457 默认 `02_network` 把 4 口全放 br-lan 且无 wan 段，脚本显式 `uci set network.wan=interface` 再设 device/proto；首启后脚本自动删除。
- **2026-12-18 修正记录**：run 50250038428 镜像里的旧脚本按 r36282 结构写（假设 wan 已存在），在 r39457 上 wan 段不存在导致 set 静默失败 → 无 WAN 接口；已在上机时手工补 wan 并把默认改为 lan4=WAN（用户决定），本仓库脚本已同步修正。
- **root 密码默认空**（按要求先不设置）：SSH `root@192.168.5.1` 空密码可登；要设密码：`ssh root@192.168.5.1 passwd`（LuCI 登录若提示需先设密码，同样先在 SSH 设好即可）。
- OpenClash 核心（不编入，刷后手动放）：把 `mihomo-linux-arm64-v1.19.35.gz` 解压为 `clash_meta` 放到 `/etc/openclash/core/clash_meta`（chmod 755），或在 LuCI「版本更新」下载；**不要**在「配置管理」页上传内核文件（v0.48.002 已知 bug #5352）。若日志报 `invalid tun stack`，把协议栈改 `mixed`（issue #5361；1.19.35 已支持 mips，无需改）。
- 看门狗：实测 MF `ubus call system watchdog` timeout 30 可接受、max_timeout 85（不同于 MD 的 28s 上限），无需 rc.local 降级。

## 已知风险与对策（2026-12-18 二轮全网检索）

- **Argon v3.2.2 的依赖被 defconfig 自动拉入**：`wget-ssl`、`coreutils`、`coreutils-timeout`、`flock`、`jsonfilter`、`ucode-mod-math`（v3.2.x 起为壁纸功能所需）。workflow 已加断言。
- **NAND/SNFI 长期稳定性**：恩山 2026-11-21 帖反馈 MD（SkyHigh 颗粒）长期运行偶发位翻转，指向 Airoha SNFI 控制器 dirmap/连续读的驱动缺陷。本快照已含 `029-05…029-15` 系列 spi-airoha/SNFI 修复（含 0xff 填充写入、dirmap 统一等）；MF 为 GigaDevice GD5F2GM7UE 且开源驱动自带支持；仍需上机看 dmesg/UBI 告警、保留整片备份。
- **性能预期**：社区反馈主线内核版 2.5G 口实测约 1.2Gbps、千兆转发吃单核约 40%（AI 适配版的另一套 build）；NPU/flow-offload 是否能跑满以实机 iperf3 为准，不作为承诺。
- **OpenClash v0.48.002 两个已知 bug**：#5361 TUN 默认 stack=mips 与旧内核不兼容（v1.19.35 内核已支持 mips，无需改）；#5352 不要在配置管理页上传内核文件。
- **MD 的 I2C / MDIO reset 修复**（12-02、12-10）已在本锁点内。

## 构建

push 到 GitHub 仓库 main，或 Actions → Build XG-040G-MF UBI → Run workflow。
校验链：.config 断言 → 内核符号断言 → fwtool supported_devices（`nokia,xg-040g-mf-ubi`）→ 体积 < FIT_LIMIT_MB → SHA256SUMS。
