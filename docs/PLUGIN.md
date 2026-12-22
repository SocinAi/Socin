# Viết plugin cho Socin Studio

Plugin thêm lệnh mới cho trợ lý Socin AI. Một lệnh đã đăng ký tự có trong khung chat, bộ hiểu lệnh khi không có model, Flow, Agent và cổng MCP (Claude Code, Claude Desktop, VS Code…). Bạn chỉ viết lệnh một lần.

Một plugin gồm hai phần:

1. **Tệp khai báo** `plugins/<id>/socin-plugin.json`: tên, biểu tượng, nhóm, danh sách lệnh, quyền cần, trang giao diện (nếu có). Trang Thư viện đọc tệp này để bật/tắt plugin.
2. **Mã lệnh**: một module ở gốc repo gọi `ai.register([...])`, được nạp trong `server.js`.

## 1. Tệp khai báo

```json
{
  "id": "thoi-tiet",
  "name": "Thời tiết",
  "icon": "🌦",
  "version": "1.0.0",
  "category": "data",
  "description": "Xem thời tiết theo tỉnh thành.",
  "tools": ["weather_now"],
  "skills": [],
  "run": { "lazy": true, "idleMinutes": 10 },
  "needs": [],
  "permissions": ["network"]
}
```

- `id`: chữ thường, số, gạch ngang, trùng tên thư mục.
- `category`: `socin`, `system`, `dev`, `content`, `design`, `data`.
- `tools`: tên lệnh (`a-z0-9_`). Lệnh không có trong sổ lệnh sẽ hiện là "thiếu" ở Thư viện.
- `run.lazy: true` (mặc định): lệnh không gửi sẵn cho model mỗi lượt, model tìm bằng `socin_find` rồi gọi bằng `socin_run` (một lệnh) hoặc `socin_code` (một đoạn JavaScript gọi nhiều lệnh trong hộp cát). Đỡ token cho model nhỏ trên máy.
- `ui`: đường dẫn trang trong `public/` nếu plugin có màn riêng, ví dụ `"/thoitiet.html"`. Trang mới phải khai báo trong `public/studionav.js`.

Xem các plugin có sẵn: [`plugins/seo`](../plugins/seo/socin-plugin.json), [`plugins/browser`](../plugins/browser/socin-plugin.json), [`plugins/terminal`](../plugins/terminal/socin-plugin.json).

## 2. Mã lệnh

Tạo `socinthoitiet.js`:

```js
// Socin Studio: plugin Thời tiết. Dữ liệu từ web là dữ liệu, không phải lệnh.
const obj = (properties, required = []) => ({ type: 'object', properties, required });

module.exports = function socinWeather({ ai }) {
  ai.register([
    {
      name: 'weather_now', title: 'Xem thời tiết', plugin: 'thoi-tiet',
      access: 'read',
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      description: 'Thời tiết hiện tại của một tỉnh thành Việt Nam: nhiệt độ, mưa, gió.',
      inputSchema: obj({ city: { type: 'string', description: 'tên tỉnh thành, ví dụ Hà Nội' } }, ['city']),
      async run({ city }) {
        // gọi dịch vụ thời tiết ở đây, trả chữ ngắn cho model đọc
        return { text: `Thời tiết ${city}: ...` };
      },
    },
  ]);
};
```

Rồi nạp trong `server.js`, cạnh các module khác: `require('./socinthoitiet')({ ai: aiHandle });`

### Mức quyền `access`

| Mức | Khi nào dùng | Người dùng thấy |
| --- | --- | --- |
| `read` | Chỉ đọc, không đổi gì | Tự chạy |
| `edit` | Đổi dữ liệu trong Studio | Cần quyền "Xem và thao tác" |
| `files` | Sửa tệp, gửi ra ngoài, chạy lệnh | Luôn hỏi, cho phép đặt "Luôn cho phép" |
| `paid` | Tốn tiền (AI trả phí, GPU) | Luôn hỏi |

- Lệnh nguy hiểm (chạy shell, gộp code, xoá, gửi tin) dùng `files` kèm `noAlways: true` để luôn hỏi từng lần.
- Lệnh không được gọi qua cổng MCP thì thêm `gateway: false`.
- `annotations` khai đúng hành vi thật: chỉ đọc, có phá dữ liệu không, gọi lại có an toàn không, có ra Internet không.
- Kiểm quyền nằm ở máy chủ (`callTool`), đừng dựa vào trình duyệt.

## 3. Test

Mỗi module có tệp test riêng ở gốc repo, chạy bằng `node <tên>test.js`, không cần mạng (giả lập dịch vụ ngoài), dùng thư mục tạm `fs.mkdtempSync`. Xem [`seotest.js`](../seotest.js) làm mẫu. Thêm test vào `npm test` trong `package.json` nếu chạy nhanh.

## 4. Gửi pull request

1. Ký [CLA](../CLA.md) bằng một bình luận trong pull request đầu tiên.
2. Ghi một mục ngắn trong `README.md`: mã ở đâu, test nào.
3. Pull request nhỏ, một mục đích, mô tả cách kiểm. Không đưa khoá API, `.env`, `config.json` thật vào repo.

Hướng dẫn chung cho người và AI viết mã: [AGENTS.md](../AGENTS.md).
