/** Help page text. Kept here, in both languages, so the page reads naturally in each. */
export type HelpSection = { icon: string; title: string; points: string[] };

export const HELP: Record<'en' | 'ar', { intro: string; sections: HelpSection[] }> = {
  en: {
    intro: 'Salon24/7 records every service and payment in your salon, and shows the owner sales, collections and staff performance live, from anywhere.',
    sections: [
      { icon: 'briefcase-outline', title: 'Owner: getting started', points: [
        'Tap "I\'m the owner", enter your email and type the code we email you. No password needed.',
        'New owners then enter the salon name, their name and mobile number. Your salon gets its own shop code.',
        'Add your services and prices in Settings, then add your staff in the Staff tab.',
      ] },
      { icon: 'keypad-outline', title: 'Staff: signing in', points: [
        'Tap "I\'m staff (PIN sign in)".',
        'Enter the shop code, your username and your 4-digit PIN. The owner gives you these.',
        'Forgot your PIN? Ask the owner to set a new one.',
      ] },
      { icon: 'add-circle-outline', title: 'Recording a sale', points: [
        'Tap New Service (staff) or Record a sale (owner).',
        'Pick the services, add a discount or note if needed.',
        'Choose how the customer paid: cash, card, bank transfer, wallet or other. Choose Pay later if they will pay afterwards.',
        'Tap Save. The sale appears on the owner\'s dashboard straight away.',
      ] },
      { icon: 'stats-chart-outline', title: 'Dashboard and reports', points: [
        'The dashboard shows sales, money collected, payment methods and sales by staff for today, this week or this month.',
        'Reports lets you choose other periods and share an A4 PDF report on WhatsApp or email.',
        'Tap a staff member in the Staff tab to see their own sales and customers.',
      ] },
      { icon: 'lock-closed-outline', title: 'Daily closing', points: [
        'At the end of the day, count the cash in the drawer and enter it.',
        'The app compares it with the expected cash and flags any difference.',
        'Closing locks the day, so its sales can no longer be changed.',
      ] },
      { icon: 'storefront-outline', title: 'Several salons', points: [
        'Owners can add more salons from Settings with the same login.',
        'Tap the salon name at the top to switch salons, or see all salons together.',
      ] },
      { icon: 'language-outline', title: 'Language', points: [
        'Switch between English and Arabic on the welcome screen or in Settings. Each person chooses on their own phone.',
      ] },
      { icon: 'card-outline', title: 'Free trial and subscription', points: [
        'New salons get a 7-day free trial with every feature.',
        'Before the trial ends, call or WhatsApp us to subscribe. After it ends the app pauses until your subscription is active.',
        'Your data is kept safe while the app is paused.',
      ] },
      { icon: 'download-outline', title: 'Updates', points: [
        'The app tells you when a new version is ready. Updating keeps all your shop data.',
      ] },
    ],
  },
  ar: {
    intro: 'يسجّل Salon24/7 كل خدمة وكل دفعة في صالونك، ويعرض للمالك المبيعات والتحصيل وأداء الموظفين مباشرة ومن أي مكان.',
    sections: [
      { icon: 'briefcase-outline', title: 'المالك: البداية', points: [
        'اضغط "أنا المالك"، وأدخل بريدك الإلكتروني، ثم اكتب الرمز الذي نرسله إلى بريدك. لا حاجة لكلمة مرور.',
        'يُدخل المالك الجديد اسم الصالون واسمه ورقم جواله، ويحصل الصالون على رمز محل خاص به.',
        'أضف خدماتك وأسعارك من الإعدادات، ثم أضف موظفيك من تبويب الموظفين.',
      ] },
      { icon: 'keypad-outline', title: 'الموظف: تسجيل الدخول', points: [
        'اضغط "أنا موظف (دخول بالرقم السري)".',
        'أدخل رمز المحل واسم المستخدم ورمز PIN المكوّن من 4 أرقام. يعطيك المالك هذه البيانات.',
        'نسيت رمز PIN؟ اطلب من المالك تعيين رمز جديد.',
      ] },
      { icon: 'add-circle-outline', title: 'تسجيل عملية بيع', points: [
        'اضغط خدمة جديدة (للموظف) أو تسجيل عملية بيع (للمالك).',
        'اختر الخدمات، وأضف خصماً أو ملاحظة عند الحاجة.',
        'اختر طريقة الدفع: نقداً أو بطاقة أو تحويل بنكي أو محفظة أو غير ذلك. اختر الدفع لاحقاً إذا كان العميل سيدفع فيما بعد.',
        'اضغط حفظ، فتظهر العملية في لوحة المالك فوراً.',
      ] },
      { icon: 'stats-chart-outline', title: 'لوحة التحكم والتقارير', points: [
        'تعرض لوحة التحكم المبيعات والمبالغ المحصّلة وطرق الدفع ومبيعات كل موظف لليوم أو هذا الأسبوع أو هذا الشهر.',
        'في التقارير يمكنك اختيار فترات أخرى ومشاركة تقرير PDF بحجم A4 عبر واتساب أو البريد.',
        'اضغط على أي موظف في تبويب الموظفين لرؤية مبيعاته وعملائه.',
      ] },
      { icon: 'lock-closed-outline', title: 'الإغلاق اليومي', points: [
        'في نهاية اليوم، عُدّ النقد في الدرج وأدخله.',
        'يقارن التطبيق المبلغ بالنقد المتوقع وينبّهك إلى أي فرق.',
        'الإغلاق يقفل اليوم، فلا يمكن تعديل مبيعاته بعد ذلك.',
      ] },
      { icon: 'storefront-outline', title: 'عدة صالونات', points: [
        'يمكن للمالك إضافة صالونات أخرى من الإعدادات بنفس الحساب.',
        'اضغط اسم الصالون في الأعلى للتبديل بين الصالونات أو لعرضها كلها معاً.',
      ] },
      { icon: 'language-outline', title: 'اللغة', points: [
        'بدّل بين العربية والإنجليزية من شاشة الترحيب أو من الإعدادات. كل شخص يختار لغته على هاتفه.',
      ] },
      { icon: 'card-outline', title: 'التجربة المجانية والاشتراك', points: [
        'يحصل كل صالون جديد على تجربة مجانية لمدة 7 أيام بكل المزايا.',
        'قبل انتهاء التجربة، اتصل بنا أو راسلنا على واتساب للاشتراك. بعد انتهائها يتوقف التطبيق حتى يتم تفعيل اشتراكك.',
        'تبقى بياناتك محفوظة أثناء التوقف.',
      ] },
      { icon: 'download-outline', title: 'التحديثات', points: [
        'ينبّهك التطبيق عند توفر إصدار جديد، والتحديث يحافظ على كل بيانات محلك.',
      ] },
    ],
  },
};
