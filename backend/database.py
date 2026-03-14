import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base
from sqlalchemy.orm import sessionmaker

# Lấy thông tin kết nối từ biến môi trường (đã khai báo ở file .env)
SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:1@db:5432/videofactory")

# Khởi tạo engine kết nối
engine = create_engine(SQLALCHEMY_DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

# Hàm tạo session để dùng trong các endpoint của FastAPI
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()