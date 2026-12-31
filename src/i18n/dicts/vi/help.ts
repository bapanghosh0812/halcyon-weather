import type { Dict } from '../../en.ts';

export const help: Pick<Dict, 'glossary' | 'faq'> = {
  glossary: {
    feels: {
      title: 'Nhiệt độ cảm nhận',
      summary: 'Nhiệt độ mà cơ thể bạn thực sự cảm thấy, có tính đến độ ẩm, gió và nắng.',
      read: [
        'Cao hơn thực tế: không khí ẩm làm mồ hôi khó làm mát cơ thể.',
        'Thấp hơn thực tế: gió cuốn đi hơi ấm của cơ thể (gió lạnh).',
        'Hãy mặc theo nhiệt độ cảm nhận, không theo nhiệt kế.',
      ],
      why: 'Đây là con số tốt nhất để chọn trang phục và mức độ vận động.',
      ask: 'Vì sao nhiệt độ cảm nhận khác nhiệt độ thực?',
    },
    uv: {
      title: 'Chỉ số UV',
      summary: 'Cường độ tia cực tím từ mặt trời, thứ gây cháy nắng, trên thang từ 0 đến 11+.',
      read: [
        '0–2 Thấp: không cần bảo vệ.',
        '3–5 Trung bình: kính râm và SPF 30 nếu ở ngoài lâu.',
        '6–7 Cao: tìm bóng râm gần trưa, đội mũ và SPF 30+.',
        '8–10 Rất cao: da không được bảo vệ có thể cháy nắng trong chưa đầy 20 phút.',
        '11+ Cực cao: tránh nắng giữa trưa.',
      ],
      why: 'UV có thể cao ngay cả khi trời mát hoặc nhiều mây, nên chỉ nhìn nhiệt độ là chưa đủ.',
      ask: 'Hôm nay lúc nào UV thấp nhất?',
    },
    wind: {
      title: 'Gió',
      summary: 'Tốc độ gió trung bình, hướng gió thổi đến và những cơn giật ngắn mạnh nhất.',
      read: [
        'Hướng gió là nơi gió thổi đến: gió bắc thổi từ phía bắc.',
        'Gió giật là những đợt ngắn có thể mạnh hơn mức trung bình rất nhiều.',
        'Tên theo thang Beaufort (ví dụ “gió khá mạnh”) mô tả cảm giác ngoài trời.',
      ],
      why: 'Gió giật ảnh hưởng đến đạp xe, xe cao, ô dù và mọi thứ không được cố định ngoài trời.',
      ask: 'Hôm nay gió mạnh cỡ nào?',
    },
    humidity: {
      title: 'Độ ẩm & điểm sương',
      summary: 'Độ ẩm tương đối cho biết không khí bão hòa đến đâu; điểm sương là nhiệt độ mà sương sẽ hình thành.',
      read: [
        'Điểm sương là thước đo dễ chịu tốt nhất: dưới 13° là mát mẻ, 16–18° hơi ẩm, trên 21° dính dáp.',
        'Độ ẩm tương đối cao vào buổi sáng mát thường là sương mỏng hoặc sương đọng, không gây khó chịu.',
      ],
      why: 'Không khí ẩm khiến cái nóng khó chịu hơn vì mồ hôi bay hơi chậm.',
      ask: 'Hôm nay có oi bức không?',
    },
    pressure: {
      title: 'Áp suất khí quyển',
      summary: 'Trọng lượng của bầu khí quyển phía trên bạn, quy về mực nước biển, và xu hướng tăng hay giảm.',
      read: [
        'Áp suất tăng thường mang lại thời tiết ổn định, khô hơn.',
        'Áp suất giảm thường báo hiệu mây, gió hoặc mưa.',
        'Áp suất thông thường ở mực nước biển khoảng 1013 hPa.',
      ],
      why: 'Xu hướng áp suất là dấu hiệu sớm của thay đổi thời tiết, và một số người bị đau đầu khi nó giảm nhanh.',
      ask: 'Xu hướng áp suất có ý nghĩa gì cho hôm nay?',
    },
    visibility: {
      title: 'Tầm nhìn',
      summary: 'Bạn có thể nhìn rõ xa đến đâu; giảm do sương mù, khói mù, mưa to hoặc tuyết.',
      read: ['10 km trở lên: rõ.', '1–5 km: hơi mờ.', 'Dưới 1 km: sương mù; lái xe với đèn cốt.'],
      why: 'Quan trọng nhất khi lái xe, bay và chụp ảnh.',
      ask: 'Sương mù có ảnh hưởng đường đi làm của tôi không?',
    },
    precipitation: {
      title: 'Mưa & khả năng mưa',
      summary: 'Khả năng có mưa đo được trong mỗi giờ, và lượng mưa dự kiến.',
      read: [
        'Khả năng 40% nghĩa là trời mưa trong khoảng 4 trên 10 tình huống tương tự, không phải mưa 40% thời gian trong giờ.',
        'Lượng mưa: dưới 1 mm là nhẹ, 1–4 mm vừa, trên 7,6 mm mỗi giờ là to.',
        'Bản đồ mưa, từ thẻ Mưa: mưa do radar hoặc vệ tinh đo được trong hai giờ qua, rồi những nơi dự báo có mưa trong 12 giờ tới. Bạn có thể kéo và phóng to bản đồ.',
      ],
      why: 'Kết hợp khả năng và lượng mưa cho biết có đáng mang ô hay đổi kế hoạch không.',
      ask: 'Hôm nay tôi có cần mang ô không?',
    },
    sun: {
      title: 'Mặt trời & giờ vàng',
      summary: 'Giờ mặt trời mọc, lặn và những khoảng ánh sáng dịu mà nhiếp ảnh gia yêu thích, tính theo vị trí thật của mặt trời.',
      read: [
        'Giờ vàng: mặt trời cao chưa đến 6° trên đường chân trời, ánh sáng ấm và thấp.',
        'Giờ xanh: ngay sau khi mặt trời lặn (hoặc trước khi mọc), khi bầu trời chuyển xanh thẫm.',
        'Đường cung cho thấy mặt trời đang ở đâu trên quỹ đạo hôm nay.',
      ],
      why: 'Hữu ích cho chụp ảnh, tập luyện ngoài trời và lên kế hoạch buổi tối.',
      ask: 'Hôm nay giờ vàng là khi nào?',
    },
    moon: {
      title: 'Pha mặt trăng',
      summary: 'Bao nhiêu phần mặt trăng được chiếu sáng, và trăng đang tròn dần hay khuyết dần.',
      read: ['Trăng non: bầu trời tối nhất, lý tưởng để ngắm sao.', 'Trăng tròn: đêm sáng làm mờ các ngôi sao yếu.'],
      why: 'Sau mây, ánh trăng là yếu tố ảnh hưởng nhiều nhất đến việc ngắm sao.',
      ask: 'Đêm nay có hợp để ngắm sao không?',
    },
    air: {
      title: 'Chất lượng không khí',
      summary: 'Chỉ số chất lượng không khí gộp nhiều chất ô nhiễm thành một con số. Halcyon dùng thang chính thức của từng nước: AQI Ấn Độ (CPCB) ở Ấn Độ, chỉ số châu Âu ở châu Âu và AQI Hoa Kỳ ở các nơi khác.',
      read: [
        'AQI Ấn Độ: 0–50 tốt, 51–100 đạt, 101–200 trung bình, 201–300 kém, 301–400 rất kém, trên 400 nghiêm trọng.',
        'Ở Ấn Độ, con số chính là trung bình 24 giờ, đúng như CPCB công bố. “Giờ gần nhất” cho thấy mức theo giờ mới nhất, thường cao hơn vào buổi tối và sáng sớm.',
        'PM2,5 là các hạt bụi mịn từ khói, bụi và xe cộ, đi sâu vào phổi.',
        'Các thanh chất ô nhiễm so sánh từng số đo với ngưỡng 24 giờ của Tổ chức Y tế Thế giới.',
      ],
      why: 'Cho biết khi nào nên tập trong nhà, đóng cửa sổ hay đeo khẩu trang.',
      ask: 'Không khí hôm nay có an toàn để tập thể dục không?',
      faq: [
        [
          'Vì sao khác với Google hay ứng dụng khác?',
          'Các ứng dụng dùng thang đo và nguồn khác nhau. AQI Hoa Kỳ cho cùng một không khí con số cao hơn nhiều so với thang CPCB của Ấn Độ, còn Universal AQI của Google thì ngược lại (càng cao càng sạch). Một số ứng dụng chỉ hiển thị một giờ, trong khi CPCB lấy trung bình 24 giờ. Halcyon hiển thị con số CPCB chính thức của trạm công cộng gần nhất nếu có trạm trong bán kính 25 km, và cho biết mỗi con số đến từ đâu.',
        ],
        [
          'Halcyon tin nguồn nào nhất?',
          'Trước hết là trạm gần nhất của Central Pollution Control Board (mạng lưới quốc gia chính thức), sau đó là số đo gần đó của dự án World Air Quality Index, và cuối cùng mới đến mô hình khí quyển CAMS với mỗi ô rộng khoảng 40 km.',
        ],
        [
          'Bao lâu cập nhật một lần?',
          'Các trạm báo cáo mỗi giờ. Halcyon kiểm tra mỗi 10 phút khi ứng dụng đang mở và ngay khi bạn quay lại, nên số đo mới xuất hiện vài phút sau khi được công bố.',
        ],
      ],
    },
    outfit: {
      title: 'Mặc gì',
      summary: 'Gợi ý trang phục cho 12 giờ tới, dựa trên nhiệt độ cảm nhận, mưa, gió và UV.',
      read: ['Nên mặc nhiều lớp khi nhiệt độ trong ngày chênh 8° trở lên.', 'Gợi ý mang ô xuất hiện từ khả năng mưa 30%.'],
      why: 'Giúp bạn khỏi phải xem năm con số khác nhau trước khi ra ngoài.',
      ask: 'Hôm nay tôi nên mặc gì?',
    },
    activities: {
      title: 'Lập kế hoạch hoạt động',
      summary: 'Mỗi giờ trong 36 giờ tới được chấm điểm cho kế hoạch của bạn, kèm thời điểm tốt nhất hôm nay, tối nay hoặc ngày mai và dữ liệu đằng sau.',
      read: [
        'Mỗi hoạt động cân nhắc điều quan trọng với nó: điểm sương và chất lượng không khí cho chạy bộ, gió cho đạp xe, mây và vị trí trăng cho ngắm sao, mưa sắp tới và độ ẩm cho phơi đồ.',
        'Tuyệt vời là từ 8/10 trở lên, Tốt từ 6, Tạm được từ 4; thấp hơn là Kém. Dữ liệu được nêu trước là những gì đang cản trở hoạt động.',
        'Chạm vào một hoạt động để xem biểu đồ theo giờ, và dùng Chọn hoạt động để quyết định hoạt động nào hiển thị.',
      ],
      why: 'Biến dự báo thành kế hoạch: bạn biết khi nào, không chỉ là gì, và vì sao.',
      ask: 'Hôm nay làm gì ngoài trời là tốt nhất?',
    },
    alerts: {
      title: 'Cảnh báo',
      summary: 'Halcyon nêu bật các điều kiện quan trọng trong 24 giờ tới: dông, mưa to, nắng nóng, rét, gió, UV, sương mù và không khí ô nhiễm.',
      read: [
        'Lưu ý: nên biết. Chú ý: hãy tính đến. Cảnh báo: hãy hành động.',
        'Các cảnh báo này đến từ dữ liệu dự báo và không do cơ quan chính thức nào ban hành.',
      ],
      why: 'Với cảnh báo chính thức, hãy luôn theo dõi cơ quan khí tượng quốc gia và chính quyền địa phương.',
      ask: 'Có rủi ro thời tiết nào tôi cần biết không?',
    },
  },

  faq: [
    [
      'Dự báo lấy từ đâu?',
      'Halcyon dùng Open-Meteo, nơi kết hợp các mô hình thời tiết quốc gia độ phân giải cao (từ ECMWF, NOAA, DWD và nhiều đơn vị khác) thành một dự báo siêu địa phương. Giá trị “bây giờ” được hiệu chỉnh theo trạm khí tượng của sân bay gần nhất. Chất lượng không khí lấy từ trạm CPCB chính thức gần nhất ở Ấn Độ, từ các trạm đo khác qua dự án World Air Quality Index, hoặc từ mô hình khí quyển CAMS khi không có trạm gần đó.',
    ],
    [
      'Halcyon AI hoạt động thế nào?',
      'Câu hỏi thường gặp được bộ máy phân tích của Halcyon trả lời ngay trên thiết bị, kể cả khi ngoại tuyến. Khi bật AI đám mây, câu hỏi mở được gửi đến một hàm máy chủ an toàn có kèm dự báo hiện tại của bạn làm ngữ cảnh. Khi tắt AI đám mây, câu hỏi của bạn không bao giờ rời khỏi thiết bị.',
    ],
    [
      'Vị trí của tôi có được giữ riêng tư không?',
      'Vị trí chỉ dùng để lấy dự báo. Tọa độ được làm tròn khoảng 100 mét trước khi gửi, còn địa điểm và cài đặt của bạn ở lại trong trình duyệt này. Chỉ khi bạn bật cảnh báo, máy chủ Halcyon mới lưu vị trí cảnh báo (làm tròn khoảng 1 km) và lựa chọn của bạn, và xóa hết khi bạn tắt.',
    ],
    [
      'Vì sao cảnh báo khác với cơ quan khí tượng quốc gia?',
      'Cảnh báo của Halcyon được tính từ dữ liệu dự báo để giúp bạn lên kế hoạch. Đó không phải cảnh báo chính thức. Khi thời tiết nguy hiểm, hãy luôn làm theo cơ quan khí tượng quốc gia và chính quyền địa phương.',
    ],
    [
      'Làm sao cài Halcyon trên điện thoại?',
      'Trên Android, mở menu Chrome và chọn “Cài đặt ứng dụng” hoặc “Thêm vào màn hình chính”. Trên iPhone, chạm Chia sẻ trong Safari rồi “Thêm vào MH chính”. Sau đó Halcyon mở toàn màn hình như một ứng dụng thông thường.',
    ],
    [
      'Có dùng được khi không có internet không?',
      'Có. Ứng dụng và dự báo gần nhất được lưu trên thiết bị, nên Halcyon mở được khi ngoại tuyến và trợ lý trên thiết bị vẫn trả lời. Dữ liệu mới sẽ tải khi bạn kết nối lại.',
    ],
    [
      'Làm sao để đổi ngôn ngữ?',
      'Mở Cài đặt và chạm Ngôn ngữ ở trên cùng. Chọn một trong 30 ngôn ngữ, mọi màn hình, mẹo, cảnh báo và Halcyon AI sẽ đổi cùng lúc. Mặc định là tiếng Anh.',
    ],
    [
      'Làm sao đổi đơn vị, chủ đề hay cách Halcyon AI trò chuyện?',
      'Mở Cài đặt. Mục Đơn vị có nhiệt độ, gió, mưa, áp suất, khoảng cách, thang chất lượng không khí và đồng hồ. Mục Giao diện có chủ đề (Thiết bị, Ngày hoặc Đêm), màu nhấn, bầu trời và chuyển động. Mục Halcyon AI cho bạn chọn giọng điệu, ngôn ngữ trả lời khác và đọc to câu trả lời.',
    ],
    [
      'Cảnh báo hoạt động thế nào? Có làm phiền tôi không?',
      'Từ lần mở thứ hai, một thẻ ở Hôm nay sẽ mời bạn bật cảnh báo: tối đa hai tuần một lần, và không bao giờ nữa nếu bạn đóng thẻ hai lần. Khi bạn cho phép, mọi cảnh báo đều bật (trong Cài đặt → Cảnh báo bạn có thể chọn hoặc tắt hẳn). Bạn nhận tối đa hai bản tóm tắt mỗi ngày (7 giờ và 18 giờ), và cảnh báo mưa, dông hay không khí ô nhiễm chỉ khi có điều sắp xảy ra, không bao giờ quá bốn lần mỗi ngày. Từ 22 giờ đến 7 giờ chỉ có cảnh báo dông. Trên iPhone, hãy thêm Halcyon vào Màn hình chính trước.',
    ],
    [
      'Cập nhật hoạt động thế nào?',
      'Halcyon tự cập nhật. Phiên bản mới được tải ngầm và cài khi bạn mở ứng dụng, hoặc khi bạn thoát nếu đang bận. Trong Cài đặt → Cập nhật ứng dụng, bạn xem được phiên bản của mình và có thể kiểm tra cập nhật bất cứ lúc nào.',
    ],
    [
      'Làm sao báo cáo sự cố hoặc góp ý?',
      'Mở Hỏi và chạm Báo cáo ở góc trên bên phải (cũng có trong trung tâm trợ giúp này). Chọn chủ đề, mô tả chuyện gì đã xảy ra và nhập email. Nhóm Halcyon nhận được ngay, và bạn nhận email xác nhận kèm mã tham chiếu. Email của bạn chỉ dùng để trả lời về báo cáo đó.',
    ],
    [
      'Làm sao xóa dữ liệu của tôi?',
      'Trong Cài đặt → Quyền riêng tư & dữ liệu, bạn có thể xóa cuộc trò chuyện, xóa địa điểm đã lưu hoặc đặt lại hoàn toàn Halcyon.',
    ],
  ],
};
