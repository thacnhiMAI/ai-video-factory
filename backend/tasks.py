from celery import Celery
import requests
import time
import os
import json
import urllib.request
import uuid

# Khởi tạo Celery kết nối với Redis
celery_app = Celery('tasks', broker=os.getenv("REDIS_URL"), backend=os.getenv("REDIS_URL"))

@celery_app.task(bind=True, max_retries=3)
def generate_video_task(self, image_url, prompt, quality):
    # Cấu hình gọi API Kandinsky 5.0 qua fal.ai [cite: 11, 20]
    api_url = "https://fal.run/fal-ai/kandinsky5-pro/image-to-video"
    headers = {
        "Authorization": f"Key {os.getenv('FAL_KEY')}",
        "Content-Type": "application/json"
    }
    payload = {
        "image_url": image_url, # chuỗi Base64 từ main.py
        "prompt": prompt,
        "resolution": quality
    }

    try:

        response = requests.post(api_url, json=payload, headers=headers)

        if response.status_code != 200:
            return f"ERROR:\n[DEBUG] STATUS CODE: {response.status_code}\n[DEBUG] RAW RESPONSE: {response.text}"
        
        # Kiểm tra xem phản hồi có trống không
        if not response.text.strip():
            return f"ERROR:\n[DEBUG] STATUS CODE: {response.status_code}\n[DEBUG] RAW RESPONSE: API trả về chuỗi rỗng!"

        # Ép kiểu JSON an toàn
        try:
            result = response.json()
            if "video" in result and "url" in result["video"]:
                fal_video_url = result["video"]["url"]
                print(f"[DEBUG] TẠO THÀNH CÔNG LINK FAL.AI: {fal_video_url}")
                
                try:
                    # --- TẢI VIDEO VỀ LƯU VÀO MÁY CHỦ (DOCKER) ---
                    file_name = f"video_{uuid.uuid4().hex}.mp4"
                    local_path = f"/app/static/{file_name}"
                
                    # Đảm bảo thư mục static tồn tại
                    os.makedirs("/app/static", exist_ok=True)
                
                    # Tải file mp4 từ fal.ai về local
                    urllib.request.urlretrieve(fal_video_url, local_path)
                    print(f"[DEBUG] ĐÃ LƯU VIDEO VÀO MÁY CHỦ: {local_path}")
                
                    # Trả về đường link của chính Backend
                    return f"http://localhost:8000/static/{file_name}"
                
                except Exception as e:
                # Kế hoạch B: Lỡ như rớt mạng đột ngột giữa chừng lúc tải, ta vẫn trả về link fal.ai để User không mất video
                    print(f"[WARNING] Tải về Server thất bại. Chuyển sang dùng link gốc. Lỗi: {e}")
                    return fal_video_url
            else:
                print(f"!!! KHÔNG TÌM THẤY URL TRONG JSON: {result}")
                return f"ERROR:\n[DEBUG] STATUS CODE: {response.status_code}\n[DEBUG] RAW RESPONSE: {response.text}"
            
        except ValueError:
            raise Exception(f"[DEBUG] STATUS CODE: {response.status_code}\n[DEBUG] RAW RESPONSE: {response.text}")
            
    except Exception as exc:  
        # return f"ERROR:\n[DEBUG] LỖI HỆ THỐNG (EXCEPTION): {str(exc)}"
        # Nếu là lỗi mất mạng/sập server thì mới retry
        raise self.retry(exc=exc, countdown=2 ** self.request.retries)
