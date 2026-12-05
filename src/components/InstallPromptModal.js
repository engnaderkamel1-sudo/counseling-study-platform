// نافذة ومكون تنصيب التطبيق وتفعيل الإشعارات
window.InstallPromptModal = function(props) {
  var isOpen = props.isOpen;
  var onClose = props.onClose;
  var deferredPrompt = props.deferredPrompt;
  var onInstalled = props.onInstalled;
  var onClearDeferredPrompt = props.onClearDeferredPrompt;
  var isAppInstalled = !!props.isAppInstalled;

  var detectEnvironment = function() {
    var ua = (typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "";
    var isIOS = (/iPad|iPhone|iPod/.test(ua) && !window.MSStream) ||
      (/Macintosh/.test(ua) && typeof navigator.maxTouchPoints === "number" && navigator.maxTouchPoints > 1);
    var isAndroid = /Android/i.test(ua);
    var isInAppBrowser = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Telegram|Messenger|Line\/|MicroMessenger|wv\)/i.test(ua);
    var defaultTab = isIOS ? "ios" : (isAndroid ? "android" : "desktop");
    return {
      isIOS: isIOS,
      isAndroid: isAndroid,
      isInAppBrowser: isInAppBrowser,
      defaultTab: defaultTab
    };
  };

  var env = React.useMemo(detectEnvironment, []);
  var [activeTab, setActiveTab] = React.useState(env.defaultTab);
  var [copiedLink, setCopiedLink] = React.useState(false);

  React.useEffect(function() {
    if (isOpen) {
      setCopiedLink(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  var handleInstallClick = async function() {
    if (!deferredPrompt) return;
    try {
      deferredPrompt.prompt();
      var choiceResult = await deferredPrompt.userChoice;
      if (onClearDeferredPrompt) onClearDeferredPrompt();
      if (choiceResult && choiceResult.outcome === "accepted") {
        if (onInstalled) onInstalled();
        onClose();
      }
    } catch (err) {
      if (onClearDeferredPrompt) onClearDeferredPrompt();
    }
  };

  var handleCopyLink = function() {
    var shareUrl = window.location.origin + window.location.pathname;
    var finishCopy = function() {
      setCopiedLink(true);
      setTimeout(function() { setCopiedLink(false); }, 2500);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl).then(finishCopy).catch(function() {
        fallbackCopy(shareUrl, finishCopy);
      });
    } else {
      fallbackCopy(shareUrl, finishCopy);
    }
  };

  var fallbackCopy = function(text, done) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      if (done) done();
    } catch (e) {}
  };

  var renderStepCard = function(num, isFinal, title, description, labels, illustration) {
    return React.createElement(
      "div",
      {
        className: "rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 p-3.5 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-4"
      },
      React.createElement(
        "div",
        { className: "flex-1 space-y-2 text-right w-full" },
        React.createElement(
          "div",
          { className: "flex items-center gap-2" },
          React.createElement(
            "span",
            {
              className: "w-6 h-6 rounded-full font-extrabold text-xs flex items-center justify-center shrink-0 text-slate-950 " +
                (isFinal ? "bg-emerald-500" : "bg-amber-500")
            },
            String(num)
          ),
          React.createElement("span", { className: "font-extrabold text-sm text-slate-900 dark:text-white" }, title)
        ),
        React.createElement("p", { className: "text-xs text-slate-600 dark:text-slate-300 leading-relaxed" }, description),
        labels && labels.length > 0 && React.createElement(
          "div",
          { className: "flex flex-wrap gap-1.5 pt-0.5", dir: "ltr" },
          labels.map(function(lbl) {
            return React.createElement(
              "span",
              {
                key: lbl,
                className: "inline-block px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200"
              },
              lbl
            );
          })
        )
      ),
      illustration
    );
  };

  // رسومات توضيحية مبنية بعناصر واجهة حقيقية (بدون نصوص داخل الرسومات لتفادي التداخل)
  var iosStep1Illustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-3 space-y-2.5 text-slate-300 select-none" },
    React.createElement("div", { className: "rounded-lg bg-slate-800 px-3 py-1.5 text-center text-xs text-slate-400 border border-slate-700/70" }, "منصة المشورة"),
    React.createElement(
      "div",
      { className: "flex items-center justify-between px-2 pt-0.5" },
      React.createElement("span", { className: "text-slate-500 text-sm" }, "›"),
      React.createElement("span", { className: "text-slate-500 text-sm" }, "‹"),
      React.createElement(
        "div",
        { className: "w-10 h-10 rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center animate-pulse" },
        React.createElement(
          "svg",
          { className: "w-5 h-5 text-amber-300", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2.2", strokeLinecap: "round", strokeLinejoin: "round" },
          React.createElement("path", { d: "M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" }),
          React.createElement("polyline", { points: "16 6 12 2 8 6" }),
          React.createElement("line", { x1: "12", y1: "2", x2: "12", y2: "15" })
        )
      ),
      React.createElement("span", { className: "text-slate-500 text-sm" }, "📖"),
      React.createElement("span", { className: "text-slate-500 text-sm" }, "❐")
    )
  );

  var iosStep2Illustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-2.5 space-y-2 text-slate-300 select-none" },
    React.createElement("div", { className: "rounded-lg bg-slate-800/70 px-2.5 py-1 text-center text-xs text-slate-400" }, "↑ مرّر القائمة للأسفل ↑"),
    React.createElement(
      "div",
      { className: "rounded-xl bg-amber-500/20 border-2 border-amber-400 px-3 py-2 flex items-center justify-between gap-2" },
      React.createElement("span", { className: "text-xs font-bold text-amber-100" }, "إضافة إلى الشاشة الرئيسية"),
      React.createElement("span", { className: "w-6 h-6 rounded-md border-2 border-amber-300 text-amber-300 flex items-center justify-center font-extrabold text-sm shrink-0" }, "+")
    ),
    React.createElement("div", { className: "text-center text-xs text-slate-500 leading-none pb-0.5" }, "•••")
  );

  var iosStep3Illustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-3 space-y-3 text-slate-200 select-none" },
    React.createElement(
      "div",
      { className: "flex items-center justify-between" },
      React.createElement("span", { className: "text-xs text-slate-400" }, "إلغاء"),
      React.createElement("span", { className: "px-3 py-1 rounded-lg bg-emerald-500/25 border-2 border-emerald-400 text-emerald-300 text-xs font-extrabold animate-pulse" }, "إضافة")
    ),
    React.createElement(
      "div",
      { className: "flex items-center gap-2.5 bg-slate-800 rounded-xl p-2 border border-slate-700" },
      React.createElement("img", { src: "icon-192.png", alt: "أيقونة", className: "w-8 h-8 rounded-lg border border-amber-400/60 object-cover shrink-0" }),
      React.createElement("div", { className: "text-xs font-bold text-slate-100 truncate" }, "رفيق المشورة")
    )
  );

  var androidStep1Illustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-3 select-none" },
    React.createElement(
      "div",
      { className: "flex items-center gap-2 bg-slate-800 rounded-xl px-2.5 py-2 border border-slate-700" },
      React.createElement("div", { className: "flex-1 rounded-lg bg-slate-950 px-2.5 py-1 text-center text-xs text-slate-400 truncate" }, "رفيق المشورة"),
      React.createElement("div", { className: "w-8 h-8 rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center text-amber-300 font-extrabold text-base animate-pulse shrink-0" }, "⋮")
    )
  );

  var androidStep2Illustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-2.5 space-y-2 select-none" },
    React.createElement("div", { className: "px-2.5 py-1 text-xs text-slate-500" }, "علامة تبويب جديدة"),
    React.createElement(
      "div",
      { className: "rounded-xl bg-amber-500/20 border-2 border-amber-400 px-3 py-2 flex items-center justify-between gap-2" },
      React.createElement("span", { className: "text-xs font-bold text-amber-100" }, "تثبيت التطبيق"),
      React.createElement(
        "svg",
        { className: "w-4 h-4 text-amber-300 shrink-0", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2.2", strokeLinecap: "round", strokeLinejoin: "round" },
        React.createElement("rect", { x: "6", y: "2", width: "12", height: "20", rx: "2" }),
        React.createElement("path", { d: "M12 8v6m-3-3 3 3 3-3" })
      )
    ),
    React.createElement("div", { className: "px-2.5 py-0.5 text-xs text-slate-500" }, "المشاركة...")
  );

  var confirmInstallIllustration = function(questionText) {
    return React.createElement(
      "div",
      { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-3 space-y-3 select-none" },
      React.createElement("div", { className: "text-xs font-bold text-slate-100 text-center" }, questionText),
      React.createElement(
        "div",
        { className: "flex items-center justify-center gap-3" },
        React.createElement("span", { className: "px-4 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-extrabold animate-pulse" }, "تثبيت"),
        React.createElement("span", { className: "px-3 py-1.5 text-xs text-slate-400" }, "إلغاء")
      )
    );
  };

  var desktopStep1Illustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-3 select-none" },
    React.createElement(
      "div",
      { className: "flex items-center justify-between gap-2 bg-slate-800 rounded-xl px-2.5 py-2 border border-slate-700" },
      React.createElement(
        "div",
        { className: "w-8 h-8 rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center text-amber-300 animate-pulse shrink-0" },
        React.createElement(
          "svg",
          { className: "w-4 h-4", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2.2", strokeLinecap: "round", strokeLinejoin: "round" },
          React.createElement("rect", { x: "2", y: "3", width: "20", height: "14", rx: "2" }),
          React.createElement("line", { x1: "8", y1: "21", x2: "16", y2: "21" }),
          React.createElement("line", { x1: "12", y1: "17", x2: "12", y2: "21" }),
          React.createElement("path", { d: "M12 7v5m-2.5-2.5L12 12l2.5-2.5" })
        )
      ),
      React.createElement("div", { className: "flex-1 rounded-lg bg-slate-950 px-2 py-1 text-center text-xs text-slate-400 truncate" }, "منصة المشورة")
    )
  );

  var tabs = [
    { id: "ios", label: "🍎 آيفون وآيباد" },
    { id: "android", label: "🤖 أندرويد" },
    { id: "desktop", label: "💻 الكمبيوتر" }
  ];

  var showAutoBox = !env.isInAppBrowser && !!deferredPrompt && (activeTab === "android" || activeTab === "desktop");

  return React.createElement(
    "div",
    {
      onClick: onClose,
      className: "fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
    },
    React.createElement(
      "div",
      {
        onClick: function(e) { e.stopPropagation(); },
        className: "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl space-y-5 text-right font-cairo"
      },
      // رأس النافذة
      React.createElement(
        "div",
        { className: "flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3" },
        React.createElement(
          "div",
          { className: "flex items-center gap-3" },
          React.createElement("img", { src: "icon-192.png", alt: "أيقونة التطبيق", className: "w-10 h-10 rounded-xl shadow-xs object-cover border border-slate-200 dark:border-slate-700 shrink-0" }),
          React.createElement(
            "div",
            null,
            React.createElement("h3", { className: "text-base sm:text-lg font-extrabold text-slate-900 dark:text-white" }, "تثبيت تطبيق المشورة"),
            React.createElement("p", { className: "text-xs text-slate-500 dark:text-slate-400" }, "وصول سريع بلمسة واحدة وتجربة شاشة كاملة")
          )
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: onClose,
            className: "w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center text-sm font-bold shrink-0 cursor-pointer"
          },
          "✕"
        )
      ),

      // حالة التطبيق مثبّت بالفعل
      isAppInstalled ? React.createElement(
        "div",
        { className: "p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center space-y-2" },
        React.createElement("div", { className: "text-3xl" }, "✅"),
        React.createElement("div", { className: "text-base font-extrabold text-emerald-800 dark:text-emerald-300" }, "التطبيق مثبّت ويعمل بالفعل على جهازك!"),
        React.createElement("p", { className: "text-xs text-emerald-700 dark:text-emerald-400 leading-relaxed" }, "أنت تستخدم الآن النسخة المثبتة كتطبيق مستقل بكامل الشاشة وسرعة الوصول.")
      ) : React.createElement(
        React.Fragment,
        null,

        // تنبيه المتصفح الداخلي (واتساب / فيسبوك / تيليجرام)
        env.isInAppBrowser && React.createElement(
          "div",
          { className: "rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 p-4 space-y-3" },
          React.createElement(
            "div",
            { className: "flex items-start gap-2.5" },
            React.createElement("span", { className: "text-xl shrink-0" }, "⚠️"),
            React.createElement(
              "div",
              { className: "space-y-1" },
              React.createElement("div", { className: "text-sm font-extrabold text-amber-900 dark:text-amber-200" }, "أنت تتصفح من داخل تطبيق محادثة أو تواصل"),
              React.createElement("p", { className: "text-xs text-amber-800 dark:text-amber-300 leading-relaxed" }, "لا يمكن تثبيت التطبيق مباشرة من داخل متصفح واتساب أو فيسبوك أو تيليجرام. يرجى فتح الرابط في المتصفح الأساسي لجهازك أولاً.")
            )
          ),
          React.createElement(
            "div",
            { className: "rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/70 p-3 flex flex-col sm:flex-row items-center justify-between gap-3" },
            React.createElement(
              "div",
              { className: "text-xs space-y-1 text-slate-700 dark:text-slate-300" },
              React.createElement("div", { className: "font-bold" }, "1. اضغط على النقاط الثلاث أو أيقونة المتصفح ثم اختر «فتح في المتصفح»"),
              React.createElement("div", { className: "text-slate-500 dark:text-slate-400" }, "2. أو انسخ الرابط وافتحه في متصفح سفاري للآيفون أو كروم للأندرويد")
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleCopyLink,
                className: "shrink-0 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer transition-all active:scale-95"
              },
              copiedLink ? "✅ تم نسخ الرابط!" : "📋 نسخ رابط المنصة"
            )
          )
        ),

        // تبويبات الأجهزة الثلاثة
        React.createElement(
          "div",
          { className: "grid grid-cols-3 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" },
          tabs.map(function(tab) {
            var isActive = activeTab === tab.id;
            return React.createElement(
              "button",
              {
                key: tab.id,
                type: "button",
                onClick: function() { setActiveTab(tab.id); },
                className: "py-2 px-2 rounded-xl text-xs transition-all cursor-pointer " +
                  (isActive
                    ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-extrabold shadow-sm"
                    : "text-slate-600 dark:text-slate-300 font-bold hover:bg-white/60 dark:hover:bg-slate-700/60")
              },
              tab.label
            );
          })
        ),

        // صندوق التثبيت السريع بضغطة واحدة (عندما يتوفر على أندرويد أو الكمبيوتر)
        showAutoBox && React.createElement(
          "div",
          { className: "rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-4 space-y-3" },
          React.createElement(
            "div",
            { className: "flex items-center justify-between gap-2" },
            React.createElement(
              "div",
              { className: "space-y-0.5" },
              React.createElement("div", { className: "text-sm font-extrabold text-emerald-800 dark:text-emerald-300" }, "التثبيت السريع بضغطة واحدة متاح الآن!"),
              React.createElement("div", { className: "text-xs text-emerald-700 dark:text-emerald-400" }, "لا حاجة لاتباع أي خطوات يدوية، اضغط الزر وسيتم التثبيت تلقائياً.")
            ),
            React.createElement("span", { className: "text-2xl shrink-0" }, "⚡")
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: handleInstallClick,
              className: "w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold shadow-md cursor-pointer transition-all active:scale-95"
            },
            "📲 تثبيت التطبيق الآن تلقائياً"
          )
        ),

        // محتوى آيفون وآيباد
        activeTab === "ios" && React.createElement(
          "div",
          { className: "space-y-3" },
          React.createElement("div", { className: "text-xs font-bold text-slate-500 dark:text-slate-400" }, "ملاحظة مهمة: التثبيت على أجهزة آبل يتم عبر متصفح سفاري من خلال الخطوات الثلاث التالية:"),
          renderStepCard(
            1, false,
            "اضغط على زر «المشاركة»",
            "تظهر الأيقونة على شكل مربع يخرج منه سهم للأعلى في شريط متصفح سفاري بالأسفل (أو اضغط زر القائمة ≡ أو النقاط الثلاث داخل شريط العنوان لتجدها بداخلها، أو بالأعلى في متصفح كروم).",
            ["Share"],
            iosStep1Illustration
          ),
          renderStepCard(
            2, false,
            "مرّر لأسفل واختر «إضافة إلى الشاشة الرئيسية»",
            "اسحب القائمة المفتوحة للأعلى حتى يظهر لك الخيار بجانب علامة الزائد داخل مربع.",
            ["Add to Home Screen"],
            iosStep2Illustration
          ),
          renderStepCard(
            3, true,
            "اضغط على «إضافة» للتأكيد",
            "تظهر في الزاوية العلوية، وبعدها ستجد أيقونة التطبيق فوراً على شاشة هاتفك الرئيسية.",
            ["Add"],
            iosStep3Illustration
          )
        ),

        // محتوى أندرويد
        activeTab === "android" && React.createElement(
          "div",
          { className: "space-y-3" },
          React.createElement("div", { className: "text-xs font-bold text-slate-500 dark:text-slate-400" },
            showAutoBox
              ? "أو يمكنك التثبيت يدوياً من المتصفح في 3 خطوات بسيطة:"
              : "اتبع الخطوات الثلاث التالية لتثبيت التطبيق من متصفح هاتفك:"
          ),
          renderStepCard(
            1, false,
            "افتح قائمة المتصفح من النقاط الثلاث",
            "تجدها في أعلى الزاوية اليسرى أو اليمنى من متصفح كروم على هاتفك.",
            [],
            androidStep1Illustration
          ),
          renderStepCard(
            2, false,
            "اختر «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية»",
            "قد يظهر المسمى بأي من الصيغتين حسب إصدار المتصفح ولغة الهاتف.",
            ["Install app", "Add to Home screen"],
            androidStep2Illustration
          ),
          renderStepCard(
            3, true,
            "اضغط «تثبيت» للتأكيد",
            "خلال ثوانٍ سيظهر التطبيق بين تطبيقات هاتفك كأي تطبيق رسمي.",
            ["Install"],
            confirmInstallIllustration("تثبيت تطبيق «رفيق المشورة»؟")
          )
        ),

        // محتوى الكمبيوتر
        activeTab === "desktop" && React.createElement(
          "div",
          { className: "space-y-3" },
          React.createElement("div", { className: "text-xs font-bold text-slate-500 dark:text-slate-400" }, "لتثبيت المنصة كبرنامج مستقل على الحاسوب عبر متصفح كروم أو إيدج:"),
          renderStepCard(
            1, false,
            "اضغط أيقونة التثبيت في شريط العنوان بالأعلى",
            "تظهر على شكل شاشة حاسوب صغيرة بسهم للأسفل داخل شريط الموقع، أو من قائمة النقاط الثلاث ثم «حفظ ومشاركة» ثم «تثبيت الصفحة كتطبيق».",
            [],
            desktopStep1Illustration
          ),
          renderStepCard(
            2, true,
            "اضغط «تثبيت» ليُفتح كبرنامج مستقل",
            "ستظهر أيقونة المنصة مباشرة على سطح المكتب وفي قائمة البرامج.",
            ["Install"],
            confirmInstallIllustration("تثبيت التطبيق على جهازك؟")
          )
        )
      ),

      // زر الإغلاق السفلي
      React.createElement(
        "div",
        { className: "pt-1" },
        React.createElement(
          "button",
          {
            type: "button",
            onClick: onClose,
            className: "w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs sm:text-sm transition-all text-center cursor-pointer"
          },
          "إغلاق"
        )
      )
    )
  );
};
