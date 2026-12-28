#!/usr/bin/env python3
"""Local, citation-first TPD SOP pilot. Uses only Python stdlib and pdftotext."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs
import json, re, subprocess, sys

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
DOCS = {
    "part1": {"title": "Part 1 · Product, Process & Incident Adjudication", "pdf": "part1_v1.0.pdf", "text": "part1.txt"},
    "part2": {"title": "Part 2 · Interface & Portal Execution", "pdf": "part2_v1.0.pdf", "text": "part2.txt"},
}
STOP = set("the and for that with from this your into then than when what where which their have will should could would about after before into use using does are was were be been being can may must not how who why our you they them user order delivery driver provider merchant part page section".split())

def read_pages(doc):
    raw = (DATA / doc["text"]).read_text(errors="replace")
    pages = raw.split("\f")
    return [p.strip() for p in pages]

def clean_lines(text):
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines()]
    return [x for x in lines if x]

def sections_for(doc):
    found = []
    for pno, text in enumerate(read_pages(doc), 1):
        for line in clean_lines(text):
            # Capture numbered headings while skipping contents-page dotted leaders.
            m = re.match(r"^(\d{1,2}(?:\.\d{1,2})?\.?\s+.{4,100})$", line)
            if m and not re.search(r"\.{5,}", line) and not re.search(r"\s{2,}\d{1,3}$", line):
                title = m.group(1).strip()
                if len(found) == 0 or (found[-1]["title"] != title and found[-1]["page"] != pno):
                    found.append({"title": title, "page": pno})
    return found

def snippets(docid, doc):
    out = []
    for pno, page in enumerate(read_pages(doc), 1):
        # Keep useful paragraph-sized blocks; preserve page number for citations.
        blocks = re.split(r"\n\s*\n", page)
        for block in blocks:
            lines = clean_lines(block)
            text = " ".join(lines)
            text = re.sub(r"FOODHUB Third-Party Delivery SOP.*?Part [12].*?", "", text)
            if len(text) < 80 or len(text) > 2200 or text.lower().startswith(("contents", "revision history", "document approval")):
                continue
            out.append({"doc": docid, "title": doc["title"], "page": pno, "text": text})
    return out

def indexed():
    return [s for key, doc in DOCS.items() for s in snippets(key, doc)]

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_): pass
    def send(self, status, data, content_type="application/json; charset=utf-8"):
        body = data if isinstance(data, bytes) else (json.dumps(data, ensure_ascii=False).encode() if content_type.startswith("application/json") else data.encode())
        self.send_response(status); self.send_header("Content-Type", content_type); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/api/docs":
            return self.send(200, [{"id": k, "title": d["title"], "pdf": "/data/"+d["pdf"], "pages": len(read_pages(d))} for k,d in DOCS.items()])
        if u.path == "/api/page":
            q=parse_qs(u.query); key=q.get("doc",["part1"])[0]; page=max(1,int(q.get("page",[1])[0]))
            if key not in DOCS: return self.send(404,{"error":"Unknown document"})
            pages=read_pages(DOCS[key]); return self.send(200,{"doc":key,"title":DOCS[key]["title"],"page":page,"total":len(pages),"text":pages[min(page-1,len(pages)-1)]})
        if u.path == "/api/sections":
            return self.send(200,{k:sections_for(d) for k,d in DOCS.items()})
        if u.path == "/api/search":
            query=parse_qs(u.query).get("q",[""])[0].strip(); terms=set(re.findall(r"[a-z0-9]+",query.lower()))-STOP
            if not terms: return self.send(200,{"query":query,"results":[]})
            scored=[]
            for s in indexed():
                low=s["text"].lower(); hits=sum(1 for t in terms if t in low)
                if hits:
                    phrase=" ".join(sorted(terms)); score=hits/len(terms)+ (0.35 if phrase in low else 0)
                    scored.append((score,s))
            scored.sort(key=lambda x:x[0],reverse=True)
            return self.send(200,{"query":query,"results":[{**s,"score":round(score,2)} for score,s in scored[:6]]})
        if u.path.startswith("/data/"):
            filename=Path(u.path).name
            if filename in {d["pdf"] for d in DOCS.values()}:
                b=(DATA/filename).read_bytes(); self.send_response(200); self.send_header("Content-Type","application/pdf"); self.send_header("Content-Length",str(len(b))); self.end_headers(); self.wfile.write(b); return
        if u.path == "/" or u.path == "/index.html":
            return self.send(200,(ROOT/"static/index.html").read_bytes(),"text/html; charset=utf-8")
        if u.path.startswith("/static/"):
            name=Path(u.path).name
            if name in ("app.js","style.css"):
                typ="text/javascript; charset=utf-8" if name.endswith("js") else "text/css; charset=utf-8"
                return self.send(200,(ROOT/"static"/name).read_bytes(),typ)
        return self.send(404,{"error":"Not found"})
    def do_POST(self):
        if self.path != "/api/upload": return self.send(404,{"error":"Not found"})
        name=Path(self.headers.get("X-Filename","upload.pdf")).name
        docid=self.headers.get("X-Document-Part","")
        if docid not in DOCS or not name.lower().endswith(".pdf"): return self.send(400,{"error":"Choose Part 1 or Part 2 and upload a PDF."})
        size=int(self.headers.get("Content-Length","0"))
        if not size or size>35_000_000: return self.send(400,{"error":"PDF must be under 35 MB."})
        payload=self.rfile.read(size); target=DATA/f"{docid}_current.pdf"; textfile=DATA/f"{docid}_current.txt"
        temp=DATA/f".{docid}_upload.pdf"; temp.write_bytes(payload)
        try:
            result=subprocess.run(["pdftotext","-layout",str(temp),str(textfile)],capture_output=True,timeout=60)
            if result.returncode or textfile.stat().st_size<100: raise ValueError("Could not extract readable text from that PDF.")
            target.write_bytes(payload); temp.unlink(missing_ok=True)
            DOCS[docid]["pdf"]=target.name; DOCS[docid]["text"]=textfile.name
            return self.send(200,{"ok":True,"message":f"{DOCS[docid]['title']} re-indexed. New questions and manual pages now use the uploaded PDF.","pages":len(read_pages(DOCS[docid]))})
        except Exception as e:
            temp.unlink(missing_ok=True); textfile.unlink(missing_ok=True)
            return self.send(422,{"error":str(e)})

if __name__ == "__main__":
    host="127.0.0.1"; port=int(sys.argv[1]) if len(sys.argv)>1 else 8765
    print(f"TPD SOP Assistant running at http://{host}:{port}")
    ThreadingHTTPServer((host,port),Handler).serve_forever()
