"use client";

import { useState, useRef, useEffect, useCallback } from "react";

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [prompt, setPrompt] = useState("");
  const [quality, setQuality] = useState("512P");
  
  // Trạng thái hệ thống
  const [taskId, setTaskId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");
  const [progress, setProgress] = useState<number>(0);
  const [errorLog, setErrorLog] = useState<string | null>(null);
  const [viewVideo, setViewVideo] = useState<{ id?: number; url: string; prompt: string; quality: string } | null>(null);
  
  const [isDragging, setIsDragging] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [history, setHistory] = useState<any[]>([]);
  
  // --- STATE & REF CHO TÍNH NĂNG POP-OUT VIDEO (KÉO THẢ) ---
  const [playerPos, setPlayerPos] = useState({ x: 50, y: 50 });
  const [playerSize, setPlayerSize] = useState({ width: 400, height: 350 });
  
  const [isDraggingPlayer, setIsDraggingPlayer] = useState(false);
  const [isResizingPlayer, setIsResizingPlayer] = useState(false);
  
  const dragOffset = useRef({ x: 0, y: 0 });
  const resizeStart = useRef({ w: 0, h: 0, x: 0, y: 0 });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch("http://localhost:8000/api/videos");
      if (res.ok) {
        const data = await res.json();
        setHistory(data);
      }
    } catch (error) {
      console.error("Ошибка при загрузке истории", error);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  // Cài đặt vị trí & kích thước mặc định khi mở video
  useEffect(() => {
    if (viewVideo) {
      setPlayerPos({
        x: window.innerWidth / 2 - 200, 
        y: window.innerHeight / 2 - 250
      });
      setPlayerSize({ width: 400, height: 350 });
    }
  }, [viewVideo]);

  // Logic xử lý Kéo Thả (Drag) cửa sổ Video
  const handlePlayerMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsDraggingPlayer(true);
    dragOffset.current = {
      x: e.clientX - playerPos.x,
      y: e.clientY - playerPos.y,
    };
  };

  // --- Bắt đầu Thu Phóng (Resize) ---
  const handleResizeMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    setIsResizingPlayer(true);
    resizeStart.current = {
      w: playerSize.width,
      h: playerSize.height,
      x: e.clientX,
      y: e.clientY
    };
  };

  // --- Di chuyển chuột (Cập nhật vị trí & kích thước) ---
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingPlayer) {
        setPlayerPos({
          x: e.clientX - dragOffset.current.x,
          y: e.clientY - dragOffset.current.y,
        });
      } else if (isResizingPlayer) {
        let newW = resizeStart.current.w + (e.clientX - resizeStart.current.x);
        let newH = resizeStart.current.h + (e.clientY - resizeStart.current.y);
        // Giới hạn kích thước nhỏ nhất
        if (newW < 300) newW = 300;
        if (newH < 250) newH = 250;
        setPlayerSize({ width: newW, height: newH });
      }
    };

    const handleMouseUp = () => {
      setIsDraggingPlayer(false);
      setIsResizingPlayer(false);
    };

    if (isDraggingPlayer || isResizingPlayer) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
    }
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDraggingPlayer, isResizingPlayer]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDraggingPlayer) return;
      setPlayerPos({
        x: e.clientX - dragOffset.current.x,
        y: e.clientY - dragOffset.current.y,
      });
    };
    const handleMouseUp = () => setIsDraggingPlayer(false);

    if (isDraggingPlayer) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
    }
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDraggingPlayer]);

  // Bắt sự kiện Ctrl + V
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (e.clipboardData && e.clipboardData.items) {
        for (let i = 0; i < e.clipboardData.items.length; i++) {
          const item = e.clipboardData.items[i];
          if (item.type.indexOf("image") !== -1) {
            const blob = item.getAsFile();
            if (blob) setFile(blob);
          }
        }
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    if (!confirm("Удалить это видео? (Bạn có chắc muốn xóa video này?)")) return;

    try {
      const res = await fetch(`http://localhost:8000/api/videos/${id}`, { method: "DELETE" });
      if (res.ok) {
        fetchHistory();
        if (viewVideo?.id === id) setViewVideo(null);
      }
    } catch (error) {
      alert("Lỗi khi xóa video!");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !prompt) {
      alert("Пожалуйста, загрузите изображение и введите промпт!");
      return;
    }

    // Reset mọi trạng thái
    setStatus("В очереди...");
    setProgress(0);
    setErrorLog(null);
    setViewVideo(null);

    const formData = new FormData();
    formData.append("image", file);
    formData.append("prompt", prompt);
    formData.append("quality", quality);

    try {
      const res = await fetch("http://localhost:8000/api/generate", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      setTaskId(data.task_id);
      fetchHistory();
    } catch (error) {
      setStatus("Ошибка");
      setErrorLog("Lỗi kết nối từ máy khách (Frontend) đến máy chủ (Backend). Vui lòng kiểm tra Docker.");
    }
  };

  // Giả lập tiến độ Loading
  useEffect(() => {
    let progInterval: NodeJS.Timeout;
    if (taskId) {
      progInterval = setInterval(() => {
        setProgress((p) => {
          if (status === "В очереди..." && p < 35) return p + Math.floor(Math.random() * 3) + 1;
          if (status === "Генерируется..." && p < 98) return p + Math.floor(Math.random() * 2) + 1;
          if (status === "Готово!") return 100;
          return p;
        });
      }, 800);
    }
    return () => clearInterval(progInterval);
  }, [taskId, status]);

  
  useEffect(() => {
  if (errorLog) {
    console.log("errorLog:", errorLog);
  } else {
    console.log("errorLog is null");
  }
}, [errorLog]);

  // Lắng nghe API trạng thái
  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (taskId) {
      interval = setInterval(async () => {
        try {
          const res = await fetch(`http://localhost:8000/api/tasks/${taskId}`);
          const data = await res.json();

          if (data.status === "PENDING") {
            setStatus("В очереди...");
            fetchHistory();
          } else if (data.status === "PROCESSING") {
            setStatus("Генерируется...");
            fetchHistory();
          } else if (data.status === "SUCCESS") {
            setStatus("Готово!");
            setProgress(100);
            setViewVideo({ url: data.result, prompt: prompt, quality: quality });
            fetchHistory();
            
            // Đợi 1 giây ở 100% rồi ẩn thanh loading
            setTimeout(() => setTaskId(null), 1000);
            
          } else if (data.status === "FAILURE") {
            console.log("Nhận FAILURE từ server, error:", data.error);
            setStatus("Ошибка!");
            setTaskId(null);
            setErrorLog(data.error || "Không có phản hồi từ máy chủ.");
            fetchHistory();
          }
        } catch (error) {
          console.error("Lỗi khi kiểm tra trạng thái");
        }
      }, 3000);
    }
   
    return () => clearInterval(interval);
  }, [taskId, prompt, quality, fetchHistory]);


  const completedVideos = history.filter((vid) => vid.video_url);
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (circumference * progress) / 100;

  return (
    // min-h-screen và mở khóa scroll
    <div className="flex min-h-screen bg-slate-950 font-sans text-slate-200 overflow-x-hidden">
      
      {/* KHU VỰC CHÍNH (Tự động cuộn theo trình duyệt) */}
      <main className={`flex-1 relative p-6 lg:p-10 flex flex-col items-center transition-all duration-500 ease-in-out ${isSidebarOpen ? "mr-96" : "mr-0"}`}>
        <div className="absolute top-0 left-[-10%] w-96 h-96 bg-purple-600 rounded-full mix-blend-multiply filter blur-[128px] opacity-40 pointer-events-none"></div>
        
        {/* KHỐI FORM */}
        <div className="relative w-full max-w-2xl bg-slate-900/60 backdrop-blur-xl border border-slate-800 p-8 rounded-3xl shadow-2xl z-10 mt-10">
          <div className="text-center mb-10">
            <h1 className="text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 mb-2">
              AI Video Factory
            </h1>
            <p className="text-slate-400">Powered by Kandinsky 5.0</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div
              className={`relative border-2 border-dashed rounded-2xl p-8 transition-all flex flex-col items-center cursor-pointer 
                ${isDragging ? "border-blue-500 bg-blue-500/10" : "border-slate-700 hover:border-slate-500 bg-slate-900/50"}
                ${file ? "border-green-500/50 bg-green-500/5" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <input type="file" ref={fileInputRef} className="hidden" accept="image/jpeg, image/png, image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              {file ? (
                <div className="text-center">
                  <div className="w-12 h-12 mb-2 mx-auto bg-green-500/20 text-green-400 rounded-full flex items-center justify-center">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                  </div>
                  <p className="text-green-400 font-medium truncate max-w-xs">{file.name}</p>
                </div>
              ) : (
                <div className="text-center">
                  <p className="text-slate-300 font-medium">Нажмите, перетащите или <span className="text-blue-400 font-bold">Ctrl+V</span></p>
                  <p className="text-slate-500 text-sm mt-1">(JPG, PNG)</p>
                </div>
              )}
            </div>

            <div>
              <textarea
                className="w-full bg-slate-900/80 border border-slate-700 rounded-xl p-4 text-slate-200 placeholder-slate-500 focus:ring-2 focus:ring-purple-500 outline-none resize-none"
                rows={2}
                placeholder="Промпт (vd: Астронавт на Марсе...)"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
            </div>

            <div className="flex space-x-4">
              {["512P", "1024P"].map((q) => (
                <label key={q} className="flex-1 cursor-pointer">
                  <input type="radio" name="quality" value={q} checked={quality === q} onChange={(e) => setQuality(e.target.value)} className="peer hidden" />
                  <div className="text-center py-2 border border-slate-700 rounded-xl bg-slate-900/50 text-slate-400 peer-checked:bg-purple-500/20 peer-checked:border-purple-500 peer-checked:text-purple-300 font-medium transition-all">
                    {q}
                  </div>
                </label>
              ))}
            </div>

            <button disabled={!!taskId} className={`w-full py-4 rounded-xl font-bold text-white transition-all ${taskId ? "bg-slate-700 cursor-not-allowed opacity-50" : "bg-gradient-to-r from-blue-600 to-purple-600 hover:scale-[1.02]"}`}>
              Сгенерировать видео
            </button>
          </form>
        </div>

        {/* --- VÒNG TRÒN LOADING --- */}
        {taskId && (
          <div className="w-full max-w-2xl mt-8 bg-slate-900/80 border border-slate-700 p-8 rounded-3xl shadow-2xl flex flex-col items-center justify-center animate-pulse mb-10">
            <div className="relative w-28 h-28 flex items-center justify-center mt-4">
              <svg className="w-full h-full transform -rotate-90">
                <circle cx="56" cy="56" r={radius} stroke="currentColor" strokeWidth="8" fill="transparent" className="text-slate-800" />
                <circle 
                  cx="56" cy="56" r={radius} stroke="currentColor" strokeWidth="8" fill="transparent" 
                  strokeDasharray={circumference} strokeDashoffset={strokeDashoffset} 
                  className="text-purple-500 transition-all duration-500 ease-out" 
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-black text-slate-200">{progress}%</span>
              </div>
            </div>
            <p className="mt-6 mb-4 text-xl font-medium text-purple-400">{status}</p>
          </div>
        )}

        {/* --- BẢNG LOG LỖI (CONSOLE) --- */}
        {errorLog && !taskId && (
          <div className="w-full max-w-2xl mt-8 mb-10 bg-[#0D1117] border border-red-900/50 rounded-2xl shadow-[0_0_30px_rgba(220,38,38,0.15)] font-mono text-sm overflow-hidden flex flex-col transition-all">
            <div className="flex items-center justify-between px-4 py-3 bg-[#161B22] border-b border-red-900/50">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]"></span>
                <span className="w-3 h-3 rounded-full bg-yellow-500"></span>
                <span className="w-3 h-3 rounded-full bg-green-500"></span>
                <span className="ml-3 text-red-400 font-bold tracking-widest uppercase text-xs">System / Error Log</span>
              </div>
              <button 
                onClick={() => setErrorLog(null)} 
                className="text-slate-500 hover:text-white transition-colors bg-slate-800 hover:bg-red-500/20 px-2 rounded"
              >
                ✕
              </button>
            </div>
            <div className="p-5 max-h-[400px] overflow-y-auto scrollbar-thin scrollbar-thumb-red-900 scrollbar-track-[#0D1117]">
              <p className="text-red-400 whitespace-pre-wrap break-words leading-relaxed">
                {errorLog}
              </p>
            </div>
          </div>
        )}
        {/* --- TÍNH NĂNG MỚI: BẢNG LỊCH SỬ TỔNG HỢP Ở TRANG CHÍNH --- */}
        <div className="w-full max-w-2xl mt-16 mb-10 z-10">
          <div className="flex items-center justify-between mb-6 pb-2 border-b border-slate-800">
            <h2 className="text-2xl font-bold text-slate-200 flex items-center gap-2">
              <svg className="w-6 h-6 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
              История запросов
            </h2>
            <span className="text-sm text-slate-500 font-medium bg-slate-800/50 px-3 py-1 rounded-full">{history.length} Запросов</span>
          </div>
          
          {history.length === 0 ? (
            <div className="bg-slate-900/30 border border-slate-800/50 rounded-2xl p-10 text-center">
              <p className="text-slate-500">Список запросов пуст</p>
            </div>
          ) : (
            <div className="space-y-4">
              {history.map((item) => (
                <div key={item.id} className="bg-slate-900/60 backdrop-blur-sm border border-slate-800 p-4 lg:p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-700 transition-colors">
                  
                  {/* Cột thông tin Prompt */}
                  <div className="flex-1 pr-2">
                    <p className="text-slate-200 font-medium line-clamp-2 text-sm lg:text-base leading-relaxed" title={item.prompt}>
                      {item.prompt}
                    </p>
                    
                    <div className="flex flex-wrap items-center gap-2 mt-3 text-xs font-bold uppercase tracking-wider">
                      <span className="text-purple-300 bg-purple-500/10 border border-purple-500/20 px-2 py-1 rounded-md">
                        {item.quality}
                      </span>
                      
                      {/* Trạng thái sinh động */}
                      {item.status === 'SUCCESS' && <span className="text-green-400 bg-green-500/10 border border-green-500/20 px-2 py-1 rounded-md flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-green-400"></span> Успешно</span>}
                      {item.status === 'FAILURE' && <span className="text-red-400 bg-red-500/10 border border-red-500/20 px-2 py-1 rounded-md flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-red-400"></span> Ошибка</span>}
                      {(item.status === 'PENDING' || item.status === 'PROCESSING') && <span className="text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 px-2 py-1 rounded-md flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-pulse"></span> В процессе</span>}
                    </div>
                  </div>

                  {/* Cột Nút bấm */}
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {item.status === 'SUCCESS' && item.video_url && (
                      <button 
                        onClick={() => setViewVideo({ id: item.id, url: item.video_url, prompt: item.prompt, quality: item.quality })}
                        className="text-blue-400 hover:text-white bg-blue-500/10 hover:bg-blue-600 border border-blue-500/30 px-4 py-2 rounded-xl text-sm font-bold transition-all"
                      >
                        Смотреть
                      </button>
                    )}
                    <button 
                      onClick={(e) => handleDelete(e, item.id)}
                      className="text-slate-500 hover:text-red-400 hover:bg-red-500/10 p-2 rounded-xl transition-colors"
                      title="Удалить"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                    </button>
                  </div>

                </div>
              ))}
            </div>
          )}
        </div>
      </main>
      
      {/* --- CỬA SỔ POP-OUT VIDEO (KÉO, THU PHÓNG, TẢI XUỐNG) --- */}
      {viewVideo && !taskId && !errorLog && (
        <div 
          className="fixed z-[100] bg-slate-950 border border-slate-700 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.6)] flex flex-col overflow-hidden"
          style={{
            left: `${playerPos.x}px`,
            top: `${playerPos.y}px`,
            width: `${playerSize.width}px`,
            height: `${playerSize.height}px`,
          }}
        >
          {/* Thanh Tiêu đề -> Nắm để KÉO */}
          <div 
            className="flex justify-between items-center bg-slate-900 p-3 cursor-move border-b border-slate-800 select-none active:bg-slate-800 transition-colors"
            onMouseDown={handlePlayerMouseDown}
          >
            <h2 className="text-sm font-bold text-green-400 flex items-center gap-2">
              <span>✨</span> Плеер
            </h2>
            <button 
              onClick={() => setViewVideo(null)} 
              className="text-slate-500 hover:text-white font-bold px-2 py-0.5 rounded hover:bg-red-500/40 transition-colors pointer-events-auto"
              onMouseDown={(e) => e.stopPropagation()} 
              title="Đóng"
            >
              ✕
            </button>
          </div>
          
          {/* Video */}
          <div className="flex-1 bg-black relative w-full flex flex-col justify-center overflow-hidden">
            <video 
              src={viewVideo.url} 
              controls autoPlay loop playsInline crossOrigin="anonymous" 
              className="w-full h-full object-contain" 
            />
          </div>

          {/* Khu vực Nút Tải xuống */}
          <div className="p-3 bg-slate-900 border-t border-slate-800 flex flex-col gap-2 relative pointer-events-auto">
            <p className="text-xs text-slate-400 italic truncate" title={viewVideo.prompt}>
              "{viewVideo.prompt}"
            </p>
            <a href={viewVideo.url} target="_blank" rel="noopener noreferrer" download={`Video_${Date.now()}.mp4`}
              className="flex items-center justify-center w-full py-2 bg-blue-600/10 hover:bg-blue-600 border border-blue-500/50 hover:border-blue-500 text-blue-400 hover:text-white text-sm font-bold rounded-lg transition-all">
              Скачать (Tải xuống)
            </a>
          </div>

          {/* NÚT THU PHÓNG (RESIZE HANDLE) -> Nắm góc dưới cùng bên phải để TĂNG/GIẢM kích thước */}
          <div 
            onMouseDown={handleResizeMouseDown}
            className="absolute bottom-0 right-0 w-8 h-8 cursor-se-resize flex items-end justify-end p-1.5 opacity-50 hover:opacity-100 z-50 transition-opacity bg-transparent"
            title="Kéo để thay đổi kích thước"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="text-slate-400">
              <path d="M21 15l-6 6M21 8l-13 13M21 21v-5M21 21h-5" />
            </svg>
          </div>
        </div>
      )}
      

      {/* ĐÃ SỬA: SIDEBAR THƯ VIỆN VIDEO TRƯỢT MƯỢT MÀ (Fixed Position) */}
      <aside className={`fixed top-0 right-0 h-screen bg-slate-900 border-l border-slate-800 transition-transform duration-500 ease-in-out flex flex-col z-50 w-96 shadow-2xl ${isSidebarOpen ? "translate-x-0" : "translate-x-full"}`}>
        <button 
          onClick={() => setIsSidebarOpen(!isSidebarOpen)} 
          className="absolute -left-10 top-1/2 transform -translate-y-1/2 bg-slate-800 hover:bg-slate-700 border border-slate-700 border-r-0 rounded-l-xl p-2 z-50 cursor-pointer shadow-[-5px_0_15px_rgba(0,0,0,0.3)]"
        >
          <svg className="w-6 h-6 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            {isSidebarOpen ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /> : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />}
          </svg>
        </button>

        <div className="p-6 overflow-y-auto h-full w-full">
          <h2 className="text-2xl font-bold mb-6 text-slate-200">🎬 Галерея</h2>

          {completedVideos.length === 0 ? (
            <p className="text-slate-500 text-center mt-10">Видео пока нет</p>
          ) : (
            <div className="flex flex-col gap-6">
              {completedVideos.map((vid) => (
                <div 
                  key={vid.id} 
                  onClick={() => setViewVideo({ id: vid.id, url: vid.video_url, prompt: vid.prompt, quality: vid.quality })}
                  className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden shadow-lg group cursor-pointer hover:border-blue-500 transition-colors"
                >
                  <div className="relative">
                    <div className="w-full aspect-video bg-slate-800 flex items-center justify-center relative border-b border-slate-700">
                      <span className="text-4xl opacity-20 group-hover:opacity-100 group-hover:scale-110 transition-all duration-300">▶</span>
                    </div>
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <div className="bg-white/20 p-3 rounded-full backdrop-blur-sm">
                        <svg className="w-8 h-8 text-white ml-1" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
                      </div>
                    </div>
                  </div>
                  
                  <div className="p-4">
                    <p className="text-sm text-slate-300 italic line-clamp-1">
                      "{vid.prompt.length > 50 ? vid.prompt.substring(0, 50) + '…' : vid.prompt}"
                    </p>
                    <div className="flex items-center justify-between mt-4">
                      <span className="text-[10px] px-2 py-1 bg-slate-800 text-slate-400 rounded uppercase font-bold tracking-wider">{vid.quality}</span>
                      <button 
                        onClick={(e) => handleDelete(e, vid.id)}
                        className="text-xs font-bold text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 px-3 py-1.5 rounded-lg transition-colors z-10"
                      >
                        Удалить
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>

    </div>
  );
}