# Habits

Ứng dụng cá nhân theo dõi thói quen, công việc, bấm giờ và nhật ký, giao diện đen trắng tối giản. Dữ liệu lưu ngay trên thiết bị (offline-first) và đồng bộ hai chiều về một NAS trong mạng nhà qua Tailscale hoặc LAN.

## Tính năng

- 7 loại mục theo dõi: **Số lượng**, **Bấm giờ**, **Từ bỏ** (đếm thời gian giữ chuỗi), **Tâm trạng**, **Cân nặng**, **Nhật ký**, **Công việc**.
- 3 trang chính: **Thói quen**, **Nhật ký**, **Lịch** (công việc theo ngày/tháng, mức ưu tiên).
- Chuỗi (streak), thống kê theo Tuần/Tháng/Năm, biểu đồ, lưu ảnh báo cáo PNG.
- Nhắc nhở bằng thông báo cục bộ trên Android.
- Đọc bước chân, giấc ngủ, tập luyện từ **Health Connect** (chỉ trên APK Android).
- Hai ngôn ngữ (Tiếng Việt mặc định, English), hai giao diện (Tối, Sáng).
- Sao lưu và gộp dữ liệu bằng file `.json`.

## Cách dùng của dự án này

| Thành phần | Vai trò |
|---|---|
| NAS (Docker, cổng `1606`) | Giữ bản dữ liệu gốc trong một file SQLite, đồng thời phục vụ bản web |
| Điện thoại Android | APK Capacitor, chạy offline, tự đồng bộ khi mở lại app |
| Laptop | Mở bản web từ NAS bằng trình duyệt |
| Tailscale | Nối điện thoại và laptop tới NAS khi ở ngoài mạng nhà |

Hướng dẫn từng bước: [HUONG_DAN_CAI_DAT.md](HUONG_DAN_CAI_DAT.md).

## Hai bản APK

CI (`.github/workflows/build-apk.yml`) build hai APK, tải ở **Actions → Artifacts** (giữ 30 ngày):

- `Habits-S20FE-debug` (`local.habits.mono`): bản chính, có đồng bộ NAS.
- `Habits-Standalone-apk` (`local.habits.standalone`): bản dự phòng, không có mã mạng nào, chỉ lưu trên máy.

## Chạy khi phát triển

Cần Node.js 22.13 trở lên (server dùng `node:sqlite`). Build APK cần Node.js 24 (yêu cầu của Capacitor CLI 9).

```bash
npm install
npm run dev        # server + Vite tại http://localhost:3000
npm test           # unit test (lib, integrations, server đồng bộ)
npm run lint       # tsc --noEmit
npm run build      # build production vào dist/
npm run server     # chỉ chạy server đồng bộ + web tĩnh (cổng 1606)
npm run cap:sync   # build web rồi đồng bộ vào dự án Android
```

## Tài liệu khác

- [HANDOFF.md](HANDOFF.md): kiến trúc, mô hình dữ liệu, giao thức đồng bộ, giới hạn đã biết.
- [DESIGN.md](DESIGN.md): quy tắc thiết kế giao diện (bắt buộc khi sửa UI).
