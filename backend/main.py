from fastapi import FastAPI, UploadFile, File, Form, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from tasks import generate_video_task
import uuid
import models
from database import engine, get_db
import requests
import os
import base64

# Tự động tạo bảng trong PostgreSQL khi khởi động
models.Base.metadata.create_all(bind=engine)

app = FastAPI()

# Tạo thư mục lưu video và cho phép phát video
os.makedirs("/app/static", exist_ok=True)
app.mount("/static", StaticFiles(directory="/app/static"), name="static")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Cho phép tất cả các nguồn (có thể điều chỉnh cho bảo mật hơn)
    allow_methods=["*"],  # Cho phép tất cả các phương thức HTTP
    allow_headers=["*"],  # Cho phép tất cả các header
    allow_credentials=True,  # Cho phép gửi cookie và thông tin xác thực
)

@app.post("/api/generate")
async def generate_video(
    image: UploadFile = File(...), 
    prompt: str = Form(...), 
    quality: str = Form("512P/1024P"),
    db: Session = Depends(get_db) # Inject database session
):
    # imgbb_key = os.getenv("IMGBB_KEY")
    # if not imgbb_key:
    #     raise HTTPException(status_code=500, detail="IMGBB_KEY not found")
    # image_bytes = await image.read()
    # imgbb_res = requests.post(
    #     "https://api.imgbb.com/1/upload",
    #     data={"key": imgbb_key},
    #     files={"image": (image.filename, image_bytes, image.content_type)}
    # )
    # if imgbb_res.status_code != 200:
    #     raise HTTPException(status_code=400, detail="Error upload ImgBB")
        
    # # Lấy link ảnh public từ kết quả trả về của ImgBB
    # public_image_url = imgbb_res.json()["data"]["url"]

    # 1. MÃ HÓA ẢNH SANG BASE64 THEO CHUẨN DATA URI CỦA FAL.AI
    image_bytes = await image.read()
    base64_encoded = base64.b64encode(image_bytes).decode('utf-8')
    content_type = image.content_type or "image/jpeg"
    # Tạo chuỗi Data URI chuẩn: data:image/jpeg;base64,xxxxxx...
    data_uri = f"data:{content_type};base64,{base64_encoded}"

    # 2. Tạo task ID duy nhất [cite: 39]
    task_id = str(uuid.uuid4())

    # Gửi sang Celery
    task = generate_video_task.apply_async(args=[data_uri, prompt, quality], task_id=task_id)
    
    # LƯU VÀO DATABASE trạng thái ban đầu (Pending)
    new_video = models.Video(task_id=task.id, prompt=prompt, quality=quality, status="PENDING")
    db.add(new_video)
    db.commit()
    
    return {"task_id": task.id, "status": "In Queue"}
    
@app.get("/api/tasks/{id}")
async def get_status(id: str, db: Session = Depends(get_db)):
    from celery.result import AsyncResult
    res = AsyncResult(id)
    
    if res.status == "SUCCESS":
        result_data = str(res.result)
        
        # KIỂM TRA XEM KẾT QUẢ CÓ PHẢI LÀ LỖI ẨN KHÔNG
        if result_data.startswith("ERROR:\n"):
            video_record = db.query(models.Video).filter(models.Video.task_id == id).first()
            if video_record:
                video_record.status = "FAILURE"
                db.commit()
            
            # --- QUAN TRỌNG: Gửi trả lại đúng cấu trúc {"status": "FAILURE", "error": "..."} ---
            raw_error = result_data.replace("ERROR:\n", "")
            return {"status": "FAILURE", "error": raw_error}
            
        # NẾU LÀ VIDEO THẬT
        video_record = db.query(models.Video).filter(models.Video.task_id == id).first()
        if video_record and video_record.status != "SUCCESS":
            video_record.status = "SUCCESS"
            video_record.video_url = result_data 
            db.commit()
            
        return {"status": "SUCCESS", "result": result_data}
        
    if res.status == "FAILURE":
        # --- BẮT BUỘC: Đảm bảo có key "error" khi thất bại do hệ thống ---
        return {"status": "FAILURE", "error": str(res.traceback) if res.traceback else str(res.info)}
    
    return {"status": res.status}

# CÁC ENDPOINT CHO MÔ-ĐUN 3 (THƯ VIỆN) 

# 1. API lấy danh sách tất cả video 
@app.get("/api/videos")
async def get_all_videos(db: Session = Depends(get_db)):
    videos = db.query(models.Video).order_by(models.Video.created_at.desc()).all()
    return videos

# 2. API xóa video (Yêu cầu của Module 3: "Возможность удалить видео" )
@app.delete("/api/videos/{id}")
async def delete_video(id: int, db: Session = Depends(get_db)):
    video = db.query(models.Video).filter(models.Video.id == id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    
    db.delete(video)
    db.commit()
    return {"message": "Video deleted successfully"}