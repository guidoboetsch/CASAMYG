from pathlib import Path
import json
import sys

src = Path("src")
out = Path("dist/server")
out.mkdir(parents=True, exist_ok=True)
resources = {"DATA": json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))}
for key, name in [("HTML", "index.html"), ("CSS", "style.css"), ("JS", "app.js")]:
    resources[key] = (src / name).read_text(encoding="utf8")
constants = "".join(f"const {key} = {json.dumps(value)};\n" for key, value in resources.items())
worker = (src / "worker-template.mjs").read_text(encoding="utf8")
(out / "index.mjs").write_text(constants + worker, encoding="utf8")
