// القائمة الجانبية المركزة مع قسم بلاغات الأعطال للمسؤول
window.Sidebar = function(props) {
  var activeTab = props.activeTab;
  var onTabChange = props.onTabChange;
  var currentUser = props.currentUser;
  var onSwitchRole = props.onSwitchRole;
  var onOpenAuth = props.onOpenAuth;
  var onLogout = props.onLogout;
  var pendingCount = props.pendingCount || 0;
  var isOpen = props.isOpen;
  var onClose = props.onClose;

  var menuItems = [
    { id: "lectures", label: "المحاضرات الدراسية", icon: "🎙️" },
    { id: "books", label: "المراجع والكتب", icon: "📚" },
    { id: "student_guide", label: "دليل الدارس واللوائح", icon: "📋" },
    { id: "curriculum", label: "المنهج الدراسي والتقارير", icon: "📑" },
    { id: "notes", label: "ملاحظاتي الدراسية", icon: "📝" }
  ];

  var isAdmin = !!(currentUser && currentUser.role === "admin");
  if (isAdmin) {
    menuItems.push({
      id: "users",
      label: "إدارة الدارسين والطلبات",
      icon: "👥",
      badge: pendingCount > 0 ? pendingCount : null
    });
    menuItems.push({ id: "errors", label: "بلاغات الأعطال والاقتراحات", icon: "💡" });
    menuItems.push({ id: "recycle_bin", label: "المحذوفات", icon: "🗑️", isModal: true });
    menuItems.push({ id: "settings", label: "إعدادات الربط السحابي", icon: "⚙️" });
    menuItems.push({ id: "updates", label: "سجل التحديثات", icon: "🚀" });
  }

  return React.createElement(
    React.Fragment,
    null,
    isOpen && React.createElement("div", {
      onClick: onClose,
      className: "fixed inset-0 z-40 bg-black/40 backdrop-blur-xs transition-opacity cursor-pointer"
    }),

    React.createElement(
      "aside",
      {
        className: "fixed top-0 bottom-0 right-0 z-50 w-72 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-300 ease-in-out " +
          (isOpen ? "translate-x-0 shadow-2xl" : "translate-x-full")
      },
      React.createElement(
        "div",
        { className: "p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between" },
        React.createElement(
          "div",
          { className: "flex items-center gap-3" },
          React.createElement("img", { src: "icon-192.png", alt: "أيقونة التطبيق", className: "w-10 h-10 rounded-xl shadow-xs object-cover border border-slate-200 dark:border-slate-700" }),
          React.createElement(
            "div",
            null,
            React.createElement("h2", { className: "text-base font-bold text-slate-900 dark:text-white" }, "الرفيق الذكي"),
            React.createElement("p", { className: "text-xs text-slate-500 dark:text-slate-400" }, "لدارسي معهد المشورة")
          )
        ),
        React.createElement("button", {
          onClick: onClose,
          title: "إخفاء القائمة الجانبية لتوسيع الشاشة",
          className: "text-slate-400 hover:text-slate-700 dark:hover:text-white p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1 text-xs font-semibold"
        },
          React.createElement("span", { className: "text-base" }, "✕"),
          React.createElement("span", { className: "hidden sm:inline text-[11px]" }, "إخفاء")
        )
      ),

      React.createElement(
        "div",
        { className: "p-4 mx-4 my-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 space-y-2" },
        React.createElement(
          "div",
          { className: "flex items-center justify-between" },
          React.createElement(
            "div",
            null,
            React.createElement("span", { className: "text-xs text-slate-500 block" }, "الحساب الحالي:"),
            React.createElement("span", { className: "text-sm font-bold text-slate-900 dark:text-white block" }, (currentUser && currentUser.fullName) || (isAdmin ? "مشرف المنصة" : "دارس")),
            currentUser && currentUser.studyType && React.createElement("span", { className: "text-[10px] text-slate-400 block" }, currentUser.studyType + " • " + (currentUser.studyYear || ""))
          ),
          React.createElement("span", { className: "text-[11px] px-2 py-0.5 rounded-md font-bold " + (isAdmin ? "bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300" : (props.isPreviewMode ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300")) },
            isAdmin ? "مشرف" : (props.isPreviewMode ? "معاينة كدارس" : "دارس")
          )
        ),
        React.createElement(
          "div",
          { className: "flex items-center gap-2 pt-1" },
          React.createElement(
            "button",
            {
              onClick: onOpenAuth,
              className: "flex-1 text-xs py-1.5 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 text-center"
            },
            "تبديل الحساب"
          ),
          onLogout && React.createElement(
            "button",
            {
              onClick: onLogout,
              className: "text-xs py-1.5 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 font-bold text-rose-600 dark:text-rose-400 text-center transition-colors"
            },
            "خروج 🚪"
          )
        ),
        React.createElement(
          "div",
          { className: "space-y-2 pt-1 border-t border-slate-200/50 dark:border-slate-700/50" },
          props.isRealAdmin && React.createElement(
            "button",
            {
              type: "button",
              onClick: function() {
                if (props.onTogglePreviewMode) props.onTogglePreviewMode();
                if (props.onClose) props.onClose();
              },
              className: "w-full text-xs py-2 px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-all shadow-2xs " +
                (props.isPreviewMode
                  ? "bg-amber-500 hover:bg-amber-400 text-slate-950 font-black ring-2 ring-amber-400/50 shadow-amber-500/20 animate-pulse"
                  : "bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/30")
            },
            React.createElement("span", null, props.isPreviewMode ? "🔙" : "👁️"),
            React.createElement("span", null, props.isPreviewMode ? "إنهاء المعاينة والعودة للمشرف" : "الرؤية كمستخدم")
          ),
          // زر تفعيل التنبيهات البارز
          React.createElement(
            "button",
            {
              onClick: function() {
                if (props.onToggleNotification) props.onToggleNotification();
                if (onClose) onClose();
              },
              className: "w-full text-xs py-2 px-3 rounded-xl border font-bold flex items-center justify-between transition-all " +
                (props.hasNotificationPermission
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                  : "bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white shadow-sm")
            },
            React.createElement("div", { className: "flex items-center gap-2" },
              React.createElement("span", { className: "text-base" }, "🔔"),
              React.createElement("span", null, props.hasNotificationPermission ? "الإشعارات مفعلة بنجاح" : "اضغط هنا لتفعيل التنبيهات")
            ),
            React.createElement("span", { className: "text-[11px] opacity-75" }, props.hasNotificationPermission ? "✓" : "👈")
          ),
          // زر تقييم المنصة وإعادة التقييم
          React.createElement(
            "button",
            {
              onClick: function() {
                if (props.onOpenAppRating) props.onOpenAppRating();
                if (onClose) onClose();
              },
              className: "w-full py-1.5 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95"
            },
            React.createElement("span", { className: "text-sm" }, "⭐"),
            React.createElement("span", null, "تقييم المنصة / تحديث رأيك")
          ),
          // زر اقترح ميزة جديدة
          React.createElement(
            "button",
            {
              onClick: function() {
                if (props.onOpenFeatureRequest) props.onOpenFeatureRequest();
                if (onClose) onClose();
              },
              className: "w-full py-2 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95"
            },
            React.createElement("span", { className: "text-base" }, "💡"),
            React.createElement("span", null, "اقترح ميزة أو وظيفة جديدة")
          ),
          React.createElement(
            "div",
            { className: "grid grid-cols-2 gap-2" },
            // زر تثبيت التطبيق
            React.createElement(
              "button",
              {
                onClick: function() {
                  if (props.onOpenInstallPrompt) props.onOpenInstallPrompt();
                  if (onClose) onClose();
                },
                className: "text-[11px] py-1.5 px-2 rounded-xl border font-bold flex items-center justify-center gap-1.5 shadow-2xs transition-colors " +
                  (props.isAppInstalled
                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                    : "bg-slate-800 dark:bg-slate-200 border-slate-700 text-white dark:text-slate-900")
              },
              React.createElement("span", null, props.isAppInstalled ? "✅" : "📲"),
              React.createElement("span", null, props.isAppInstalled ? "التطبيق مثبّت" : "تثبيت التطبيق")
            ),
            // زر إبلاغ عن عطل
            React.createElement(
              "button",
              {
                onClick: function() {
                  if (props.onOpenErrorReport) props.onOpenErrorReport();
                  if (onClose) onClose();
                },
                className: "text-[11px] py-1.5 px-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 font-bold flex items-center justify-center gap-1.5 shadow-2xs hover:bg-rose-100 transition-colors"
              },
              React.createElement("span", null, "🚨"),
              React.createElement("span", null, "إبلاغ عن عطل")
            )
          )
        )
      ),

      React.createElement(
        "nav",
        { className: "flex-1 px-3 py-2 space-y-1 overflow-y-auto" },
        menuItems.map(function(item) {
          var isActive = activeTab === item.id;
          return React.createElement(
            "button",
            {
              key: item.id,
              onClick: function() {
                if (item.id === "recycle_bin") {
                  if (props.onOpenRecycleBin) props.onOpenRecycleBin();
                  onClose();
                  return;
                }
                onTabChange(item.id);
                onClose();
              },
              className: "w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all text-right " +
                (isActive
                  ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60")
            },
            React.createElement("span", { className: "text-lg" }, item.icon),
            React.createElement("span", { className: "flex-1 text-right" }, item.label),
            item.badge ? React.createElement("span", { className: "bg-rose-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full animate-pulse" }, item.badge) : null
          );
        })
      ),

      React.createElement(
        "div",
        { className: "p-4 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-400" },
        "منصة المشورة • دراسة شخصية مستقلة للدارسين"
      )
    )
  );
};
