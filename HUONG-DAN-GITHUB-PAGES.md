# Aurelis / ArtMind — bản demo GitHub Pages

## Rà soát dự án

- Đây là ứng dụng triển lãm tranh ArtMind (thương hiệu giao diện Aurelis), React/Vite, React Router, React Three Fiber; Backend Express / MySQL chạy mặc định cổng 4000.
- Snapshot có sẵn từ SQL: 28 tác phẩm công khai, 14 họa sĩ, 14 danh mục và 7 phong cách. Các trường đã chuyển snake_case sang camelCase theo API hiện tại; giữ tiêu đề, mô tả, tác giả, ảnh, năm, chất liệu, kích thước, lượt xem, màu sắc.
- 28/28 tác phẩm có URL ảnh HTTPS; 32 URL riêng biệt nếu tính ảnh chính/thumbnail. Các ảnh là URL bên ngoài, không phải file tranh trong uploads tại thời điểm xuất SQL. Chưa kiểm tra được từng URL bên ngoài có còn hoạt động hay cho phép CORS hay không.
- Các file ảnh banner scene0, scene1, scene2 và chatbot trong frontend/public đã có sẵn; sửa đường dẫn có base repo. Gallery 3D có lớp xử lý lỗi ảnh để một texture lỗi không khiến cả cảnh sập.
- Không đưa users/password_hash, token, private analytics, chat logs, lịch sử tìm kiếm/nhận diện vào snapshot. Không đưa .env hoặc SQL dump vào gói ZIP.
- Sửa .gitignore bị lẫn ký tự NUL, để tránh Fork hiện node_modules. SQL dump gốc chứa thông tin tài khoản và lịch sử, cần giữ riêng tư.

## 1. Cài đặt
Sao lưu dự án đang có. Giải nén ZIP, chép toàn bộ .github, frontend và .gitignore vào thư mục gốc Aurelis đang có (chọn ghi đè các file trùng tên; không xóa thư mục frontend gốc). Không thay thế Backend hoặc MySQL.

## 2. Kiểm tra Git và bảo mật trước khi push
Trong Terminal dự án gốc:
```powershell
git status
git ls-files -- backend/.env database/schema.sql frontend/node_modules backend/node_modules
```
Nếu trước đây đã theo dõi các thư mục thư viện hoặc file nhạy cảm, lệnh sau bỏ theo dõi KHÔNG xóa bản local:
```powershell
git rm -r --cached --ignore-unmatch -- frontend/node_modules backend/node_modules
git rm --cached --ignore-unmatch -- backend/.env database/schema.sql
```
Nếu đã từng push thông tin cấu hình mật hoặc dữ liệu tài khoản lên repo công khai, xóa khỏi commit mới không xóa lịch sử Git. Đổi/thu hồi các khóa và mật khẩu đã lộ; cân nhắc chuyển repo nhạy cảm sang private và tạo repository demo sạch. Không publish file SQL nguyên bản.

## 3. Dùng ngay dữ liệu có sẵn
Không bắt buộc mở MySQL hoặc Backend. File frontend/src/demo/catalogue.json chứa dữ liệu công khai đã xuất từ SQL.

Nếu muốn xuất dữ liệu mới nhất từ MySQL, khởi động MySQL đang có và chạy backend:
```powershell
cd backend
npm run dev
```
Giữ terminal đó mở. Mở terminal khác ở thư mục gốc:
```powershell
cd frontend
node scripts/export-demo.mjs
node scripts/prepare-demo-assets.mjs
```
Nếu backend dùng cổng khác, đặt $env:DEMO_SOURCE_API="http://localhost:PORT/api" trước khi chạy export.
Script chỉ truy cập các API đọc công khai; không gọi chi tiết làm tăng lượt xem, không đưa thông tin người dùng vào JSON. Khi cần chạy seed, không chạy lại SQL dump vào DB đang có.

Nếu ảnh ngoài bị lỗi, đặc biệt 3D do CORS, có thể tùy chọn tải ảnh về local (chỉ với ảnh được phép lưu và phân phối):
```powershell
node scripts/mirror-demo-images.mjs
```
Script giữ nguồn gốc URL trong trường Original, bỏ qua ảnh tải thất bại, cập nhật snapshot với file thành công. Phải commit frontend/public/demo-images/ cùng snapshot. Không cần dùng bước này nếu URL ngoài đã hoạt động.

## 4. Push GitHub
Tại thư mục gốc:
```powershell
git add .gitignore .github/workflows/deploy.yml frontend/vite.config.js frontend/scripts frontend/src/demo frontend/src/api/client.js frontend/src/api/demoAdapter.js frontend/src/App.jsx frontend/src/main.jsx frontend/src/features/auth/authSlice.js frontend/src/features/virtual-gallery/MuseumScene.jsx frontend/src/pages/Home.jsx frontend/src/pages/AISearch.jsx frontend/src/components/ChatbotWidget.jsx frontend/src/components/PaintingCard.jsx
git status
git commit -m "Add static ArtMind GitHub Pages demo"
git push origin main
```
Nếu đã chạy mirror, thêm riêng git add frontend/public/demo-images trước commit. Nếu xuất snapshot mới có ảnh local /uploads, thêm riêng file công khai tương ứng trong backend/uploads; workflow tự sao chép. Không git add toàn bộ backend/uploads nếu có ảnh cá nhân; không commit frontend/public/uploads hoặc node_modules.

GitHub repository > Settings > Pages > Source > GitHub Actions. Vào Actions > Deploy ArtMind demo > Run workflow nếu chưa chạy hoặc push lại main. Nếu thành công, Settings > Pages > Visit site. Địa chỉ dự kiến theo repository: https://USERNAME.github.io/ArtMind/ (tự xác định tên repo, không hardcode tên tài khoản). Gallery: /ArtMind/#/gallery, triển lãm: /ArtMind/#/virtual-gallery.

## 5. Kiểm tra local nếu muốn
```powershell
cd frontend
npm ci
node scripts/prepare-demo-assets.mjs
$env:VITE_DEMO_MODE="true"
npm run dev
```
Mở http://localhost:5173/#/gallery. Dừng server rồi Remove-Item Env:VITE_DEMO_MODE để quay lại local thật.

## 6. Phạm vi demo
- Trang home, gallery, bộ lọc theo danh mục/hoạ sĩ/phong cách/bề mặt/màu, sắp xếp, phân trang, chi tiết, tác phẩm tương tự, triển lãm 3D dùng dữ liệu snapshot.
- AI Search chỉ tìm từ khóa offline, được ghi chú rõ. Tóm tắt AI chỉ hiển thị nếu đã có sẵn trong dữ liệu. Chatbot thật, nhận diện ảnh AI, đăng nhập, upload, tài khoản, admin và thao tác dữ liệu không khả dụng trên bản demo tĩnh.
- Local không bật VITE_DEMO_MODE vẫn kết nối Backend thật như cũ.
- Snapshot JSON được đóng gói vào JavaScript khi build (tên chunk có hash), tránh lỗi cache JSON cũ gặp ở dự án Coffee.
- Đã kiểm tra 15 kiểm thử adapter, xuất snapshot bằng API mô phỏng, cú pháp các file JS/JSX và script sao chép ảnh. Chưa build React hoàn chỉnh: npm registry không truy cập được trong môi trường kiểm tra và cache thiếu zustand. Chưa kiểm tra ảnh ngoài hay WebGL thực tế; xem logs GitHub Actions và test các đường dẫn sau deploy.
