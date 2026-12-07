export const chapters = [
  { id: 'origin', title: 'Khởi nguồn', start: 0 },
  { id: 'body', title: 'Body', start: 0.10 },
  { id: 'mind', title: 'Mind', start: 0.28 },
  { id: 'time', title: 'Time', start: 0.44 },
  { id: 'bana', title: 'BANA', start: 0.60 },
  { id: 'experience', title: 'Trải nghiệm', start: 0.74 },
  { id: 'return', title: 'Trở về', start: 0.88 },
  { id: 'membership', title: 'Membership', start: 0.94 },
] as const;

export const principles = [
  {
    id: 'body', label: 'Thể chất', title: 'BODY.', subtitle: 'Beyond the physical.',
    copy: [
      'Sức khỏe không chỉ là những gì bạn nhìn thấy trong gương.',
      'Đó là năng lượng để bắt đầu một ngày mới, khả năng vận động và sự tự tin trong chính cơ thể của mình.',
      'BFit giúp bạn xây dựng một nền tảng thể chất phù hợp với cuộc sống, thay vì buộc cuộc sống phải thích nghi với một giáo án.',
    ],
    keywords: ['Vận động', 'Dinh dưỡng', 'Phục hồi', 'Tự tin'],
  },
  {
    id: 'mind', label: 'Tinh thần', title: 'MIND.', subtitle: 'Clarity within.',
    copy: [
      'Một cuộc sống khỏe mạnh không chỉ cần một cơ thể khỏe mạnh.',
      'Giữa những áp lực, deadline và trách nhiệm, bạn cũng xứng đáng có những khoảng thời gian để nghỉ ngơi và trở về với chính mình.',
      'BFit giúp việc chăm sóc bản thân trở thành một phần tự nhiên của cuộc sống, không phải một áp lực mới.',
    ],
    keywords: ['Minh mẫn', 'Nghỉ ngơi', 'Cân bằng', 'An lành'],
  },
  {
    id: 'time', label: 'Thời gian', title: 'TIME.', subtitle: 'Make time for life.',
    copy: [
      'Bạn nghĩ rằng mình không có thời gian để sống khỏe? Chưa chắc.',
      'BFit tìm ra những cơ hội chăm sóc sức khỏe ngay bên trong lịch trình hiện tại của bạn.',
      'Không cần một cuộc sống khác. Chỉ cần một cách tốt hơn để sống cuộc đời hiện tại.',
    ],
    keywords: ['Công việc', 'Vận động', 'Dinh dưỡng', 'Nghỉ ngơi', 'Kết nối', 'Cuộc sống'],
  },
] as const;

export const conversation = [
  ['Bạn', 'Hôm nay anh phải tăng ca, chắc không có thời gian tập.'],
  ['BANA', 'Vậy hôm nay mình không cần cố ép thêm một buổi tập đâu anh. Em có thể điều chỉnh kế hoạch để anh vẫn chăm sóc bản thân mà không ảnh hưởng đến công việc.'],
  ['Bạn', 'Mai anh chỉ có khoảng 20 phút.'],
  ['BANA', 'Em sẽ đề xuất một phương án vận động tại nhà phù hợp với thời gian và thể trạng của anh.'],
] as const;

export const steps = [
  ['Understand', 'Tìm hiểu tuần vừa qua, mục tiêu và những trở ngại của bạn.'],
  ['Anticipate', 'Hiểu lịch làm việc và những việc quan trọng trong tuần tới.'],
  ['Personalize', 'Xây dựng kế hoạch vận động, dinh dưỡng, nghỉ ngơi và thói quen phù hợp.'],
  ['Adapt', 'Điều chỉnh khi lịch trình hoặc nhu cầu thay đổi.'],
] as const;

export const benefits = [
  'Kế hoạch sức khỏe và lối sống cá nhân hóa',
  'Trải nghiệm đồng hành cùng BANA khi hệ thống sẵn sàng',
  'Điều chỉnh kế hoạch theo lịch trình thực tế',
  'Hỗ trợ của coach theo nhu cầu và phạm vi dịch vụ',
  'Đánh giá tiến triển xuyên suốt hành trình',
];

export const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
export const contactHref = `${basePath}/lien-he/`;
