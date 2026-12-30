# Học tiếng Anh

Mã nền là `origin/main` tại `1bec77e`. Phiên bản này chứa Lấy gốc tiếng Anh v4, dùng Prisma với SQLite mặc định. Nhánh mới hỗ trợ cả MySQL. Trang `/hoc-tieng-anh` đọc tiến độ Lấy gốc qua `/api/english/roadmap`. Liên kết và lịch sử tại `/lay-goc-tieng-anh` được giữ nguyên.

## MySQL cục bộ của dự án

Bản chạy Windows hiện tại dùng MySQL 8 trên `127.0.0.1:3317`, database `coursefree`. Bản SQLite tại `Backend/prisma/dev.db` giữ dữ liệu trước thời điểm chuyển đổi và không đồng bộ các thay đổi mới. Cả hai module tiếng Anh cùng dùng kết nối Prisma của website. Khi có tệp `.local-mysql/active`, `npm run dev` và `npm start` trong Backend tự khởi động MySQL riêng nếu cần. Tệp kết nối nằm trong `.local-mysql/connection.env`. Phiên bản chạy từ Docker được cấu hình độc lập theo hướng dẫn bên dưới.

Thư mục `.local-mysql` chứa dữ liệu, nhật ký và thông tin kết nối riêng của máy. Giữ thư mục này ngoài Git và ngoài các thư mục phục vụ tệp công khai. Sao lưu database bằng mysqldump trước khi đổi cấu hình hoặc chuyển máy. Bản `coursefree_test` dùng để kiểm tra, có chứa dữ liệu sao chép từ bản cũ. Không dùng làm nguồn phục hồi sau khi đã học trên bản chính.

## Triển khai MySQL

1. Kiểm tra đúng cơ sở dữ liệu của website đã có bảng `User` và các bảng `English*`. Sao lưu và thử khôi phục trên bản thử. Khóa `User.id` cần tương thích với khóa ngoại mới (`VARCHAR(191)`, `utf8mb4_unicode_ci` trong schema mẫu).
2. Trong MySQL client, chọn cơ sở dữ liệu của website và chạy một lần `source Backend/prisma/grammar.mysql.sql` từ thư mục gốc dự án. Tệp chỉ tạo các bảng Grammar và ràng buộc của chúng. Không dùng `db push` để đồng bộ toàn bộ schema lên MySQL đang hoạt động.
3. Đặt `DATABASE_URL` trong môi trường backend theo kết nối MySQL hiện tại. Với Docker Compose, đặt `DB_PROVIDER=mysql` trong môi trường **build Compose** ở thư mục gốc và chạy `docker compose up -d --build`. Khi build MySQL, container không tự chạy migration. Với Node trực tiếp, trong Backend chạy `npm ci`, `npm run build:mysql`, rồi `npm start`. Trong Frontend giữ nguyên cấu hình địa chỉ backend, chạy `npm ci`, `npm run build`, `npm start`.
4. Đối chiếu số lượng và điểm trong `EnglishLessonProgress`, `EnglishExamAttempt` trước và sau khi triển khai. Kiểm tra đăng nhập, liên kết bài cũ và bài học tiếp trước khi xuất bản ngữ pháp.

Nếu website đang dùng SQLite, đổi chuỗi kết nối sẽ không chuyển dữ liệu cũ sang MySQL. Giữ mặc định SQLite để nâng cấp tại chỗ hoặc thực hiện một đợt chuyển dữ liệu có kiểm chứng riêng. Với môi trường SQLite thử nghiệm mới, chạy `npm run build` và `npm run db:push` trong Backend. Kiểm tra đề xuất thay đổi schema trước khi áp dụng cho dữ liệu cũ.

### Đọc dữ liệu khi nhập V9 trên SQLite

Backend bật chế độ WAL khi khởi động để các lượt đọc vẫn thấy dữ liệu đã lưu trong lúc nhập. Dùng ổ đĩa cục bộ và giữ nguyên thư mục `Backend/prisma` được gắn vào container. Khi ứng dụng đang chạy, dùng lệnh `.backup` của SQLite để sao lưu cơ sở dữ liệu. Chỉ sao chép `dev.db` có thể bỏ sót giao dịch trong `dev.db-wal`. Không xóa các tệp `-wal` và `-shm` bằng tay.

Nếu gặp P1008 khi tải trang, đợi giao dịch hoàn tất rồi kiểm tra lại danh sách chuyên đề. Lỗi đọc quá thời gian chờ không cho biết lần ghi có thất bại hay không.

### Khi Prisma báo P2021 với bảng English trên SQLite

Nếu SQLite đã có bảng `User` nhưng thiếu bảng Lấy gốc như `EnglishLesson` hoặc `EnglishExamAttempt`, sao lưu database rồi chạy `npm run db:english:sqlite` trong Backend. Lệnh chỉ bổ sung các bảng và chỉ mục còn thiếu của Lấy gốc, có thể chạy lại. Kiểm tra `/api/english/roadmap` và thống kê trong quản trị.

Nếu khóa học chưa có bài, dùng **Chọn file JSON & Import** với gói Lấy gốc đầy đủ khi muốn nhập nội dung. **Chỉ cập nhật Lý thuyết V4.1** chỉ sửa bài đã tồn tại theo ID. Nếu trước đây đã có lịch sử Lấy gốc mà nay database thiếu bảng, kiểm tra lại đường dẫn và bản sao lưu trước khi nhập. Tạo bảng trống không khôi phục lịch sử.

### Khi xem trước báo thiếu bảng ngữ pháp

Nếu database SQLite của website đã có bảng `User`, chạy `npm run db:grammar:sqlite` trong Backend để bổ sung riêng các bảng và chỉ mục ngữ pháp. Lệnh này có thể chạy lại, không sửa bảng đã tồn tại. Nếu báo thiếu cột trong bảng đã tồn tại, cần đối chiếu cấu trúc bảng với `prisma/schema.prisma`. Với MySQL dùng migration ở phần trên.

## Thay thế nội dung ngữ pháp bằng V9

Trong **Quản trị → Học tiếng Anh → 22 chuyên đề ngữ pháp → Nhập và duyệt**, chọn tệp **Ngu_phap_22_chuyen_de_ALL_IN_ONE_V9.json** (tối đa 64 MB). Các phần tải lên và yêu cầu xác nhận cần đi tới cùng tiến trình backend. Xem số lượng trước khi nhấn **Xác nhận sao lưu và thay thế 22 chuyên đề**.

Máy chủ kiểm tra schema, ID khóa học, phạm vi bài, liên kết, thứ tự và bảng đáp án. Trong một giao dịch, máy chủ kiểm tra khóa ngoại trên SQLite hoặc kiểm tra đủ 10 bảng InnoDB trên MySQL. Máy chủ ghi bản sao đầy đủ 10 bảng Grammar vào thư mục riêng **Backend/prisma/grammar-backups** và đọc lại để kiểm chứng trước khi xóa. Thư mục này chứa lịch sử người dùng, cần giới hạn quyền truy cập và lưu bền vững ngoài thư mục công khai. Nếu giao dịch lỗi, cơ sở dữ liệu hoàn tác thay đổi. Các bảng tài khoản, đăng ký và Lấy gốc giữ nguyên.

Mỗi lần nhập sẽ thay toàn bộ dữ liệu, kể cả ID đã có. V9 gồm 22 chuyên đề, 56 bài, 92 bộ luyện, 212 đề thi, 4.467 câu hỏi có đáp án hiển thị, 330 nguồn và 5.073 liên kết câu. Tổng thông báo là 10.252 bản ghi, không tính phiên bản nội bộ và lịch sử. Các ID trùng nội dung vẫn được lưu riêng. Các lượt thi giữ phiên bản câu hỏi lúc bắt đầu. Tiến độ và sổ ôn được nối lại theo ID tương thích. Bản sao giữ cả lịch sử không còn liên kết. Lượt thi đang làm thiếu ID tương thích sẽ khiến giao dịch dừng an toàn.

Sau khi quản trị viên xác nhận nhập V9, hệ thống tự duyệt và mở toàn bộ chuyên đề, bài học, 92 bộ luyện, 212 đề và 4.467 câu. Hệ thống giữ thời lượng gốc khi có, dùng 60 giây mỗi câu cho các đề thiếu thời lượng. Nếu có nội dung chưa mở được, giao dịch sẽ hoàn tác.

## Danh mục và kích hoạt đề nguồn

V9 lưu thứ tự từ `examCatalogue` vào từng đề sau khi đối chiếu `examView.sourceExamIds` của chuyên đề và bài học. Có 133 đề nguồn với 3.449 lượt câu, 23 đề tự biên soạn và 56 bài kiểm tra nhanh. Danh mục hiện tên, số câu và trạng thái của cả đề đang chờ duyệt. Nội dung và đáp án được bảo vệ theo quyền và thời điểm nộp bài.

Tất cả 133 đề nguồn có thể thi ngay sau khi nhập. Mục **Duyệt đề nguồn** vẫn cho phép mở lại các đề bị ẩn. Tự động duyệt khi nhập được ghi riêng với thao tác kiểm tra thủ công.

## Duyệt và học

- Hệ thống dùng 288 đáp án biên soạn, 3 đáp án nguồn đối chiếu và 4.119 khóa AI hợp lệ. Đáp án AI giữ nhãn riêng. Dùng **Duyệt đáp án AI** để kiểm tra hoặc sửa đáp án.
- 57 câu chỉ dùng để tham khảo, gồm 37 câu có khóa AI khác gợi ý OCR, 17 câu trùng lựa chọn và 3 câu có khóa điền từ lẫn nội dung OCR. Các câu này vẫn hiện trong đề, được xem đáp án sau khi nộp, không ảnh hưởng tổng điểm hay sổ câu sai. Đề không có câu đủ điều kiện chấm sẽ hiển thị “Chưa chấm”.
- Trang bài học chỉ liệt kê đề riêng của đúng chuyên đề và bài. Liên kết trong tab Thi online mở danh mục đầy đủ của chính chuyên đề, gồm cả đề theo bài và đề tổng hợp. Đề exam-mixed-001 được tách vào mục Tổng ôn toàn khóa trên trang danh sách chuyên đề. Các đề cố định giữ đủ câu và thứ tự gốc.
- Học viên hoàn thành bài sau khi xác nhận đã đọc và có lượt luyện được chấm. Lịch ôn theo ngày 1, 3, 7, 14. Trả lời đúng từ ngày đến hạn sẽ tăng bậc, trả lời sai sẽ đặt lại lịch ôn. Máy chủ chốt lượt thi theo hạn nộp.

## Hiển thị và lời giải V9

Câu hỏi dùng văn bản từ questionDisplay.stem, giữ 4.392 vị trí trống và đánh dấu targetWord. Mười câu có đáp án nằm trong ngoặc sau câu hỏi được ẩn phần đáp án này khi làm bài. Tệp gốc và bản ghi lịch sử vẫn giữ nguyên. Trước khi nộp, API chỉ trả về nội dung đề và dữ liệu cần cho việc làm bài. Các câu cần đối chiếu vẫn hiện ở vị trí gốc kèm nhãn riêng.

V9 có 45 câu điền từ chấp nhận nhiều cách trả lời. Trong 150 câu có hai chỗ trống, 139 câu chọn phương án ghép và 11 câu nhập hai ô. Hệ thống kiểm tra các biến thể theo từng ô trong answerSlots. Với bốn câu chỉ có khóa ghép, hệ thống tách cụm động từ theo phần văn bản cố định giữa hai ô và chấm cả cặp cùng nhau.

Trong **Ngân hàng**, chọn chuyên đề rồi lọc **Lỗi OCR hoặc định dạng** hoặc **Cần kiểm tra lại**. Mở câu hỏi để chèn _____ tại con trỏ, sửa lựa chọn, chỉ định đáp án, điều chỉnh từng bước giải và bản dịch. Khi thay đáp án, đối chiếu cả phản hồi từng phương án trước khi xác nhận. Việc sửa tạo phiên bản mới. Nếu một lượt thi, mục sổ ôn hoặc bản ghi tiến độ không thể giữ lại, giao dịch nhập V9 sẽ dừng.

Sau khi nộp, học viên xem phân tích theo analysisSteps, dấu hiệu trong câu, ngữ cảnh, lý do chọn hoặc loại đáp án và bản dịch khi có dữ liệu. Các phần trùng lặp được gộp khi hiển thị.

Sau khi trả lời lúc luyện tập hoặc nộp bài thi, máy chủ trả về đáp án, lời giải và câu hoàn chỉnh nếu có. Lời giải lấy từ solutionFeedback, dự phòng bằng question.explanation và answer.explanation. Trắc nghiệm dùng optionFeedback theo ID. Câu điền từ so khớp knownMistakes sau khi chuẩn hóa như khi chấm. Với lỗi chưa có trong danh sách, học viên xem giải thích ngữ pháp chung. Công thức và ví dụ lỗi thường gặp được lấy từ phần lý thuyết phù hợp với quy tắc của câu. Không gọi dịch vụ AI khi làm bài.

Khi mở lịch sử cũ, hệ thống chỉ bổ sung phản hồi từ phiên bản mới nếu nội dung câu, lựa chọn và khóa đáp án khớp. Điểm và đáp án của lượt thi cũ được giữ nguyên.

## Kiểm thử nhập V9 trên SQLite

Trong Backend, dùng Node 22.13+ và Prisma Client được tạo từ `prisma/schema.prisma`, chạy `node --require tsx/cjs tests/grammar-v9-sqlite.cjs`. Bài kiểm thử dùng SQLite tạm để nhập tệp V9, kiểm tra bản sao lưu, tiến độ học và khóa ngoại.

## Kiểm thử MySQL

Trong Backend, dùng một database MySQL trống dành riêng cho kiểm thử trên 127.0.0.1, tên kết thúc bằng _test. Đặt DATABASE_URL của tiến trình trỏ tới database đó. Giữ tệp V9 ở gốc dự án hoặc đặt GRAMMAR_JSON. Trên máy dùng .local-mysql, chạy node prisma/local-mysql.cjs để chuẩn bị client cục bộ. Với máy dùng client MySQL mặc định, chạy npm run build:mysql.

```sh
node prisma/mysql.cjs
npx prisma db push --schema prisma/schema.mysql.prisma --skip-generate
npm run test:grammar:v9
```

Kiểm thử tạo người dùng và lịch sử mẫu. Dùng database thử trống khác cho lần chạy tiếp theo. Bộ kiểm thử kiểm tra tự động kích hoạt, làm và nộp đủ 212 đề, đối chiếu 92 bộ luyện với tệp gốc, nhập qua API, rollback khi lỗi giữa giao dịch, nhập lại, liên kết mọi câu, lọc bài, luyện tập, ôn tập, duyệt AI, thi và bảo toàn lịch sử Lấy gốc. Trong Frontend chạy npm run build.
