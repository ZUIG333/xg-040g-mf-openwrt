#!/usr/bin/env python3
"""向 an7583.dtsi 的 reserved-memory 追加 ramoops 节点（幂等）。

用法: python3 apply_ramoops.py <path/to/an7583.dtsi>

在 qdma1_buf 节点结束后插入 ramoops@9f000000。
注意：地址 0x9f000000 必须先在 MF 实机上用 /proc/iomem 确认空闲（MD 的空闲段，MF 未验证）。
"""
import sys

ANCHOR = "qdma1_buf: qdma1-buf@89000000"
NODE = (
    "\n"
    "\t\tramoops@9f000000 {\n"
    "\t\t\tcompatible = \"ramoops\";\n"
    "\t\t\treg = <0x0 0x9f000000 0x0 0x100000>;\n"
    "\t\t\trecord-size = <0x20000>;\n"
    "\t\t\tconsole-size = <0x40000>;\n"
    "\t\t\tpmsg-size = <0x10000>;\n"
    "\t\t\tno-map;\n"
    "\t\t};\n"
)


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: apply_ramoops.py <an7583.dtsi>", file=sys.stderr)
        return 2
    path = sys.argv[1]
    with open(path, "r", encoding="utf-8") as f:
        text = f.read()
    if "ramoops@9f000000" in text:
        print("ramoops@9f000000 already present -> skip")
        return 0
    i = text.find(ANCHOR)
    if i < 0:
        print("ERROR: anchor not found: " + ANCHOR, file=sys.stderr)
        return 1
    j = text.find("};", i)
    if j < 0:
        print("ERROR: closing brace not found after anchor", file=sys.stderr)
        return 1
    new_text = text[: j + 2] + "\n" + NODE.strip("\n") + text[j + 2:]
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(new_text)
    print("inserted ramoops@9f000000 after qdma1_buf")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
