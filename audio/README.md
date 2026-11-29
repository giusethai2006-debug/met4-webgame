# Nhạc nền MET-4

Thả file MP3 vào thư mục này với đúng tên dưới đây — game tự ưu tiên phát file thật.
Thiếu file nào, game tự dùng nhạc synth tạo bằng Web Audio API (`js/audio.js`) cho bản đó.

| File | Phát ở | Gợi ý |
|---|---|---|
| `bgm_lobby.mp3` | Sảnh chờ (`index.html`) | Ambient Bio-Lab êm dịu, lặp vòng |
| `bgm_battle.mp3` | Bàn đấu (`battle.html`) | Synth điện tử kịch tính, lặp vòng (tự tăng tốc ~6% khi Boss sắp/đang giáng đòn) |
| `bgm_victory.mp3` | Bảng Chiến thắng | Fanfare ngắn, phát 1 lần |

Âm lượng và trạng thái Bật/Tắt lưu trong `localStorage` key `met4.audio`.
