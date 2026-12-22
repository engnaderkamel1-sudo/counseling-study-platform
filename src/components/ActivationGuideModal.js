// مكون دليل التفعيل السريع للطالب + نافذة مشاركة رسالة التفعيل والصورة الإرشادية للمشرف
(function() {
  // مساعد رسم مستطيل بحواف دائرية متوافق مع جميع المتصفحات
  function drawRoundedRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  // رسم نص عربي ملتزم بالاتجاه من اليمين لليسار
  function fillArabicText(ctx, text, x, y, align) {
    ctx.save();
    try { ctx.direction = "rtl"; } catch (e) {}
    ctx.textAlign = align || "center";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  // دالة بناء بيانات رسالة الواتساب التلقائية بعد اعتماد الحساب
  window.buildApprovalWhatsappPayload = function(user, formatPhoneFn) {
    if (!user) return null;
    var rawPhone = user.whatsapp || user.phone || "";
    var phone = "";
    if (typeof formatPhoneFn === "function") {
      phone = formatPhoneFn(rawPhone, user.governorate);
    } else if (window.APP_UTILS && typeof window.APP_UTILS.formatWhatsappLinkNumber === "function") {
      phone = window.APP_UTILS.formatWhatsappLinkNumber(rawPhone, user.governorate);
    } else {
      var digits = String(rawPhone).trim().replace(/[^0-9]/g, "");
      if (digits.indexOf("00") === 0) digits = digits.substring(2);
      else if (digits.indexOf("0") === 0) digits = "20" + digits.substring(1);
      phone = digits;
    }

    var appUrl = window.location.origin + window.location.pathname;
    var pwdText = user.password ? user.password : "التي قمت بإنشائها أثناء التسجيل";
    var msg =
      "سلام ونعمة، أهلاً بك معنا يا " + (user.fullName || "") + "،\n" +
      "تمت الموافقة على طلب انضمامك وتفعيل حسابك بنجاح في منصة دراسة المشورة.\n\n" +
      "بيانات الدخول الخاصة بك:\n" +
      "📧 البريد الإلكتروني: " + (user.email || "") + "\n" +
      "🔑 كلمة المرور: " + pwdText + "\n\n" +
      "رابط المنصة:\n" + appUrl + "\n\n" +
      "⚠️ ضروري جداً تنفيذ الخطوات التالية بالترتيب علشان التطبيق ينزل عندك على التليفون وتوصلك التنبيهات والمحاضرات:\n" +
      "1️⃣ الخطوة الأولى: اضغط على علامة القائمة (☰ القائمة) لفتح القائمة الجانبية.\n" +
      "2️⃣ الخطوة الثانية: اضغط على «تثبيت التطبيق».\n" +
      "3️⃣ الخطوة الثالثة: بعد التثبيت، افتح التطبيق واضغط على «تفعيل الإشعارات».";

    var url = phone ? ("https://wa.me/" + phone + "?text=" + encodeURIComponent(msg)) : "";
    return {
      user: user,
      phone: phone,
      rawPhone: rawPhone,
      passwordText: pwdText,
      message: msg,
      url: url
    };
  };

  // توليد صورة إرشادية عالية الدقة للخطوتين بالترتيب لإرسالها أو نسخها في واتساب
  window.generateActivationGuidePng = function() {
    return new Promise(function(resolve) {
      var finalize = function() {
        try {
          var w = 860;
          var h = 1140;
          var canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext("2d");

          // خلفية البطاقة الكلية
          var bgGrad = ctx.createLinearGradient(0, 0, w, h);
          bgGrad.addColorStop(0, "#f8fafc");
          bgGrad.addColorStop(1, "#ecfdf5");
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, w, h);

          // إطار أبيض رئيسي أنيق يحاكي القائمة الجانبية للمنصة
          ctx.save();
          ctx.shadowColor = "rgba(15, 23, 42, 0.12)";
          ctx.shadowBlur = 28;
          ctx.shadowOffsetY = 10;
          drawRoundedRect(ctx, 44, 34, w - 88, h - 68, 32);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.restore();

          drawRoundedRect(ctx, 44, 34, w - 88, h - 68, 32);
          ctx.strokeStyle = "#cbd5e1";
          ctx.lineWidth = 2;
          ctx.stroke();

          // شريط العنوان العلوي
          var headerGrad = ctx.createLinearGradient(44, 34, w - 44, 174);
          headerGrad.addColorStop(0, "#0f172a");
          headerGrad.addColorStop(1, "#065f46");
          drawRoundedRect(ctx, 44, 34, w - 88, 142, 32);
          ctx.fillStyle = headerGrad;
          ctx.fill();
          // تسوية الزوايا السفلية للعنوان
          ctx.fillRect(44, 134, w - 88, 42);

          ctx.fillStyle = "#6ee7b7";
          ctx.font = "bold 22px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "منصة الرفيق الذكي • معهد المشورة", w / 2, 88, "center");

          ctx.fillStyle = "#ffffff";
          ctx.font = "800 31px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "خطوات تفعيل التطبيق والتنبيهات بالترتيب", w / 2, 140, "center");

          // ==========================================
          // بطاقة الخطوة 1: الضغط على علامة القائمة (☰)
          // ==========================================
          drawRoundedRect(ctx, 84, 210, w - 168, 200, 24);
          ctx.fillStyle = "#eff6ff";
          ctx.fill();
          ctx.strokeStyle = "#3b82f6";
          ctx.lineWidth = 3;
          ctx.stroke();

          // دائرة رقم 1 الزرقاء البارزة
          ctx.beginPath();
          ctx.arc(w - 142, 310, 36, 0, Math.PI * 2);
          ctx.fillStyle = "#2563eb";
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.font = "900 34px Cairo, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("1", w - 142, 322);

          ctx.fillStyle = "#1d4ed8";
          ctx.font = "800 22px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "الخطوة الأولى (افتح القائمة الجانبية):", w - 205, 256, "right");

          // شكل زر علامة القائمة المطابق للمنصة (☰ القائمة)
          drawRoundedRect(ctx, 130, 276, 460, 70, 18);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.strokeStyle = "#93c5fd";
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = "#1e293b";
          ctx.font = "bold 28px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "☰   القائمة", 360, 321, "center");

          ctx.fillStyle = "#334155";
          ctx.font = "600 19px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "اضغط على علامة القائمة (☰) أسفل الشاشة بالموبايل أو بالأعلى", 360, 384, "center");

          // سهم التوجيه بين الخطوة 1 والخطوة 2
          ctx.fillStyle = "#2563eb";
          ctx.font = "800 22px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "⬇️  ستظهر لك القائمة — اختر منها  ⬇️", w / 2, 448, "center");

          // ==========================================
          // بطاقة الخطوة 2: تثبيت التطبيق
          // ==========================================
          drawRoundedRect(ctx, 84, 470, w - 168, 200, 24);
          ctx.fillStyle = "#f8fafc";
          ctx.fill();
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 3;
          ctx.stroke();

          // دائرة رقم 2 الذهبية البارزة
          ctx.beginPath();
          ctx.arc(w - 142, 570, 36, 0, Math.PI * 2);
          ctx.fillStyle = "#f59e0b";
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.fillStyle = "#0f172a";
          ctx.font = "900 34px Cairo, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("2", w - 142, 582);

          // عنوان الخطوة الثانية
          ctx.fillStyle = "#b45309";
          ctx.font = "800 22px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "الخطوة الثانية (تثبيت التطبيق أولاً):", w - 205, 516, "right");

          // شكل زر تثبيت التطبيق المطابق للمنصة
          drawRoundedRect(ctx, 130, 536, 460, 70, 18);
          ctx.fillStyle = "#0f172a";
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 28px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "📲  تثبيت التطبيق", 360, 581, "center");

          // وصف أسفل الزر الثاني
          ctx.fillStyle = "#475569";
          ctx.font = "600 19px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "اضغط عليه لتنزيل أيقونة المنصة على شاشة هاتفك", 360, 644, "center");

          // سهم التوجيه بين الخطوة 2 والخطوة 3
          ctx.fillStyle = "#059669";
          ctx.font = "800 22px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "⬇️  ثم بعد التثبيت مباشرة  ⬇️", w / 2, 708, "center");

          // ==========================================
          // بطاقة الخطوة 3: تفعيل الإشعارات
          // ==========================================
          drawRoundedRect(ctx, 84, 730, w - 168, 200, 24);
          ctx.fillStyle = "#f0fdf4";
          ctx.fill();
          ctx.strokeStyle = "#10b981";
          ctx.lineWidth = 3;
          ctx.stroke();

          // دائرة رقم 3 البارزة
          ctx.beginPath();
          ctx.arc(w - 142, 830, 36, 0, Math.PI * 2);
          ctx.fillStyle = "#10b981";
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.font = "900 34px Cairo, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("3", w - 142, 842);

          // عنوان الخطوة الثالثة
          ctx.fillStyle = "#047857";
          ctx.font = "800 22px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "الخطوة الثالثة (بعد التثبيت):", w - 205, 776, "right");

          // شكل زر تفعيل الإشعارات المطابق للمنصة
          drawRoundedRect(ctx, 130, 796, 460, 70, 18);
          ctx.fillStyle = "#d1fae5";
          ctx.fill();
          ctx.strokeStyle = "#10b981";
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = "#065f46";
          ctx.font = "bold 28px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "🔔  تفعيل الإشعارات", 360, 841, "center");

          // وصف أسفل الزر الثالث
          ctx.fillStyle = "#065f46";
          ctx.font = "600 19px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "لتصلك إشعارات المحاضرات والتنبيهات أولاً بأول", 360, 904, "center");

          // ==========================================
          // صندوق التنبيه الختامي
          // ==========================================
          drawRoundedRect(ctx, 84, 962, w - 168, 110, 20);
          ctx.fillStyle = "#fffbeb";
          ctx.fill();
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = "#b45309";
          ctx.font = "800 24px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "⚠️ ضروري تنفيذ الخطوات بالترتيب", w / 2, 1006, "center");

          ctx.fillStyle = "#78350f";
          ctx.font = "700 21px Cairo, Tajawal, sans-serif";
          fillArabicText(ctx, "علشان ينزل عندك على التليفون ويوصلك التنبيهات", w / 2, 1046, "center");

          var dataUrl = canvas.toDataURL("image/png");
          if (canvas.toBlob) {
            canvas.toBlob(function(blob) {
              resolve({ blob: blob, dataUrl: dataUrl });
            }, "image/png");
          } else {
            resolve({ blob: null, dataUrl: dataUrl });
          }
        } catch (err) {
          resolve({ blob: null, dataUrl: "" });
        }
      };

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(finalize).catch(finalize);
      } else {
        finalize();
      }
    });
  };

  // ============================================================================
  // 1. نافذة دليل التفعيل التفاعلي للطالب (تثبيت التطبيق أولاً ثم الإشعارات)
  // ============================================================================
  window.ActivationGuideModal = function(props) {
    var isOpen = props.isOpen;
    var onClose = props.onClose;
    var onDismissLater = props.onDismissLater;
    var isAppInstalled = !!props.isAppInstalled;
    var hasNotificationPermission = !!props.hasNotificationPermission;
    var isIOSDevice = !!props.isIOSDevice;
    var onInstallClick = props.onInstallClick;
    var onActivateNotifications = props.onActivateNotifications;
    var isPreviewDemo = !!props.isPreviewDemo;

    var [activatingNotif, setActivatingNotif] = React.useState(false);

    if (!isOpen) return null;

    var bothCompleted = isAppInstalled && hasNotificationPermission;

    var handleStep1 = function() {
      if (onInstallClick) onInstallClick();
    };

    var handleStep2 = async function() {
      if (activatingNotif || !onActivateNotifications) return;
      setActivatingNotif(true);
      try {
        await onActivateNotifications();
      } finally {
        setActivatingNotif(false);
      }
    };

    return React.createElement(
      "div",
      {
        className: "fixed inset-0 z-[70] bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto",
        onClick: function(e) { if (e.target === e.currentTarget && onClose) onClose(); }
      },
      React.createElement(
        "div",
        {
          dir: "rtl",
          className: "bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl my-auto animate-in fade-in"
        },
        // رأس النافذة
        React.createElement(
          "div",
          { className: "bg-gradient-to-l from-slate-900 via-emerald-950 to-slate-900 text-white p-5 sm:p-6 relative" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: onClose,
              className: "absolute top-4 left-4 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 rounded-full w-8 h-8 flex items-center justify-center text-sm font-bold transition-colors",
              title: "إغلاق"
            },
            "✕"
          ),
          React.createElement(
            "div",
            { className: "inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold mb-2.5" },
            React.createElement("span", null, "✨"),
            React.createElement("span", null, isPreviewDemo ? "معاينة تجريبية: ما يراه الدارس الجديد" : "أهلاً بك في منصة دراسة المشورة")
          ),
          React.createElement(
            "h3",
            { className: "text-lg sm:text-xl font-extrabold text-white leading-snug" },
            "تفعيل التطبيق والإشعارات على هاتفك"
          ),
          React.createElement(
            "p",
            { className: "text-xs sm:text-sm text-amber-200 font-bold mt-2 bg-amber-500/15 border border-amber-400/30 rounded-xl px-3 py-2 leading-relaxed" },
            "⚠️ ضروري الخطوتين بالترتيب علشان التطبيق ينزل عندك على التليفون ويوصلك التنبيهات أولاً بأول."
          )
        ),

        // محتوى الخطوتين
        React.createElement(
          "div",
          { className: "p-4 sm:p-6 space-y-3.5" },

          // الخطوة الأولى: تثبيت التطبيق
          React.createElement(
            "div",
            {
              className: "rounded-2xl border-2 p-4 transition-all " +
                (isAppInstalled
                  ? "border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-800"
                  : "border-amber-300 bg-amber-50/60 dark:bg-amber-950/20 dark:border-amber-700/70 shadow-sm")
            },
            React.createElement(
              "div",
              { className: "flex items-start gap-3" },
              React.createElement(
                "div",
                {
                  className: "w-9 h-9 rounded-full flex items-center justify-center font-black text-base shrink-0 shadow-sm " +
                    (isAppInstalled
                      ? "bg-emerald-600 text-white"
                      : "bg-amber-500 text-slate-950")
                },
                isAppInstalled ? "✓" : "1"
              ),
              React.createElement(
                "div",
                { className: "flex-1 min-w-0 space-y-2" },
                React.createElement(
                  "div",
                  { className: "flex items-center justify-between gap-2 flex-wrap" },
                  React.createElement("h4", { className: "text-sm sm:text-base font-extrabold text-slate-900 dark:text-white" }, "الخطوة الأولى: تثبيت التطبيق"),
                  React.createElement(
                    "span",
                    {
                      className: "text-[11px] font-bold px-2.5 py-0.5 rounded-full " +
                        (isAppInstalled
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200")
                    },
                    isAppInstalled ? "مكتمل ✓" : "تُنفذ أولاً"
                  )
                ),
                React.createElement(
                  "p",
                  { className: "text-xs text-slate-600 dark:text-slate-300 leading-relaxed" },
                  isAppInstalled
                    ? "تم تثبيت التطبيق على جهازك بنجاح، يمكنك الانتقال مباشرة للخطوة الثانية."
                    : (isIOSDevice
                        ? "على الآيفون: افتح الرابط في متصفح سفاري، ثم اضغط مشاركة واختر «إضافة إلى الصفحة الرئيسية»."
                        : "نزّل أيقونة المنصة على شاشة هاتفك لكي يفتح معك كتطبيق مستقل وتعمل التنبيهات بثبات.")
                ),
                !isAppInstalled && React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: handleStep1,
                    className: "w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer"
                  },
                  React.createElement("span", null, "📲"),
                  React.createElement("span", null, isIOSDevice ? "عرض خطوات التثبيت للآيفون" : "تثبيت التطبيق الآن")
                )
              )
            )
          ),

          // سهم التوجيه
          React.createElement(
            "div",
            { className: "flex items-center justify-center text-xs font-extrabold text-emerald-700 dark:text-emerald-400 gap-1.5" },
            React.createElement("span", null, "⬇️"),
            React.createElement("span", null, "ثم بعد إتمام التثبيت"),
            React.createElement("span", null, "⬇️")
          ),

          // الخطوة الثانية: تفعيل الإشعارات
          React.createElement(
            "div",
            {
              className: "rounded-2xl border-2 p-4 transition-all " +
                (hasNotificationPermission
                  ? "border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-800"
                  : "border-teal-300 bg-teal-50/50 dark:bg-teal-950/20 dark:border-teal-800 shadow-sm")
            },
            React.createElement(
              "div",
              { className: "flex items-start gap-3" },
              React.createElement(
                "div",
                {
                  className: "w-9 h-9 rounded-full flex items-center justify-center font-black text-base shrink-0 shadow-sm " +
                    (hasNotificationPermission
                      ? "bg-emerald-600 text-white"
                      : "bg-teal-600 text-white")
                },
                hasNotificationPermission ? "✓" : "2"
              ),
              React.createElement(
                "div",
                { className: "flex-1 min-w-0 space-y-2" },
                React.createElement(
                  "div",
                  { className: "flex items-center justify-between gap-2 flex-wrap" },
                  React.createElement("h4", { className: "text-sm sm:text-base font-extrabold text-slate-900 dark:text-white" }, "الخطوة الثانية: تفعيل الإشعارات"),
                  React.createElement(
                    "span",
                    {
                      className: "text-[11px] font-bold px-2.5 py-0.5 rounded-full " +
                        (hasNotificationPermission
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300"
                          : "bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200")
                    },
                    hasNotificationPermission ? "مفعلة بنجاح ✓" : "الخطوة التالية"
                  )
                ),
                React.createElement(
                  "p",
                  { className: "text-xs text-slate-600 dark:text-slate-300 leading-relaxed" },
                  hasNotificationPermission
                    ? "الإشعارات مفعلة بنجاح! ستصلك تنبيهات المحاضرات واللقاءات مباشرة على هاتفك."
                    : (isIOSDevice && !isAppInstalled
                        ? "على الآيفون يجب أولاً إتمام الخطوة (1) وفتح التطبيق من أيقونته على الشاشة الرئيسية لتتمكن من تفعيل الإشعارات."
                        : "اضغط على الزر بالأسفل ثم اختر «سماح» لتصلك تنبيهات المحاضرات أولاً بأول.")
                ),
                !hasNotificationPermission && React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: handleStep2,
                    disabled: activatingNotif,
                    className: "w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer"
                  },
                  React.createElement("span", null, "🔔"),
                  React.createElement("span", null, activatingNotif ? "جاري التفعيل..." : "تفعيل الإشعارات الآن")
                )
              )
            )
          ),

          // أزرار الإغلاق والتأجيل
          React.createElement(
            "div",
            { className: "pt-2 flex flex-col sm:flex-row items-center gap-2" },
            bothCompleted ? React.createElement(
              "button",
              {
                type: "button",
                onClick: onClose,
                className: "w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-md transition-all cursor-pointer"
              },
              "🎉 ممتاز! اكتملت الخطوتان — متابعة المذاكرة"
            ) : React.createElement(
              React.Fragment,
              null,
              onDismissLater && React.createElement(
                "button",
                {
                  type: "button",
                  onClick: onDismissLater,
                  className: "w-full sm:flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition-colors cursor-pointer"
                },
                "ذكّرني لاحقاً"
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  onClick: onClose,
                  className: "w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
                },
                "إغلاق"
              )
            )
          )
        )
      )
    );
  };

  // ============================================================================
  // 2. نافذة نجاح التفعيل للمشرف (الرسالة التلقائية + الصورة الإرشادية القابلة للنسخ)
  // ============================================================================
  window.ApprovalWhatsappModal = function(props) {
    var data = props.data;
    var onClose = props.onClose;
    var isPreviewDemo = !!props.isPreviewDemo;

    var [guideImg, setGuideImg] = React.useState({ blob: null, dataUrl: "" });
    var [copyImgStatus, setCopyImgStatus] = React.useState("");
    var [copyMsgStatus, setCopyMsgStatus] = React.useState(false);
    var [showMsgPreview, setShowMsgPreview] = React.useState(false);

    React.useEffect(function() {
      if (!data) return;
      setCopyImgStatus("");
      setCopyMsgStatus(false);
      var active = true;
      window.generateActivationGuidePng().then(function(res) {
        if (active && res) setGuideImg(res);
      });
      return function() { active = false; };
    }, [data]);

    if (!data) return null;

    var handleCopyImage = async function() {
      if (!guideImg.blob) return;
      try {
        if (navigator.clipboard && window.ClipboardItem && navigator.clipboard.write) {
          var item = new window.ClipboardItem({ "image/png": guideImg.blob });
          await navigator.clipboard.write([item]);
          setCopyImgStatus("copied");
          setTimeout(function() { setCopyImgStatus(""); }, 4000);
          return;
        }
      } catch (err) {}

      // بديل للهواتف أو المتصفحات التي لا تدعم نسخ الصور للحافظة مباشرة
      if (navigator.share && navigator.canShare) {
        try {
          var file = new File([guideImg.blob], "activation-steps.png", { type: "image/png" });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: "خطوات تفعيل التطبيق والإشعارات",
              text: "ضروري الخطوتين بالترتيب علشان ينزل عندك على التليفون ويوصلك التنبيهات"
            });
            setCopyImgStatus("shared");
            return;
          }
        } catch (shareErr) {}
      }

      // تنزيل الصورة كبديل أخير مضمون
      if (guideImg.dataUrl) {
        var a = document.createElement("a");
        a.href = guideImg.dataUrl;
        a.download = "activation-steps.png";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setCopyImgStatus("downloaded");
        setTimeout(function() { setCopyImgStatus(""); }, 4000);
      }
    };

    var handleDownloadImage = function() {
      if (!guideImg.dataUrl) return;
      var a = document.createElement("a");
      a.href = guideImg.dataUrl;
      a.download = "activation-steps.png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };

    var handleCopyText = function() {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(data.message).then(function() {
          setCopyMsgStatus(true);
          setTimeout(function() { setCopyMsgStatus(false); }, 3000);
        });
      }
    };

    return React.createElement(
      "div",
      {
        className: "fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto",
        onClick: function(e) { if (e.target === e.currentTarget && onClose) onClose(); }
      },
      React.createElement(
        "div",
        {
          dir: "rtl",
          className: "bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3.5 my-auto"
        },
        // رأس النافذة
        React.createElement(
          "div",
          { className: "flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3" },
          React.createElement(
            "div",
            null,
            React.createElement(
              "h3",
              { className: "text-base font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-2" },
              React.createElement("span", null, "✅"),
              React.createElement("span", null, isPreviewDemo ? "معاينة نافذة رسالة التفعيل للمشرف" : (data.isResend ? "إعادة إرسال رسالة الترحيب والتفعيل" : "تم اعتماد وتفعيل الحساب بنجاح"))
            ),
            React.createElement(
              "p",
              { className: "text-xs text-slate-500 dark:text-slate-400 mt-0.5" },
              (data.user.fullName || "") + " • " + (data.rawPhone || "بدون رقم مسجل")
            )
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: onClose,
              className: "text-slate-400 hover:text-slate-600 text-sm p-1 cursor-pointer"
            },
            "✕"
          )
        ),

        // بيانات الدخول المختصرة
        React.createElement(
          "div",
          { className: "p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1 text-xs" },
          React.createElement(
            "p",
            { className: "text-slate-700 dark:text-slate-200" },
            React.createElement("strong", null, "البريد الإلكتروني: "),
            React.createElement("span", { dir: "ltr", className: "font-mono" }, data.user.email || "—")
          ),
          React.createElement(
            "p",
            { className: "text-slate-700 dark:text-slate-200" },
            React.createElement("strong", null, "كلمة المرور: "),
            React.createElement("span", { dir: "ltr", className: "font-mono font-bold" }, data.passwordText)
          )
        ),

        // معاينة نص الرسالة التلقائية المحدّثة
        React.createElement(
          "div",
          { className: "rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-2.5" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setShowMsgPreview(function(v) { return !v; }); },
              className: "w-full flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            },
            React.createElement("span", null, "📝 معاينة نص رسالة التفعيل التلقائية (المحدّثة)"),
            React.createElement("span", { className: "text-slate-400" }, showMsgPreview ? "▲ إخفاء" : "▼ عرض النص")
          ),
          showMsgPreview && React.createElement(
            "pre",
            { className: "mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-[11px] leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap font-sans max-h-40 overflow-y-auto" },
            data.message
          )
        ),

        // معاينة الصورة الإرشادية المولدة تلقائياً
        guideImg.dataUrl && React.createElement(
          "div",
          { className: "rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-2.5" },
          React.createElement(
            "div",
            { className: "flex items-center justify-between" },
            React.createElement("span", { className: "text-xs font-extrabold text-emerald-800 dark:text-emerald-300" }, "🖼️ الصورة الإرشادية المرقمة (١ ثم ٢ ثم ٣)"),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleDownloadImage,
                className: "text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
              },
              "⬇️ حفظ كملف"
            )
          ),
          React.createElement(
            "div",
            { className: "flex justify-center" },
            React.createElement("img", {
              src: guideImg.dataUrl,
              alt: "صورة خطوات التفعيل بالترتيب",
              className: "w-44 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm"
            })
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: handleCopyImage,
              className: "w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer"
            },
            React.createElement("span", null, "📋"),
            React.createElement(
              "span",
              null,
              copyImgStatus === "copied"
                ? "✅ تم نسخ الصورة! افتح واتساب واضغط لصق"
                : (copyImgStatus === "downloaded" ? "✅ تم تنزيل الصورة لإرسالها" : "نسخ الصورة الإرشادية للواتساب")
            )
          )
        ),

        // زر فتح محادثة واتساب
        data.url ? React.createElement(
          "a",
          {
            href: data.url,
            target: "_blank",
            rel: "noopener noreferrer",
            className: "w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95"
          },
          React.createElement("span", null, "💬"),
          React.createElement("span", null, "فتح محادثة واتساب وإرسال رسالة التفعيل")
        ) : React.createElement(
          "div",
          { className: "p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-semibold border border-amber-200 dark:border-amber-800" },
          "⚠️ لا يوجد رقم واتساب مسجل لهذا الحساب. يمكنك نسخ نص الرسالة بالأسفل."
        ),

        // زر نسخ النص + زر الإغلاق
        React.createElement(
          "div",
          { className: "flex items-center gap-2" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: handleCopyText,
              className: "flex-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
            },
            copyMsgStatus ? "✅ تم نسخ النص!" : "📋 نسخ نص الرسالة"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: onClose,
              className: "px-5 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
            },
            "إغلاق"
          )
        )
      )
    );
  };
})();
