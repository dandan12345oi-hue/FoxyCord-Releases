import copy
import importlib.util
import json
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('ci_manifest', ROOT / 'foxy/ci-manifest.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class ManifestTests(unittest.TestCase):
    def setUp(self):
        self.doc = json.loads((ROOT / 'web/discord.json').read_text())
    def test_pinned_plan(self):
        rows = list(m.plan(self.doc))
        self.assertEqual([r[0] for r in rows], ['base','config.arm64_v8a','config.xxhdpi','config.en'])
        self.assertTrue(all('/359204/' in r[1] for r in rows))
    def test_wrong_host(self):
        self.doc['android']['url'] = 'https://example.com/'
        with self.assertRaises(ValueError): list(m.plan(self.doc))
    def test_wrong_hash(self):
        self.doc['android']['splits']['base']['sha256'] = 'bad'
        with self.assertRaises(ValueError): list(m.plan(self.doc))
    def test_missing_split(self):
        del self.doc['android']['splits']['config.arm64_v8a']
        with self.assertRaises(KeyError): list(m.plan(self.doc))
    def test_bad_size(self):
        self.doc['android']['splits']['base']['size'] = -1
        with self.assertRaises(ValueError): list(m.plan(self.doc))
