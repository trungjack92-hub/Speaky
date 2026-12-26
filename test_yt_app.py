from pathlib import Path
from fastapi import FastAPI
from fastapi.responses import FileResponse
from youtube_lab import router as yt_router

app = FastAPI(title="Speaky YouTube Studio")
app.include_router(yt_router)

HTML_FILE = Path(__file__).resolve().parent / "yt_lab.html"

@app.get("/")
@app.get("/lab/youtube")
def serve_yt_studio():
    return FileResponse(HTML_FILE)
