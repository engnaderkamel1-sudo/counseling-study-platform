// بطاقة التقييم الجانبية الذكية للمنصة (تظهر بهدوء دون تغطية المحتوى)
window.AppRatingWidget = function(props) {
  var isOpen = !!props.isOpen;
  var isPageMode = !!props.isPageMode;
  var isReRating = !!props.isReRating;
  var currentUser = props.currentUser || {};
  var usageMinutes = Number(props.usageMinutes || 0);
  var loginCount = Number(props.loginCount || 0);
  var hasFloatingAudio = !!props.hasFloatingAudio;
  var onDismiss = props.onDismiss;
  var onSubmitted = props.onSubmitted;

  var [step, setStep] = React.useState(1);
  var [stars, setStars] = React.useState(0);
  var [hoverStars, setHoverStars] = React.useState(0);
  var [selectedParts, setSelectedParts] = React.useState([]);
  var [comment, setComment] = React.useState("");
  var [isSubmitting, setIsSubmitting] = React.useState(false);
  var [errorMsg, setErrorMsg] = React.useState("");

  React.useEffect(function() {
    if (isOpen) {
      setStep(1);
      setStars(0);
      setHoverStars(0);
      setSelectedParts([]);
      setComment("");
      setIsSubmitting(false);
      setErrorMsg("");
    }
  }, [isOpen, isReRating]);

  if (!isOpen && !isPageMode) return null;

  var POSITIVE_PARTS = [
    "التطبيق كله ممتاز",
    "المحاضرات والتسجيلات",
    "الكتب والقارئ التفاعلي",
    "الملخصات والحوار الصوتي",
    "المساعد الدراسي والاختبارات",
    "المذكرات وجدول المذاكرة"
  ];

  var NEGATIVE_PARTS = [
    "التجربة العامة وسرعة التطبيق",
    "المحاضرات والتسجيلات",
    "الكتب والقارئ التفاعلي",
    "الملخصات والحوار الصوتي",
    "المساعد الدراسي والاختبارات",
    "المذكرات وجدول المذاكرة"
  ];

  var FACE_OPTIONS = [
    { value: 1, face: "😢", label: "حزين جداً — غير راضٍ أبداً", tone: "rose" },
    { value: 2, face: "😕", label: "غير راضٍ — يحتاج تحسين", tone: "rose" },
    { value: 3, face: "😐", label: "عادي — جيد بملاحظات", tone: "amber" },
    { value: 4, face: "😊", label: "جيد جداً وأعجبني", tone: "emerald" },
    { value: 5, face: "🤩", label: "ممتاز وسعيد جداً!", tone: "emerald" }
  ];

  var STAR_LABELS = {
    1: "حزين جداً — غير راضٍ أبداً",
    2: "غير راضٍ — يحتاج لتحسين",
    3: "عادي — جيد بملاحظات",
    4: "سعيد — جيد جداً وأعجبني",
    5: "سعيد جداً — ممتاز ورائع!"
  };

  var detectDeviceLabel = function() {
    var ua = (typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "";
    if (/android|iphone|ipad|ipod|mobile/i.test(ua)) return "هاتف";
    return "كمبيوتر";
  };

  var togglePart = function(part) {
    setSelectedParts(function(prev) {
      if (prev.indexOf(part) !== -1) {
        return prev.filter(function(item) { return item !== part; });
      }
      return prev.concat([part]);
    });
  };

  var handleSelectStars = function(count) {
    var prevWasPos = stars >= 4;
    var nextIsPos = count >= 4;
    if (stars === 0 || prevWasPos !== nextIsPos) {
      setSelectedParts([]);
    }
    setStars(count);
    setErrorMsg("");
  };

  var handleSubmit = async function() {
    if (isSubmitting) return;
    var trimmed = (comment || "").trim();
    var isLow = stars <= 3;
    if (isLow && trimmed.length < 10) {
      setErrorMsg("يرجى كتابة 10 أحرف على الأقل لتوضيح ما لم يعجبك.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");

    try {
      var userId = currentUser.id || "";
      var userEmail = (currentUser.email || "").toLowerCase().trim();
      var prevStars = null;

      try {
        var metaKey = "counsel_rating_meta_" + (userId || userEmail || "guest");
        var rawMeta = localStorage.getItem(metaKey);
        if (rawMeta) {
          var parsedMeta = JSON.parse(rawMeta);
          if (parsedMeta && parsedMeta.lastStars) prevStars = parsedMeta.lastStars;
        }
      } catch (eMeta) {}
      if (!prevStars && currentUser.appRatingStars) {
        prevStars = Number(currentUser.appRatingStars);
      }

      var docId = "rate_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6);
      var payload = {
        id: docId,
        type: "app_rating",
        status: "rated",
        stars: stars,
        selectedParts: selectedParts.slice(),
        userDescription: trimmed,
        previousStars: prevStars || null,
        isReRating: !!(isReRating || prevStars),
        usageMinutes: Math.round(usageMinutes),
        loginCount: Math.round(loginCount),
        deviceType: detectDeviceLabel(),
        page: "تقييم المنصة",
        category: selectedParts.length > 0 ? selectedParts.join("، ") : "تقييم عام",
        senderName: currentUser.fullName || "دارس غير مسجل",
        senderPhone: currentUser.phone || currentUser.whatsapp || "-",
        senderEmail: userEmail,
        senderId: userId,
        createdAtClient: new Date().toISOString()
      };

      if (window.db) {
        await window.db.collection("error_reports").doc(docId).set(
          Object.assign({}, payload, {
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
          })
        );
      } else {
        throw new Error("قاعدة البيانات غير متصلة حالياً");
      }

      // تحديث بيانات حالة التقييم في حساب الدارس سحابياً
      if (userId && window.db) {
        try {
          await window.db.collection("users").doc(userId).set({
            appRatingStatus: "rated",
            appRatingStars: stars,
            appRatingLastAt: new Date().toISOString(),
            appRatingCount: firebase.firestore.FieldValue.increment(1)
          }, { merge: true });
        } catch (uErr) {
          console.warn("User rating metadata update note:", uErr);
        }
      }

      // إشعار لطيف للأدمن بالتقييم الجديد
      try {
        if (window.NotificationService && typeof window.NotificationService.notifyAdminNewAppRating === "function") {
          window.NotificationService.notifyAdminNewAppRating(payload);
        }
      } catch (nErr) {}

      setStep(3);
      if (typeof onSubmitted === "function") {
        onSubmitted(stars, payload);
      }
    } catch (err) {
      setErrorMsg("تعذر إرسال التقييم حالياً، يرجى المحاولة بعد قليل.");
    } finally {
      setIsSubmitting(false);
    }
  };

  var bottomClass = hasFloatingAudio ? "bottom-36 md:bottom-6" : "bottom-20 md:bottom-6";
  var containerClass = isPageMode
    ? "max-w-lg mx-auto my-4 sm:my-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-emerald-500 rounded-3xl p-5 sm:p-6 shadow-sm font-cairo animate-fade-in"
    : ("fixed " + bottomClass + " left-3 right-3 sm:right-auto sm:left-5 sm:w-[22rem] z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-emerald-500 rounded-2xl p-4 shadow-2xl font-cairo animate-fade-in");
  var activeDisplayStars = hoverStars || stars;
  var isPositive = stars >= 4;
  var trimmedLen = (comment || "").trim().length;
  var canSubmit = stars > 0 && (isPositive || trimmedLen >= 10) && !isSubmitting;

  return React.createElement(
    "div",
    {
      dir: "rtl",
      className: containerClass
    },

    // واجهة التقييم الموحدة: الوجوه المرقمة تظل ظاهرة دائماً حتى الإرسال
    step !== 3 && React.createElement(
      "div",
      { className: "space-y-3" },
      React.createElement(
        "div",
        { className: "flex items-start justify-between gap-2" },
        React.createElement(
          "div",
          null,
          React.createElement("h4", { className: (isPageMode ? "text-lg " : "text-sm ") + "font-extrabold text-slate-900 dark:text-white leading-snug" }, isReRating ? "تحديث تقييمك للمنصة" : (isPageMode ? "تقييم المنصة" : "رأيك يهمنا جداً")),
          React.createElement("p", { className: (isPageMode ? "text-xs " : "text-[11.5px] ") + "text-slate-500 dark:text-slate-400 mt-0.5" }, isReRating ? "هل تغيرت تجربتك بعد التحديثات؟ شاركنا رأيك الجديد" : "اختر الوجه المعبر عن تجربتك من 1 إلى 5"),
          (isPageMode && currentUser && currentUser.appRatingStars) ? React.createElement(
            "span",
            { className: "inline-block mt-2 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800" },
            "تقييمك المسجل سابقاً: " + currentUser.appRatingStars + " من 5"
          ) : null
        ),
        !isPageMode && React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { if (onDismiss) onDismiss(false); },
            title: "إغلاق",
            className: "w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center text-xs font-bold shrink-0 cursor-pointer"
          },
          "✕"
        )
      ),

      // صف الوجوه التعبيرية الخمسة مع الأرقام أسفل كل وجه (من حزين جداً 1 إلى سعيد جداً 5)
      React.createElement(
        "div",
        { className: "grid grid-cols-5 gap-1.5 pt-1" },
        FACE_OPTIONS.map(function(opt) {
          var isSelected = stars === opt.value;
          var isHovered = hoverStars === opt.value;
          var toneSelected = opt.tone === "emerald"
            ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/30 scale-105 shadow-sm"
            : (opt.tone === "amber"
                ? "bg-amber-50 dark:bg-amber-950/60 border-amber-500 text-amber-700 dark:text-amber-300 ring-2 ring-amber-500/30 scale-105 shadow-sm"
                : "bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-700 dark:text-rose-300 ring-2 ring-rose-500/30 scale-105 shadow-sm");
          var idleCls = isHovered
            ? "bg-slate-100 dark:bg-slate-800 border-slate-400 dark:border-slate-500 text-slate-800 dark:text-white scale-105"
            : (stars > 0
                ? "bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/70 text-slate-400 opacity-70 hover:opacity-100"
                : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400");

          return React.createElement(
            "button",
            {
              key: opt.value,
              type: "button",
              onMouseEnter: function() { setHoverStars(opt.value); },
              onMouseLeave: function() { setHoverStars(0); },
              onClick: function() { handleSelectStars(opt.value); },
              className: "flex flex-col items-center justify-center py-2 px-1 rounded-xl border transition-all cursor-pointer active:scale-95 " + (isSelected ? toneSelected : idleCls)
            },
            React.createElement("span", { className: "text-2xl leading-none" }, opt.face),
            React.createElement("span", { className: "text-[11px] font-black mt-1 leading-none" }, opt.value)
          );
        })
      ),

      React.createElement(
        "div",
        {
          className: "text-center text-xs font-bold min-h-[18px] " +
            (activeDisplayStars >= 4
              ? "text-emerald-600 dark:text-emerald-400"
              : (activeDisplayStars === 3
                  ? "text-amber-600 dark:text-amber-400"
                  : (activeDisplayStars > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400")))
        },
        activeDisplayStars > 0
          ? (activeDisplayStars + " من 5 — " + STAR_LABELS[activeDisplayStars])
          : "اضغط على الوجه المناسب لتقييمك"
      ),

      // قبل اختيار أي وجه: شريط التأجيل الهادئ
      stars === 0 && React.createElement(
        "div",
        { className: "flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800" },
        !isPageMode ? React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { if (onDismiss) onDismiss(true); },
            className: "text-[11.5px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          },
          "ربما لاحقاً"
        ) : React.createElement("span", null),
        React.createElement("span", { className: "text-[10.5px] text-slate-400" }, "تقييم خاص بالإدارة فقط")
      ),

      // بعد اختيار الوجه: يظهر اختيار الأجزاء وخانة الكتابة أسفل الوجوه مباشرة دون إخفائها
      stars > 0 && React.createElement(
        "div",
        { className: "space-y-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 animate-fade-in" },
        React.createElement(
          "div",
          { className: "text-[13px] font-extrabold text-slate-900 dark:text-white" },
          isPositive ? "ما أكثر شيء أعجبك في المنصة؟" : "ما أكثر شيء لم يعجبك أو أزعجك؟"
        ),

        React.createElement(
          "div",
          { className: "flex flex-wrap gap-1.5" },
          (isPositive ? POSITIVE_PARTS : NEGATIVE_PARTS).map(function(part) {
            var isSelected = selectedParts.indexOf(part) !== -1;
            var activeCls = isPositive
              ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-700 dark:text-rose-300";
            var idleCls = "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300";
            return React.createElement(
              "button",
              {
                key: part,
                type: "button",
                onClick: function() { togglePart(part); },
                className: "px-2.5 py-1 rounded-full border text-[11.5px] font-bold transition-all cursor-pointer " + (isSelected ? activeCls : idleCls)
              },
              part
            );
          })
        ),

        React.createElement("textarea", {
          rows: 2,
          value: comment,
          onChange: function(e) { setComment(e.target.value); setErrorMsg(""); },
          placeholder: isPositive
            ? "ما الحاجات التي تتمنى تطويرها أو إضافتها مستقبلاً؟ (اختياري)"
            : "أخبرنا باختصار ما الذي لم يعجبك لنتمكن من إصلاحه فوراً...",
          className: "w-full rounded-xl border p-2.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 " +
            (!isPositive && trimmedLen < 10
              ? "border-amber-400 dark:border-amber-500 focus:ring-amber-400/40"
              : "border-slate-200 dark:border-slate-700 focus:ring-emerald-500/40")
        }),

        React.createElement(
          "div",
          { className: "flex items-center justify-between text-[11px]" },
          isPositive
            ? React.createElement("span", { className: "text-slate-400" }, "الكتابة اختيارية تماماً")
            : (trimmedLen < 10
                ? React.createElement("span", { className: "text-amber-600 dark:text-amber-400 font-bold" }, "مطلوب توضيح السبب (10 أحرف على الأقل)")
                : React.createElement("span", { className: "text-emerald-600 dark:text-emerald-400 font-bold" }, "شكراً لتوضيحك، يمكنك الإرسال الآن")),
          !isPositive && React.createElement(
            "span",
            { className: trimmedLen < 10 ? "text-amber-600 dark:text-amber-400 font-bold" : "text-slate-400" },
            trimmedLen < 10 ? (trimmedLen + " / 10") : (trimmedLen + " حرف")
          )
        ),

        errorMsg && React.createElement(
          "div",
          { className: "text-[11px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg px-2.5 py-1.5" },
          errorMsg
        ),

        React.createElement(
          "div",
          { className: "flex items-center justify-between gap-2 pt-1" },
          !isPageMode && React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { if (onDismiss) onDismiss(false); },
              className: "text-[11.5px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-2 py-1 cursor-pointer"
            },
            "إلغاء"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              disabled: !canSubmit,
              onClick: handleSubmit,
              className: "flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition-all disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            },
            isSubmitting ? "جاري الإرسال..." : "إرسال التقييم"
          )
        )
      )
    ),

    // الخطوة الثالثة: رسالة الشكر
    step === 3 && React.createElement(
      "div",
      { className: "py-4 px-2 text-center space-y-2" },
      React.createElement("div", { className: "text-3xl" }, "💚"),
      React.createElement("h4", { className: "text-sm font-extrabold text-slate-900 dark:text-white" }, "شكراً لك يا " + (currentUser.fullName || "دارسنا العزيز") + "!"),
      React.createElement("p", { className: "text-xs text-slate-500 dark:text-slate-400" }, "وصل تقييمك بنجاح وسيساعدنا في تحسين المنصة باستمرار."),
      isPageMode && React.createElement(
        "button",
        {
          type: "button",
          onClick: function() { setStep(1); setStars(0); setSelectedParts([]); setComment(""); },
          className: "mt-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-all cursor-pointer"
        },
        "إرسال تقييم جديد"
      )
    )
  );
};
