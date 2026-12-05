// نافذة تفعيل الإشعارات الذكية بالرسومات التوضيحية لجميع الأجهزة
window.NotificationPromptModal = function(props) {
  var isOpen = props.isOpen;
  var onClose = props.onClose;
  var onDismissLater = props.onDismissLater;
  var onActivate = props.onActivate;
  var onOpenInstallPrompt = props.onOpenInstallPrompt;
  var hasPermission = !!props.hasNotificationPermission;

  var detectEnv = function() {
    var ua = (typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "";
    var isIOS = (/iPad|iPhone|iPod/.test(ua) && !window.MSStream) ||
      (/Macintosh/.test(ua) && typeof navigator.maxTouchPoints === "number" && navigator.maxTouchPoints > 1);
    var isAndroid = /Android/i.test(ua);
    var isInAppBrowser = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Telegram|Messenger|Line\/|MicroMessenger|wv\)/i.test(ua);
    var isStandalone = false;
    try {
      isStandalone = !!(
        (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
        window.navigator.standalone === true ||
        (document.referrer && document.referrer.indexOf("android-app://") === 0)
      );
    } catch (e) {}
    var defaultTab = isIOS ? "ios" : (isAndroid ? "android" : "desktop");
    return {
      isIOS: isIOS,
      isAndroid: isAndroid,
      isInAppBrowser: isInAppBrowser,
      isStandalone: isStandalone,
      defaultTab: defaultTab
    };
  };

  var env = React.useMemo(detectEnv, []);
  var [unblockTab, setUnblockTab] = React.useState(env.defaultTab);
  var [isActivating, setIsActivating] = React.useState(false);
  var [copiedLink, setCopiedLink] = React.useState(false);
  var [permState, setPermState] = React.useState(function() {
    return ("Notification" in window) ? Notification.permission : "unsupported";
  });

  React.useEffect(function() {
    if (isOpen) {
      setCopiedLink(false);
      setIsActivating(false);
      setPermState(("Notification" in window) ? Notification.permission : "unsupported");
    }
  }, [isOpen, hasPermission]);

  if (!isOpen) return null;

  var isGranted = hasPermission || permState === "granted";
  var isDenied = !isGranted && permState === "denied";
  var needsIOSInstallFirst = !isGranted && env.isIOS && (!env.isStandalone || permState === "unsupported");

  var handleActivateClick = async function() {
    if (!onActivate || isActivating) return;
    setIsActivating(true);
    try {
      var ok = await onActivate();
      var latestPerm = ("Notification" in window) ? Notification.permission : "unsupported";
      setPermState(latestPerm);
      if (ok) {
        onClose();
      }
    } finally {
      setIsActivating(false);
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

  var allowPopupIllustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-3 space-y-3 select-none" },
    React.createElement(
      "div",
      { className: "flex items-center gap-2" },
      React.createElement("span", { className: "text-sm" }, "🔔"),
      React.createElement("span", { className: "text-xs font-bold text-slate-100" }, "السماح بإرسال إشعارات؟")
    ),
    React.createElement(
      "div",
      { className: "flex items-center justify-end gap-2" },
      React.createElement("span", { className: "px-3 py-1 text-xs text-slate-400" }, "حظر"),
      React.createElement("span", { className: "px-3.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-extrabold animate-pulse" }, "سماح")
    )
  );

  var lockBarIllustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-3 select-none" },
    React.createElement(
      "div",
      { className: "flex items-center gap-2 bg-slate-800 rounded-xl px-2.5 py-2 border border-slate-700" },
      React.createElement(
        "div",
        { className: "w-8 h-8 rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center text-amber-300 animate-pulse shrink-0" },
        React.createElement(
          "svg",
          { className: "w-4 h-4", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2.2", strokeLinecap: "round", strokeLinejoin: "round" },
          React.createElement("rect", { x: "3", y: "11", width: "18", height: "11", rx: "2", ry: "2" }),
          React.createElement("path", { d: "M7 11V7a5 5 0 0 1 10 0v4" })
        )
      ),
      React.createElement("div", { className: "flex-1 rounded-lg bg-slate-950 px-2 py-1 text-center text-xs text-slate-400 truncate" }, "منصة المشورة")
    )
  );

  var permSwitchIllustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-3 space-y-2 select-none" },
    React.createElement(
      "div",
      { className: "rounded-xl bg-slate-800 px-3 py-2 flex items-center justify-between border border-emerald-500/50" },
      React.createElement("span", { className: "text-xs font-bold text-slate-100" }, "🔔 الإشعارات"),
      React.createElement("span", { className: "px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-xs font-extrabold animate-pulse" }, "سماح")
    )
  );

  var reloadActionBox = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0" },
    React.createElement(
      "button",
      {
        type: "button",
        onClick: function() { window.location.reload(); },
        className: "w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer transition shadow-sm"
      },
      "🔄 إعادة تحميل الصفحة"
    )
  );

  var iosInstallIllustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-3 space-y-2 select-none" },
    React.createElement(
      "div",
      { className: "flex items-center justify-center" },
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
      )
    ),
    React.createElement("div", { className: "rounded-lg bg-slate-800 px-2.5 py-1.5 text-center text-xs font-bold text-amber-200 border border-slate-700" }, "+ إضافة إلى الشاشة الرئيسية")
  );

  var iosHomeIconIllustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-3 flex items-center justify-center gap-3 select-none" },
    React.createElement(
      "div",
      { className: "w-11 h-11 rounded-xl bg-slate-800 border-2 border-emerald-400 flex items-center justify-center relative animate-pulse" },
      React.createElement("img", { src: "icon-192.png", alt: "أيقونة", className: "w-8 h-8 rounded-lg object-cover" }),
      React.createElement("span", { className: "absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-slate-950 text-[10px] flex items-center justify-center font-extrabold" }, "🔔")
    ),
    React.createElement("div", { className: "text-xs font-bold text-slate-200" }, "افتح من الأيقونة")
  );

  var iosSettingsGearIllustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-3 flex items-center justify-center gap-3 select-none" },
    React.createElement("div", { className: "w-11 h-11 rounded-xl bg-slate-700 border-2 border-amber-400 flex items-center justify-center text-xl animate-pulse" }, "⚙️"),
    React.createElement("div", { className: "text-xs font-bold text-slate-200" }, "تطبيق الإعدادات")
  );

  var iosSettingsAppIllustration = React.createElement(
    "div",
    { className: "w-full sm:w-52 shrink-0 rounded-2xl bg-slate-900 border border-slate-700 p-3 space-y-2 select-none" },
    React.createElement("div", { className: "text-xs text-slate-400 px-1" }, "الإعدادات ← الإشعارات"),
    React.createElement(
      "div",
      { className: "rounded-xl bg-slate-800 px-3 py-2 flex items-center justify-between border border-emerald-500/50" },
      React.createElement("span", { className: "text-xs font-bold text-slate-100" }, "رفيق المشورة"),
      React.createElement("span", { className: "px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-xs font-extrabold animate-pulse" }, "تشغيل")
    )
  );

  var tabs = [
    { id: "ios", label: "🍎 آيفون وآيباد" },
    { id: "android", label: "🤖 أندرويد" },
    { id: "desktop", label: "💻 الكمبيوتر" }
  ];

  var handleDismiss = function() {
    if (onDismissLater) onDismissLater();
    else if (onClose) onClose();
  };

  return React.createElement(
    "div",
    {
      onClick: handleDismiss,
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
          React.createElement("div", { className: "w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-xl shrink-0" }, "🔔"),
          React.createElement(
            "div",
            null,
            React.createElement("h3", { className: "text-base sm:text-lg font-extrabold text-slate-900 dark:text-white" }, "تفعيل إشعارات منصة المشورة"),
            React.createElement("p", { className: "text-xs text-slate-500 dark:text-slate-400" }, "حتى لا تفوتك أي محاضرة مباشرة أو تنبيه دراسي هام")
          )
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: handleDismiss,
            className: "w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center text-sm font-bold shrink-0 cursor-pointer"
          },
          "✕"
        )
      ),

      // شريط المميزات المختصرة
      React.createElement(
        "div",
        { className: "grid grid-cols-1 sm:grid-cols-3 gap-2" },
        React.createElement(
          "div",
          { className: "rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 p-2.5 flex items-center gap-2" },
          React.createElement("span", { className: "text-base shrink-0" }, "⏰"),
          React.createElement("span", { className: "text-xs font-bold text-slate-800 dark:text-slate-200" }, "تذكير قبل موعد بث زووم")
        ),
        React.createElement(
          "div",
          { className: "rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 p-2.5 flex items-center gap-2" },
          React.createElement("span", { className: "text-base shrink-0" }, "🎙️"),
          React.createElement("span", { className: "text-xs font-bold text-slate-800 dark:text-slate-200" }, "تنبيه فوري بنزول المحاضرات")
        ),
        React.createElement(
          "div",
          { className: "rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 p-2.5 flex items-center gap-2" },
          React.createElement("span", { className: "text-base shrink-0" }, "🔒"),
          React.createElement("span", { className: "text-xs font-bold text-slate-800 dark:text-slate-200" }, "يعمل حتى والشاشة مقفلة")
        )
      ),

      // الحالة 0: الإشعارات مفعلة بالفعل
      isGranted ? React.createElement(
        "div",
        { className: "p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center space-y-2" },
        React.createElement("div", { className: "text-3xl" }, "✅"),
        React.createElement("div", { className: "text-base font-extrabold text-emerald-800 dark:text-emerald-300" }, "الإشعارات مفعلة بنجاح على جهازك!"),
        React.createElement("p", { className: "text-xs text-emerald-700 dark:text-emerald-400 leading-relaxed" }, "جهازك مربوط الآن وسيرسل لك النظام التنبيهات الفورية وتذكيرات زووم تلقائياً.")
      ) :

      // الحالة 1: المتصفح الداخلي (واتساب / فيسبوك / تيليجرام)
      env.isInAppBrowser ? React.createElement(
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
            React.createElement("p", { className: "text-xs text-amber-800 dark:text-amber-300 leading-relaxed" }, "متصفح واتساب أو فيسبوك الداخلي لا يدعم إرسال الإشعارات. افتح المنصة أولاً في متصفح كروم للأندرويد أو ثبّتها من متصفح سفاري للآيفون.")
          )
        ),
        React.createElement(
          "div",
          { className: "rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/70 p-3 flex flex-col sm:flex-row items-center justify-between gap-3" },
          React.createElement(
            "div",
            { className: "text-xs space-y-1 text-slate-700 dark:text-slate-300" },
            React.createElement("div", { className: "font-bold" }, "1. اضغط النقاط الثلاث بالأعلى ثم «فتح في المتصفح»"),
            React.createElement("div", { className: "text-slate-500 dark:text-slate-400" }, "2. أو انسخ الرابط وافتحه في متصفح جهازك الأساسي")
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
      ) :

      // الحالة 2: آيفون من المتصفح قبل تثبيت التطبيق
      needsIOSInstallFirst ? React.createElement(
        "div",
        { className: "space-y-3" },
        React.createElement(
          "div",
          { className: "rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 p-3.5 flex items-start gap-2.5" },
          React.createElement("span", { className: "text-xl shrink-0" }, "🍎"),
          React.createElement(
            "div",
            { className: "space-y-1" },
            React.createElement("div", { className: "text-sm font-extrabold text-amber-900 dark:text-amber-200" }, "خطوة ضرورية لمستخدمي آيفون وآيباد"),
            React.createElement("p", { className: "text-xs text-amber-800 dark:text-amber-300 leading-relaxed" }, "تفرض شركة آبل تثبيت الموقع كتطبيق على الشاشة الرئيسية أولاً حتى تعمل الإشعارات على جهازك.")
          )
        ),
        renderStepCard(
          1, false,
          "ثبّت التطبيق على الشاشة الرئيسية أولاً",
          "من متصفح سفاري، اضغط على زر المشاركة ثم اختر «إضافة إلى الشاشة الرئيسية».",
          [],
          iosInstallIllustration
        ),
        renderStepCard(
          2, true,
          "افتح المنصة من الأيقونة الجديدة ثم فعّل الإشعارات",
          "عند فتح التطبيق من شاشتك الرئيسية سيظهر لك زر التفعيل بضغطة واحدة فوراً.",
          [],
          iosHomeIconIllustration
        ),
        onOpenInstallPrompt && React.createElement(
          "button",
          {
            type: "button",
            onClick: function() {
              onClose();
              onOpenInstallPrompt();
            },
            className: "w-full py-3 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-extrabold shadow-md cursor-pointer transition hover:opacity-90"
          },
          "📲 عرض خطوات تثبيت التطبيق بالرسومات"
        )
      ) :

      // الحالة 3: الإشعارات محظورة سابقاً (تظهر خطوات فك الحظر حسب نوع الجهاز)
      isDenied ? React.createElement(
        "div",
        { className: "space-y-3" },
        React.createElement(
          "div",
          { className: "rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 p-3.5 flex items-start gap-2.5" },
          React.createElement("span", { className: "text-xl shrink-0" }, "🔒"),
          React.createElement(
            "div",
            { className: "space-y-1" },
            React.createElement("div", { className: "text-sm font-extrabold text-rose-800 dark:text-rose-200" }, "الإشعارات محظورة حالياً على هذا الجهاز"),
            React.createElement("p", { className: "text-xs text-rose-700 dark:text-rose-300 leading-relaxed" }, "يبدو أنك ضغطت «حظر» من قبل، لذلك يمنع النظام ظهور نافذة التفعيل التلقائية. اتبع الخطوات حسب نوع جهازك:")
          )
        ),
        React.createElement(
          "div",
          { className: "grid grid-cols-3 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" },
          tabs.map(function(tab) {
            var isActive = unblockTab === tab.id;
            return React.createElement(
              "button",
              {
                key: tab.id,
                type: "button",
                onClick: function() { setUnblockTab(tab.id); },
                className: "py-2 px-2 rounded-xl text-xs transition-all cursor-pointer " +
                  (isActive
                    ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-extrabold shadow-sm"
                    : "text-slate-600 dark:text-slate-300 font-bold hover:bg-white/60 dark:hover:bg-slate-700/60")
              },
              tab.label
            );
          })
        ),
        unblockTab === "ios" ? React.createElement(
          "div",
          { className: "space-y-3" },
          renderStepCard(
            1, false,
            "افتح تطبيق «الإعدادات» في هاتفك الآيفون",
            "على هواتف آبل لا يوجد زر قفل داخل التطبيق المثبّت، لذا يتم السماح بالإشعارات من إعدادات الهاتف نفسها.",
            ["Settings"],
            iosSettingsGearIllustration
          ),
          renderStepCard(
            2, false,
            "ادخل إلى «الإشعارات» ثم اختر «رفيق المشورة»",
            "مرّر في قائمة التطبيقات حتى تجد اسم التطبيق وافتحه.",
            ["Notifications"],
            iosSettingsAppIllustration
          ),
          renderStepCard(
            3, true,
            "فعّل «السماح بالإشعارات» ثم أعد تحميل التطبيق",
            "بعد تشغيل المفتاح، ارجع هنا واضغط زر إعادة التحميل.",
            ["Allow Notifications"],
            reloadActionBox
          )
        ) : React.createElement(
          "div",
          { className: "space-y-3" },
          renderStepCard(
            1, false,
            "اضغط على أيقونة الإعدادات أو القفل بجانب اسم الموقع",
            unblockTab === "android"
              ? "توجد في شريط العنوان أعلى متصفح كروم مباشرة بجانب رابط المنصة."
              : "توجد في شريط العنوان أعلى المتصفح على اليمين أو اليسار بجانب رابط المنصة.",
            [],
            lockBarIllustration
          ),
          renderStepCard(
            2, false,
            "افتح «الأذونات» ثم حوّل «الإشعارات» إلى «سماح»",
            "غيّر حالة الإشعارات من «حظر» إلى «سماح».",
            ["Permissions", "Notifications", "Allow"],
            permSwitchIllustration
          ),
          renderStepCard(
            3, true,
            "أعد تحميل الصفحة لتأكيد التفعيل",
            "بعد السماح، اضغط الزر التالي لإعادة التحميل وربط جهازك فوراً.",
            [],
            reloadActionBox
          )
        )
      ) :

      // الحالة 4: جاهز للتفعيل الفوري بضغطة واحدة (أندرويد، كمبيوتر، أو آيفون مثبّت)
      React.createElement(
        "div",
        { className: "space-y-4" },
        renderStepCard(
          1, true,
          "اضغط زر التفعيل بالأسفل ثم اختر «سماح»",
          "ستظهر لك نافذة صغيرة من النظام تطلب الإذن بإرسال الإشعارات، اضغط فيها على «سماح» ليتم ربط جهازك فوراً.",
          ["Allow"],
          allowPopupIllustration
        ),
        React.createElement(
          "button",
          {
            type: "button",
            disabled: isActivating,
            onClick: handleActivateClick,
            className: "w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 text-white text-sm font-extrabold shadow-lg cursor-pointer transition-all active:scale-95"
          },
          isActivating ? "⏳ جاري تفعيل الإشعارات..." : "🔔 تفعيل الإشعارات الآن بضغطة واحدة"
        )
      ),

      // زر الإغلاق / التذكير لاحقاً
      React.createElement(
        "div",
        { className: "pt-1" },
        React.createElement(
          "button",
          {
            type: "button",
            onClick: handleDismiss,
            className: "w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs sm:text-sm transition-all text-center cursor-pointer"
          },
          isGranted ? "إغلاق" : "لاحقاً (ذكّرني بعد 3 أيام)"
        )
      )
    )
  );
};
