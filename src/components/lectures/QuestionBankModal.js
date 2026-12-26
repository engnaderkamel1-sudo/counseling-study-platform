// نافذة بنك الأسئلة المجمع وطباعة PDF بدون استهلاك إضافي لباقة Vercel
// تعتمد بالكامل على ملف JSON موحد على Google Drive عبر Apps Script مع كاش محلي ذكي وطباعة المتصفح window.print()
window.QuestionBankModal = function(props) {
  var isOpen = props.isOpen;
  var onClose = props.onClose;
  var lectures = Array.isArray(props.lectures) ? props.lectures : [];
  var isAdmin = Boolean(props.isAdmin);
  var cloud = window.CloudSyncService;
  var utils = window.APP_UTILS || {};

  var CACHE_KEY = "counsel_question_bank_cache_v1";
  var LETTERS = ["أ", "ب", "ج", "د", "هـ", "و"];

  var [loading, setLoading] = React.useState(false);
  var [errorMsg, setErrorMsg] = React.useState("");
  var [bankData, setBankData] = React.useState(null);
  var [meta, setMeta] = React.useState(null);
  var [sourceLabel, setSourceLabel] = React.useState("");

  // الفلاتر وإعدادات الطباعة
  var [selectedSubject, setSelectedSubject] = React.useState("الكل");
  var [searchText, setSearchText] = React.useState("");
  var [selectedIds, setSelectedIds] = React.useState({});
  var [includeDrafts, setIncludeDrafts] = React.useState(false);
  var [printMode, setPrintMode] = React.useState("study"); // "study" | "exam"
  var [showExplanation, setShowExplanation] = React.useState(true);
  var [showQuote, setShowQuote] = React.useState(true);
  var [showTimestamp, setShowTimestamp] = React.useState(true);
  var [showAnswerKey, setShowAnswerKey] = React.useState(true);
  var [showLecturePicker, setShowLecturePicker] = React.useState(false);

  // حالة إعادة التجميع للمشرف
  var [isRebuilding, setIsRebuilding] = React.useState(false);
  var [rebuildProgress, setRebuildProgress] = React.useState("");

  // تفعيل كل المحاضرات عند تحميل البيانات
  var applyDefaultSelection = function(data) {
    if (!data || !Array.isArray(data.lectures)) return;
    var map = {};
    data.lectures.forEach(function(l) {
      if (l && l.id) map[l.id] = true;
    });
    setSelectedIds(map);
  };

  var loadBank = React.useCallback(function(forceRefresh) {
    if (!cloud || typeof cloud.fetchQuestionBankMeta !== "function") {
      setErrorMsg("خدمة بنك الأسئلة غير متاحة حالياً.");
      return;
    }
    setLoading(true);
    setErrorMsg("");

    var cached = null;
    try {
      cached = utils.getLocal ? utils.getLocal(CACHE_KEY, null) : JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    } catch (e) { cached = null; }

    cloud.fetchQuestionBankMeta().then(function(remoteMeta) {
      if (!remoteMeta || !remoteMeta.fileId) {
        if (cached && Array.isArray(cached.lectures) && cached.lectures.length > 0) {
          setBankData(cached);
          applyDefaultSelection(cached);
          setSourceLabel("نسخة محفوظة محلياً");
          setLoading(false);
          return;
        }
        setErrorMsg("لم يتم تجهيز ملف بنك الأسئلة المجمع على جوجل درايف بعد.");
        setLoading(false);
        return;
      }

      setMeta(remoteMeta);

      // استخدام الكاش المحلي الفوري إذا كان محدثاً (صفر طلبات على Drive وVercel)
      if (
        !forceRefresh &&
        cached &&
        Array.isArray(cached.lectures) &&
        cached.lectures.length > 0 &&
        Number(cached.updatedAt || 0) === Number(remoteMeta.updatedAt || 0)
      ) {
        setBankData(cached);
        applyDefaultSelection(cached);
        setSourceLabel("محمّل فوراً من الذاكرة المحلية");
        setLoading(false);
        return;
      }

      // جلب الملف الموحد الواحد مباشرة من Google Drive عبر Apps Script (صفر استهلاك لـ Vercel)
      return cloud.fetchQuestionBankFromDrive(remoteMeta.fileId).then(function(driveBank) {
        if (!driveBank || !Array.isArray(driveBank.lectures)) {
          throw new Error("تعذر قراءة بيانات بنك الأسئلة من جوجل درايف.");
        }
        var stamped = Object.assign({}, driveBank, {
          updatedAt: Number(remoteMeta.updatedAt || driveBank.updatedAt || 0)
        });
        try {
          if (utils.setLocal) utils.setLocal(CACHE_KEY, stamped);
          else localStorage.setItem(CACHE_KEY, JSON.stringify(stamped));
        } catch (storageErr) {
          // تجاهل امتلاء الذاكرة المحلية بأمان
        }
        setBankData(stamped);
        applyDefaultSelection(stamped);
        setSourceLabel("ملف موحد مباشر من جوجل درايف");
        setLoading(false);
      });
    }).catch(function(err) {
      if (cached && Array.isArray(cached.lectures) && cached.lectures.length > 0) {
        setBankData(cached);
        applyDefaultSelection(cached);
        setSourceLabel("نسخة محلية (تعذر التحديث الآن)");
        setLoading(false);
        return;
      }
      setErrorMsg((err && err.message) ? err.message : "تعذر تحميل بنك الأسئلة حالياً.");
      setLoading(false);
    });
  }, []);

  React.useEffect(function() {
    if (!isOpen) return;
    if (!bankData) {
      loadBank(false);
    }
  }, [isOpen]);

  // إزالة كلاس الطباعة تلقائياً عند إغلاق النافذة
  React.useEffect(function() {
    var cleanup = function() {
      if (document && document.body) {
        document.body.classList.remove("printing-question-bank");
      }
    };
    window.addEventListener("afterprint", cleanup);
    return function() {
      cleanup();
      window.removeEventListener("afterprint", cleanup);
    };
  }, []);

  if (!isOpen) return null;

  var allBankLectures = (bankData && Array.isArray(bankData.lectures)) ? bankData.lectures : [];

  // تصفية المسودات للطلاب
  var accessibleLectures = allBankLectures.filter(function(l) {
    if (isAdmin && includeDrafts) return true;
    return l.isPublished !== false;
  });

  // قائمة المواد المتاحة
  var subjectsList = ["الكل"];
  accessibleLectures.forEach(function(l) {
    var s = (l.subject || "عام").trim();
    if (s && subjectsList.indexOf(s) === -1) subjectsList.push(s);
  });

  // المحاضرات المطابقة للمادة المختارة
  var subjectFilteredLectures = accessibleLectures.filter(function(l) {
    if (selectedSubject === "الكل") return true;
    return (l.subject || "عام").trim() === selectedSubject;
  });

  // المحاضرات المختارة فعلياً + البحث النصي
  var normalizedQuery = (searchText || "").trim().toLowerCase();
  var displayLectures = [];
  var totalDisplayedQuestions = 0;

  subjectFilteredLectures.forEach(function(lec) {
    if (selectedIds[lec.id] === false) return;
    var qs = Array.isArray(lec.questions) ? lec.questions : [];
    if (normalizedQuery) {
      qs = qs.filter(function(q) {
        var hay = [
          q.question || "",
          (q.options || []).join(" "),
          q.explanation || "",
          q.sourceQuote || "",
          lec.title || "",
          lec.subject || ""
        ].join(" ").toLowerCase();
        return hay.indexOf(normalizedQuery) !== -1;
      });
    }
    if (qs.length > 0) {
      displayLectures.push(Object.assign({}, lec, { filteredQuestions: qs }));
      totalDisplayedQuestions += qs.length;
    }
  });

  var handleToggleAllInSubject = function(val) {
    setSelectedIds(function(prev) {
      var next = Object.assign({}, prev);
      subjectFilteredLectures.forEach(function(l) { next[l.id] = val; });
      return next;
    });
  };

  var handleToggleLecture = function(id) {
    setSelectedIds(function(prev) {
      var next = Object.assign({}, prev);
      next[id] = prev[id] === false ? true : false;
      return next;
    });
  };

  var handlePrintPdf = function() {
    if (totalDisplayedQuestions === 0) return;
    document.body.classList.add("printing-question-bank");
    setTimeout(function() {
      try {
        window.print();
      } catch (e) {
        document.body.classList.remove("printing-question-bank");
      }
      setTimeout(function() {
        document.body.classList.remove("printing-question-bank");
      }, 1500);
    }, 120);
  };

  var handleAdminRebuild = function() {
    if (!isAdmin || isRebuilding || !cloud || typeof cloud.rebuildQuestionBankOnDrive !== "function") return;
    setIsRebuilding(true);
    setErrorMsg("");
    setRebuildProgress("جاري فحص المحاضرات وتجهيز التجميع...");
    cloud.rebuildQuestionBankOnDrive(lectures, function(done, total, title) {
      setRebuildProgress("جاري التجميع: " + done + " / " + total + (title ? (" — " + title) : ""));
    }).then(function(result) {
      setMeta(result.meta);
      setBankData(result.bank);
      applyDefaultSelection(result.bank);
      try {
        if (utils.setLocal) utils.setLocal(CACHE_KEY, result.bank);
        else localStorage.setItem(CACHE_KEY, JSON.stringify(result.bank));
      } catch (e) {}
      setSourceLabel("تم التحديث الآن وحُفظ في جوجل درايف");
      setRebuildProgress("تم تحديث بنك الأسئلة بنجاح (" + result.bank.totalQuestions + " سؤالاً في " + result.bank.totalLectures + " محاضرة).");
      setIsRebuilding(false);
    }).catch(function(err) {
      setErrorMsg("تعذر تحديث ملف بنك الأسئلة: " + ((err && err.message) ? err.message : "خطأ غير متوقع"));
      setRebuildProgress("");
      setIsRebuilding(false);
    });
  };

  var formatDateArabic = function(ts) {
    if (!ts) return "";
    try {
      return new Date(Number(ts) * 1000).toLocaleDateString("ar-EG", {
        year: "numeric", month: "long", day: "numeric"
      });
    } catch (e) { return ""; }
  };

  var updatedDateStr = (meta && meta.updatedAt) ? formatDateArabic(meta.updatedAt) : ((bankData && bankData.updatedAt) ? formatDateArabic(bankData.updatedAt) : "");

  return React.createElement(
    "div",
    {
      id: "question-bank-overlay",
      className: "fixed inset-0 z-[100] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto",
      dir: "rtl"
    },
    React.createElement(
      "div",
      {
        id: "question-bank-print-root",
        className: "bg-white dark:bg-slate-900 w-full max-w-5xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[94vh] overflow-hidden"
      },
      // شريط العنوان (يُخفى أثناء الطباعة)
      React.createElement(
        "div",
        { className: "qb-no-print px-4 sm:px-6 py-4 bg-gradient-to-l from-emerald-700 via-teal-700 to-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0" },
        React.createElement(
          "div",
          { className: "flex items-center gap-3" },
          React.createElement("div", { className: "w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center text-xl" }, "📚"),
          React.createElement(
            "div",
            null,
            React.createElement("h3", { className: "text-base sm:text-lg font-black leading-tight" }, "بنك الأسئلة المجمع وطباعة PDF"),
            React.createElement(
              "p",
              { className: "text-[11px] sm:text-xs text-emerald-100/90 mt-0.5" },
              bankData
                ? (displayLectures.length + " محاضرة مختارة • " + totalDisplayedQuestions + " سؤال • " + sourceLabel + (updatedDateStr ? (" • " + updatedDateStr) : ""))
                : "ملف موحد مباشر من جوجل درايف (صفر استهلاك إضافي على الاستضافة)"
            )
          )
        ),
        React.createElement(
          "div",
          { className: "flex items-center gap-2" },
          isAdmin && React.createElement(
            "button",
            {
              type: "button",
              disabled: isRebuilding || loading,
              onClick: handleAdminRebuild,
              title: "إعادة تجميع الأسئلة من جوجل درايف وتحديث الملف الموحد",
              className: "px-3 py-2 rounded-xl text-xs font-bold bg-white/15 hover:bg-white/25 disabled:opacity-50 text-white border border-white/20 flex items-center gap-1.5 transition-all"
            },
            React.createElement("span", null, isRebuilding ? "⏳" : "🔄"),
            React.createElement("span", { className: "hidden sm:inline" }, isRebuilding ? "جاري التجميع..." : "تحديث البنك")
          ),
          React.createElement(
            "button",
            {
              type: "button",
              disabled: loading || totalDisplayedQuestions === 0,
              onClick: handlePrintPdf,
              className: "px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 shadow-sm flex items-center gap-1.5 transition-all"
            },
            React.createElement("span", null, "🖨️"),
            React.createElement("span", null, "طباعة / حفظ PDF")
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: onClose,
              className: "w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-lg font-bold transition-all"
            },
            "×"
          )
        )
      ),

      // أدوات الفلترة وإعدادات الطباعة (تُخفى أثناء الطباعة)
      React.createElement(
        "div",
        { className: "qb-no-print px-4 sm:px-6 py-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0" },
        // الصف الأول: المادة + البحث + وضع الطباعة
        React.createElement(
          "div",
          { className: "grid grid-cols-1 md:grid-cols-12 gap-2" },
          React.createElement(
            "select",
            {
              value: selectedSubject,
              onChange: function(e) { setSelectedSubject(e.target.value); },
              className: "md:col-span-3 px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
            },
            subjectsList.map(function(s) {
              return React.createElement("option", { key: s, value: s }, s === "الكل" ? "كل المواد" : s);
            })
          ),
          React.createElement(
            "input",
            {
              type: "text",
              value: searchText,
              onChange: function(e) { setSearchText(e.target.value); },
              placeholder: "ابحث داخل الأسئلة أو الإجابات أو اسم المحاضرة...",
              className: "md:col-span-5 px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
            }
          ),
          React.createElement(
            "div",
            { className: "md:col-span-4 flex bg-slate-200/80 dark:bg-slate-800 p-1 rounded-xl gap-1" },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setPrintMode("study"); },
                className: "flex-1 py-1.5 rounded-lg text-[11px] font-black transition-all " +
                  (printMode === "study" ? "bg-emerald-600 text-white shadow-xs" : "text-slate-600 dark:text-slate-300")
              },
              "✅ وضع المذاكرة"
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setPrintMode("exam"); },
                className: "flex-1 py-1.5 rounded-lg text-[11px] font-black transition-all " +
                  (printMode === "exam" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 dark:text-slate-300")
              },
              "📝 وضع الاختبار"
            )
          )
        ),

        // الصف الثاني: خيارات إظهار/إخفاء + اختيار المحاضرات + رابط الدرايف
        React.createElement(
          "div",
          { className: "flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] font-bold text-slate-700 dark:text-slate-300" },
          printMode === "study" && React.createElement(
            "label",
            { className: "flex items-center gap-1.5 cursor-pointer" },
            React.createElement("input", { type: "checkbox", checked: showExplanation, onChange: function(e) { setShowExplanation(e.target.checked); }, className: "accent-emerald-600" }),
            "التفسير"
          ),
          printMode === "study" && React.createElement(
            "label",
            { className: "flex items-center gap-1.5 cursor-pointer" },
            React.createElement("input", { type: "checkbox", checked: showQuote, onChange: function(e) { setShowQuote(e.target.checked); }, className: "accent-emerald-600" }),
            "الاقتباس الموثق"
          ),
          printMode === "study" && React.createElement(
            "label",
            { className: "flex items-center gap-1.5 cursor-pointer" },
            React.createElement("input", { type: "checkbox", checked: showTimestamp, onChange: function(e) { setShowTimestamp(e.target.checked); }, className: "accent-emerald-600" }),
            "التوقيت"
          ),
          printMode === "exam" && React.createElement(
            "label",
            { className: "flex items-center gap-1.5 cursor-pointer" },
            React.createElement("input", { type: "checkbox", checked: showAnswerKey, onChange: function(e) { setShowAnswerKey(e.target.checked); }, className: "accent-indigo-600" }),
            "إرفاق جدول نموذج الإجابات في نهاية الملف"
          ),
          isAdmin && React.createElement(
            "label",
            { className: "flex items-center gap-1.5 cursor-pointer text-amber-700 dark:text-amber-300" },
            React.createElement("input", { type: "checkbox", checked: includeDrafts, onChange: function(e) { setIncludeDrafts(e.target.checked); }, className: "accent-amber-600" }),
            "تضمين المسودات"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setShowLecturePicker(!showLecturePicker); },
              className: "px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition-all"
            },
            (showLecturePicker ? "▲ إخفاء " : "▼ اختيار ") + "محاضرات محددة (" + subjectFilteredLectures.filter(function(l) { return selectedIds[l.id] !== false; }).length + "/" + subjectFilteredLectures.length + ")"
          ),
          meta && meta.fileUrl && React.createElement(
            "a",
            {
              href: meta.fileUrl,
              target: "_blank",
              rel: "noopener noreferrer",
              className: "text-emerald-700 dark:text-emerald-400 hover:underline mr-auto"
            },
            "📂 ملف جوجل درايف"
          )
        ),

        // قائمة اختيار محاضرات محددة
        showLecturePicker && React.createElement(
          "div",
          { className: "p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2 max-h-44 overflow-y-auto" },
          React.createElement(
            "div",
            { className: "flex items-center gap-2 text-[11px]" },
            React.createElement(
              "button",
              { type: "button", onClick: function() { handleToggleAllInSubject(true); }, className: "px-2 py-1 rounded bg-emerald-50 text-emerald-700 font-bold" },
              "تحديد الكل"
            ),
            React.createElement(
              "button",
              { type: "button", onClick: function() { handleToggleAllInSubject(false); }, className: "px-2 py-1 rounded bg-slate-100 text-slate-600 font-bold" },
              "إلغاء الكل"
            )
          ),
          React.createElement(
            "div",
            { className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5" },
            subjectFilteredLectures.map(function(l) {
              var checked = selectedIds[l.id] !== false;
              return React.createElement(
                "label",
                {
                  key: l.id,
                  className: "flex items-center gap-2 p-1.5 rounded-lg border text-[11px] cursor-pointer " +
                    (checked ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800" : "bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 opacity-70")
                },
                React.createElement("input", {
                  type: "checkbox",
                  checked: checked,
                  onChange: function() { handleToggleLecture(l.id); },
                  className: "accent-emerald-600 shrink-0"
                }),
                React.createElement("span", { className: "truncate font-bold text-slate-800 dark:text-slate-100" }, l.title),
                React.createElement("span", { className: "text-[10px] text-slate-400 shrink-0 mr-auto" }, "(" + (l.questions ? l.questions.length : 0) + ")")
              );
            })
          )
        ),

        rebuildProgress && React.createElement(
          "div",
          { className: "text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800" },
          rebuildProgress
        ),
        errorMsg && React.createElement(
          "div",
          { className: "text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2" },
          React.createElement("span", null, "⚠️ " + errorMsg),
          React.createElement(
            "button",
            { type: "button", onClick: function() { loadBank(true); }, className: "px-2.5 py-1 rounded bg-rose-600 text-white font-bold shrink-0" },
            "إعادة المحاولة"
          )
        )
      ),

      // محتوى بنك الأسئلة (قابل للتمرير على الشاشة وكامل أثناء طباعة PDF)
      React.createElement(
        "div",
        { id: "question-bank-scroll-body", className: "flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 bg-white dark:bg-slate-900" },
        // غلاف علوي يظهر في الطباعة PDF فقط
        React.createElement(
          "div",
          { className: "qb-print-only text-center border-b-2 border-slate-800 pb-4 mb-6" },
          React.createElement("h1", { className: "text-2xl font-black text-slate-900" }, "بنك الأسئلة المجمع — معهد المشورة"),
          React.createElement(
            "p",
            { className: "text-sm text-slate-700 mt-1 font-bold" },
            (printMode === "study" ? "نسخة المذاكرة المحلولة" : "نسخة الاختبار والتدريب الذاتي") +
            " • المادة: " + selectedSubject +
            " • " + displayLectures.length + " محاضرة" +
            " • " + totalDisplayedQuestions + " سؤال"
          ),
          React.createElement(
            "p",
            { className: "text-xs text-slate-500 mt-1" },
            "تاريخ الطباعة: " + new Date().toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" })
          )
        ),

        loading && React.createElement(
          "div",
          { className: "py-16 text-center space-y-3" },
          React.createElement("div", { className: "w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" }),
          React.createElement("p", { className: "text-sm font-bold text-slate-600 dark:text-slate-300" }, "جاري تحميل بنك الأسئلة المجمع من جوجل درايف...")
        ),

        !loading && displayLectures.length === 0 && !errorMsg && React.createElement(
          "div",
          { className: "py-16 text-center text-slate-500 dark:text-slate-400 text-sm font-bold" },
          "لا توجد أسئلة مطابقة للتصفية الحالية."
        ),

        !loading && displayLectures.map(function(lec, lecIdx) {
          var qs = lec.filteredQuestions || [];
          return React.createElement(
            "section",
            { key: lec.id, className: "qb-lecture-section space-y-3" },
            React.createElement(
              "div",
              { className: "qb-lecture-header flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-emerald-600/80 dark:border-emerald-500/60" },
              React.createElement(
                "div",
                null,
                React.createElement(
                  "h2",
                  { className: "text-sm sm:text-base font-black text-slate-900 dark:text-white" },
                  (lecIdx + 1) + ". " + lec.title
                ),
                React.createElement(
                  "p",
                  { className: "text-[11px] text-slate-500 dark:text-slate-400 font-bold" },
                  (lec.subject || "عام") +
                  (lec.speaker ? (" • " + lec.speaker) : "") +
                  (lec.date ? (" • " + lec.date) : "")
                )
              ),
              React.createElement(
                "span",
                { className: "px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800" },
                qs.length + " سؤال"
              )
            ),
            React.createElement(
              "div",
              { className: "space-y-3" },
              qs.map(function(q, qIdx) {
                return React.createElement(
                  "article",
                  {
                    key: q.id || (lec.id + "-" + qIdx),
                    className: "qb-question-card p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 space-y-2.5"
                  },
                  React.createElement(
                    "div",
                    { className: "flex items-start gap-2" },
                    React.createElement(
                      "span",
                      { className: "px-2 py-0.5 rounded-lg text-[11px] font-black bg-slate-900 text-white dark:bg-emerald-600 shrink-0 mt-0.5" },
                      "س" + (qIdx + 1)
                    ),
                    React.createElement(
                      "h4",
                      { className: "text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 leading-relaxed flex-1" },
                      q.question
                    )
                  ),
                  React.createElement(
                    "div",
                    { className: "grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1" },
                    (q.options || []).map(function(opt, optIdx) {
                      var isCorrect = printMode === "study" && optIdx === q.correctAnswerIndex;
                      var letter = LETTERS[optIdx] || String(optIdx + 1);
                      return React.createElement(
                        "div",
                        {
                          key: optIdx,
                          className: "px-2.5 py-1.5 rounded-lg border text-xs flex items-start gap-2 " +
                            (isCorrect
                              ? "qb-correct-option bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-black"
                              : "bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300")
                        },
                        React.createElement(
                          "span",
                          { className: "w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 border " +
                            (isCorrect ? "bg-emerald-600 text-white border-emerald-600" : "border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300") },
                          isCorrect ? "✓" : letter
                        ),
                        React.createElement("span", { className: "leading-snug flex-1" }, opt)
                      );
                    })
                  ),
                  printMode === "study" && showExplanation && q.explanation && React.createElement(
                    "div",
                    { className: "text-[11px] sm:text-xs text-slate-700 dark:text-slate-300 bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 rounded-lg px-3 py-2 leading-relaxed" },
                    React.createElement("strong", { className: "text-sky-800 dark:text-sky-300" }, "💡 التفسير: "),
                    q.explanation
                  ),
                  printMode === "study" && ((showQuote && q.sourceQuote) || (showTimestamp && q.timestamp)) && React.createElement(
                    "div",
                    { className: "text-[11px] text-amber-900 dark:text-amber-200 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-3 py-1.5 flex flex-wrap items-center gap-2" },
                    showTimestamp && q.timestamp && React.createElement(
                      "span",
                      { className: "font-mono font-black px-1.5 py-0.5 rounded bg-amber-200/80 dark:bg-amber-900 text-amber-950 dark:text-amber-100" },
                      "⏱ " + q.timestamp
                    ),
                    showQuote && q.sourceQuote && React.createElement(
                      "span",
                      { className: "leading-snug" },
                      "«" + q.sourceQuote + "»"
                    )
                  )
                );
              })
            )
          );
        }),

        // جدول نموذج الإجابات في نهاية الملف لوضع الاختبار
        !loading && printMode === "exam" && showAnswerKey && displayLectures.length > 0 && React.createElement(
          "section",
          { className: "qb-answer-key pt-6 border-t-2 border-slate-800 dark:border-slate-500 space-y-4" },
          React.createElement(
            "h2",
            { className: "text-base sm:text-lg font-black text-slate-900 dark:text-white text-center" },
            "🔑 نموذج الإجابات الصحيحة"
          ),
          displayLectures.map(function(lec, lecIdx) {
            var qs = lec.filteredQuestions || [];
            return React.createElement(
              "div",
              { key: "ak-" + lec.id, className: "qb-question-card border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden" },
              React.createElement(
                "div",
                { className: "px-3 py-2 bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-slate-100" },
                (lecIdx + 1) + ". " + lec.title
              ),
              React.createElement(
                "div",
                { className: "p-2.5 flex flex-wrap gap-2" },
                qs.map(function(q, qIdx) {
                  var letter = LETTERS[q.correctAnswerIndex] || String(q.correctAnswerIndex + 1);
                  return React.createElement(
                    "span",
                    {
                      key: "aki-" + qIdx,
                      className: "px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-800 dark:text-slate-200"
                    },
                    "س" + (qIdx + 1) + ": ",
                    React.createElement("strong", { className: "text-emerald-700 dark:text-emerald-400" }, letter)
                  );
                })
              )
            );
          })
        )
      )
    )
  );
};
