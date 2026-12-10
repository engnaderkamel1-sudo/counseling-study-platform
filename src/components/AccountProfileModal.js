// نافذة عرض بيانات الحساب الحالي مع خيارات تبديل الحساب وتسجيل الخروج
window.AccountProfileModal = function(props) {
  var isOpen = props.isOpen;
  var onClose = props.onClose;
  var currentUser = props.currentUser;
  var isRealAdmin = !!props.isRealAdmin;
  var isPreviewMode = !!props.isPreviewMode;
  var hasNotificationPermission = !!props.hasNotificationPermission;
  var onOpenAuth = props.onOpenAuth;
  var onLogout = props.onLogout;
  var onToggleNotification = props.onToggleNotification;
  var onOpenAppRating = props.onOpenAppRating;

  if (!isOpen || !currentUser) return null;

  var isAdmin = !isPreviewMode && currentUser.role === "admin";
  var roleLabel = isAdmin ? "مشرف المنصة" : (isPreviewMode ? "وضع المعاينة كدارس" : "دارس معتمد");
  var roleIcon = isAdmin ? "🛡️" : (isPreviewMode ? "👁️" : "🎓");

  var renderInfoRow = function(icon, label, value, dirAttr) {
    if (!value) return null;
    return React.createElement(
      "div",
      { className: "flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 text-xs" },
      React.createElement(
        "span",
        { className: "flex items-center gap-2 text-slate-500 dark:text-slate-400 font-semibold shrink-0" },
        React.createElement("span", null, icon),
        React.createElement("span", null, label)
      ),
      React.createElement(
        "span",
        {
          dir: dirAttr || "rtl",
          className: "font-bold text-slate-900 dark:text-white truncate text-left"
        },
        value
      )
    );
  };

  return React.createElement(
    "div",
    {
      onClick: onClose,
      className: "fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
    },
    React.createElement(
      "div",
      {
        onClick: function(e) { e.stopPropagation(); },
        className: "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-5 text-right font-cairo"
      },
      // رأس البطاقة
      React.createElement(
        "div",
        { className: "flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3.5" },
        React.createElement(
          "div",
          { className: "flex items-center gap-3 min-w-0" },
          React.createElement(
            "div",
            {
              className: "w-11 h-11 rounded-2xl flex items-center justify-center text-xl shrink-0 border " +
                (isAdmin
                  ? "bg-purple-50 dark:bg-purple-950/50 border-purple-200 dark:border-purple-800"
                  : isPreviewMode
                    ? "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800"
                    : "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800")
            },
            roleIcon
          ),
          React.createElement(
            "div",
            { className: "min-w-0" },
            React.createElement("h3", { className: "text-base font-extrabold text-slate-900 dark:text-white truncate" }, currentUser.fullName || "الحساب الحالي"),
            React.createElement(
              "span",
              {
                className: "inline-block mt-0.5 text-[11px] px-2 py-0.5 rounded-full font-bold " +
                  (isAdmin
                    ? "bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300"
                    : isPreviewMode
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
                      : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300")
              },
              roleLabel
            )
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

      // تفاصيل الحساب
      (function() {
        var membership = window.APP_UTILS && window.APP_UTILS.getUserMembershipDates
          ? window.APP_UTILS.getUserMembershipDates(currentUser)
          : null;
        var joinDateVal = "";
        if (membership) {
          var dateStr = membership.approvedText || membership.registeredText;
          if (dateStr) {
            joinDateVal = dateStr + (membership.tenureText ? (" (" + membership.tenureText + ")") : "");
          } else if (membership.tenureText) {
            joinDateVal = membership.tenureText;
          }
        }
        return React.createElement(
          "div",
          { className: "space-y-2" },
          renderInfoRow("📧", "البريد الإلكتروني", currentUser.email, "ltr"),
          joinDateVal && renderInfoRow("🗓️", isAdmin ? "تاريخ الانضمام" : "تاريخ اعتماد الحساب", joinDateVal),
          currentUser.studyType && renderInfoRow("📚", "البرنامج الدراسي", currentUser.studyType + (currentUser.studyYear ? (" • " + currentUser.studyYear) : "")),
          currentUser.church && currentUser.church !== "غير محدد" && renderInfoRow("⛪", "الكنيسة", currentUser.church),
          currentUser.diocese && currentUser.diocese !== "غير محدد" && renderInfoRow("📍", "الإيبارشية", currentUser.diocese),
          currentUser.governorate && renderInfoRow("🗺️", "المحافظة", currentUser.governorate),

          // حالة إشعارات هذا الجهاز
          React.createElement(
            "div",
            { className: "flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 text-xs" },
            React.createElement(
              "span",
              { className: "flex items-center gap-2 text-slate-500 dark:text-slate-400 font-semibold" },
              React.createElement("span", null, "🔔"),
              React.createElement("span", null, "إشعارات هذا الجهاز")
            ),
            hasNotificationPermission
              ? React.createElement("span", { className: "font-bold text-emerald-600 dark:text-emerald-400" }, "مفعّلة ✓")
              : React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() {
                      onClose();
                      if (onToggleNotification) onToggleNotification();
                    },
                    className: "px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer transition"
                  },
                  "تفعيل الآن"
                )
          )
        );
      })(),

      // زر تقييم المنصة وتحديث الرأي
      onOpenAppRating && React.createElement(
        "button",
        {
          type: "button",
          onClick: function() {
            onClose();
            onOpenAppRating();
          },
          className: "w-full py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
        },
        React.createElement("span", null, "⭐"),
        React.createElement("span", null, currentUser.appRatingStatus === "rated" ? "تحديث تقييمك للمنصة" : "قيّم المنصة الآن")
      ),

      // أزرار الإجراءات الواضحة
      React.createElement(
        "div",
        { className: "grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800" },
        React.createElement(
          "button",
          {
            type: "button",
            onClick: function() {
              onClose();
              if (onOpenAuth) onOpenAuth();
            },
            className: "py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
          },
          React.createElement("span", null, "🔄"),
          React.createElement("span", null, "تبديل الحساب")
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: function() {
              onClose();
              if (onLogout) onLogout();
            },
            className: "py-2.5 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
          },
          React.createElement("span", null, "🚪"),
          React.createElement("span", null, "تسجيل الخروج")
        )
      )
    )
  );
};
