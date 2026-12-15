<p align="center"><img src="public/brand/socin-icon.svg" width="96" alt="Socin"></p>

<h1 align="center">Socin Studio</h1>

<p align="center"><b>Trợ lý AI chạy ngay trên máy bạn.</b><br>Trò chuyện để mở ứng dụng, lập trình, kiểm thử repo, triển khai máy chủ, thao tác trình duyệt và kết nối nhiều AI qua MCP.</p>

<p align="center">
  <a href="LICENSE"><img alt="Giấy phép AGPL-3.0" src="https://img.shields.io/badge/gi%E1%BA%A5y%20ph%C3%A9p-AGPL--3.0-0e7490"></a>
  <img alt="Node 18+" src="https://img.shields.io/badge/Node-18%2B-339933?logo=node.js&logoColor=white">
  <img alt="macOS, Windows, Linux" src="https://img.shields.io/badge/macOS%20%C2%B7%20Windows%20%C2%B7%20Linux-555">
  <a href="https://m8ven.ai/mcp/samuelmastercheef/socin?s=readme"><img alt="M8ven Score" src="https://m8ven.ai/badge/mcp/samuelmastercheef/socin"></a>
  <img alt="Chạy offline" src="https://img.shields.io/badge/ch%E1%BA%A1y-offline-f59e0b">
</p>

<p align="center">
  <a href="#cài-đặt-trong-1-phút">Cài đặt</a> ·
  <a href="#có-gì-bên-trong">Tính năng</a> ·
  <a href="docs/HUONG-DAN.md">Hướng dẫn đầy đủ</a> ·
  <a href="#hệ-sinh-thái-socin">Hệ sinh thái Socin</a> ·
  <a href="https://socin.org">socin.org</a> ·
  <a href="README.en.md">English</a>
</p>

<p align="center"><img src="docs/screenshot.png" width="860" alt="Màn trò chuyện của Socin Studio"></p>

---

## Socin Studio là gì

Socin Studio là ứng dụng chạy trên máy tính của bạn (mở ở `http://127.0.0.1:4777`). Màn chính là **cuộc trò chuyện với trợ lý Socin AI**: bạn gõ "mở S VPS", "sửa hàm này rồi chạy test", "lấy bảng giá trên trang này"… và trợ lý gọi đúng công cụ, cho bạn xem từng lệnh, hỏi trước khi làm việc lớn.

**Dành cho:** người làm nội dung, chủ doanh nghiệp nhỏ và lập trình viên muốn một trợ lý AI dùng được cả khi mất mạng, giữ dữ liệu trên máy mình.

- **Chạy offline được.** Không đăng nhập, không có mạng vẫn dùng được với model trên máy (Ollama, mặc định Qwen3.5 4B).
- **Có mạng thì mạnh hơn.** Đăng nhập tài khoản [Socin](https://app.socin.org) để dùng AI của doanh nghiệp (Claude, Gemini, OpenAI) mà không phải dán khoá vào máy.
- **Hỏi trước khi làm.** Sửa file, chạy lệnh, triển khai, gửi form đều hiện thẻ Cho phép / Từ chối.
- **Không cần cài thư viện.** Chỉ dùng Node có sẵn.

## Cài đặt trong 1 phút

Cần **Node 18+** và **git**.

```bash
git clone https://github.com/samuelmastercheef/Socin.git
cd Socin
npm start
```

Mở **http://127.0.0.1:4777**. Trên macOS có thể bấm đúp `start.command`, trên Windows bấm đúp `start-windows.cmd`. Cập nhật: `git pull` rồi chạy lại.

Lần đầu mở, chọn một trong hai:

| | Bạn có gì |
|---|---|
| **Đăng nhập Socin** | Nhập địa chỉ Socin (ví dụ `https://app.socin.org`) và khoá S Creator (Socin → Nội dung & Đăng bài → Khoá S Creator). Có AI Socin, lệnh Socin (tài khoản mạng xã hội, bài nháp, máy từ xa) và kho plugin mới nhất. |
| **Dùng offline** | Model trên máy và mọi công cụ cục bộ. Bấm **Cài Ollama** rồi **Đồng ý tải** model ở lần đầu. |

## Có gì bên trong

| | Tính năng | Tóm tắt |
|---|---|---|
| 💬 | [Trò chuyện](docs/HUONG-DAN.md#trò-chuyện-với-socin-ai) | Chữ chạy dần, sửa và hỏi lại có phiên bản, rẽ nhánh, nén hội thoại dài, xem trực tiếp HTML/Mermaid/React, trí nhớ về bạn, duyệt quyền từng lệnh |
| 📁 | [Dự án, luồng, định kỳ](docs/HUONG-DAN.md#dự-án-luồng-định-kỳ-ngữ-cảnh-kiểu-claude) | Hướng dẫn, trí nhớ, tệp (PDF, Word, web), artifacts; việc chạy song song; lịch chạy; nhập dự án từ Claude, ChatGPT, Gemini |
| 🧑‍💻 | [Socin Code](docs/HUONG-DAN.md#socin-code-lập-trình-kiểu-claude-code) | Lập trình bằng lời: đọc mã, sửa file có diff và Hoàn tác, chạy lệnh, git; Claude điều phối, thợ chạy song song trong worktree riêng, kiểm định trước khi gộp |
| 🔀 | [Flow và Agent](docs/HUONG-DAN.md#flow-và-agent-socin-studio) | Luồng việc kéo thả, agent riêng theo vai trò, nhóm agent (lần lượt, song song, làm – duyệt, tranh luận) |
| 🌐 | [Trình duyệt](docs/HUONG-DAN.md#trình-duyệt-tiện-ích-socin-cho-chromeedge) | Tiện ích Chrome/Edge: đọc trang, điền form, lấy bảng ra CSV, xin phép từng trang |
| 🔌 | [Plugin và MCP](docs/HUONG-DAN.md#plugin-và-mcp) | Gọi máy chủ MCP khác (S Draw, Blender, Figma, GitHub…); mở cổng MCP để Claude Desktop, Cursor, VS Code dùng công cụ Socin |
| ⌨️ | [S Terminal](docs/HUONG-DAN.md#s-terminal-terminal-ngay-trong-studio) | Terminal ngay trong Studio: nhiều phiên, lệnh nhanh, AI chạy lệnh khi bạn đồng ý từng lệnh |
| 🖥️ | [Máy trạm](docs/HUONG-DAN.md#máy-trạm-chat-với-studio-này-từ-máy-khác) | Chat với Studio trên máy này từ điện thoại hay laptop khác, không mở cổng |
| 🧰 | [Công cụ đi kèm](docs/HUONG-DAN.md#công-cụ-đi-kèm) | Socin CI, S Test Hub, S VPS, S GitHub, S Creator, S Remote, Kho file… |

<table>
  <tr>
    <td width="50%"><img src="docs/socin-code/hoi-thoai/sau-3-xong.png" alt="Socin Code sửa lỗi và chạy test"><br><sub>Socin Code: giao việc bằng lời, xem diff, chạy test</sub></td>
    <td width="50%"><img src="docs/socin-studio/nhap/4-du-an-da-nhap.png" alt="Dự án với hướng dẫn, trí nhớ, tệp"><br><sub>Dự án: hướng dẫn, trí nhớ, tệp và luồng</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/socin-browser/7-studio-giao-viec.png" alt="Tiện ích trình duyệt lấy bảng giá"><br><sub>Tiện ích trình duyệt: Studio giao việc, lấy bảng ra CSV</sub></td>
  </tr>
</table>

Đọc từng tính năng chi tiết trong **[Hướng dẫn đầy đủ](docs/HUONG-DAN.md)**.

## Hệ sinh thái Socin

Socin Studio là một phần của [Socin](https://socin.org), bộ công cụ cho người làm nội dung và doanh nghiệp nhỏ ở Việt Nam.

| Sản phẩm | Là gì | Ở đâu |
|---|---|---|
| **Socin** | Nền tảng quản lý mạng xã hội, chăm sóc khách hàng, nội dung và live bán hàng trên web | [socin.org](https://socin.org) · [app.socin.org](https://app.socin.org) |
| **Socin Studio** | Trợ lý AI chạy trên máy (repo này), mã nguồn mở | Bạn đang ở đây |
| **S Draw** | Phần mềm thiết kế nội thất 2D/3D có AI, mã nguồn mở, kết nối với Socin Studio qua MCP | [samuelmastercheef/SDraw](https://github.com/samuelmastercheef/SDraw) |

## Cấu hình

`config.json` (sao từ `config.example.json`, không đưa lên git):

| Khoá | Mặc định | Ý nghĩa |
|---|---|---|
| `port` | `4777` | Cổng chạy |
| `workspace` | `~/TestHubWorkspace` | Thư mục làm việc: repo, báo cáo, dữ liệu chat (`socin-studio/`), khoá trên máy |
| `githubToken` | trống | Token GitHub cho S Test Hub, S GitHub; có thể dùng `gh auth login` hoặc biến môi trường `GITHUB_TOKEN` thay vì ghi vào file |
| `owner` | trống | Tài khoản/tổ chức GitHub mặc định |
| `apps` | danh sách có sẵn | Thêm công cụ của bạn: `type` là `internal` (trang trong Socin Studio), `web` (nhúng một địa chỉ) hoặc `launch` (chạy lệnh, ví dụ `open -a "Tên App"`) |
| `fileSources` | `~/SocinBuilds/_out` | Thư mục ngoài (chỉ đọc) hiện trong Kho file |

## Bảo mật

- Socin Studio chỉ nghe ở `127.0.0.1` và chặn yêu cầu từ trang web khác (kiểm tra Origin). Nó có quyền vào máy chủ và khoá của bạn, nên **đừng mở cổng ra Internet**. Cần dùng từ xa thì đi qua đường hầm SSH hoặc Tailscale.
- Cổng MCP mặc định tắt và cần mã Bearer.
- Xem, đổi cổng MCP và thêm, bật tắt, gỡ máy chủ MCP cần **mã giao diện** (`uiauth.js`, test `uiauthtest.js` + `socinaitest.js`) ở `<workspace>/socin-studio/ui-key` (mode 600). `start.command` mở trang kèm `?k=<mã>`; server đặt cookie `socin_ui` (HttpOnly, SameSite=Strict) rồi bỏ `k` khỏi địa chỉ. Chương trình khác trên máy, kể cả AI đang nối qua cổng MCP, không tự nâng quyền cổng hay đọc mã khoá cổng được. `node server.js` in sẵn địa chỉ có mã.
- Lệnh thay đổi lớn luôn hỏi trước.
- **Chú thích lệnh MCP** (`public/aicore.js` `toolHints`, test `hinttest.js`): mỗi lệnh khai đủ `readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint` theo hành vi thật (ví dụ `vps_deploy`, `desktop_click` có thể phá huỷ); cổng MCP trả đúng 4 chú thích, model không nhận trường này. Thêm lệnh mới thì khai chú thích và thêm một dòng vào bảng trong `hinttest.js`.
- **Không ghép đầu vào vào lệnh shell** (`syscmd.js`, test `syscmdtest.js`, `selftest.js`): S Test Hub gọi `git` với URL và nhánh là tham số riêng (trước đây URL có dấu nháy chạy được lệnh chèn); tìm chương trình trong PATH, `gh auth token`, quét cổng `lsof` gọi thẳng chương trình. Shell chỉ còn ở lệnh cố định của Test Hub (npm/pip/go) và lệnh mở app người dùng tự đặt trong `config.json`.
- Báo lỗ hổng: xem [SECURITY.md](SECURITY.md).

## Phát triển

```bash
npm test   # toàn bộ test, không cần mạng: Socin, MCP, Ollama, GitHub, VPS đều giả lập
```

Cấu trúc chính:

| File | Vai trò |
|---|---|
| `server.js` | Máy chủ HTTP, danh sách ứng dụng, S Test Hub, S Build Hub |
| `socinai.js` | Trợ lý Socin AI: sổ lệnh, model (AI Socin, Ollama), lưu trò chuyện và dự án, cổng MCP |
| `mcpclient.js` | Gọi máy chủ MCP khác (Streamable HTTP, SSE, stdio) |
| `mcp-stdio.js` | Cầu nối stdio cho Claude Desktop |
| `public/aicore.js` | Lõi trợ lý dùng chung cho trình duyệt và Node |
| `public/convcore.js` | Phiên bản câu hỏi, rẽ nhánh, nén hội thoại (hàm thuần) |
| `public/artview.js` | Xem trực tiếp HTML, SVG, Mermaid, React trong khung cách ly |
| `public/memcore.js`, `socinmemory.js` | Trí nhớ về bạn (lõi thuần + `/api/memory/*`, lệnh `user_memory`) |
| `public/groupcore.js` | Nhóm agent 4 chế độ (`execGroup` trong `socinflow.js`) |
| `public/chat.*` | Giao diện Socin Studio |
| `public/apps.html` | Trang Ứng dụng |
| `socinproject.js`, `socinthreads.js`, `docextract.js`, `public/projcore.js`, `public/projui.js` | Dự án (hướng dẫn, trí nhớ, tệp, artifacts), luồng, định kỳ, nạp tài liệu |
| `socinflow.js`, `public/flowcore.js`, `public/flowui.*` | Flow và Agent |
| `socinseo.js` | Kiểm tra SEO không cần khoá (trang, schema, sitemap), chuyển ý từ claude-seo (MIT) |
| `vps*.js`, `github.js`, `files.js`, `claude.js`, `creator.js`, `remote.js`, `zoom.js` | Từng công cụ |

Thêm tính năng cho trợ lý: thêm lệnh vào mảng `TOOLS` trong `socinai.js`. Lệnh tự có trong chat, bộ hiểu lệnh và cổng MCP. Xem [CONTRIBUTING.md](CONTRIBUTING.md).

Viết plugin mới (tệp khai báo, đăng ký lệnh, mức quyền, test): [docs/PLUGIN.md](docs/PLUGIN.md). Mẫu báo lỗi, đề xuất và pull request ở `.github/`.

## Giấy phép

[GNU AGPL-3.0](LICENSE). Đóng góp cần đồng ý [CLA](CLA.md). "Socin", "Socin Studio" và logo là nhãn hiệu của Socin.

---

*English summary: Socin Studio is a local-first assistant for the Socin ecosystem. It runs on your machine (Node 18+, no dependencies), lets you operate Socin tools by chatting, works offline with Ollama (Qwen3.5 4B by default) or with your organisation's AI through a Socin account, and speaks MCP in both directions. Run `npm start` and open http://127.0.0.1:4777. Licensed under AGPL-3.0.*
