from pathlib import Path
import re
p=Path(__file__).resolve().parents[1]/"static/index.html"
s=p.read_bytes()
for name in (b"web-access.js",b"chat-room.js"):
    pattern=rb'(?<=src=")'+re.escape(name)+rb'\?v=[^"]+'
    s,n=re.subn(pattern,name+b"?v=social-membership-v2",s)
    if n!=1:raise SystemExit("Expected exactly one asset tag: "+name.decode())
p.write_bytes(s)
print("Speaky V2 social login browser assets ready.")
