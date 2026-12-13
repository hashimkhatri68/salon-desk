/**
 * Salon24/7 Terms of Use and Privacy Policy (English and Arabic).
 * DRAFT prepared for MHK Digital Solutions: to be reviewed before relying on it. Not legal advice.
 */
export const LEGAL_VERSION = '2026-12-12';

export type LegalDoc = { title: string; updated: string; sections: { h: string; p: string[] }[] };

export const TERMS: Record<'en' | 'ar', LegalDoc> = {
  en: {
    title: 'Terms of Use',
    updated: 'Last updated 12 December 2026',
    sections: [
      { h: '1. Who we are', p: ['Salon24/7 is a management app for ladies and gents salons and barber shops provided by MHK Digital Solutions, Qatar (mhkdigitals.com, phone \u2066+974-66443939\u2069). By creating a shop, signing in or using Salon24/7, you agree to these terms.'] },
      { h: '2. Accounts', p: [
        'The shop owner creates the shop and is responsible for every staff account added to it, for keeping the shop code, usernames, PINs and passwords private, and for what staff record in the app.',
        'Tell us straight away if you think someone has used your account without permission.'] },
      { h: '3. Subscription and payment', p: [
        'Salon24/7 is provided on a paid subscription. The price, billing period and included features are agreed between the shop owner and MHK Digital Solutions.',
        'If a payment is not received by the paid-until date, the shop gets a grace period (normally 7 days). After that the shop becomes read-only: existing data can still be viewed, but new sales, payments and closings cannot be recorded until the subscription is renewed.',
        'We may also pause a shop that breaks these terms. Some features can be switched on or off depending on the plan.'] },
      { h: '4. Your data', p: [
        'The sales, payment, staff and shop records you enter belong to your shop. You can view them and export them as PDF reports while your account exists.',
        'You are responsible for the accuracy of what is entered, and for following the laws that apply to your business, including tax and record-keeping rules.'] },
      { h: '5. Acceptable use', p: ['Do not use Salon24/7 for anything unlawful, do not try to access other shops\' data, and do not try to disrupt, copy or reverse engineer the service.'] },
      { h: '6. Availability', p: [
        'We work to keep Salon24/7 available and your data safe, but the service is provided "as is". The app keeps working offline and syncs when the connection returns, but we cannot promise it will be free of interruptions or errors.',
        'We may update the app from time to time. Some updates may be needed to keep using it.'] },
      { h: '7. Liability', p: ['To the extent the law allows, MHK Digital Solutions is not liable for indirect losses, lost profit or lost data, and our total liability is limited to the subscription fees you paid in the three months before the claim.'] },
      { h: '8. Ending the service', p: ['You can stop using Salon24/7 at any time. We may end or suspend access for non-payment or misuse. On request, we will help you export your records before an account is closed.'] },
      { h: '9. Law', p: ['These terms are governed by the laws of the State of Qatar, and the courts of Qatar have jurisdiction over any dispute.'] },
      { h: '10. Contact', p: ['MHK Digital Solutions · Call or WhatsApp \u2066+974-66443939\u2069 · mhkdigitals.com'] },
    ],
  },
  ar: {
    title: 'شروط الاستخدام',
    updated: 'آخر تحديث 12 ديسمبر 2026',
    sections: [
      { h: '1. من نحن', p: ['Salon24/7 تطبيق لإدارة صالونات التجميل والحلاقة تقدمه شركة MHK Digital Solutions في دولة قطر (mhkdigitals.com، هاتف \u2066+974-66443939\u2069). بإنشاء محل أو تسجيل الدخول أو استخدام Salon24/7 فإنك توافق على هذه الشروط.'] },
      { h: '2. الحسابات', p: [
        'ينشئ مالك المحل حساب المحل، وهو مسؤول عن كل حسابات الموظفين المضافة إليه، وعن الحفاظ على سرية رمز المحل وأسماء المستخدمين والأرقام السرية وكلمات المرور، وعما يسجله الموظفون في التطبيق.',
        'أخبرنا فوراً إذا اعتقدت أن شخصاً استخدم حسابك دون إذن.'] },
      { h: '3. الاشتراك والدفع', p: [
        'يُقدَّم Salon24/7 باشتراك مدفوع. يتم الاتفاق على السعر ومدة الفوترة والمزايا المشمولة بين مالك المحل وشركة MHK Digital Solutions.',
        'إذا لم يتم استلام الدفعة بحلول تاريخ انتهاء الاشتراك، يحصل المحل على فترة سماح (عادة 7 أيام). بعدها يصبح المحل للقراءة فقط: يمكن عرض البيانات الحالية، لكن لا يمكن تسجيل مبيعات أو دفعات أو إقفالات جديدة حتى يتم تجديد الاشتراك.',
        'يجوز لنا أيضاً إيقاف محل يخالف هذه الشروط. ويمكن تفعيل بعض المزايا أو إيقافها حسب الباقة.'] },
      { h: '4. بياناتك', p: [
        'سجلات المبيعات والدفعات والموظفين والمحل التي تدخلها ملك لمحلك. يمكنك عرضها وتصديرها كتقارير PDF ما دام حسابك قائماً.',
        'أنت مسؤول عن دقة ما يتم إدخاله، وعن الالتزام بالقوانين التي تنطبق على عملك، بما في ذلك قواعد الضرائب وحفظ السجلات.'] },
      { h: '5. الاستخدام المقبول', p: ['لا تستخدم Salon24/7 لأي غرض غير قانوني، ولا تحاول الوصول إلى بيانات محلات أخرى، ولا تحاول تعطيل الخدمة أو نسخها أو تفكيكها.'] },
      { h: '6. توفر الخدمة', p: [
        'نعمل على إبقاء Salon24/7 متاحاً وبياناتك آمنة، لكن الخدمة تُقدَّم "كما هي". يستمر التطبيق في العمل دون إنترنت ويتزامن عند عودة الاتصال، لكن لا يمكننا أن نضمن خلوه من الانقطاعات أو الأخطاء.',
        'قد نحدّث التطبيق من وقت لآخر، وقد تكون بعض التحديثات ضرورية لمواصلة استخدامه.'] },
      { h: '7. المسؤولية', p: ['في الحدود التي يسمح بها القانون، لا تتحمل MHK Digital Solutions المسؤولية عن الخسائر غير المباشرة أو الأرباح الفائتة أو فقدان البيانات، وتقتصر مسؤوليتنا الإجمالية على رسوم الاشتراك التي دفعتها خلال الأشهر الثلاثة السابقة للمطالبة.'] },
      { h: '8. إنهاء الخدمة', p: ['يمكنك التوقف عن استخدام Salon24/7 في أي وقت. يجوز لنا إنهاء الوصول أو إيقافه بسبب عدم الدفع أو سوء الاستخدام. وعند الطلب، سنساعدك على تصدير سجلاتك قبل إغلاق الحساب.'] },
      { h: '9. القانون', p: ['تخضع هذه الشروط لقوانين دولة قطر، وتختص محاكم قطر بالنظر في أي نزاع.'] },
      { h: '10. التواصل', p: ['MHK Digital Solutions · اتصال أو واتساب \u2066+974-66443939\u2069 · mhkdigitals.com'] },
    ],
  },
};

export const PRIVACY: Record<'en' | 'ar', LegalDoc> = {
  en: {
    title: 'Privacy Policy',
    updated: 'Last updated 12 December 2026',
    sections: [
      { h: '1. Who is responsible', p: ['MHK Digital Solutions, Qatar (mhkdigitals.com, phone \u2066+974-66443939\u2069) runs Salon24/7. Each shop owner decides what their shop records; we process that data to provide the service. We follow Qatar\'s Personal Data Privacy Protection Law (Law No. 13 of 2016).'] },
      { h: '2. What we collect', p: [
        'Owner account: email address and password (stored securely by our sign-in provider; we never see the password).',
        'Staff: name, username, role and a PIN for signing in.',
        'Shop: name, shop code, currency, time zone and subscription details.',
        'Business records: services and prices, sales, payments, discounts, corrections, daily closings, notes and an audit trail of who changed what.',
        'Salon24/7 does not ask for customers\' names, phone numbers or other personal details. Please do not type customers\' personal details into notes.'] },
      { h: '3. How we use it', p: ['To run the app for your shop: sign-in, syncing between devices, reports, PDF exports, alerts, subscription status and support. We do not sell your data and we do not use it for advertising.'] },
      { h: '4. Where it is stored', p: [
        'Data is stored with Supabase, a cloud database provider, on servers that may be outside Qatar. It is protected with encrypted connections and access rules so each shop can only see its own data.',
        'Some data is kept on the device so the app can work offline.'] },
      { h: '5. Who can see it', p: ['The shop owner, the staff they add (limited by role), and MHK Digital Solutions staff when needed to run, support or bill the service. We only share data if the law requires it.'] },
      { h: '6. Sharing reports', p: ['When you share a PDF or report through WhatsApp, email or another app, that app\'s own privacy policy applies to the copy you send.'] },
      { h: '7. How long we keep it', p: ['We keep shop data while the account is active and for up to 12 months after it ends, unless the owner asks us to delete it sooner or the law requires us to keep it longer. Ledger records are append-only so the history stays accurate.'] },
      { h: '8. Your rights', p: ['You can ask to see, correct, export or delete your personal data, and you can object to how it is used. Call or WhatsApp us on \u2066+974-66443939\u2069 or through mhkdigitals.com.'] },
      { h: '9. Changes', p: ['If we change this policy, we will show the new version in the app and ask you to accept it again.'] },
    ],
  },
  ar: {
    title: 'سياسة الخصوصية',
    updated: 'آخر تحديث 12 ديسمبر 2026',
    sections: [
      { h: '1. الجهة المسؤولة', p: ['تدير شركة MHK Digital Solutions في دولة قطر (mhkdigitals.com، هاتف \u2066+974-66443939\u2069) تطبيق Salon24/7. يقرر كل مالك محل ما يسجله محله، ونحن نعالج هذه البيانات لتقديم الخدمة. نلتزم بقانون حماية خصوصية البيانات الشخصية في قطر (القانون رقم 13 لسنة 2016).'] },
      { h: '2. البيانات التي نجمعها', p: [
        'حساب المالك: البريد الإلكتروني وكلمة المرور (تُحفظ بأمان لدى مزود تسجيل الدخول، ولا نطّلع على كلمة المرور).',
        'الموظفون: الاسم واسم المستخدم والدور ورقم سري لتسجيل الدخول.',
        'المحل: الاسم ورمز المحل والعملة والمنطقة الزمنية وبيانات الاشتراك.',
        'سجلات العمل: الخدمات والأسعار والمبيعات والدفعات والخصومات والتصحيحات والإقفالات اليومية والملاحظات وسجل تدقيق يوضح من غيّر ماذا.',
        'لا يطلب Salon24/7 أسماء العملاء أو أرقام هواتفهم أو أي بيانات شخصية أخرى عنهم. يرجى عدم كتابة بيانات العملاء الشخصية في الملاحظات.'] },
      { h: '3. كيف نستخدمها', p: ['لتشغيل التطبيق لمحلك: تسجيل الدخول، والمزامنة بين الأجهزة، والتقارير، وتصدير PDF، والتنبيهات، وحالة الاشتراك، والدعم. لا نبيع بياناتك ولا نستخدمها للإعلانات.'] },
      { h: '4. أين تُحفظ', p: [
        'تُحفظ البيانات لدى Supabase، وهو مزود قواعد بيانات سحابية، على خوادم قد تكون خارج قطر. وهي محمية باتصالات مشفرة وقواعد وصول تضمن أن كل محل يرى بياناته فقط.',
        'تُحفظ بعض البيانات على الجهاز ليعمل التطبيق دون إنترنت.'] },
      { h: '5. من يمكنه رؤيتها', p: ['مالك المحل، والموظفون الذين يضيفهم (حسب صلاحيات أدوارهم)، وموظفو MHK Digital Solutions عند الحاجة لتشغيل الخدمة أو دعمها أو فوترتها. لا نشارك البيانات إلا إذا اقتضى القانون ذلك.'] },
      { h: '6. مشاركة التقارير', p: ['عند مشاركة ملف PDF أو تقرير عبر واتساب أو البريد الإلكتروني أو أي تطبيق آخر، تنطبق سياسة خصوصية ذلك التطبيق على النسخة التي ترسلها.'] },
      { h: '7. مدة الاحتفاظ', p: ['نحتفظ ببيانات المحل ما دام الحساب نشطاً ولمدة تصل إلى 12 شهراً بعد انتهائه، ما لم يطلب المالك حذفها قبل ذلك أو يُلزمنا القانون بالاحتفاظ بها مدة أطول. سجلات الحسابات لا تُعدَّل بل تُضاف إليها فقط ليبقى السجل دقيقاً.'] },
      { h: '8. حقوقك', p: ['يمكنك طلب الاطلاع على بياناتك الشخصية أو تصحيحها أو تصديرها أو حذفها، ويمكنك الاعتراض على طريقة استخدامها. تواصل معنا على \u2066+974-66443939\u2069 أو عبر mhkdigitals.com.'] },
      { h: '9. التغييرات', p: ['إذا غيّرنا هذه السياسة، سنعرض النسخة الجديدة في التطبيق ونطلب موافقتك عليها مجدداً.'] },
    ],
  },
};
