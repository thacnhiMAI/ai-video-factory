from sqlalchemy import Column, Integer, String, Text, DateTime
from sqlalchemy.sql import func
from database import Base

class Video(Base):
    __tablename__ = "videos"

    id = Column(Integer, primary_key=True, index=True)
    task_id = Column(String, unique=True, index=True) # ID của Celery để đối chiếu
    prompt = Column(Text, nullable=False) # Lưu lại prompt để hiển thị [cite: 100]
    quality = Column(String(50))
    video_url = Column(String, nullable=True) # Lúc đầu chưa có video, sau khi chạy xong mới update link
    status = Column(String, default="PENDING")
    created_at = Column(DateTime(timezone=True), server_default=func.now())