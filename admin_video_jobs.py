"""One long administrator lesson at a time; poll instead of holding an HTTP request."""
import contextvars
import threading
import time
import uuid
from fastapi import HTTPException


class VideoJobs:
    def __init__(self):
        self.lock=threading.Lock()
        self.job=None

    def start(self, operation):
        with self.lock:
            if self.job and self.job["status"]=="running":
                raise HTTPException(409,"An administrator video lesson is already running. Wait for it to finish and check History.")
            job={"id":uuid.uuid4().hex,"status":"running","created":time.time()}
            self.job=job
        context=contextvars.copy_context()
        def run():
            try:
                data=context.run(operation)
                update={"status":"complete","lesson":data}
            except HTTPException as exc:
                update={"status":"failed","detail":exc.detail if isinstance(exc.detail,str) else "Video analysis failed"}
            except Exception:
                update={"status":"failed","detail":"Video analysis failed. Check Railway logs and History before retrying."}
            with self.lock:
                job.update(update,finished=time.time())
        threading.Thread(target=run,daemon=True,name="speaky-admin-video").start()
        return {"id":job["id"],"status":"running"}

    def get(self, key):
        with self.lock:
            job=self.job
            if not job or job["id"]!=key or (job["status"]!="running" and time.time()-job["finished"]>1800):
                raise HTTPException(404,"Job expired or the service restarted. Check History before retrying.")
            return {k:v for k,v in job.items() if k in ("id","status","lesson","detail")}
