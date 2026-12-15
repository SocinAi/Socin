# Đóng góp cho Socin Studio

Cảm ơn bạn muốn đóng góp. Socin Studio phát hành theo giấy phép [AGPL-3.0](LICENSE).

## Trước khi bắt đầu

- Đọc và đồng ý với [CLA](CLA.md) (một lần, bằng một bình luận trong pull request đầu tiên).
- Việc lớn (tính năng mới, đổi cấu trúc dữ liệu): mở issue trao đổi trước.
- Không đưa khoá API, mật khẩu, token, file `.env` hay `config.json` thật vào repo, issue hay pull request.

## Chạy và kiểm tra

```bash
npm start      # mở http://127.0.0.1:4777
npm test       # toàn bộ test, không cần mạng (Socin, MCP, Ollama, GitHub đều giả lập)
```

Không cần `npm install`: Socin Studio chỉ dùng thư viện có sẵn của Node 18+. `playwright` là tuỳ chọn, chỉ cho S Test Hub kiểm tra giao diện.

## Thêm lệnh cho trợ lý

Mỗi tính năng mới nên có lệnh trong mảng `TOOLS` của `socinai.js` (tên, mô tả, `inputSchema`, mức quyền `read` / `edit` / `files` / `paid`). Lệnh này tự có mặt trong chat, trong bộ hiểu lệnh khi không có model và trong cổng MCP. Thêm test vào `socinaitest.js`. Hướng dẫn đầy đủ cho plugin: [docs/PLUGIN.md](docs/PLUGIN.md).

## Quy ước

- Commit và pull request viết tiếng Việt hoặc tiếng Anh, mô tả rõ thay đổi và cách kiểm.
- Giữ pull request nhỏ, một mục đích.

## Nhãn hiệu

"Socin", "Socin Studio" và logo là nhãn hiệu của Socin. Bạn được tự do fork theo AGPL-3.0, nhưng bản phân phối đã sửa đổi phải dùng tên và logo khác.
