#!/usr/bin/env python3
"""Assinatura/verificação offline; a chave pública precisa ser confiável e obtida à parte."""
import argparse, hashlib, json, subprocess, re
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('mode',choices=['sign','verify']);p.add_argument('archive',type=Path);p.add_argument('key',type=Path);p.add_argument('--version');p.add_argument('--minimum',default='0.2.0');a=p.parse_args()
def version(s):
 if not re.fullmatch(r'\d+\.\d+\.\d+',s or ''): raise SystemExit('Versão inválida')
 return tuple(map(int,s.split('.')))
def digest(path):
 h=hashlib.sha256()
 with path.open('rb') as f:
  for chunk in iter(lambda:f.read(1024*1024),b''): h.update(chunk)
 return h.hexdigest()
meta=Path(str(a.archive)+'.json');sig=Path(str(a.archive)+'.sig')
if a.mode=='sign':
 version(a.version)
 if meta.exists() or sig.exists(): raise SystemExit('Manifesto ou assinatura já existe')
 meta.write_text(json.dumps({'version':a.version,'file':a.archive.name,'size':a.archive.stat().st_size,'sha256':digest(a.archive)},sort_keys=True)+'\n')
 subprocess.run(['openssl','dgst','-sha256','-sign',str(a.key),'-out',str(sig),str(meta)],check=True)
else:
 subprocess.run(['openssl','dgst','-sha256','-verify',str(a.key),'-signature',str(sig),str(meta)],check=True)
 m=json.loads(meta.read_text())
 if version(m['version'])<version(a.minimum): raise SystemExit('Versão antiga')
 if m['file']!=a.archive.name or m['size']!=a.archive.stat().st_size or m['sha256']!=digest(a.archive): raise SystemExit('Arquivo alterado ou incompatível')
 print('Integridade e assinatura verificadas. Instalação manual.')
