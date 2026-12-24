// Nội dung nút «?» (hướng dẫn cách dùng) của Socin Studio. Phần vẽ nút và hộp ở helpui.js.
// PAGES: khoá là màn trong chat (chat, projects…), data-page của thanh trái (code, station…) hoặc id công cụ ở trang Ứng dụng (ci, vps…).
//   what: dùng để làm gì · steps: các bước · tips: lưu ý · see: màn liên quan · parts: phần con.
//   Khoá của parts trùng chữ đầu tiêu đề trên màn thì cạnh tiêu đề đó cũng có nút «?».
// Tên nút viết trong «…» phải đúng chữ trên giao diện, helptest.js dò lại từng tên.
(function (root) {
'use strict';

const PAGES = {
  // ---------- màn chính ----------
  chat: {
    title: 'Trò chuyện', what: 'Nhờ trợ lý Socin AI trả lời, soạn nội dung và vận hành các ứng dụng Socin trên máy này bằng lời nói thường.',
    steps: ['Gõ việc cần làm ở ô dưới rồi nhấn Enter.', 'Gõ / để chọn lệnh, gõ @ để gọi agent, bấm ＋ để kèm ảnh.', 'Trợ lý muốn làm việc lớn thì hiện thẻ hỏi. Đọc kỹ rồi bấm «Cho phép» hoặc «Từ chối».', 'Bấm nút vuông hoặc phím Esc để dừng giữa chừng.'],
    tips: ['Rê chuột lên câu đã gửi để «Sửa», «Hỏi lại» hoặc «Rẽ nhánh».', 'Không có mạng vẫn dùng được nếu máy đã tải model.', 'Chưa đăng nhập Socin thì bấm «Đăng nhập tài khoản Socin» ở góc trái dưới.'],
    see: ['projects', 'agents', 'code', 'settings'],
    parts: {
      'Luồng mới': { what: 'Giao một việc lớn chạy song song, khung chính vẫn trò chuyện bình thường.', steps: ['Bấm «Luồng mới» ở thanh trái rồi gõ việc cần làm.', 'Theo dõi trạng thái ở mục Luồng. Luồng chờ bạn duyệt thì mở ra bấm «Cho phép».', 'Muốn ngừng thì bấm «Dừng luồng».'] },
      'Quyền': { what: 'Giới hạn những gì trợ lý được làm trong cuộc trò chuyện.', steps: ['Chọn «Chỉ xem» khi chỉ cần hỏi và đọc.', 'Chọn «Xem và thao tác» để trợ lý mở ứng dụng và làm việc thường.', 'Chọn «Đầy đủ» khi cần triển khai, ghi file. Việc lớn vẫn hỏi trước.'], tips: ['Bấm «Lệnh» để xem mọi lệnh và đặt riêng từng lệnh: hỏi, luôn cho phép hoặc chặn.'] },
      'Model': { what: 'Chọn trí tuệ nhân tạo trả lời bạn.', steps: ['Bấm nút Model dưới ô nhập.', 'Để tự động thì có mạng dùng AI Socin, mất mạng dùng model trên máy.', 'Máy chưa có model thì bấm «Cài Ollama» rồi bấm đồng ý tải.'], tips: ['Model trên máy miễn phí nhưng cần nhiều bộ nhớ.'] },
      'Ngữ cảnh': { what: 'Xem đúng những gì trợ lý nhận kèm câu hỏi của bạn.', steps: ['Chọn dự án để trợ lý đọc hướng dẫn, trí nhớ và tệp của dự án đó.', 'Hội thoại dài và chậm thì bấm «Nén ngay».', 'Bấm «quản lý» ở dòng Trí nhớ về bạn để sửa hoặc quên điều đã nhớ.'], tips: ['Nén chỉ rút gọn phần gửi cho model, màn hình vẫn giữ đủ tin.'] },
      'Artifacts': { what: 'Các tài liệu, trang web, hình và mã mà trợ lý đã tạo trong cuộc trò chuyện.', steps: ['Bấm «Artifacts» ở đầu trang rồi chọn một mục.', 'Bấm «Xem trước» để xem, «Tải về» để lưu ra máy.', 'Cần bản cũ thì mở lịch sử và bấm «Khôi phục bản này».'] },
    },
  },
  projects: {
    title: 'Dự án', what: 'Gom hướng dẫn, trí nhớ, tệp và các cuộc trò chuyện của một công việc, để trợ lý luôn hiểu đúng bối cảnh.',
    steps: ['Bấm «＋ Dự án mới» rồi đặt tên.', 'Ghi «Hướng dẫn»: mục tiêu, cách làm, điều cần tránh.', 'Thêm tệp tài liệu ở «Tệp».', 'Gõ câu hỏi ngay trong trang dự án, hoặc bấm «🧵 Mở luồng» cho việc lớn.'],
    tips: ['«Xoá dự án» không lấy lại được. Muốn giữ thì «Xuất dữ liệu» trước.'], see: ['chat', 'schedules', 'code'],
    parts: {
      'Hướng dẫn': { what: 'Điều trợ lý phải theo trong mọi câu trả lời của dự án.', steps: ['Viết ngắn, mỗi dòng một điều.', 'Ghi rõ khách là ai, giọng văn, việc không được làm.'] },
      'Trí nhớ': { what: 'Những điều trợ lý ghi lại về dự án sau các cuộc trò chuyện.', steps: ['Đọc lại định kỳ, sửa hoặc xoá điều đã sai.'], tips: ['Đừng ghi mật khẩu hay khoá vào đây.'] },
      'Tệp': { what: 'Tài liệu để trợ lý tra khi trả lời, có trích nguồn.', steps: ['Bấm «＋ Thêm tệp» (PDF, Word, PowerPoint) hoặc dán địa chỉ trang web rồi bấm «Nạp».', 'Muốn tìm theo nghĩa thì bấm «Nhúng ngay».', 'Dùng «Tìm kiếm trong tệp» để thử xem trợ lý tìm thấy đoạn nào.'] },
      'Nhập từ AI khác': { what: 'Chuyển dự án và cuộc trò chuyện từ Claude, ChatGPT, Gemini sang Socin.', steps: ['Bấm «Nhập từ AI khác», chọn file ZIP hoặc JSON đã xuất.', 'Bấm «Xem trước», chọn mục cần lấy.', 'Bấm «📥 Nhập vào Socin».'], tips: ['Khoá và mật khẩu trong file được ẩn khi nhập.'] },
      'Artifacts': { what: 'Tài liệu, trang web và mã thuộc dự án, có lưu từng phiên bản.', steps: ['Bấm một mục để xem trước.', 'Sửa rồi bấm «Lưu phiên bản mới», cần bản cũ thì «Khôi phục bản này».'] },
    },
  },
  code: {
    title: 'Socin Code', what: 'Giao việc lập trình bằng lời: agent đọc mã, sửa file, chạy lệnh và dùng git trong một thư mục dự án.',
    steps: ['Bấm ô «Thư mục dự án» ở thanh trái để chọn thư mục, tạo dự án mới hoặc clone repo.', 'Chọn chế độ dưới ô nhập: «Hỏi trước», «Tự sửa file» hoặc «Kế hoạch».', 'Gõ việc cần làm rồi nhấn Enter.', 'Xem phần đã sửa, không ưng thì bấm «Hoàn tác».'],
    tips: ['Gõ / để dùng lệnh nhanh, @ để chèn file, ! để chạy lệnh.', 'Agent chỉ làm việc trong thư mục đã chọn.', 'Gõ /init để agent tạo tệp ghi nhớ của dự án.'], see: ['terminal', 'projects', 'ci'],
    parts: {
      'Thay đổi': { what: 'Các file đã sửa nhưng chưa commit.', steps: ['Bấm tên file để xem.', 'Bấm «Nhờ agent review» để soát lỗi, «Nhờ agent tạo commit» khi đã ưng.'] },
      'Kế hoạch': { what: 'Danh sách bước agent đang làm.', steps: ['Xem bước nào xong, bước nào đang làm. Agent tự cập nhật.'] },
      'File': { what: 'Tìm và xem file trong dự án.', steps: ['Gõ tên ở ô «Tìm file» rồi bấm để xem.', 'Bấm nút chèn @ để đưa file vào câu hỏi.'] },
      'Ngữ cảnh': { what: 'Xem những gì agent nhận kèm mỗi lượt.', steps: ['Chọn dự án Studio để agent đọc thêm hướng dẫn và trí nhớ của dự án đó.', 'Bấm «Gỡ thư mục khỏi Socin Code» khi không làm nữa. File trên máy vẫn còn.'] },
      'Thợ': { what: 'Theo dõi việc giao cho thợ phụ, giới hạn chỗ được sửa và gắn cơ sở dữ liệu chỉ đọc.', steps: ['Ghi thư mục được phép sửa rồi bấm «Lưu phạm vi».', 'Thợ làm xong thì bấm «Xem diff», ưng thì «Gộp vào dự án», không thì «Bỏ».', 'Cần tra dữ liệu thì chọn loại cơ sở dữ liệu rồi bấm «Gắn».'], tips: ['Thợ làm ở bản sao riêng, dự án chưa đổi cho tới khi bạn gộp.', 'Nên dùng tài khoản cơ sở dữ liệu chỉ có quyền đọc.'] },
      'Chọn thư mục dự án': { what: 'Chọn nơi Socin Code được đọc, sửa và chạy lệnh.', steps: ['Bấm vào thư mục trong danh sách hoặc dán đường dẫn rồi bấm «Mở».', 'Chưa có thì mở «Tạo dự án mới» hoặc «Clone repo từ GitHub».', 'Bấm «Dùng thư mục này».'] },
    },
  },
  plugins: {
    title: 'Thư viện', what: 'Thêm khả năng cho trợ lý: cài plugin, xem dịch vụ Socin và cho phép điều khiển ứng dụng trên máy.',
    steps: ['Tìm plugin trong kho rồi bấm «Cài».', 'Bấm «Thử» để xem plugin chạy được chưa.', 'Bấm «Mở Cài đặt MCP» để quản lý máy chủ đã nối.'],
    tips: ['Chỉ cài plugin từ nguồn bạn tin.'], see: ['settings', 'browser', 'skills'],
    parts: {
      'Plugin trên máy': { what: 'Các plugin đã có sẵn hoặc đã cài.', steps: ['Tắt plugin không dùng để trợ lý chọn lệnh nhanh hơn.', 'Plugin có trang riêng thì bấm «Mở màn hình».'] },
      'Kho plugin': { what: 'Danh sách plugin Socin có thể cài thêm.', steps: ['Bấm «Cài», điền khoá nếu plugin cần.', 'Bấm «Trang chủ» để đọc thêm về plugin.'] },
      'Dịch vụ trong Store Socin': { what: 'Các dịch vụ bán trên Socin.', steps: ['Bấm «Mua trong Socin» để mở trang Store.'] },
      'Điều khiển ứng dụng máy tính': { what: 'Cho trợ lý đọc và bấm trong ứng dụng trên máy này. Mặc định tắt.', steps: ['Bấm «Cài agent-desktop».', 'Trên Mac bấm «Cấp quyền» và bật quyền Trợ năng.', 'Tích ô cho phép đọc và thao tác ứng dụng.'], tips: ['Mỗi thao tác bấm, gõ đều hỏi bạn trước.', 'Không điều khiển trình duyệt, Zalo, Facebook và ứng dụng giữ mật khẩu.'] },
    },
  },
  // ---------- nhóm Công cụ ----------
  flows: {
    title: 'Flow', what: 'Vẽ quy trình tự động gồm nhiều bước: hỏi AI, chạy lệnh, rẽ theo điều kiện, chờ duyệt.',
    steps: ['Bấm «AI thiết kế» rồi mô tả, hoặc «＋ Flow trống», hoặc chọn «Dùng mẫu».', 'Kéo bước từ cột trái vào khung, bấm ＋ cạnh một bước để nối bước tiếp.', 'Bấm từng bước để điền phần cấu hình rồi bấm «Lưu».', 'Bấm «Chạy một lần» để thử trước khi đặt lịch.'],
    tips: ['Dùng {{input}} hoặc {{Tên bước}} để lấy kết quả bước trước.', 'Lệnh lớn trong flow vẫn dừng chờ bạn cho phép.'], see: ['agents', 'schedules'],
    parts: {
      'Mẫu có sẵn': { what: 'Các quy trình làm sẵn để sửa lại cho nhanh.', steps: ['Bấm «Dùng mẫu», đổi nội dung từng bước rồi «Lưu».'] },
      'Lượt chạy gần đây': { what: 'Kết quả các lần flow đã chạy.', steps: ['Bấm một lượt để xem từng bước.', 'Lượt đang chờ thì mở ra để duyệt hoặc từ chối.'] },
      'Cấu hình': { what: 'Điền chi tiết cho bước đang chọn.', steps: ['Đặt «Tên bước» dễ nhớ, vì bước sau gọi kết quả bằng tên này.', 'Chọn lệnh, agent hoặc nội dung cần hỏi AI.', 'Không cần nữa thì bấm «Xoá bước».'] },
    },
  },
  agents: {
    title: 'Agent', what: 'Tạo trợ lý chuyên một việc, có vai trò, hướng dẫn và quyền riêng.',
    steps: ['Bấm «AI tạo agent» rồi mô tả nhu cầu, hoặc «＋ Agent mới» để tự điền.', 'Chọn «Mức quyền» và lệnh agent được dùng.', 'Bấm «Lưu agent».', 'Bấm «▶ Giao việc», hoặc gõ @tên agent trong khung trò chuyện.'],
    tips: ['Cho quyền vừa đủ việc.', 'Agent «Nhập từ link»: đọc lại hướng dẫn trước khi giao việc.'], see: ['chat', 'flows', 'schedules'],
    parts: {
      'Nhóm agent': { what: 'Cho nhiều agent cùng làm một việc.', steps: ['Bấm «＋ Tạo nhóm», đặt mục tiêu và thêm thành viên.', 'Chọn cách làm: «Lần lượt», «Song song», «Làm – duyệt» hoặc «Tranh luận».', 'Bấm «Lưu nhóm» rồi giao việc.'] },
      'Mẫu agent': { what: 'Agent làm sẵn cho việc hay gặp.', steps: ['Bấm «Tạo từ mẫu» rồi sửa hướng dẫn cho hợp với bạn.'] },
      'Việc agent đã làm': { what: 'Kết quả các lần giao việc.', steps: ['Bấm một việc để xem các bước và câu trả lời.'] },
    },
  },
  schedules: {
    title: 'Định kỳ', what: 'Cho AI, flow hoặc agent tự làm một việc theo lịch.',
    steps: ['Bấm «＋ Việc định kỳ», đặt tên.', 'Chọn loại việc: «Yêu cầu cho AI», «Chạy flow» hoặc «Giao cho agent».', 'Chọn lịch hằng ngày, hằng tuần, mỗi giờ hoặc gõ lịch bằng lời.', 'Bấm «Lưu» rồi «▶ Chạy ngay» để thử.'],
    tips: ['Máy phải bật và Studio đang chạy thì việc mới chạy.', 'Việc lớn vẫn chờ bạn duyệt, mở «Luồng gần nhất» để xem.'], see: ['flows', 'agents'],
    parts: { 'Lần chạy gần đây': { what: 'Kết quả từng lần chạy.', steps: ['Bấm một dòng để mở luồng và đọc kết quả.'] } },
  },
  browser: {
    title: 'Trình duyệt', what: 'Cài tiện ích để Socin AI đọc trang, bấm, điền form và lấy dữ liệu trong Chrome hoặc Edge của bạn.',
    steps: ['Làm khung «1 · Cài tiện ích (một lần)».', 'Bấm «Tạo mã ghép» rồi nhập mã vào phần cài đặt của tiện ích.', 'Mở khung Socin trên trình duyệt rồi giao việc bằng lời, hoặc nhờ ngay trong Trò chuyện.'],
    tips: ['Mỗi trang web đều hỏi bạn trước lần đầu.', 'Đăng bài, mua hàng, thanh toán, xoá luôn hỏi lại.'], see: ['chat', 'plugins'],
    parts: {
      '1 · Cài tiện ích': { what: 'Đưa tiện ích Socin vào trình duyệt, chỉ làm một lần.', steps: ['Mở trang tiện ích của trình duyệt, bật «Chế độ nhà phát triển».', 'Bấm «Tải tiện ích đã giải nén» và chọn thư mục đang hiện ở đây. Bấm «Chép đường dẫn» cho nhanh.', 'Ghim biểu tượng Socin lên thanh công cụ.'] },
      '2 · Ghép với Studio': { what: 'Nối tiện ích với Studio trên máy này.', steps: ['Bấm «Tạo mã ghép».', 'Mở tiện ích, vào Cài đặt và nhập mã.'], tips: ['Mã dùng một lần. Bấm «Gỡ» để ngắt một trình duyệt.'] },
      '3 · Mail xác minh': { what: 'Cho Socin đọc mail xác minh khi bạn nhờ đăng ký tài khoản của chính bạn.', steps: ['Tạo mật khẩu ứng dụng của hộp thư.', 'Điền email và mật khẩu ứng dụng rồi bấm «Kiểm tra và bật».'], tips: ['Không dùng mật khẩu email chính.', 'CAPTCHA luôn do bạn tự bấm.'] },
    },
  },
  terminal: {
    title: 'S Terminal', what: 'Gõ lệnh ngay trong Studio, nhiều phiên song song, có sẵn lệnh nhanh.',
    steps: ['Gõ lệnh ở ô dưới rồi nhấn Enter. Phím ↑ ↓ xem lệnh cũ.', 'Bấm ＋ để mở phiên mới, bấm đúp vào thẻ để đổi tên.', 'Lệnh đang hỏi thì gõ câu trả lời rồi Enter. Bấm «Dừng» để ngừng.'],
    tips: ['Bấm một lệnh nhanh là chạy ngay, nên xem kỹ trước.', 'Trợ lý chạy lệnh thì luôn hỏi bạn từng lệnh.', 'Không hợp với chương trình toàn màn hình hay lệnh hỏi mật khẩu.'], see: ['code', 'files'],
    parts: {
      'Lệnh nhanh': { what: 'Các lệnh hay dùng, bấm là chạy trong phiên đang mở.', steps: ['Bấm «Sửa» để thêm bớt, mỗi dòng ghi: Nhóm | Tên | lệnh.', 'Bấm «Lưu». Muốn như ban đầu thì «Về mặc định».'] },
      'Thư mục': { what: 'Chuyển nhanh phiên đang mở tới thư mục hay dùng.', steps: ['Bấm «Thư mục nhà», «Workspace Studio» hoặc «Repo đã tải».'] },
    },
  },
  station: {
    title: 'Máy trạm', what: 'Biến máy này thành nơi làm việc từ xa: bạn chat với Studio ở đây từ laptop, điện thoại hoặc trình duyệt khác.',
    steps: ['Đã đăng nhập Socin thì bấm «Bật máy trạm».', 'Chưa đăng nhập thì tạo mã trên máy khác, nhập vào ô «Mã ghép cặp» rồi bấm «Ghép cặp».', 'Từ máy khác bấm «Mở chat trên web ↗» hoặc vào mục Máy trạm trên Socin.'],
    tips: ['Máy phải bật và có mạng.', 'Việc lớn luôn hỏi trên máy đang chat trước khi làm.', 'Dùng hai máy thì ghép cặp riêng từng máy.'], see: ['monitor', 'code'],
    parts: {
      'Cách 1 · Một chạm': { what: 'Ghép nhanh bằng tài khoản Socin đang đăng nhập trong Studio.', steps: ['Đặt tên máy rồi bấm «Bật máy trạm».'] },
      'Cách 2 · Mã ghép cặp': { what: 'Ghép khi Studio chưa đăng nhập Socin.', steps: ['Trên máy khác, vào Máy trạm và bấm «Tạo mã ghép cặp».', 'Gõ mã vào đây rồi bấm «Ghép cặp».'], tips: ['Mã hết hạn thì tạo mã khác.'] },
      'Cài đặt': { what: 'Quyết định máy khác được làm gì ở máy này.', steps: ['Chọn «Quyền tối đa cho máy khác».', 'Bỏ tích Socin Code nếu không muốn sửa mã từ xa.', 'Chỉ bật nguồn AI hoặc ghi giọng nói khi dự án khác cần dùng.'], tips: ['«Gỡ ghép cặp» là ngắt mọi máy khác khỏi máy này.'] },
      'Đang làm': { what: 'Việc máy khác đang giao cho máy này.', steps: ['Bấm «Dừng» để ngừng một việc.'] },
      'Nhật ký': { what: 'Ghi lại các việc được giao từ xa.', steps: ['Xem giờ và nội dung từng việc khi cần đối chiếu.'] },
    },
  },
  monitor: {
    title: 'AI tại máy', what: 'Theo dõi model AI chạy trên máy: có đang trả lời không, nhanh hay chậm, dùng bao nhiêu bộ nhớ.',
    steps: ['Xem «Tổng quan» để biết model đang làm gì.', 'Mở «Chi tiết» để nạp sẵn hoặc gỡ model khỏi bộ nhớ.', 'Bấm «Lưu bản chụp» để gửi số đo cho người hỗ trợ.'],
    tips: ['Phần model trong bộ nhớ GPU dưới 100% thì trả lời sẽ chậm. Hãy gỡ bớt model hoặc chọn model nhỏ hơn.', 'Số đo chỉ chạy khi trang này đang mở.'], see: ['settings', 'station'],
    parts: {
      'Trạng thái model': { what: 'Cho biết model đang trả lời, đang rảnh hay chưa nạp.', steps: ['Ollama chưa chạy thì bấm nút bật ngay tại đây.'] },
      'Độ đầy ngữ cảnh': { what: 'Phần chỗ nhớ của model đã dùng ở lượt gần nhất.', steps: ['Gần đầy thì mở cuộc trò chuyện mới hoặc nén hội thoại.'] },
      'Model đang nạp': { what: 'Các model đang chiếm bộ nhớ.', steps: ['Bấm «Gỡ khỏi bộ nhớ» để lấy lại chỗ. Model vẫn còn trên máy.'] },
      'Model đã tải về máy': { what: 'Các model có sẵn trên ổ đĩa.', steps: ['Bấm «Nạp sẵn» trước khi dùng để câu đầu trả lời nhanh hơn.'] },
    },
  },
  settings: {
    title: 'Cài đặt', what: 'Tài khoản, kết nối, model, quyền lệnh, trí nhớ và tìm web của Studio trên máy này.',
    steps: ['Chọn mục ở cột bên trái.', 'Đổi xong thì xem dòng báo đã lưu. Mục nào có nút «Lưu» thì bấm nút đó.'], tips: ['Khoá API chỉ lưu trên máy và không hiện lại.'], see: ['plugins', 'station', 'monitor'],
    parts: {
      'Chung': { what: 'Tài khoản Socin và thông tin máy này.', steps: ['Bấm «Đăng nhập Socin» để dùng AI Socin và lệnh Socin.', 'Xem «Máy này» để biết còn thiếu công cụ nào.'], tips: ['«Đăng xuất» sẽ bỏ khoá Socin của máy, các công cụ dùng chung khoá cũng ngừng liên kết.'] },
      'MCP': { what: 'Nối Studio với công cụ khác, và cho AI khác dùng Studio.', steps: ['Bấm «＋ Thêm máy chủ» để nối công cụ mới, rồi bấm «Thử».', 'Bật cổng MCP nếu muốn Claude, Codex, Cursor gọi vào ứng dụng Socin.', 'Chọn «Quyền của AI bên ngoài» vừa đủ dùng.'], tips: ['Lộ mã khoá thì bấm «Đổi mã khoá» và nối lại các AI.'] },
      'Model & AI': { what: 'Chọn AI trả lời và phân vai trong đội AI.', steps: ['Chọn chế độ model.', 'Bấm «Mở bảng model đầy đủ (cài Ollama, tải model, ngữ cảnh)» khi cần tải model.'] },
      'Quyền lệnh': { what: 'Xem các lệnh đã đặt luôn cho phép hoặc chặn.', steps: ['Đổi từng lệnh ở ô chọn bên phải.', 'Muốn làm lại từ đầu thì bấm «Đưa tất cả về "Hỏi mỗi lần"».'] },
      'Trí nhớ': { what: 'Những điều Socin AI nhớ về bạn, dùng chung cho mọi cuộc trò chuyện.', steps: ['Bật hoặc tắt trí nhớ tại đây.', 'Bấm «Xem, sửa, ghim từng điều» để dọn lại.'] },
      'Tìm web': { what: 'Chọn nguồn khi trợ lý cần tìm trên mạng.', steps: ['Chọn nguồn và nhà cung cấp.', 'Dán khoá nếu cần rồi bấm «Lưu», sau đó bấm «Thử tìm».'] },
    },
  },
  // ---------- trang Ứng dụng ----------
  apps: {
    title: 'Ứng dụng', what: 'Nơi mở mọi công cụ của Socin trên máy này.',
    steps: ['Bấm một lối tắt hoặc chọn danh mục bên trái để mở công cụ.', 'Nhấn phím / rồi gõ tên để tìm nhanh.', 'Nối tài khoản Socin và GitHub ở phần «Kết nối & cấu hình chung».'], tips: ['Khi mở một công cụ, nút ? ở đầu trang hướng dẫn đúng công cụ đó.', 'Bấm «Mở cửa sổ riêng» để dùng rộng hơn.'], see: ['chat', 'settings'],
    parts: {
      'Tài khoản Socin': { what: 'Nối máy này với tài khoản Socin, dùng chung cho nhiều công cụ.', steps: ['Tạo khoá ở Socin, mục Khoá S Creator.', 'Dán khoá vào đây rồi bấm «Lưu và kiểm tra».'] },
      'GitHub': { what: 'Tài khoản GitHub dùng để tải và dựng repo.', steps: ['Mở Terminal, chạy gh auth login.', 'Bấm «Kiểm tra lại».'] },
      'Dịch vụ nền': { what: 'Trạng thái các dịch vụ chạy trên máy.', steps: ['Bấm tên dịch vụ để mở và bật tắt.'] },
    },
  },
  ci: { title: 'Socin CI', what: 'Tự chạy test cho mọi repo khi có commit hoặc PR, rồi báo xanh hoặc đỏ lên GitHub.', steps: ['Nối tài khoản GitHub.', 'Bấm «▶ Bật theo dõi» và chọn repo cần theo dõi.', 'Lượt nào đỏ thì mở ra đọc nhật ký, sửa rồi bấm «↻ Chạy lại».'], tips: ['Máy phải bật thì mới chạy được.', 'Repo cần lệnh riêng thì điền trong phần cài đặt của repo đó.'], see: ['test', 'github'],
    parts: { 'Repo được theo dõi': { what: 'Danh sách repo Socin CI đang canh.', steps: ['Bấm «▶ Chạy» để chạy ngay.', 'Mở cài đặt repo để điền lệnh, biến và khoá riêng.'] }, 'Lượt chạy': { what: 'Kết quả từng lần chạy.', steps: ['Bấm một lượt để xem nhật ký.', 'Bấm «■ Dừng» để ngừng lượt đang chạy.'] }, 'Cài đặt': { what: 'Nhịp kiểm tra và số lượt chạy cùng lúc.', steps: ['Đổi số rồi bấm «Lưu cài đặt».'], tips: ['Máy yếu thì để ít lượt chạy cùng lúc.'] } } },
  test: { title: 'S Test Hub', what: 'Kiểm tra một repo: lint, build, test, bảo mật và giao diện.', steps: ['Chọn repo GitHub hoặc nhập URL.', 'Bấm «Chạy kiểm tra».', 'Xem «Kết quả», mục nào lỗi thì mở «Nhật ký».'], tips: ['«Lịch sử» giữ các lần chạy trước để so sánh.'], see: ['ci', 'github'] },
  build: { title: 'S Build Hub', what: 'Dựng app Mac, Windows, Android, iOS từ repo GitHub.', steps: ['Mở công cụ, chờ S Build Hub khởi động.', 'Chưa tìm thấy thì chọn thư mục cài S Build Hub rồi bấm «Lưu và khởi động».', 'Chọn repo và nền tảng cần dựng.'], see: ['test', 'vps'] },
  vps: { title: 'S VPS', what: 'Quản lý máy chủ VPS: đưa dự án lên từ GitHub, sao lưu, Docker và dọn rác.', steps: ['Thêm server: IP, user và khoá SSH.', 'Thêm dự án: repo, nhánh, thư mục và cách chạy.', 'Repo riêng tư thì bấm «Deploy key» rồi thêm khoá đó vào GitHub.', 'Cài lần đầu, sau đó bật tự cập nhật nếu muốn.'], tips: ['Luôn sao lưu trước khi đổi lớn.', '«Quay lại bản trước» khi bản mới lỗi.'], see: ['github', 'files'],
    parts: { 'Backup': { what: 'Sao lưu thư mục, cơ sở dữ liệu và Docker volume.', steps: ['Chọn thứ cần sao lưu, đặt giờ rồi bấm «Lưu cấu hình».', 'Bấm «Backup ngay» để có bản đầu tiên.', 'Thỉnh thoảng bấm «Giải nén thử» để chắc bản sao dùng được.'], tips: ['«Khôi phục đè» ghi đè dữ liệu đang có. Đọc kỹ trước khi bấm.'] }, 'Docker': { what: 'Xem và điều khiển container, image, volume.', steps: ['Bấm «Log» khi container lỗi.', 'Hết ổ đĩa thì bấm «Xem trước dọn» rồi «Dọn Docker (an toàn)».'] }, 'Tiến trình & hệ thống': { what: 'Xem PM2, dịch vụ lỗi, cổng đang mở và dung lượng ổ đĩa.', steps: ['Bấm «Phân tích» để biết thư mục nào chiếm chỗ.'] }, 'Dọn rác server': { what: 'Xoá nhật ký và file tạm cũ trên VPS.', steps: ['Chọn số ngày giữ lại và giờ chạy.', 'Bấm «Xem trước (không xóa)» trước, ổn thì «Dọn ngay».'] } } },
  github: { title: 'S GitHub', what: 'Xem và quản lý repo GitHub của bạn.', steps: ['Ở «Repo», tìm và lọc repo, bấm «Chi tiết» để xem.', 'Ở «Tạo repo», điền tên, chế độ và giấy phép.', 'Bấm «Tải ZIP về Kho file» để lưu mã nguồn.'], tips: ['Chuyển sang công khai thì ai cũng xem được mã.', '«Xóa repo» không lấy lại được, phải gõ lại tên để xác nhận.'], see: ['files', 'test'] },
  files: { title: 'Kho file', what: 'Mọi file các công cụ tải về, xếp theo danh mục.', steps: ['Chọn danh mục bên trái hoặc gõ tên để tìm.', 'Bấm «Tải», «Chuyển» hoặc «Ghi chú» ở từng file.', 'Bấm «Finder» để mở đúng thư mục trên máy.'], tips: ['Xem «Thống kê» khi cần dọn chỗ.', '«Xóa» là mất file trên máy.'], see: ['github', 'vps'] },
  claude: { title: 'S Claude', what: 'Quản lý những gì liên quan tới Claude Code trên máy: workflow, cache, plugin, MCP, dự án.', steps: ['Ở «Workflow agent», tạo hoặc nhập một workflow rồi chạy.', 'Ở «Dọn cache», chọn mục cũ rồi bấm «Dọn mục đã chọn».', 'Ở «Plugin & MCP», xem những gì Claude đang dùng.'], tips: ['Dọn cache không đụng tới cấu hình Claude.'], see: ['flow', 'skills', 'code'] },
  flow: { title: 'Thiết kế workflow', what: 'Vẽ quy trình cho Claude Code bằng cách kéo thả thẻ.', steps: ['Kéo thẻ từ cột bên vào khung rồi nối các thẻ.', 'Bấm thẻ để điền cấu hình.', 'Bấm «Lưu» rồi «▶ Chạy».'], tips: ['Bí ý tưởng thì bấm «Đề xuất flow». Rối quá thì bấm «Tự xếp gọn».'], see: ['claude'] },
  skills: { title: 'Skill & MCP', what: 'Thư viện skill và lệnh của từng sản phẩm Socin.', steps: ['Chọn sản phẩm bên trái hoặc gõ từ cần tìm.', 'Xem từng tab: Skill, quy trình, lệnh MCP.', 'Gạt công tắc để bật hoặc tắt.'], tips: ['Bấm «↻ Tải lại từ Socin» để lấy bản mới.'], see: ['plugins', 'settings'] },
  creator: { title: 'S Creator', what: 'Làm nội dung từ ý tưởng tới bài đăng: kịch bản, ảnh, video và lịch đăng.', steps: ['Tạo dự án, ghi concept, đối tượng và kênh đăng.', 'Đề xuất ý tưởng bằng AI rồi bấm «Viết kịch bản từ ý tưởng đã chọn →».', 'Làm ảnh, rồi bấm «Tiếp: Video →» để dựng video.', 'Bấm «Tiếp: Lịch đăng →» để đặt lịch.'], tips: ['Nối Socin, chọn AI và giọng đọc ở phần cài đặt trước.', 'Xem lại nội dung AI viết trước khi đăng.'], see: ['zoom', 'files'],
    parts: { 'Ý tưởng': { what: 'AI đề xuất ý tưởng từ concept.', steps: ['Chọn ý tưởng ưng ý.', 'Bấm «Viết kịch bản từ ý tưởng đã chọn →».'] }, 'Hình ảnh theo cảnh': { what: 'Tạo ảnh cho từng cảnh của kịch bản.', steps: ['Bấm «Vẽ ảnh cho mọi cảnh» hoặc tải ảnh của bạn lên.', 'Nhân vật không đều thì bấm «Đổi seed (vẽ lại bộ nhân vật mới)».'] }, 'Lên lịch đăng': { what: 'Đặt ngày giờ đăng cho từng kênh.', steps: ['Chọn kênh, ngày, giờ rồi bấm «Tạo lịch».'] } } },
  zoom: { title: 'S Zoom worker', what: 'Chạy bot giữ phòng Zoom của Socin ngay trên máy này.', steps: ['Nối tài khoản Socin của quản trị, hoặc dán khoá worker.', 'Bấm «⬇ Cài / cập nhật worker».', 'Bấm «▶ Bật worker» và xem trạng thái.'], tips: ['Mỗi bot là một Chrome riêng nên tốn bộ nhớ.', 'Lỗi kết nối thì bấm «🔌 Kiểm tra kết nối» rồi đọc «Nhật ký».', 'Tắt Studio thì worker cũng tắt.'], see: ['remote'] },
  remote: { title: 'S Remote', what: 'Điều khiển máy Windows của bạn từ máy Mac này.', steps: ['Cài RustDesk và Tailscale ở phần «Mac này».', 'Bấm «＋ Thêm máy Windows» để nhận bộ cài.', 'Chép bộ cài sang máy Windows, bấm đúp và đặt mật khẩu.', 'Quay lại đây bấm «Kết nối».'], tips: ['Hai máy phải đăng nhập cùng tài khoản Tailscale.', 'Mật khẩu điều khiển không đi qua Socin.'], see: ['vps'] },
};

/** Bỏ biểu tượng đầu dòng và khoảng trắng thừa để so nhãn. Giữ số đầu dòng ("1 · Cài tiện ích"). */
const norm = (t) => String(t || '').normalize('NFC').replace(/^[^\p{L}\p{N}]+/u, '').replace(/\s+/g, ' ').trim();
/** Phần con ứng với một tiêu đề: tiêu đề bắt đầu bằng khoá, hết từ, sau đó không phải chữ thường nối tiếp ("Tệp tin" không khớp "Tệp"). */
function partFor(page, text) {
  const t = norm(text); let best = '';
  for (const k of Object.keys((page && page.parts) || {})) {
    const n = norm(k); if (t.startsWith(n) && /^\s*([^\p{L}\s]|$)/u.test(t.slice(n.length)) && n.length > norm(best).length) best = k;
  }
  return best || null;
}

const api = { PAGES, norm, partFor };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SocinHelp = api;
})(typeof window !== 'undefined' ? window : globalThis);
