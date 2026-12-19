# Hướng dẫn cài đặt và sử dụng

Mô hình: một người dùng, một điện thoại Android, một laptop, một NAS OpenMediaVault (OMV) ở ký túc xá. Ở KTX dùng mạng LAN, ra ngoài dùng Tailscale. Dữ liệu luôn nằm sẵn trên máy, nên mất mạng vẫn dùng bình thường và tự đồng bộ khi kết nối lại.

---

## 1. Chạy server trên NAS

Server là một container Node.js, toàn bộ dữ liệu nằm trong **một file `habits.sqlite`**.

1. Copy dự án lên NAS (hoặc `git clone`).
2. Mở `docker-compose.yml`, sửa hai chỗ:
   ```yaml
   environment:
     - SYNC_PIN=chuoi-dai-it-nhat-12-ky-tu   # BẮT BUỘC, xem ghi chú bên dưới
   volumes:
     - /srv/dev-disk-by-uuid-XXXX/appdata/habits:/data   # đường dẫn thật trên ổ Data
   ```
3. Chạy:
   ```bash
   docker compose up -d --build
   ```
   (hoặc dùng OMV: Services → Compose → Files → **Up**).
4. Kiểm tra: mở `http://<IP-NAS>:1606/api/health`, thấy `"ok": true` và `"pinRequired": true` là đúng.

> **Luôn đặt `SYNC_PIN`.** Mạng KTX có nhiều người dùng chung. Khi chưa có PIN, bất kỳ ai cùng mạng đều đọc, ghi được dữ liệu của bạn và còn đặt được PIN để khóa bạn ra ngoài.
>
> Nếu sau này bạn đổi PIN ngay trong app, PIN mới được lưu trong SQLite và **thay thế** giá trị `SYNC_PIN` trong compose. Nếu quên PIN: dừng container, mở `habits.sqlite` và chạy `DELETE FROM meta WHERE key = 'sync_pin_scrypt';` để quay về PIN trong compose.

Cập nhật phiên bản mới: `git pull` rồi `docker compose up -d --build`. Dữ liệu trong volume không bị mất.

---

## 2. Tailscale

1. Cài Tailscale trên NAS, điện thoại và laptop, đăng nhập cùng một tài khoản.
2. Lấy địa chỉ NAS: chạy `tailscale ip -4` trên NAS (dạng `100.x.y.z`), hoặc dùng tên MagicDNS của NAS trong trang quản trị Tailscale.
3. **Dùng đúng một địa chỉ này cho mọi nơi**, cả ở KTX lẫn bên ngoài. Tailscale tự đi đường trực tiếp trong LAN nên vẫn nhanh. Nhờ vậy không phải đổi cấu hình khi di chuyển.

Lưu ý:
- Android chỉ chạy một VPN cùng lúc, và Tailscale sẽ chiếm chỗ đó. Cần bật Tailscale thì mới đồng bộ được.
- Nếu không muốn dùng Tailscale ở KTX, bạn vẫn dùng được `http://<IP-LAN-NAS>:1606`, nhưng khi đó phải tự đổi địa chỉ trong app mỗi lần đổi chỗ.

---

## 3. Cài app lên điện thoại (APK)

CI tự build khi bạn push lên `main` (hoặc chạy tay ở tab **Actions → Build Android APKs → Run workflow**).

1. Vào lần chạy mới nhất, mục **Artifacts**, tải:
   - `Habits-S20FE-debug`: bản chính, có đồng bộ NAS.
   - `Habits-Standalone-apk`: bản dự phòng, không có tính năng đồng bộ. Hai bản dùng hai `appId` khác nhau nên cài song song được, dữ liệu tách biệt.
2. Giải nén lấy `app-debug.apk`, chép sang điện thoại và cài.

### Khóa ký (làm một lần)

Mọi lần build phải ký bằng **cùng một khóa**, nếu không Android sẽ không cho cài đè và bạn phải gỡ app, mất dữ liệu cục bộ (chưa đồng bộ).

1. Tạo khóa:
   ```bash
   keytool -genkeypair -keystore debug.keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
   ```
2. Chuyển sang base64 (Linux/macOS: `base64 -w0 debug.keystore`; PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\debug.keystore"))`).
3. Trên GitHub: **Settings → Secrets and variables → Actions → New repository secret**, tên `DEBUG_KEYSTORE_BASE64`, dán chuỗi vừa tạo.
4. Cất file `debug.keystore` ở nơi an toàn, **không commit vào repo** (đã có trong `.gitignore`).

Nếu build báo cảnh báo `DEBUG_KEYSTORE_BASE64 is not set`, nghĩa là secret chưa có.

### Kết nối app với NAS

1. Mở app, mở menu bên trái và vào **Cài đặt**.
2. Ở mục đồng bộ, nhập địa chỉ NAS (ví dụ `http://100.x.y.z:1606`) và mã PIN.
3. Bấm **Kiểm tra kết nối**, sau đó **Đồng bộ ngay**.
4. Giữ bật **Tự động đồng bộ**: app sẽ đồng bộ lúc mở và mỗi khi quay lại màn hình (cách nhau ít nhất 30 giây).

---

## 4. Dùng trên laptop

Mở bản web do NAS phục vụ: `http://<địa-chỉ-NAS>:1606` và nhập địa chỉ NAS + PIN trong **Cài đặt** như trên điện thoại (hoặc để trống địa chỉ, app sẽ tự dùng địa chỉ của trang đang mở).

- **Chỉ mở bằng một URL duy nhất** và bookmark nó. Trình duyệt lưu dữ liệu riêng cho từng địa chỉ, nên mở bằng IP LAN hôm nay và IP Tailscale hôm sau sẽ tạo ra hai bản dữ liệu cục bộ tách nhau.
- Trang chỉ tải được khi NAS truy cập được (bản web không có chế độ offline hoàn toàn). Khi cần dùng mà không có NAS, hãy dùng điện thoại.

---

## 5. Sao lưu và khôi phục

- **Dữ liệu gốc:** file `habits.sqlite` trong thư mục volume. Hãy đưa thư mục này vào lịch sao lưu của OMV.
- **Sao lưu tay:** trong **Cài đặt** có chức năng xuất file `.json`. Nên xuất định kỳ và cất ở nơi khác NAS.
- **Nhập lại:** chức năng nhập `.json` **gộp** vào dữ liệu hiện có (bản mới hơn của từng mục sẽ thắng), không ghi đè.
- **Tự sao lưu khi ghi đè:** mỗi lần bạn chọn "dùng dữ liệu máy này ghi đè NAS", server lưu bản cũ vào `backups/` cạnh file sqlite và giữ 5 bản gần nhất.

---

## 6. Xử lý sự cố

| Triệu chứng | Nguyên nhân và cách xử lý |
|---|---|
| "Không thể kết nối tới NAS" | Kiểm tra Tailscale đã bật, container đang chạy, và địa chỉ có đúng cổng `1606` |
| "Sai hoặc thiếu mã PIN" | Nhập lại PIN trong Cài đặt. Sai quá 15 lần trong 5 phút sẽ bị khóa tạm thời |
| Hộp thoại xung đột khi đồng bộ lần đầu | Cả máy và NAS đều đã có dữ liệu riêng. Chọn gộp để giữ cả hai |
| Hộp thoại "NAS đã bị thay thế" | File sqlite trên NAS đã bị tạo mới hoặc ghi đè. Chọn gộp, hoặc dùng bản trên NAS/bản trên máy tùy bản nào đúng |
| Không cài đè được APK | APK mới được ký bằng khóa khác. Xuất `.json`, gỡ app, cài lại rồi nhập |

---

## 7. Chạy thử trên máy tính (phát triển)

Xem mục "Chạy khi phát triển" trong [README.md](README.md).
