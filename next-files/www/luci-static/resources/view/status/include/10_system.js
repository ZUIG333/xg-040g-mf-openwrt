'use strict';
'require baseclass';
'require fs';
'require rpc';
'require uci';

var callGetUnixtime = rpc.declare({ object: 'luci', method: 'getUnixtime', expect: { result: 0 } });
var callLuciVersion = rpc.declare({ object: 'luci', method: 'getVersion' });
var callSystemBoard = rpc.declare({ object: 'system', method: 'board' });
var callSystemInfo = rpc.declare({ object: 'system', method: 'info' });
var callNetworkDump = rpc.declare({ object: 'network.interface', method: 'dump', expect: { interface: [] } });
var callGetMountPoints = rpc.declare({ object: 'luci', method: 'getMountPoints', expect: { result: [] } });

var lastStat = null;

function parseStat(s) {
	var line = (s || '').split('\n')[0] || '';
	var p = line.trim().split(/\s+/);
	if (p.length < 5 || p[0] !== 'cpu')
		return null;
	var nums = [];
	for (var i = 1; i < p.length && i <= 10; i++)
		nums.push(parseInt(p[i]) || 0);
	var idle = (nums[3] || 0) + (nums[4] || 0);
	var total = 0;
	for (var j = 0; j < nums.length && j < 8; j++)
		total += nums[j];
	return [total, idle];
}

function parseCpus(s) {
	var t = (s || '').trim(), n = 0;
	if (!t)
		return null;
	t.split(',').forEach(function(part) {
		var m = part.match(/^(\d+)(?:-(\d+))?$/);
		if (m)
			n += m[2] ? (parseInt(m[2]) - parseInt(m[1]) + 1) : 1;
	});
	return n || null;
}

return baseclass.extend({
	title: _('System'),
	load: function() {
		return Promise.all([
			L.resolveDefault(callSystemBoard(), {}),
			L.resolveDefault(callSystemInfo(), {}),
			L.resolveDefault(callLuciVersion(), { revision: _('unknown version'), branch: 'LuCI' }),
			L.resolveDefault(callGetUnixtime(), 0),
			uci.load('system'),
			Promise.all([
				L.resolveDefault(fs.read('/sys/class/thermal/thermal_zone0/temp'), null),
				L.resolveDefault(fs.read('/proc/stat'), null),
				L.resolveDefault(fs.read('/sys/devices/system/cpu/online'), null)
			]),
			L.resolveDefault(callNetworkDump(), []),
			L.resolveDefault(callGetMountPoints(), [])
		]);
	},
	render: function(data) {
		var boardinfo = data[0], systeminfo = data[1], luciversion = data[2], unixtime = data[3], raw = data[5] || [];
		luciversion = luciversion.branch + ' ' + luciversion.revision;
		var datestr = null;
		if (unixtime) {
			var date = new Date(unixtime * 1000),
				zn = uci.get('system', '@system[0]', 'zonename')?.replaceAll(' ', '_') || 'UTC',
				ts = uci.get('system', '@system[0]', 'clock_timestyle') || 0,
				hc = uci.get('system', '@system[0]', 'clock_hourcycle') || 0;
			datestr = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: (ts == 0) ? 'long' : 'full', hourCycle: (hc == 0) ? undefined : hc, timeZone: zn }).format(date);
		}
		var t0 = (raw[0] != null) ? parseFloat(raw[0]) : null;
		var stat = parseStat(raw[1]);
		var cpus = parseCpus(raw[2]);
		var tempval = (t0 != null && !isNaN(t0)) ? (t0 / 1000).toFixed(1) + ' °C' : null;
		var usageval = null;
		if (stat) {
			if (lastStat) {
				var dt = stat[0] - lastStat[0], di = stat[1] - lastStat[1];
				if (dt > 0)
					usageval = (100 * (1 - di / dt)).toFixed(0) + '%';
			}
			lastStat = stat;
		}
		var archname = boardinfo.system;
		if (cpus)
			archname = archname + '（' + cpus + '核心）';
		var meminfo = L.isObject(systeminfo.memory) ? systeminfo.memory : {};
		var availstr = (meminfo.available != null) ? String.format('%1024.2mB', meminfo.available) : null;
		var freestr = (meminfo.free != null) ? String.format('%1024.2mB', meminfo.free) : null;
		var remstr = (availstr != null) ? availstr + (freestr != null ? '（空闲 ' + freestr + '）' : '') : (freestr || '?');
		var ifaces = Array.isArray(data[6]) ? data[6] : [];
		var wan = null;
		for (var wi = 0; wi < ifaces.length; wi++)
			if (ifaces[wi].interface === 'wan') { wan = ifaces[wi]; break; }
		var wanstr = '未连接';
		if (wan && wan.up) {
			var addr = null, gw = null;
			if (Array.isArray(wan['ipv4-address']) && wan['ipv4-address'].length)
				addr = wan['ipv4-address'][0].address + '/' + wan['ipv4-address'][0].mask;
			if (Array.isArray(wan.route))
				for (var ri = 0; ri < wan.route.length; ri++)
					if (wan.route[ri].target === '0.0.0.0' && wan.route[ri].mask === 0 && wan.route[ri].nexthop)
						gw = wan.route[ri].nexthop;
			wanstr = '已连接' + (addr ? ' · ' + addr : '') + (gw ? ' · 网关 ' + gw : '');
		}
		var mounts = Array.isArray(data[7]) ? data[7] : [];
		var usbmounts = [];
		for (var mi = 0; mi < mounts.length; mi++)
			if (typeof mounts[mi].mount === 'string' && mounts[mi].mount.indexOf('/mnt/') === 0) usbmounts.push(mounts[mi]);
		var usbstr = '未挂载';
		if (usbmounts.length) {
			var uavail = 0, unames = [], udisks = {};
			for (var ui = 0; ui < usbmounts.length; ui++) {
				uavail += (usbmounts[ui].avail || 0);
				unames.push(usbmounts[ui].mount);
				var dev = String(usbmounts[ui].device || '').replace(/^\/dev\//, '').replace(/\d+$/, '');
				udisks[dev || ('x' + ui)] = 1;
			}
			var ndisk = Object.keys(udisks).length;
			var ub = uavail / 1073741824;
			var usz = (ub >= 1 ? ub.toFixed(1) + ' GiB' : (uavail / 1048576).toFixed(1) + ' MiB');
			if (ndisk === 1 && unames.length === 1)
				usbstr = '已挂载 1 个 U 盘：' + unames[0] + '（' + usz + ' 可用）';
			else
				usbstr = '已挂载 ' + ndisk + ' 个 U 盘（' + unames.length + ' 个分区）：' + unames.join('、') + '（合计 ' + usz + ' 可用）';
		}
		var fields = [
			_('Hostname'), boardinfo.hostname,
			_('Model'), boardinfo.model,
			_('Architecture'), archname,
			_('Target Platform'), (L.isObject(boardinfo.release) ? boardinfo.release.target : ''),
			_('Firmware Version'), (L.isObject(boardinfo.release) ? boardinfo.release.description + ' / ' : '') + (luciversion || ''),
			_('Kernel Version'), boardinfo.kernel,
			_('Local Time'), datestr,
			_('Uptime'), systeminfo.uptime ? '%t'.format(systeminfo.uptime) : null,
			_('Load Average'), Array.isArray(systeminfo.load) ? '1分 %.2f · 5分 %.2f · 15分 %.2f'.format(systeminfo.load[0] / 65535.0, systeminfo.load[1] / 65535.0, systeminfo.load[2] / 65535.0) : null,
			_('CPU使用率/温度'), (usageval != null ? usageval : '?') + ' / ' + (tempval != null ? tempval : '?'),
			_('当前剩余可用内存'), remstr,
			_('WAN 状态'), wanstr,
			_('U 盘挂载'), usbstr
		];
		var table = E('table', { 'class': 'table' });
		for (var i = 0; i < fields.length; i += 2) {
			table.appendChild(E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left', 'width': '33%' }, [fields[i]]),
				E('td', { 'class': 'td left' }, [(fields[i + 1] != null) ? fields[i + 1] : '?'])
			]));
		}
		return table;
	}
});
