import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

class FanPublicAssets(unittest.TestCase):
    def test_fan_links_and_disclaimer(self):
        app=(ROOT/"frontend/src/App.tsx").read_text(encoding="utf-8")
        for path in ("intro","nukegara"):
            with self.subTest(path=path):
                rel=f"/fan/{path}/index.html"
                self.assertIn(rel,app)
                html=(ROOT/"frontend/public"/rel.lstrip("/")).read_text(encoding="utf-8")
                self.assertIn("非公式ファン作品",html)
                self.assertIn('href="/?view=fan"',html)
                self.assertIn("本人・公式運営とは関係ありません",html)
        for path in ("intro-preview-current.jpg","nukegara-preview.png"):
            self.assertIn("/fan/"+path,app)
            self.assertTrue((ROOT/"frontend/public/fan"/path).is_file())
    def test_no_local_paths_in_fan_pages(self):
        for p in (ROOT/"frontend/public/fan").rglob("*"):
            if p.suffix in {".html",".css"}:
                text=p.read_text(encoding="utf-8")
                self.assertNotIn("127.0.0.1",text)
                self.assertNotIn("C:/00_dev",text)
if __name__=="__main__": unittest.main()
