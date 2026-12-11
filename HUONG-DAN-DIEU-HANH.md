# Hướng dẫn trang Điều hành giải

Trang `dieu-hanh.html` dùng để điều hành từng sự kiện đã tạo trên Tam Điệp PickleHub: chia bảng, lịch thi đấu, nhập tỷ số trực tiếp, bảng xếp hạng và nhánh loại trực tiếp.

## Việc cần làm MỘT LẦN: cấp quyền ghi trên Firebase

Dữ liệu điều hành lưu ở nhánh mới `tam_diep_ops`. Nếu Rules hiện tại chưa cho phép ghi nhánh này, khi BTC bấm tạo lịch sẽ thấy báo "Firebase từ chối ghi".

1. Mở Firebase Console → project **tamdiephub** → **Realtime Database** → tab **Rules**.
2. Trong khối `"rules": { ... }` hiện có, thêm nhánh `tam_diep_ops` như trong file [`database.rules.dieu-hanh.json`](database.rules.dieu-hanh.json). **Không xóa các nhánh cũ.**
3. Bấm **Publish**.

Quy tắc: ai cũng xem được lịch và tỷ số; chỉ tài khoản BTC (có trong `tam_diep_admins`) được ghi.

## Cách dùng trong ngày thi đấu

1. Trên hub, ở mỗi sự kiện bấm **Lịch thi đấu & tỷ số** (hoặc nút **Điều hành** khi đang ở chế độ BTC).
2. Bấm **Đăng nhập BTC** (cùng tài khoản của hub) → tab **Thiết lập (BTC)**.
3. Chọn nội dung (Đôi nam, Đôi nam nữ...), chọn thể thức:
   - **Vòng bảng + loại trực tiếp**: chia bảng theo tổng điểm trình (kiểu rắn để cân sức), đánh vòng tròn trong bảng, rồi N đội đầu mỗi bảng vào nhánh.
   - **Vòng tròn 1 lượt**: tất cả đánh với nhau, xếp hạng chung.
   - **Loại trực tiếp**: xếp hạt giống theo điểm trình, đội mạnh được miễn đấu (bye) nếu số đội lẻ.
4. Bấm **Nạp đăng ký & tạo bảng + lịch**. Có thể đổi bảng cho từng đội trước khi trận đầu bắt đầu.
5. Tab **Lịch & tỷ số**: bấm **Bắt đầu** → bấm +/− hoặc gõ tỷ số → **Kết thúc trận**. Khán giả thấy tỷ số cập nhật ngay.
6. Hết vòng bảng: tab Thiết lập → **Tạo nhánh loại trực tiếp**. Đội thắng tự vào trận kế tiếp.

Gửi link khán giả (cuối tab Thiết lập) vào nhóm Zalo để mọi người theo dõi.

## Chạy thử không cần Firebase

Mở `dieu-hanh.html?giai=ev_demo&demo=1`: dùng dữ liệu mẫu, chỉ lưu trong trình duyệt, đăng nhập BTC bằng email/mật khẩu bất kỳ.

## Giới hạn hiện tại

- Trọng tài nhập tỷ số cần tài khoản BTC (chưa có tài khoản trọng tài riêng).
- Mỗi trận 1 game; chưa có thể thức MLP (dự kiến bước 4) và chưa tự cập nhật điểm trình sau giải.
- Gói Firebase miễn phí giới hạn khoảng 100 người mở trang cùng lúc.
