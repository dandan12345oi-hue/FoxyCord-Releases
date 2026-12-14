"""Add the compiled background components to an unsigned APK before zipalign."""
import argparse
import json
from pathlib import Path
import re
import shutil
import struct
import zipfile

STRING_POOL = 0x0001
XML = 0x0003
RESOURCE_MAP = 0x0180
START = 0x0102
END = 0x0103
NO_STRING = 0xFFFFFFFF
UTF8 = 1 << 8
SORTED = 1


def u16(data, pos):
    return struct.unpack_from("<H", data, pos)[0]


def u32(data, pos):
    return struct.unpack_from("<I", data, pos)[0]


def words(data):
    return [number for (number,) in struct.iter_unpack("<I", data)]


def pack_words(numbers):
    return b"".join(struct.pack("<I", number) for number in numbers)


def chunk(kind, header, payload):
    size = 8 + len(header) + len(payload)
    return struct.pack("<HHI", kind, 8 + len(header), size) + header + payload


def chunks(document):
    if u16(document, 0) != XML or u32(document, 4) != len(document):
        raise ValueError("Invalid binary Android manifest")
    pos = u16(document, 2)
    while pos < len(document):
        size = u32(document, pos + 4)
        if size < 8 or pos + size > len(document):
            raise ValueError("Invalid XML chunk length")
        yield document[pos:pos + size]
        pos += size


def read_length(data, pos, utf8):
    unit = 1 if utf8 else 2
    flag = 0x80 if utf8 else 0x8000
    first = int.from_bytes(data[pos:pos + unit], "little")
    pos += unit
    if first & flag:
        second = int.from_bytes(data[pos:pos + unit], "little")
        return ((first & (flag - 1)) * 2 * flag + second), pos + unit
    return first, pos


def write_length(length, utf8):
    unit = 1 if utf8 else 2
    flag = 0x80 if utf8 else 0x8000
    if length < flag:
        return length.to_bytes(unit, "little")
    return ((length // (flag * 2)) | flag).to_bytes(unit, "little") + (length % (flag * 2)).to_bytes(unit, "little")


class Strings:
    def __init__(self, data, resource_map):
        count, styles, self.flags, start, style_start = struct.unpack_from("<5I", data, 8)
        self.utf8 = bool(self.flags & UTF8)
        self.offsets = words(data[28:28 + 4 * count])
        self.style_offsets = data[28 + 4 * count:28 + 4 * (count + styles)]
        self.style_data = data[style_start:] if style_start else b""
        self.data = bytearray(data[start:style_start or len(data)])
        self.ids = words(resource_map[8:]) if resource_map is not None else []
        self.text = [self.decode(offset) for offset in self.offsets]
        self.indices = {(value, self.resource(i)): i for i, value in enumerate(self.text)}

    def decode(self, offset):
        count, pos = read_length(self.data, offset, self.utf8)
        if self.utf8:
            size, pos = read_length(self.data, pos, True)
            return self.data[pos:pos + size].decode("utf-8", errors="surrogatepass")
        return self.data[pos:pos + count * 2].decode("utf-16-le", errors="surrogatepass")

    def resource(self, index):
        return self.ids[index] if index < len(self.ids) else 0

    def import_index(self, src, index):
        if index == NO_STRING:
            return index
        value, resource = src.text[index], src.resource(index)
        key = (value, resource)
        if key in self.indices:
            return self.indices[key]
        index = len(self.offsets)
        self.indices[key] = index
        self.offsets.append(len(self.data))
        utf16 = value.encode("utf-16-le", errors="surrogatepass")
        self.data.extend(write_length(len(utf16) // 2, self.utf8))
        if self.utf8:
            utf8 = value.encode("utf-8", errors="surrogatepass")
            self.data.extend(write_length(len(utf8), True) + utf8 + b"\0")
        else:
            self.data.extend(utf16 + b"\0\0")
        if resource:
            self.ids.extend([0] * (index + 1 - len(self.ids)))
            self.ids[index] = resource
        self.flags &= ~SORTED
        return index

    def encode(self):
        offsets = pack_words(self.offsets) + self.style_offsets
        strings = bytes(self.data) + bytes(-len(self.data) % 4)
        start = 28 + len(offsets)
        header = struct.pack("<5I", len(self.offsets), len(self.style_offsets) // 4,
                             self.flags, start, start + len(strings) if self.style_data else 0)
        return (chunk(STRING_POOL, header, offsets + strings + self.style_data),
                chunk(RESOURCE_MAP, b"", pack_words(self.ids)))


class Manifest:
    def __init__(self, data):
        self.nodes = list(chunks(data))
        by_type = {u16(node, 0): node for node in self.nodes}
        self.strings = Strings(by_type[STRING_POOL], by_type.get(RESOURCE_MAP))

    def sections(self):
        stack = []
        sections = {}
        for index, node in enumerate(self.nodes):
            kind = u16(node, 0)
            if kind == START:
                stack.append((index, self.strings.text[u32(node, 20)]))
            elif kind == END:
                start, name = stack.pop()
                path = tuple(element for _, element in stack) + (name,)
                sections.setdefault(path, []).append((start, index))
        if stack:
            raise ValueError("Unclosed elements in Android manifest")
        return sections

    def permission(self, node):
        for offset in attributes(node):
            if self.strings.resource(u32(node, offset + 4)) == 0x01010003:
                index = u32(node, offset + 8)
                if index == NO_STRING and node[offset + 15] == 3:
                    index = u32(node, offset + 16)
                return self.strings.text[index]
        raise ValueError("Missing name on uses-permission")


def attributes(node):
    size, count = u16(node, 26), u16(node, 28)
    start = 16 + u16(node, 24)
    return range(start, start + count * size, size)


def remap(node, target, source):
    kind = u16(node, 0)
    if kind not in (START, END):
        raise ValueError("Unsupported chunk inside manifest fragment")
    result = bytearray(node)

    def index(offset):
        struct.pack_into("<I", result, offset, target.import_index(source, u32(node, offset)))

    for offset in (12, 16, 20):
        index(offset)
    if kind == START:
        for offset in attributes(node):
            for field in (0, 4, 8):
                index(offset + field)
            if node[offset + 15] == 3:  # TYPE_STRING
                index(offset + 16)
    return bytes(result)


def merge(base, supplement):
    original, addition = Manifest(base), Manifest(supplement)
    current, extra = original.sections(), addition.sections()
    (app_start, app_end), = current["manifest", "application"]
    permissions = ("manifest", "uses-permission")
    existing = {original.permission(original.nodes[start]) for start, _ in current[permissions]}
    before_app = [
        node for start, end in extra.get(permissions, [])
        if addition.permission(addition.nodes[start]) not in existing
        for node in addition.nodes[start:end + 1]
    ]
    in_app = [
        node for name in ("activity", "service")
        for start, end in extra.get(("manifest", "application", name), [])
        for node in addition.nodes[start:end + 1]
    ]
    before_app = [remap(node, original.strings, addition.strings) for node in before_app]
    in_app = [remap(node, original.strings, addition.strings) for node in in_app]
    pool, resource_map = original.strings.encode()
    nodes = []
    for index, node in enumerate(original.nodes):
        if index == app_start:
            nodes.extend(before_app)
        if index == app_end:
            nodes.extend(in_app)
        kind = u16(node, 0)
        if kind == STRING_POOL:
            nodes.extend((pool, resource_map))
        elif kind != RESOURCE_MAP:
            nodes.append(node)
    return chunk(XML, b"", b"".join(nodes))


def repack(base, fragment, dex, output, plugins=None, loader=None):
    with zipfile.ZipFile(base) as archive, zipfile.ZipFile(fragment) as additions:
        manifest = merge(archive.read("AndroidManifest.xml"), additions.read("AndroidManifest.xml"))
        dex_indices = [
            int(match[1] or 1) for path in archive.namelist()
            if (match := re.fullmatch(r"classes(\d*)\.dex", path))
        ]
        with zipfile.ZipFile(output, "w", allowZip64=False, compresslevel=1) as patched:
            for entry in archive.infolist():
                name = entry.filename
                if re.fullmatch(r"META-INF/(?:[^/]+\.(?:RSA|DSA|EC|SF)|MANIFEST\.MF)", name, re.I):
                    continue
                # Remove ZIP alignment padding before recalculating it with zipalign.
                entry.extra = b""
                if name == "AndroidManifest.xml":
                    patched.writestr(entry, manifest)
                elif plugins and name == "lib/arm64-v8a/libplm.plugins.so":
                    bundle = json.loads(archive.read(name))
                    for file in Path(plugins).glob("foxy-*.js"):
                        if file.stem not in bundle:
                            raise ValueError(f"Unknown built-in plugin: {file.stem}")
                        bundle[file.stem] = file.read_text(encoding="utf-8")
                    patched.writestr(entry, json.dumps(bundle, ensure_ascii=False, separators=(",", ":")).encode())
                else:
                    source = open(loader, "rb") if loader and name == "lib/arm64-v8a/libplm.so" else archive.open(entry)
                    with source, patched.open(entry, "w") as target:
                        shutil.copyfileobj(source, target, 1024 * 1024)
            patched.write(dex, f"classes{max(dex_indices) + 1}.dex", zipfile.ZIP_DEFLATED)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base")
    parser.add_argument("fragment")
    parser.add_argument("dex")
    parser.add_argument("output")
    parser.add_argument("--plugins")
    parser.add_argument("--loader")
    repack(**vars(parser.parse_args()))
