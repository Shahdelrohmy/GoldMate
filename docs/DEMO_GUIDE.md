# GoldMate: دليل العرض قدام الدكتور

> مكتوب من الكود والملفات الموجودة في الريبو (فرع `mobile2week4`). اللي علامته ⚠️ معناه إني ماجرّبتوش على فون حقيقي، جرّبيه بنفسك قبل العرض.

## 1. الفكرة في 30 ثانية
GoldMate تطبيق لإدارة الذهب الاستثماري في مصر. المستخدم بيسجّل قطع الذهب بتاعته في "خزنة" (Vault)، بيشوف الأسعار الحية، بيحسب الزكاة والربح والخسارة، وبيقارن المحلات المرخصة. المحل بيسجّل ويتراجع من الـ Admin، وبيحط الـ Premium بتاعه مرة واحدة، والتطبيق بيحسب الأسعار لوحده.

## 2. البنية (4 أجزاء)
| الجزء | المكان | بيعمل إيه |
|---|---|---|
| الموبايل | `apps/mobile` (Expo, React Native) | تطبيق العميل وصاحب المحل، عربي RTL وإنجليزي |
| الـ Admin | `apps/admin` (React + Vite) | اعتماد المحلات، الإعدادات، أسعار الذهب، نطاقات الأسعار |
| الـ API | `services/api` (Express + TypeScript + Zod) | كل الحسابات والتحقق. العقد في `contracts/openapi.yaml` |
| قاعدة البيانات | Supabase (Postgres + RLS) | الجداول والـ migrations في `supabase/migrations` |

(فيه كمان `services/ai` بـ FastAPI، فيه `/health` بس لحد دلوقتي.)

**القاعدة الأساسية:** الـ Backend هو اللي بيحسب ويتحقق، والموبايل بيعرض بس. المفتاح السري موجود في الـ API بس، مش في الموبايل ولا الـ Admin.

## 3. اللي اتعمل (اللي تقدري تعرضيه)
**للعميل**
- تسجيل الدخول والـ onboarding واللغة (عربي/إنجليزي) والـ consents وتصدير بياناتي وحذف الحساب.
- الأسعار الحية (عيار 24/21/18) وتاريخ الأسعار.
- الـ Vault: إضافة قطعة يدوي، وبادج المصدر (Manual / Shop-Verified)، والحسابات الـ 8 (الوزن، الاستثمار، متوسط التكلفة، القيمة الحالية، الربح والخسارة...).
- الزكاة: النصاب والنسبة من إعدادات الـ Admin، وتتبّع الحَول، وزرار "دفعت الزكاة".
- الحاسبات: Buy/Sell وBreak-even وMaking charges، وفحص معقولية السعر (Price Check).
- **Marketplace (W4):** تاب Shops، 6 طرق ترتيب (الأقرب، أقل Premium، سعر لوزن معين، أفضل العروض، التقييم، الأشهر)، صفحة محل وصفحة منتج، تقييم المحل.
- **مسح QR فاتورة المحل:** القطعة بتدخل الـ Vault بمصدر Shop-Verified.

**لصاحب المحل**
- تسجيل المحل ورخصته، وبعد الاعتماد يحط الـ Premium (لكل قطعة / لكل جرام / نسبة).
- لوحة الأسعار الحية بسعر المحل، والكتالوج (السعر بيتحسب وقت القراءة، مش متخزّن).
- إصدار فاتورة QR بعدّاد تنازلي. الـ token بيُستخدم مرة واحدة وبيتخزن منه الـ hash بس.
- العروض المؤقتة (الـ Premium بتاع العرض لازم يكون أقل من العادي).
- ردود على الريفيوز، ولوحة المبيعات (My shop).

**للـ Admin**
- اعتماد أو رفض المحلات، الإعدادات (10 إعدادات، منها مدة الـ QR وعتبة الـ Deal)، أسعار الذهب اليدوية، نطاقات الأسعار.

**الأمان (فاتورة QR والـ Vault)**
- RLS على كل الجداول، والـ API بيفلتر بـ `tenant_id` في كل query.
- استخدام الـ QR مرة واحدة بدالة SQL واحدة (`redeem_invoice`) والتنفيذ مقصور على `service_role`.
- تقرير الأمان: `docs/T8_security_test_report.md`. وفيه حد معروف: حماية الباسورد المسرّب مش متفعّلة لأنها محتاجة خطة Pro.

## 4. اللي لسه ما اتعملش (قولي بصراحة)
حسب الخطة، ده الشغل اللي جاي ومش موجود في الريبو دلوقتي:
- موديولات الـ AI (قراءة الفاتورة، الـ Goal Agent، المشاعر، Monte Carlo): ده الشهر التاني.
- الـ Activity Score (F-25) والاشتراكات التجريبية (F-06): مش موجودين لسه.
- موديولات الـ AI التانية (AI-01 و03 و04 و05 و06) مش موجودة. اللي موجود من الـ AI هو AI-02 فقط (إشعارات ذكية).
- الدفع تجريبي (Sandbox) بس: مفيش فلوس حقيقية.
- الإشعارات جوّه التطبيق بس (مفيش push خارج التطبيق).
- ⚠️ نطاقات الأسعار (Price ranges) الحقيقية لازم تتدخل من بيانات محلات حقيقية.

## 5. سيناريو عرض (10 دقايق)
جهّزي قبلها: الـ API والـ Admin والموبايل شغّالين، و`npm run seed:shops` اتعمل (خطوات التشغيل في `docs/RUN_W4.md`).

1. **الـ Admin (دقيقة):** ادخلي بحساب admin، وافتحي Settings وغيّري قيمة (مثلاً مدة الـ QR)، وبعدين صفحة Shops.
2. **العميل:** ادخلي بـ `demo.customer1@goldmate.test`.
   - تاب الأسعار: الأسعار الحية.
   - تاب Vault: أضيفي قطعة يدوي وورّيهم الحسابات.
   - تاب Zakat والحاسبات.
3. **Marketplace:** تاب Shops، غيّري الـ sort وورّيهم الفرق (مثلاً "أقل Premium" و"أفضل العروض")، وافتحي محل وسيبي ريفيو.
4. **صاحب المحل (على جهاز تاني أو بعد logout):** `demo.shop1@goldmate.test`.
   - Invoices: أصدري فاتورة، هيظهر QR بعدّاد.
5. **العميل تاني:** من الـ Vault امسحي الـ QR بكاميرا الفون، والقطعة هتتضاف بمصدر Shop-Verified.
6. **صاحب المحل:** My shop، لوحة المبيعات هتعرض البيعة، وجرّبي عرض وردّ على ريفيو.
7. **الأمان:** امسحي نفس الـ QR تاني، لازم يترفض (مستخدم قبل كده).

⚠️ مسح الـ QR محتاج كاميرا فون حقيقية. جرّبي الخطوات دي كلها مرة قبل العرض.

## 6. إزاي تعملي تيست (وتورّيه للدكتور)
| الفحص | الأمر | يثبت إيه |
|---|---|---|
| تيستات الـ API | `cd services/api && npm test` | حوالي 800 تيست: الحسابات، الـ RLS على migrations حقيقية، الفواتير والـ QR، العروض، الريفيوز |
| Type check للـ API | `npx tsc --noEmit` | مفيش أخطاء types |
| فحص على Supabase الحقيقي | `npm run check:w4` | يمشي سيناريو كامل بحسابات تجريبية (محل، عميل، admin) على الداتابيز الحقيقية. محتاج `CHECK_*` في `.env`. بعده امسحي المحل التجريبي: `delete from public.shops where name = 'TEST shop (check:w4)';` |
| الـ Admin | `cd apps/admin && npm run build && npm run lint` | يبني من غير أخطاء |
| الموبايل | `cd apps/mobile && npx tsc --noEmit` | الـ types سليمة |
| الـ AI service | `cd services/ai && pytest` | تيستات الـ health |
| CI | تبويب Actions في GitHub (api, admin, mobile, ai) | كل PR بيتفحص أوتوماتيك |

**قول بصراحة:** الموبايل مفيهوش تيستات تلقائية، اللي عليه type check وlint بس، والتجربة على الفون يدوي. تيستات الـ API بتستخدم قواعد بيانات وهمية في الذاكرة، والـ RLS متجرّب على PGlite بنفس الـ migrations. وفحص `check:w4` بيغطي الداتابيز الحقيقية.

## 7. أسئلة الدكتور المتوقعة
- **ليه الـ Backend هو اللي بيحسب؟** عشان القيمة المالية ما تتغيّرش من الموبايل، وكل الحسابات في مكان واحد وليها تيستات.
- **ليه السعر مش متخزّن في الكتالوج؟** عشان يتحسب من سعر الذهب الحي + الـ Premium وقت القراءة، فمايبقاش قديم.
- **إزاي بتتأكدي إن الـ QR ماينفعش يتستخدم مرتين؟** دالة SQL واحدة بتعمل الاستخدام وإضافة القطعة في خطوة واحدة، والتيست على مسحين في نفس اللحظة بيدّي نجاح واحد و409 للتاني (`check:w4` بيغطيه).
- **إزاي بتحمي بيانات المحلات من بعض؟** RLS في الداتابيز، وفلتر `tenant_id` في كل query في الـ API.
- **ترتيب "الأشهر"؟** عدد التقييمات الأول، وبعدين التقييم، وبعدين الأقرب، وبعدين الاسم.
- **التقييم بيتحسب إزاي؟** تقييم Bayesian بقيم من إعدادات الـ Admin (متوسط أولي 3.5 ووزن 5)، عشان محل بتقييم واحد مايتفوقش على محل بتقييمات كتير.
- **الذكاء الاصطناعي فين؟** مخطّط للشهر التاني. قاعدة المشروع: الـ AI بيفهم ويشرح، والـ Backend بيحسب، والمستخدم بيراجع قبل الحفظ. مفيش توصية بيع/شراء ولا توقع أسعار.
- **قانونياً؟** الأسعار استرشادية، والفاتورة مش فاتورة ضريبية، والزكاة فيها تنبيه "ده مش فتوى".

## 8. Checklist قبل العرض
- [ ] الـ API والـ Admin والموبايل شغّالين، والـ `/health` بيرد.
- [ ] `npm run seed:shops` اتعمل.
- [ ] جرّبتي السيناريو كله مرة على الفون.
- [ ] مسحتي محل `check:w4` التجريبي.
- [ ] `EXPO_PUBLIC_USE_MOCK=false` في `.env` الموبايل.
- [ ] شاحن الفون وإنترنت ثابت (أو hotspot).

## MVP additions (branch `mvp`)

- **Photos**: a shop adds a photo to each product and offer (Catalog tab → product → "Add a photo"; offers screen). Photos live in the public bucket `shop-images`; customers see them in the Marketplace.
- **Offers**: Catalog tab has an "Offers" card on top → add several offers at once; the lowest running premium is the shop's price.
- **Shop first tab**: gold price chart (rising / falling) like the customer.
- **Customer Marketplace** (Shops tab): Products / Offers / Shops, search, best sellers, offers now, photos.
- **Admin**: new dark+gold dashboard; Suspend / Reinstate shops, Users, Invoices and Reviews pages (delete an abusive review); Approve / Reject (with reason) shops. Run `npm run seed:shops` once more to get 2 pending demo shops (`demo.pending1..2@goldmate.test`) to try it.
- Database: migration `20261224000000_shop_images_and_offers.sql` (already applied to the dev project; apply it to any other project).

## F-22 Orders, shop web page, AI-02 notifications (branch `mvp`)

- **Order flow (customer)**: Shops tab → product → "Order now" → the price is locked (setting `price_lock_minutes`, default 10) → "Pay with test card". "Try a declined test card" shows a refused payment (the order stays, retry works). After success the piece is in the Vault as Shop-Verified and a Digital Invoice exists. Profile → "My orders".
- **Shop side**: Orders tab → paid orders → "Mark ready for pickup" → "Mark handed over". Pickup only, no delivery.
- **Shop web page (SaaS idea)**: My shop tab → "Your shop page" shows a link + QR. Customers open it in any browser, see the products, and order as a guest (name + phone) with the test card. The guest's name and phone show only in the shop's Orders tab. A guest order is a sale for the shop but has no Vault (no account). *This is the team's idea from chat; it is not written in the Brief.*
- **AI-02 smart notifications**: Profile → Notifications. When the 24K gram price makes an unusual daily move (Z-score above `alert_z_threshold`, default 2) and the user has gold in the Vault, one alert with the money impact on their gold is stored (max `alert_daily_cap` per day, default 3). It is anomaly detection on PAST prices, not a prediction, not buy/sell advice. The check runs when the user opens the inbox. Order status changes also create a notification.
- Settings in Admin → Settings: `price_lock_minutes`, `alert_z_threshold`, `alert_daily_cap`.
- Database: migration `20261225000000_orders_and_notifications.sql` (already applied to the dev project). Contract 1.12.0.
- Limits to say honestly: payment is a sandbox; the public page's rate limiter lives in one server process; mobile screens were type-checked but not run on a device in my sandbox.
