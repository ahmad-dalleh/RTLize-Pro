# Chrome Web Store listing / نصوص صفحة المتجر

Copy these into the Chrome Web Store Developer Dashboard. Images are in [`images/`](images/).
انسخ هذه النصوص إلى لوحة مطوّري متجر كروم. الصور موجودة في مجلد [`images/`](images/).

The extension's name and short description come from `extension/_locales/*/messages.json`, so Chrome shows them in Arabic or English automatically. In the dashboard, add Arabic as a second language for the listing to paste the Arabic texts below.

---

## Store listing tab / تبويب Store listing

**Category / الفئة:** Accessibility (or Tools)
**Language / اللغة:** English (default) + Arabic / العربية

### Detailed description (English)

```
RTLize Pro makes Arabic, Persian and Urdu text readable on websites that don't handle right-to-left languages.

Many sites show Arabic text aligned to the left with punctuation and English words in the wrong place. RTLize Pro finds just the blocks that are mostly Arabic script and switches them to right-to-left. Everything else on the page stays as it was.

Features
• Auto-Fix: flips Arabic-script paragraphs, list items and table cells automatically, including text that loads later.
• Per site or per page: turn it on for a whole site, or only for one page.
• Manual picks: click any element to force it right-to-left, or keep an element left-to-right.
• Arabic fonts: pick from dozens of fonts for Arabic, Persian and Urdu, each previewed in its own style. The font applies to Arabic letters only, and you can set the size from 70% to 180%. English text keeps the page's own font.
• Arabic interface by default, with a one-click switch to English.

Privacy
Nothing is collected. Your settings stay in your browser. The only network requests are font downloads from Google Fonts, and only when you turn on Font Change.

Nothing happens on a site until you turn it on from the toolbar button.
```

### الوصف المفصّل (العربية)

```
RTLize Pro يجعل النص العربي والفارسي والأردو مقروءاً في المواقع التي لا تدعم اللغات التي تُكتب من اليمين لليسار.

كثير من المواقع تعرض النص العربي محاذى لليسار، وتظهر فيه علامات الترقيم والكلمات الإنجليزية في غير مكانها. تبحث الإضافة عن الفقرات التي أغلبها بالحروف العربية فقط، وتجعلها من اليمين لليسار، وتترك بقية الصفحة كما هي.

المزايا
• التصحيح التلقائي: يقلب اتجاه الفقرات والقوائم وخلايا الجداول المكتوبة بالحروف العربية تلقائياً، حتى النص الذي يظهر لاحقاً.
• لكل موقع أو لكل صفحة: فعّلها للموقع كاملاً أو لصفحة واحدة فقط.
• الاختيار اليدوي: انقر على أي عنصر لتجعله من اليمين لليسار، أو لتبقيه من اليسار لليمين.
• خطوط عربية: اختر من عشرات الخطوط المناسبة للعربية والفارسية والأردو، ويظهر كل خط بشكله الحقيقي. يُطبَّق الخط على الحروف العربية فقط، ويمكنك تغيير الحجم من 70% إلى 180%. النص الإنجليزي يبقى بخط الموقع نفسه.
• واجهة بالعربية افتراضياً، مع زر للتحويل إلى الإنجليزية.

الخصوصية
لا تُجمع أي بيانات. إعداداتك تبقى في متصفحك. الطلب الوحيد عبر الإنترنت هو تنزيل الخطوط من Google Fonts، وفقط عند تفعيل تغيير الخط.

لا تفعل الإضافة شيئاً في أي موقع حتى تشغّلها من زرّها في شريط الأدوات.
```

### Images / الصور

| Field | File |
| --- | --- |
| Store icon (128×128, Chrome / Firefox / Opera) | `images/store-icon-128.png` |
| Store logo (300×300, Edge) | `images/store-logo-300.png` |
| Screenshot (1280×800), English listing | `images/screenshot-1-en-1280x800.png` |
| Screenshot (1280×800), Arabic listing | `images/screenshot-1-ar-1280x800.png` |
| Second screenshot (fonts), English | `images/screenshot-2-en-1280x800.png` |
| Second screenshot (fonts), Arabic | `images/screenshot-2-ar-1280x800.png` |
| Small promo tile (440×280), English | `images/promo-small-en-440x280.png` |
| Small promo tile (440×280), Arabic | `images/promo-small-ar-440x280.png` |

---

## Privacy practices tab / تبويب Privacy practices

**Single purpose / الغرض الوحيد**

```
Fix the reading direction (right-to-left) and font of Arabic, Persian and Urdu text on web pages.
```

**Permission justifications / تبرير الأذونات**

| Permission | Justification (paste this) |
| --- | --- |
| `storage` | Saves the user's settings locally: which sites or pages have Auto-Fix or Font Change on, the elements they picked, and the chosen font and size. |
| `activeTab` | Lets the popup read the current tab's address, so settings apply to that site or page, and send the element-picker command to that tab. |
| `scripting` | After the extension updates, restarts its own content script (`content.js`) in tabs that are already open, so the user doesn't have to refresh them. No remote code is run. Not in the Firefox package. |
| Host permission `<all_urls>` | Needed by `scripting` to restart the content script in open tabs, on the same sites the content script already runs on. Not in the Firefox package. |
| Host permission `fonts.googleapis.com`, `fonts.gstatic.com` | Downloads the Arabic font the user chose from Google Fonts. The background script only fetches `https://fonts.googleapis.com/css2?` URLs. |
| Content script on all sites (`<all_urls>`) | The user can turn the fix on for any site they visit. On sites where it isn't turned on, the script only reads the saved settings and does nothing else. |
| Remote code | No. All JavaScript is inside the package. Only font files (CSS and font data, not code) are downloaded from Google Fonts. |

**Data usage / استخدام البيانات**

- Leave every data category unchecked. The extension reads page text only inside the browser to decide which blocks to flip, and no user data leaves the computer. (If a reviewer asks, "Website content" is the closest category, processed locally only.)
- Tick all three certifications: no selling or transferring data to third parties, no use for unrelated purposes, no use for credit decisions.

**Privacy policy URL / رابط سياسة الخصوصية**

```
https://github.com/ahmad-dalleh/RTLize-Pro/blob/main/PRIVACY.md
```
