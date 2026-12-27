// شريط الترويسة العلوي مع زر الإبلاغ عن عطل السريع
window.Header = function(props) {
  var onOpenSidebar = props.onOpenSidebar;
  var theme = props.theme;
  var onToggleTheme = props.onToggleTheme;
  var currentUser = props.currentUser;
  var onOpenErrorReport = props.onOpenErrorReport;
  var onLogout = props.onLogout;
  var onOpenAuth = props.onOpenAuth;
  var onOpenNotifications = props.onOpenNotifications;
  var unreadNotificationsCount = props.unreadNotificationsCount || 0;
  var isRealAdmin = props.isRealAdmin !== undefined ? props.isRealAdmin : !!(currentUser && currentUser.role === "admin");
  var isPreviewMode = !!props.isPreviewMode;
  var isAdmin = !isPreviewMode && !!(currentUser && currentUser.role === "admin");
  var isDismissed = props.isTopResumeDismissed !== undefined ? props.isTopResumeDismissed : isTopResumeDismissed;
  var utils = window.APP_UTILS || {};
  var formatAudioTime = function(sec) {
    if (!sec || isNaN(sec) || sec <= 0) return "00:00";
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return (m < 10 ? "0" + m : m) + ":" + (s < 10 ? "0" + s : s);
  };

  return React.createElement(
    "header",
    {
      className: "sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors shadow-sm"
    },
    React.createElement(
      "div",
      { className: "px-2 sm:px-4 md:px-8 h-16 flex items-center justify-between gap-1.5 min-w-0" },

      React.createElement(
        "div",
        { className: "flex items-center gap-1.5 sm:gap-3 min-w-0" },
        React.createElement(
          "button",
          {
            onClick: onOpenSidebar,
            title: props.isSidebarOpen ? "إخفاء القائمة الجانبية لتوسيع الشاشة" : "إظهار القائمة الجانبية",
            className: "hidden md:flex items-center justify-center w-9 h-9 rounded-xl text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-all border border-slate-300 dark:border-slate-700 shadow-2xs active:scale-95 text-base"
          },
          "☰"
        ),
        React.createElement(
          "div",
          { className: "flex items-center gap-2.5" },
          React.createElement("img", { src: "icon-192.png", alt: "أيقونة التطبيق", className: "w-7 h-7 sm:w-8 sm:h-8 rounded-xl shadow-2xs object-cover border border-slate-200 dark:border-slate-700 shrink-0" }),
          React.createElement(
            "div",
            { className: "flex flex-col" },
            React.createElement("h1", { className: "text-sm sm:text-base md:text-lg font-bold text-slate-900 dark:text-white leading-tight truncate" }, "الرفيق الذكي"),
            React.createElement("span", { className: "text-[10px] text-amber-600 dark:text-amber-400 font-semibold leading-none hidden md:inline" }, "لدارسي معهد المشورة")
          )
        )
      ),

      React.createElement(
        "div",
        { className: "flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0" },

        // زر الرؤية كمستخدم للأدمن فقط (بتصميم متجاوب واقتصادي جداً للموبايل)
        isRealAdmin && React.createElement(
          "button",
          {
            type: "button",
            onClick: props.onTogglePreviewMode,
            title: isPreviewMode ? "إنهاء المعاينة والعودة لصلاحيات المشرف" : "معاينة المنصة كمستخدم (دارس) للتأكد مما يراه الدارس",
            className: "flex items-center gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl font-black transition-all active:scale-95 text-xs shadow-2xs shrink-0 select-none " +
              (isPreviewMode
                ? "bg-amber-500 hover:bg-amber-400 text-slate-950 ring-2 ring-amber-400/60 shadow-amber-500/30 animate-pulse"
                : "bg-amber-500/15 hover:bg-amber-500/25 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40")
          },
          React.createElement("span", { className: "text-xs shrink-0" }, isPreviewMode ? "🔙" : "👁️"),
          React.createElement(
            "span",
            { className: "whitespace-nowrap text-[11px] sm:text-xs " + (isPreviewMode ? "inline" : "hidden sm:inline") },
            isPreviewMode ? "إنهاء المعاينة" : "الرؤية كمستخدم"
          )
        ),

        // شارة المستخدم الحالي والترحيب بصباح الخير ومساء الخير
        currentUser && (function() {
          var currentHour = new Date().getHours();
          var timeGreeting = currentHour >= 4 && currentHour < 12 ? "صباح الخير" : "مساء الخير";
          var displayName = currentUser.fullName ? currentUser.fullName.split(" ")[0] : (isAdmin ? "المشرف" : "دارس");
          return React.createElement(
            "div",
            {
              onClick: props.onOpenAccount || onOpenAuth,
              title: "اضغط لعرض بيانات حسابك الحالي",
              className: "flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1 sm:py-1.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-xs cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors shadow-2xs shrink-0"
            },
            React.createElement("span", { className: "w-2 h-2 rounded-full shrink-0 " + (isRealAdmin ? (isPreviewMode ? "bg-amber-500" : "bg-purple-500") : "bg-emerald-500") }),
            React.createElement(
              "span",
              { className: "font-bold text-slate-800 dark:text-slate-200 truncate max-w-[45px] min-[390px]:max-w-[70px] sm:max-w-[140px]" },
              React.createElement("span", { className: "hidden sm:inline" }, timeGreeting + "، "),
              displayName
            ),
            React.createElement("span", { className: "hidden md:inline-block text-[10px] px-1.5 py-0.2 rounded font-semibold " + (isAdmin ? "bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300" : (isPreviewMode ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300")) },
              isAdmin ? "مشرف" : (isPreviewMode ? "معاينة" : "دارس")
            )
          );
        })(),

        // نقطة وشارة آخر تحديث المباشرة للأدمن فقط
        isAdmin && React.createElement(
          "button",
          {
            onClick: function() {
              if (props.onTabChange) props.onTabChange("updates");
              else window.location.hash = "updates";
            },
            title: "اضغط لفتح سجل التحديثات ومعرفة أحدث التغييرات",
            className: "hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-50/80 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/70 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 transition-all active:scale-95 shadow-2xs"
          },
          React.createElement("span", { className: "w-2 h-2 rounded-full bg-emerald-500 animate-pulse" }),
          React.createElement("span", null, "سجل التحديثات 🚀")
        ),

        // زر تحديث فوري للمنصة وإفراغ الذاكرة (مع شارة تنبيه بارزة عند توفر تحديث جديد)
        React.createElement(
          "button",
          {
            onClick: function() {
              if (props.hasUpdateAvailable && typeof props.onApplyUpdate === "function") {
                props.onApplyUpdate();
                return;
              }
              try {
                localStorage.setItem("app_just_updated_at", Date.now().toString());
                if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
                  navigator.serviceWorker.controller.postMessage({ type: "SKIP_WAITING" });
                }
              } catch (e) {}
              try {
                localStorage.removeItem("counsel_books_data");
                localStorage.removeItem("counsel_book_data_book-1791651887196");
                localStorage.removeItem("counsel_book_chapters_backup_book-1791651887196");
                Object.keys(localStorage).forEach(function(k) {
                  if (k.indexOf("counsel_cached_subtitles_") === 0 || k.indexOf("counsel_audio_pos_") === 0) {
                    localStorage.removeItem(k);
                  }
                });
              } catch (e) {}
              var finishReload = function() {
                window.location.reload(true);
              };
              if (window.APP_UTILS && typeof window.APP_UTILS.clearUiCachesOnly === "function") {
                window.APP_UTILS.clearUiCachesOnly().then(finishReload, finishReload);
              } else {
                finishReload();
              }
            },
            title: props.hasUpdateAvailable ? "يتوفر تحديث جديد للمنصة! اضغط الآن للتحديث" : "تحديث فوري وإفراغ الذاكرة المؤقتة",
            className: "relative w-8 h-8 sm:w-auto flex items-center justify-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl transition-all text-xs font-bold border active:scale-95 shrink-0 " +
              (props.hasUpdateAvailable
                ? "bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white border-amber-400 shadow-md shadow-amber-500/30 animate-pulse"
                : "bg-slate-100 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-emerald-600 border-slate-200 dark:border-slate-700")
          },
          React.createElement("span", { className: props.hasUpdateAvailable ? "animate-spin" : "" }, "🔄"),
          React.createElement("span", { className: "hidden sm:inline" }, props.hasUpdateAvailable ? "تحديث جديد!" : "تحديث"),
          props.hasUpdateAvailable && React.createElement(
            "span",
            { className: "absolute -top-1 -right-1 flex h-3 w-3" },
            React.createElement("span", { className: "animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-85" }),
            React.createElement("span", { className: "relative inline-flex rounded-full h-3 w-3 bg-rose-500 border border-white dark:border-slate-900" })
          )
        ),

        // زر مركز الإشعارات والتنبيهات
        React.createElement(
          "button",
          {
            onClick: onOpenNotifications,
            title: unreadNotificationsCount > 0 ? ("لديك " + unreadNotificationsCount + " إشعار جديد") : "مركز الإشعارات والتنبيهات",
            className: "relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all text-sm border border-slate-200 dark:border-slate-700 active:scale-95 shrink-0"
          },
          React.createElement("span", null, "🔔"),
          unreadNotificationsCount > 0 && React.createElement(
            "span",
            { className: "absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono flex items-center justify-center shadow-xs animate-pulse" },
            unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount
          )
        ),

        // تبديل المظهر
        React.createElement(
          "button",
          {
            onClick: onToggleTheme,
            title: "تبديل المظهر",
            className: "w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-all text-sm shrink-0"
          },
          theme === "dark" ? "☀️" : "🌙"
        )
      )
    ),

    // السطر الثاني: شريط متابعة الاستماع وقراءة المحاضرات معاً (واضح بالكامل على الموبايل بدون قص)
    ((props.lastAudioRecord && !isDismissed) || (props.lastLectureRecord && !props.isLectureResumeDismissed)) && (function() {
      var showAudio = !!(props.lastAudioRecord && !isDismissed);
      var showLecture = !!(props.lastLectureRecord && !props.isLectureResumeDismissed);
      var bothVisible = showAudio && showLecture;
      var audioBook = showAudio ? (props.lastAudioRecord.bookTitle || "") : "";
      var audioPart = showAudio ? (props.lastAudioRecord.chapterTitle || props.lastAudioRecord.title || "فصل صوتي") : "";
      var audioTime = (showAudio && props.lastAudioRecord.position > 0) ? formatAudioTime(props.lastAudioRecord.position) : "";
      var lecTitle = showLecture ? (props.lastLectureRecord.title || "محاضرة") : "";
      var lecTab = showLecture ? (props.lastLectureRecord.tabLabel || "الملخص") : "";
      var lecPct = (showLecture && props.lastLectureRecord.pct > 0) ? (props.lastLectureRecord.pct + "%") : "";

      return React.createElement(
        "div",
        {
          className: "border-t border-amber-200/80 dark:border-amber-900/40 bg-gradient-to-r from-amber-50 via-white to-emerald-50/70 dark:from-amber-950/30 dark:via-slate-900 dark:to-emerald-950/30 px-3 sm:px-6 md:px-8 py-2 text-xs shadow-2xs animate-fade-in grid gap-2 " +
            (bothVisible ? "grid-cols-1 lg:grid-cols-2 lg:gap-4" : "grid-cols-1")
        },
        // استئناف الصوت (الكتب/الفصول)
        showAudio && React.createElement(
          "div",
          {
            className: "flex items-center justify-between gap-2.5 min-w-0 " +
              (bothVisible ? "pb-2 border-b border-amber-200/60 dark:border-amber-900/40 lg:pb-0 lg:border-b-0" : "")
          },
          React.createElement(
            "div",
            {
              className: "flex items-start gap-2 min-w-0 flex-1 cursor-pointer",
              onClick: function() { if (props.onResumeAudio) props.onResumeAudio(); }
            },
            React.createElement("span", { className: "text-base shrink-0 mt-0.5 animate-pulse" }, "🎧"),
            React.createElement(
              "div",
              { className: "min-w-0 flex-1 space-y-0.5 leading-snug" },
              React.createElement(
                "div",
                { className: "flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5" },
                React.createElement("span", { className: "font-black text-amber-800 dark:text-amber-400 shrink-0 text-[11px]" }, "صوت:"),
                React.createElement(
                  "span",
                  { className: "font-bold text-slate-900 dark:text-slate-100 text-xs break-words" },
                  audioBook || audioPart
                )
              ),
              (audioBook || audioTime) && React.createElement(
                "div",
                { className: "text-[11px] font-semibold text-amber-900/80 dark:text-amber-300/90 break-words" },
                (audioBook ? audioPart : "") + (audioTime ? ((audioBook ? " • " : "") + audioTime) : "")
              )
            )
          ),
          React.createElement(
            "div",
            { className: "flex items-center gap-1 shrink-0" },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { if (props.onResumeAudio) props.onResumeAudio(); },
                className: "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] shadow-xs active:scale-95 transition-all"
              },
              React.createElement("span", null, "▶"),
              React.createElement("span", null, "استئناف")
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { if (props.onDismissTopResume) props.onDismissTopResume(); },
                title: "إخفاء استئناف الصوت",
                className: "w-6 h-6 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center font-bold text-xs transition-colors"
              },
              "✕"
            )
          )
        ),
        // استئناف قراءة المحاضرة (الملخص / التفريغ / الكويز ...)
        showLecture && React.createElement(
          "div",
          {
            className: "flex items-center justify-between gap-2.5 min-w-0 " +
              (bothVisible ? "lg:border-r lg:border-slate-200/90 dark:lg:border-slate-700/80 lg:pr-4" : "")
          },
          React.createElement(
            "div",
            {
              className: "flex items-start gap-2 min-w-0 flex-1 cursor-pointer",
              onClick: function() { if (props.onResumeLecture) props.onResumeLecture(); }
            },
            React.createElement("span", { className: "text-base shrink-0 mt-0.5" }, "📖"),
            React.createElement(
              "div",
              { className: "min-w-0 flex-1 space-y-0.5 leading-snug" },
              React.createElement(
                "div",
                { className: "flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5" },
                React.createElement("span", { className: "font-black text-emerald-800 dark:text-emerald-400 shrink-0 text-[11px]" }, "محاضرة:"),
                React.createElement(
                  "span",
                  { className: "font-bold text-slate-900 dark:text-slate-100 text-xs break-words" },
                  lecTitle
                )
              ),
              React.createElement(
                "div",
                { className: "text-[11px] font-semibold text-emerald-800/85 dark:text-emerald-300/90 break-words" },
                lecTab + (lecPct ? (" • " + lecPct) : "")
              )
            )
          ),
          React.createElement(
            "div",
            { className: "flex items-center gap-1 shrink-0" },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { if (props.onResumeLecture) props.onResumeLecture(); },
                className: "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] shadow-xs active:scale-95 transition-all"
              },
              React.createElement("span", null, "متابعة")
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { if (props.onDismissLectureResume) props.onDismissLectureResume(); },
                title: "إخفاء استئناف المحاضرة",
                className: "w-6 h-6 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center font-bold text-xs transition-colors"
              },
              "✕"
            )
          )
        )
      );
    })()
  );
};
