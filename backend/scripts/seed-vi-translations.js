import 'dotenv/config';
import { db } from '../src/config/database.js';
import { translateMedium, translateNationality, translateSurface } from '../src/utils/i18n.js';

const PAINTING_VI = {
  45: 'Được xem là đỉnh cao sáng tác của ông trước Thế chiến thứ nhất, bức tranh là sự kết tinh phức hợp của những lý thuyết hội họa trừu tượng về màu sắc và hình khối.',
  46: 'Một kiệt tác về lý thuyết màu sắc và nghệ thuật trừu tượng hình học, tạo nên sự cân bằng tinh tế giữa gam màu nóng và lạnh trên khổ lớn.',
  47: 'Tác phẩm tiêu biểu của trường phái Tân tạo hình (Neoplasticism), nổi bật với mạng lưới tối giản gồm các đường thẳng đen và ba màu cơ bản.',
  48: 'Lấy cảm hứng từ mạng lưới đường phố Manhattan và nhịp điệu sôi động của nhạc jazz, đánh dấu bước chuyển mình thoát khỏi những đường viền đen nghiêm ngặt trước đó.',
  49: 'Nổi tiếng với kích thước đồ sộ, kỹ thuật xử lý sáng tối (chiaroscuro) đầy kịch tính và cảm giác chuyển động sống động trong một bức chân dung quân đội.',
  50: 'Bức chân dung nhóm mô tả một buổi giải phẫu y học, thể hiện tài năng bậc thầy từ rất sớm của Rembrandt về chiều sâu tâm lý và bố cục nhân vật.',
  51: 'Kiệt tác khắc họa khoảnh khắc Chúa Giê-su gọi thánh Matthew đi theo mình, gây ấn tượng mạnh với tương phản ánh sáng – bóng tối sắc nét và đầy kịch tính.',
  52: 'Được vẽ trực tiếp trên một chiếc khiên nghi lễ, tác phẩm bắt trọn khoảnh khắc kinh hoàng khi Medusa bị hành quyết với độ chân thực gây chấn động.',
  53: 'Loạt tác phẩm khởi đầu và xuyên suốt sự nghiệp của bà với họa tiết mạng lưới lặp lại dày đặc phủ kín toàn bộ mặt toan, không có điểm tụ cố định.',
  54: 'Một trong những mô-típ mang tính biểu tượng và gắn bó cá nhân nhất của bà, truyền tải cảm giác ấm áp và vững chãi qua hình tượng quả bí ngô chấm bi trứ danh.',
  55: 'Thuộc loạt tranh "Spot Paintings" nổi tiếng của ông, gồm các chấm tròn nhiều màu sắp xếp ngẫu nhiên theo lưới chính xác nhằm khám phá vẻ đẹp chuẩn xác mang tính lâm sàng.',
  56: 'Một bức mandala rực rỡ như kính vạn hoa được kết hoàn toàn từ hàng nghìn cánh bướm thật, gợi suy ngẫm sâu sắc về sự sống và cái chết.',
  57: 'Biểu tượng kinh điển của nỗi lo âu hiện đại và sự bất an hiện sinh, nổi bật với dáng người hoảng loạn dưới bầu trời đỏ rực như máu.',
  58: 'Cách khắc họa Đức Mẹ Đồng Trinh đầy táo bạo, giàu cảm tính và chiều sâu tâm lý, xoay quanh các chủ đề về sự sống, cái chết và sự sinh sôi.',
  59: 'Bức chân dung man mác buồn, dịu dàng và giàu biểu cảm về nàng thơ kiêm người tình nổi tiếng của ông — Walburga "Wally" Neuzil.',
  60: 'Bức chân dung tự họa góc cạnh đầy ấn tượng, thể hiện rõ phong cách đường nét vặn xoắn đặc trưng, ánh nhìn sắc lạnh và chiều sâu nội tâm.',
  61: 'Tác phẩm mang tính bước ngoặt khai sinh ra tên gọi trường phái Ấn tượng, ghi lại ánh sáng ban mai mờ sương trên cảng Le Havre.',
  62: 'Thuộc loạt tranh đồ sộ vẽ khu vườn hoa tại Giverny, tập trung thuần túy vào sự biến ảo của ánh sáng và hình ảnh phản chiếu trên mặt nước.',
  63: 'Bức họa rực rỡ và tràn đầy niềm vui về buổi tụ họp chiều Chủ nhật điển hình tại một khu vườn khiêu vũ nổi tiếng ở Paris thế kỷ 19.',
  64: 'Thể hiện hình khối phong phú, nét cọ mềm mại và ánh nắng lấp lánh xuyên qua khung cảnh buổi tiệc trưa thư thái, rộn ràng của nhóm bạn họa sĩ.',
  65: 'Bức tranh khổ lớn ghi lại một đám tang bình dị ở vùng tỉnh lẻ bằng tinh thần hiện thực thẳng thắn, không tô hồng, từng gây chấn động giới phê bình đương thời.',
  66: 'Khắc họa hai người nông dân đang đập đá, trở thành biểu tượng mạnh mẽ, không bi lụy về thực tại khắc nghiệt của đời sống lao động nông thôn.',
  67: 'Miêu tả ba người phụ nữ nông dân đi mót từng bông lúa mì còn sót lại sau vụ gặt, tôn vinh tầng lớp nghèo khó nhất trong xã hội lên vẻ đẹp trang nghiêm.',
  68: 'Hai người nông dân cúi đầu cầu nguyện trên cánh đồng bên giỏ khoai tây, lưu giữ lòng sùng kính sâu sắc và phẩm giá lặng lẽ của đời sống miền quê.',
  69: 'Nổi tiếng với phối cảnh phá vỡ quy tắc truyền thống, tác phẩm là cầu nối quan trọng giữa hội họa Ấn tượng và trường phái Lập thể.',
  70: 'Một nghiên cứu bậc thầy về hình khối, màu sắc và sự cân bằng bố cục, nâng tầm cách bày trí trái cây giản dị thành một trải nghiệm thị giác đầy uy lực.',
  71: 'Bức tĩnh vật "vanitas" giàu chi tiết, phô diễn kỹ thuật điêu luyện trong việc tái hiện độ phản chiếu của thủy tinh, kim loại và thức ăn còn dang dở.',
  72: 'Kiệt tác gần như đơn sắc về một bàn ăn đã dùng dở, nhấn mạnh tính mong manh và phù du của cuộc sống, tiền tài và sự xa hoa.',
};

const ARTIST_VI = {
  12: 'Họa sĩ người Nga, được công nhận rộng rãi là một trong những người tiên phong đặt nền móng cho nghệ thuật trừu tượng thuần túy.',
  13: 'Họa sĩ người Hà Lan, nổi tiếng với phong cách hình học sử dụng các đường thẳng đen và bảng màu cơ bản.',
  14: 'Bậc thầy vĩ đại của hội họa Hà Lan, nổi danh khắp thế giới với nghệ thuật xử lý ánh sáng và bóng tối (chiaroscuro) đầy kịch tính.',
  15: 'Họa sĩ người Ý có tầm ảnh hưởng sâu rộng đến nghệ thuật Baroque nhờ chủ nghĩa hiện thực mãnh liệt kết hợp tương phản ánh sáng sắc nét.',
  16: 'Nghệ sĩ đương đại Nhật Bản lừng danh toàn cầu với các bức tranh và tác phẩm sắp đặt mang dấu ấn họa tiết chấm bi đặc trưng.',
  17: 'Một trong những nghệ sĩ đương đại Anh nổi bật và gây nhiều tranh luận nhất, nổi tiếng với nghệ thuật ý niệm và các tác phẩm sắp đặt quy mô lớn.',
  18: 'Họa sĩ người Na Uy, tác giả kiệt tác biểu tượng "The Scream" khắc họa mạnh mẽ nỗi lo âu nội tâm của con người hiện đại.',
  19: 'Họa sĩ người Áo nổi tiếng với những bức chân dung trần trụi, đường nét vặn xoắn và cường điệu nhằm bộc lộ cảm xúc sâu thẳm bên trong.',
  20: 'Người sáng lập đồng thời là gương mặt tiêu biểu nhất của trường phái Ấn tượng Pháp.',
  21: 'Họa sĩ người Pháp được yêu mến qua những tác phẩm tràn ngập ánh sáng tự nhiên, sắc màu rực rỡ và tinh thần ca ngợi niềm vui sống.',
  22: 'Người dẫn đầu phong trào Hiện thực tại Pháp thế kỷ 19, nổi tiếng với quan điểm chỉ vẽ những gì mắt thấy và trải nghiệm trực tiếp, không lý tưởng hóa.',
  23: 'Nổi tiếng với những tác phẩm khắc họa chân thực, mộc mạc và đầy phẩm giá về cuộc sống của người nông dân lao động.',
  24: 'Ông đã nâng tầm thể loại tĩnh vật bằng cách phá vỡ luật phối cảnh truyền thống, đặt nền tảng cho trường phái Lập thể.',
  25: 'Bậc thầy hội họa tĩnh vật thời kỳ Hoàng kim Hà Lan, nổi tiếng với những bức họa bàn tiệc "vanitas" giàu chi tiết và tinh xảo.',
};

const paintings = await db.painting.findMany({ orderBy: { id: 'asc' } });
let pUpdated = 0;
for (const p of paintings) {
  const viDesc = PAINTING_VI[p.id];
  const translations = {
    ...(p.translations && typeof p.translations === 'object' ? p.translations : {}),
    en: {
      description: p.description || '',
      medium: p.medium || '',
      surface: p.surface || '',
    },
    vi: {
      description: viDesc || p.translations?.vi?.description || p.description || '',
      medium: translateMedium(p.medium, 'vi') || '',
      surface: translateSurface(p.surface, 'vi') || '',
    },
  };
  await db.painting.update({ where: { id: p.id }, data: { translations } });
  pUpdated++;
}

const artists = await db.artist.findMany({ orderBy: { id: 'asc' } });
let aUpdated = 0;
for (const a of artists) {
  const viBio = ARTIST_VI[a.id];
  const translations = {
    ...(a.translations && typeof a.translations === 'object' ? a.translations : {}),
    en: {
      bio: a.bio || '',
      nationality: a.nationality || '',
    },
    vi: {
      bio: viBio || a.translations?.vi?.bio || a.bio || '',
      nationality: translateNationality(a.nationality, 'vi') || '',
    },
  };
  await db.artist.update({ where: { id: a.id }, data: { translations } });
  aUpdated++;
}

console.log(`Seeded VI/EN translations for ${pUpdated} paintings and ${aUpdated} artists (0 Gemini tokens used).`);
await db.$disconnect();
