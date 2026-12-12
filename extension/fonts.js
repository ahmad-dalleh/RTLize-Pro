// Arabic fonts offered in the popup. Shared by popup.js and the content script
// (loaded before content.js in manifest.json). Every font here is on Google Fonts
// with an Arabic subset; tests/fonts.test.ts and the font check keep it that way.
//   value: Google Fonts family name (also what is saved in storage)
//   ar:    Arabic name shown in the list
//   en/arNote: short description in English / Arabic
globalThis.RTLIZE_FONTS = [
  // Clear, modern sans-serif fonts for everyday reading
  { value: 'Cairo', ar: 'القاهرة', en: 'Modern sans-serif', arNote: 'خط حديث' },
  { value: 'Tajawal', ar: 'تجوّل', en: 'Clean sans', arNote: 'خط مبسّط نظيف' },
  { value: 'Almarai', ar: 'المراعي', en: 'Very legible sans', arNote: 'خط واضح جداً' },
  { value: 'IBM Plex Sans Arabic', ar: 'آي بي إم بلكس', en: 'Technical, modern', arNote: 'خط تقني حديث' },
  { value: 'Readex Pro', ar: 'ريدكس برو', en: 'Modern sans', arNote: 'خط حديث ممتاز للقراءة' },
  { value: 'Noto Sans Arabic', ar: 'نوتو سانس', en: 'Universal sans', arNote: 'خط حديث شامل' },
  { value: 'Rubik', ar: 'روبيك', en: 'Rounded sans', arNote: 'خط بحواف ناعمة' },
  { value: 'Alexandria', ar: 'الإسكندرية', en: 'Geometric sans', arNote: 'خط هندسي حديث' },
  { value: 'Vazirmatn', ar: 'وزیرمتن', en: 'Sans, great for Persian', arNote: 'خط واضح ممتاز للفارسية' },
  { value: 'Beiruti', ar: 'بيروتي', en: 'Friendly sans', arNote: 'خط حديث ودود' },
  { value: 'Fustat', ar: 'الفسطاط', en: 'Contemporary sans', arNote: 'خط معاصر' },
  { value: 'Mada', ar: 'مدى', en: 'Elegant technical', arNote: 'خط تقني أنيق' },
  { value: 'Harmattan', ar: 'هرمتان', en: 'Soft sans-serif', arNote: 'خط ناعم مبسّط' },
  { value: 'Zain', ar: 'زين', en: 'Slim, elegant sans', arNote: 'خط نحيف أنيق' },
  { value: 'Changa', ar: 'تشانغا', en: 'Bold modern', arNote: 'خط عريض حديث' },
  { value: 'Baloo Bhaijaan 2', ar: 'بالو بهايجان', en: 'Rounded, friendly', arNote: 'خط دائري لطيف' },
  { value: 'Playpen Sans Arabic', ar: 'بلاي بن', en: 'Handwritten, casual', arNote: 'خط يدوي بسيط' },
  // Kufi
  { value: 'Noto Kufi Arabic', ar: 'نوتو كوفي', en: 'Modern Kufi', arNote: 'خط كوفي حديث' },
  { value: 'Reem Kufi', ar: 'ريم كوفي', en: 'Elegant Kufi', arNote: 'خط كوفي أنيق' },
  { value: 'Reem Kufi Fun', ar: 'ريم كوفي فن', en: 'Playful Kufi', arNote: 'خط كوفي مرح' },
  { value: 'Kufam', ar: 'كوفام', en: 'Modern Kufi', arNote: 'خط كوفي مطوّر' },
  { value: 'Qahiri', ar: 'قاهري', en: 'Old geometric Kufi', arNote: 'خط كوفي هندسي قديم' },
  // Naskh: traditional book style
  { value: 'Amiri', ar: 'أميري', en: 'Classic Naskh', arNote: 'خط نسخ كلاسيكي' },
  { value: 'Noto Naskh Arabic', ar: 'نوتو نسخ', en: 'Traditional Naskh', arNote: 'خط نسخ تقليدي' },
  { value: 'Scheherazade New', ar: 'شهرزاد', en: 'Traditional Naskh', arNote: 'خط نسخ تراثي' },
  { value: 'Markazi Text', ar: 'المركزي', en: 'Legible Naskh', arNote: 'خط نسخ مقروء' },
  { value: 'Lateef', ar: 'لطيف', en: 'Naskh, South Asian style', arNote: 'خط نسخ بلمسة جمالية' },
  { value: 'Ruwudu', ar: 'رودو', en: 'Literary', arNote: 'خط أدبي أصيل' },
  { value: 'Amiri Quran', ar: 'أميري قرآن', en: 'Quranic Naskh', arNote: 'خط المصحف' },
  { value: 'El Messiri', ar: 'المسيري', en: 'Decorative', arNote: 'خط مزخرف' },
  { value: 'Mirza', ar: 'ميرزا', en: 'Naskh display', arNote: 'خط نسخ للعناوين' },
  // Nastaliq (Urdu and Persian)
  { value: 'Noto Nastaliq Urdu', ar: 'نوتو نستعليق', en: 'Nastaliq for Urdu', arNote: 'خط نستعليق للأردو' },
  { value: 'Gulzar', ar: 'گلزار', en: 'Nastaliq', arNote: 'خط نستعليق' },
  // Ruq'ah, handwriting and display
  { value: 'Aref Ruqaa', ar: 'عارف رقعة', en: 'Classic Ruq\'ah', arNote: 'خط رقعة تراثي' },
  { value: 'Katibeh', ar: 'كتيبة', en: 'Cursive headline', arNote: 'خط متصل للعناوين' },
  { value: 'Marhey', ar: 'مرحي', en: 'Creative display', arNote: 'خط إبداعي حديث' },
  { value: 'Lemonada', ar: 'ليمونادة', en: 'Playful', arNote: 'خط إبداعي مرح' },
  { value: 'Cairo Play', ar: 'القاهرة بلاي', en: 'Playful Cairo', arNote: 'خط القاهرة المرح' },
  { value: 'Vibes', ar: 'فايبز', en: 'Calligraphic', arNote: 'خط كاليغرافي انسيابي' },
  { value: 'Lalezar', ar: 'لاله‌زار', en: 'Retro display', arNote: 'خط عريض كلاسيكي' },
  { value: 'Jomhuria', ar: 'جمهورية', en: 'Heavy display', arNote: 'خط عريض جداً' },
  { value: 'Rakkas', ar: 'رقّاص', en: 'Novelty display', arNote: 'خط استعراضي' },
  { value: 'Badeen Display', ar: 'بديع', en: 'Bold display', arNote: 'خط عريض للعناوين' },
  { value: 'Blaka', ar: 'بلاكا', en: 'Gothic-style display', arNote: 'خط زخرفي قوطي' },
];
