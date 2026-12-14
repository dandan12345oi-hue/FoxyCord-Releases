#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
command -v tsc >/dev/null || { echo 'Instale TypeScript: npm install -g typescript'; exit 1; }
mkdir -p foxy/dist

for name in foxy-ai foxy-center foxy-themes foxy-tools foxy-media foxy-audio; do
  base="plugins/$name"
  tmp=$(mktemp -d)
  tsc --target ES2023 --lib ES2023 --strict --skipLibCheck --module esnext --outDir "$tmp" crates/runtime/phoenix.d.ts "$base/src/index.ts"
  tsc --target ES2023 --lib ES2023 --strict --skipLibCheck --noEmit crates/runtime/phoenix.d.ts "$base/manifest.ts"
  out_js=$(find "$tmp" -name 'index.js' -print -quit)
  [[ -n "$out_js" ]] || { echo "index.js não gerado para $name"; rm -rf "$tmp"; exit 1; }
  node - "$base/manifest.ts" "$out_js" "foxy/dist/$name.js" <<'JS'
const fs = require('node:fs');
const [manifest, src, out] = process.argv.slice(2);
const m = JSON.parse(
  fs.readFileSync(manifest, 'utf8')
    .replace(/^export default /, '')
    .replace(/ satisfies Phoenix\.Manifest;\s*$/, '')
);
const banner = [
  `// @description ${m.description}`,
  `// @version ${m.version}`,
  `// @author ${m.author}`,
  `// @platform ${m.platform}`,
  ...(m.enabled === false ? ['// @enabled false'] : []),
  ...(m.permissions.length ? [`// @permissions ${m.permissions.join(' ')}`] : []),
].join('\n');
fs.writeFileSync(out, banner + '\n' + fs.readFileSync(src, 'utf8'));
JS
  rm -rf "$tmp"
  node --check "foxy/dist/$name.js"
done
