# Hướng dẫn cài đặt & sử dụng Habits (OMV Port 1606 + Samsung S20 FE + PC)

Ứng dụng lưu dữ liệu hoàn toàn trên máy khi đi học (**Offline-First**) và tự động đồng bộ hai chiều qua mạng LAN ký túc xá với **NAS OpenMediaVault (cổng `1606`)**.

---

## 1. Cài đặt Server & Database trên NAS OpenMediaVault (OMV)

Toàn bộ cơ sở dữ liệu nằm trong **1 file duy nhất `habits.sqlite`** trên ổ Data của OMV (cùng cách bạn quản lý Immich), nên lịch sao lưu sang ổ Backup của OMV sẽ tự động sao lưu luôn dữ liệu thói quen.

### Cách A: Chạy bằng OMV Compose (Plugin `openmediavault-compose`)
1. Copy thư mục dự án `habits` lên một thư mục trên ổ Data của OMV (ví dụ `/srv/dev-disk-by-uuid-.../appdata/habits-src`), hoặc tải từ repo Git của bạn.
2. Mở file `docker-compose.yml`, chỉnh dòng `volumes`:
   ```yaml
   volumes:
     - /srv/dev-disk-by-uuid-TEN-O-DATA-CUA-BAN/appdata/habits:/data
   ```
3. (Khuyên dùng ở KTX) Đặt mã bảo vệ trong `environment`:
   ```yaml
   environment:
     - SYNC_PIN=thay-bang-chuoi-dai-cua-ban
   ```
   *(Để tránh bạn cùng mạng Wi-Fi KTX truy cập cổng `1606` xem dữ liệu. Đừng dùng `1606` hay số ngắn.)*
4. Trong giao diện web OMV -> **Services -> Compose -> Files** -> tạo/import `docker-compose.yml` và bấm **Up**.

### Cách B: Chạy nhanh qua SSH trên OMV
```bash
cd /duong/dan/toi/habits
docker compose up -d --build
```

Sau khi container chạy, mở trình duyệt trên máy tính vào địa chỉ:
`http://<IP-OMV-CUA-BAN>:1606` (ví dụ `http://192.168.1.50:1606`).

---

## 2. Cài app `.apk` lên Samsung Galaxy S20 FE (Android 13)

Dự án đã cấu hình sẵn **Capacitor Android** (`android/`) và bật `usesCleartextTraffic="true"` để S20 FE gọi thẳng qua HTTP nội bộ tới `http://<IP-OMV>:1606`.

### Cách tạo file `.apk` miễn phí (không cần cài Android Studio nặng máy)
1. Tạo một repository **Private** trên GitHub và đẩy thư mục `d:\AntiGravity\habits` lên đó.
2. Vào tab **Actions** trên GitHub -> chọn workflow **Build Android APK (S20 FE)** -> bấm **Run workflow** (hoặc nó tự chạy khi bạn push).
3. Chờ khoảng 2–3 phút, tải file **`Habits-S20FE-debug`** ở mục **Artifacts**, giải nén lấy `app-debug.apk`.
4. Chép sang S20 FE (hoặc tải thẳng trên điện thoại) và cài đặt.

### Khóa ký APK (làm một lần, để cập nhật app không mất dữ liệu)
1. Trên máy tính có Java, chạy:
   ```bash
   keytool -genkeypair -keystore debug.keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
   ```
2. Đổi sang base64. PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\debug.keystore"))`
3. Trên GitHub: **Settings -> Secrets and variables -> Actions -> New repository secret**, tên `DEBUG_KEYSTORE_BASE64`, dán chuỗi vừa tạo.
4. Giữ file `debug.keystore` ở nơi an toàn, không commit vào repo.

> Nếu máy đang cài bản APK cũ (ký bằng khóa khác), hãy **Xuất file sao lưu** trước, gỡ app, cài bản mới rồi nhập lại file.

### Kết nối S20 FE với NAS OMV
1. Mở app **Habits** trên S20 FE -> vào tab **Cài đặt** (biểu tượng bánh răng/thanh trượt góc dưới cùng bên phải).
2. Ở mục **Địa chỉ NAS OMV**, nhập `http://<IP-OMV>:1606` (ví dụ `http://192.168.1.50:1606`).
3. Nếu trên OMV có đặt `SYNC_PIN`, nhập đúng mã PIN đó.
4. Bấm **Kiểm tra kết nối** -> **Đồng bộ ngay**. Từ sau, mỗi lần mở app khi về phòng KTX có Wi-Fi là app tự đồng bộ ngầm.

> **Mẹo dùng ở giảng đường / đi xa:** Cứ dùng app bình thường khi không có mạng. Nếu bạn dùng nhiều thiết bị và muốn đồng bộ tay qua **cáp USB Type-C**, vào **Cài đặt -> Xuất file sao lưu (.json)** trên điện thoại, chép qua cáp sang máy tính và bấm **Nhập & Gộp file (.json)** — dữ liệu hai bên sẽ tự động gộp thông minh không bị ghi đè!

---

## 3. Chạy thử ngay trên máy tính Windows này

Trong thư mục `d:\AntiGravity\habits`:
```powershell
$env:PATH = "D:\AntiGravity\tools\node-v22.23.5-win-x64;$env:PATH"
npm.cmd run build
node server/index.mjs
```
Sau đó mở trình duyệt tại `http://localhost:1606`.
