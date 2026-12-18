#!/usr/bin/env python3
"""Bind the AN7583 thermal driver on XG-040G-MF (snapshot r39457 / kernel 6.18.67).

Verified on real MF hardware (2026-12-18):
  /sys/class/thermal has only cooling_device0, no thermal_zone* at all.
  Root cause: since upstream commit 93296dc4e8 (2026-12-01, "replace thermal
  patch with upstream version") drivers/thermal/airoha_thermal.c matches
  "airoha,an7583-chip-scu" and reads the regmap of dev->of_node, while
  target/linux/airoha/dts/an7583.dtsi still declares the chip-scu node as
  "airoha,en7581-chip-scu" and puts the sensor provider on a child node
  (compatible "airoha,an7583-thermal").  The driver registers but never binds,
  so the 95 C hot trip (cpu cooling) and the 120 C critical trip are dead.

DTS-only fix (keeps every existing consumer working):
  - chip_scu compatible =
        "airoha,an7583-chip-scu", "airoha,en7581-chip-scu", "syscon";
      * "airoha,an7583-chip-scu" (first) -> airoha-thermal driver binds to the
        syscon node and uses its regmap (device_node_to_regmap(dev->of_node));
      * "airoha,en7581-chip-scu" is kept because pinctrl-airoha falls back to
        syscon_regmap_lookup_by_compatible("airoha,en7581-chip-scu")
        (the pinctrl node has no "airoha,chip-scu" phandle property);
      * "syscon" for of_syscon_register() and all phandle users
        (scuclk's "airoha,chip-scu = <&chip_scu>").
  - move "#thermal-sensor-cells = <1>" onto chip_scu and drop the child
    "thermal" node (nothing binds to it anymore);
  - thermal-zones use <&chip_scu 0/1/2> instead of <&thermal 0/1/2>
    (sensor 0 bandgap / 1 GbE / 2 CPU die, as documented in the file).

Idempotent: exits 0 when the file is already patched.
"""
import pathlib
import sys

OLD_BLOCK = (
    '\t\tchip_scu: syscon@1fa20000 {\n'
    '\t\t\tcompatible = "airoha,en7581-chip-scu", "syscon", "simple-mfd";\n'
    '\t\t\treg = <0x0 0x1fa20000 0x0 0x388>;\n'
    '\n'
    '\t\t\tthermal: thermal {\n'
    '\t\t\t\tcompatible = "airoha,an7583-thermal";\n'
    '\n'
    '\t\t\t\t/* Sensor: 0 bandgap, 1 GbE, 2 CPU die */\n'
    '\t\t\t\t#thermal-sensor-cells = <1>;\n'
    '\t\t\t};\n'
    '\t\t};\n'
)

NEW_BLOCK = (
    '\t\tchip_scu: syscon@1fa20000 {\n'
    '\t\t\tcompatible = "airoha,an7583-chip-scu", "airoha,en7581-chip-scu", "syscon";\n'
    '\t\t\treg = <0x0 0x1fa20000 0x0 0x388>;\n'
    '\t\t\t/* Sensor: 0 bandgap, 1 GbE, 2 CPU die (provider for thermal-zones) */\n'
    '\t\t\t#thermal-sensor-cells = <1>;\n'
    '\t\t};\n'
)


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: apply_thermal_fix.py <path/to/an7583.dtsi>", file=sys.stderr)
        return 2
    p = pathlib.Path(sys.argv[1])
    src = p.read_text(encoding="utf-8")

    if 'compatible = "airoha,an7583-chip-scu", "airoha,en7581-chip-scu", "syscon";' in src:
        print("already patched:", p)
        return 0

    if src.count(OLD_BLOCK) != 1:
        print("ERROR: chip_scu block not found exactly once in", p, file=sys.stderr)
        return 1
    src = src.replace(OLD_BLOCK, NEW_BLOCK)

    for n in (0, 1, 2):
        old = f"thermal-sensors = <&thermal {n}>;"
        new = f"thermal-sensors = <&chip_scu {n}>;"
        if src.count(old) != 1:
            print(f"ERROR: expected one {old!r}", file=sys.stderr)
            return 1
        src = src.replace(old, new)

    if "&thermal " in src or "thermal: thermal" in src:
        print("ERROR: stale &thermal reference remains", file=sys.stderr)
        return 1
    if src.count("thermal-sensors = <&chip_scu ") != 3:
        print("ERROR: expected 3 chip_scu thermal zones", file=sys.stderr)
        return 1

    p.write_text(src, encoding="utf-8")
    print("patched:", p)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
