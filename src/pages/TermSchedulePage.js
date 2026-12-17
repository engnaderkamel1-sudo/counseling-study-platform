// شاشة الجدول الرسمي لمحاضرات التيرم الأول 2026 - 2027 (الجدول التفاعلي + ملف PDF الأصلي)
window.TermSchedulePage = function(props) {
  var utils = window.APP_UTILS || {};
  var onOpenGuide = props.onOpenGuide;
  var onOpenLectures = props.onOpenLectures;

  var SCHEDULE_PDF_FILE_ID = "1VMEf7M67SCigE0L0WtD33d7Mkjgf6Ei9";
  var SCHEDULE_PDF_VIEW_URL = "https://drive.google.com/file/d/" + SCHEDULE_PDF_FILE_ID + "/view";
  var SCHEDULE_PDF_PREVIEW_URL = "https://drive.google.com/file/d/" + SCHEDULE_PDF_FILE_ID + "/preview";
  var SCHEDULE_PDF_DOWNLOAD_URL = "https://drive.google.com/uc?export=download&id=" + SCHEDULE_PDF_FILE_ID;

  var BYLAWS_PDF_FILE_ID = "1eKilNF6JDPHHMsrtemQW99onAf2wjOYW";
  var BYLAWS_PDF_PREVIEW_URL = "https://drive.google.com/file/d/" + BYLAWS_PDF_FILE_ID + "/preview";
  var BYLAWS_PDF_DOWNLOAD_URL = "https://drive.google.com/uc?export=download&id=" + BYLAWS_PDF_FILE_ID;

  var [activeView, setActiveView] = React.useState("table"); // "table" | "pdf" | "bylaws"
  var [subjectFilter, setSubjectFilter] = React.useState("الكل");

  var officialSubjects = [
    { name: "علم المشورة (أ)", icon: "🕊️", count: 5 },
    { name: "علم المشورة (ب)", icon: "🤝", count: 4 },
    { name: "النفس الإنسانية", icon: "🧠", count: 6 },
    { name: "الشخصية الإنسانية", icon: "👤", count: 4 },
    { name: "رؤية كتابية للجسد", icon: "📖", count: 5 }
  ];

  var rows = [
    { num: 1, date: "السبت 19 / 9 / 2026", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "الشخصية الإنسانية", title: "كلمة ترحيب بالدارسين / الاحتياجات النفسية", speaker: "نيافة الحبر الجليل الأنبا دانيال • د. مجدي اسحق" },
    { num: 2, date: "السبت 26 / 9 / 2026", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "علم المشورة (ب)", title: "ما هي المشورة؟ وأهدافها", speaker: "د. اميل جوزيف" },
    { num: 3, date: "الجمعة 2 / 10 / 2026", mode: "zoom", timeNote: "زووم: من 6 : 9 مساءً", subject: "رؤية كتابية للجسد", title: "الجسد 1", speaker: "د. عادل حليم" },
    { num: 4, date: "السبت 3 / 10 / 2026", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "علم المشورة (أ)", title: "العلاج النفسي الأرثوذكسي", speaker: "القمص / مكاريوس موريس" },
    { num: 5, date: "السبت 10 / 10 / 2026", mode: "zoom", timeNote: "زووم: 5:45 - 9 مساءً", subject: "علم المشورة (ب)", title: "ثماني أساسيات جوهرية للمشورة", speaker: "الأستاذ / فخري عازر" },
    { num: 6, date: "الجمعة 16 / 10 / 2026", mode: "zoom", timeNote: "زووم: من 6 : 9 مساءً", subject: "رؤية كتابية للجسد", title: "الجسد 2", speaker: "د. عادل حليم" },
    { num: 7, date: "السبت 17 / 10 / 2026", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "النفس الإنسانية", title: "النفس الإنسانية وتشريحها", speaker: "د. مايكل فيكتور" },
    { num: 8, date: "السبت 24 / 10 / 2026", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "الشخصية الإنسانية", title: "شخصيتك أعرفها طورها", speaker: "د. مجدي اسحق" },
    { num: 9, date: "الجمعة 30 / 10 / 2026", mode: "zoom", timeNote: "زووم: ظهراً من 12 : 3", subject: "علم المشورة (ب)", title: "العلاقة المشورية / اللائحة الخاصة بالمشيرين", speaker: "د. مارجو موريس" },
    { num: 10, date: "السبت 31 / 10 / 2026", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "النفس الإنسانية", title: "الحيل الدفاعية", speaker: "د. مايكل فيكتور" },
    { num: 11, date: "الجمعة 6 / 11 / 2026", mode: "zoom", timeNote: "زووم: من 6 : 9 مساءً", subject: "رؤية كتابية للجسد", title: "الجسد 3", speaker: "د. عادل حليم" },
    { num: 12, date: "السبت 7 / 11 / 2026", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "الشخصية الإنسانية", title: "الصورة الذاتية", speaker: "د. مجدي اسحق" },
    { num: 13, date: "السبت 14 / 11 / 2026", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "النفس الإنسانية", title: "كيف تنشأ الحالات النفسية / الاكتئاب", speaker: "د. اميل جوزيف" },
    { num: 14, date: "الجمعة 20 / 11 / 2026", mode: "zoom", timeNote: "زووم: من 6 : 9 مساءً", subject: "رؤية كتابية للجسد", title: "الجسد 4 (والجزء الثاني)", speaker: "د. عادل حليم" },
    { num: 15, date: "السبت 21 / 11 / 2026", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "علم المشورة (أ)", title: "دروس هامة في علم المشورة", speaker: "د. جورج نزيه" },
    { num: 16, date: "السبت 28 / 11 / 2026", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "النفس الإنسانية", title: "الاضطرابات الشخصية والنفسية", speaker: "م. مدحت فوزي" },
    { num: 17, date: "الجمعة 4 / 12 / 2026", mode: "zoom", timeNote: "زووم: من 6 : 9 مساءً", subject: "علم المشورة (أ)", title: "المشير الأعظم / معايير النضج النفسي", speaker: "د. أليس توفيق" },
    { num: 18, date: "السبت 5 / 12 / 2026", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "علم المشورة (أ)", title: "الاعتراف شفاء للنفس", speaker: "القس / يوساب عبد الله" },
    { num: 19, date: "الجمعة 11 / 12 / 2026", mode: "zoom", timeNote: "زووم: ظهراً من 12 : 3", subject: "علم المشورة (أ)", title: "الجذور اللاهوتية للمشورة", speaker: "القس / يوساب عبد الله" },
    { num: 20, date: "الجمعة 18 / 12 / 2026", mode: "zoom", timeNote: "زووم: ظهراً من 12 : 3", subject: "النفس الإنسانية", title: "المشاعر والأفكار", speaker: "د. مارجو موريس" },
    { num: 21, date: "الجمعة 25 / 12 / 2026", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "علم المشورة (ب)", title: "محاذير في المشورة", speaker: "د. ماهر الضبع" },
    { num: 22, date: "الجمعة 1 / 1 / 2027", mode: "hall", timeNote: "5:45 - 9 مساءً", subject: "النفس الإنسانية", title: "كيف تتكون هويتي النفسية", speaker: "د. أمل عادل" },
    { num: 23, date: "السبت 9 / 1 / 2027", mode: "exam", timeNote: "", subject: "تقييم عملي", title: "عرض الكابستون (الدارسين الأكاديمي)", speaker: "هيئة التدريس" },
    { num: 24, date: "السبت 23 / 1 / 2027", mode: "exam", timeNote: "", subject: "الامتحانات والتقييم النهائي", title: "الامتحان (التيرم الأول)", speaker: "إدارة المعهد" }
  ];

  var visibleRows = rows.filter(function(r) {
    if (subjectFilter === "الكل") return true;
    return r.subject === subjectFilter;
  });

  return React.createElement(
    "div",
    { className: "space-y-5 pb-14" },

    // ترويسة الصفحة
    React.createElement(
      "div",
      { className: "bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4" },
      React.createElement(
        "div",
        { className: "space-y-1.5" },
        React.createElement(
          "div",
          { className: "flex items-center gap-2.5 flex-wrap" },
          React.createElement("span", { className: "text-2xl" }, "🗓️"),
          React.createElement("h2", { className: "text-xl sm:text-2xl font-black text-slate-900 dark:text-white" }, "جدول محاضرات التيرم الأول 2026 - 2027"),
          React.createElement("span", { className: "px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold" }, "المرجع الرسمي")
        ),
        React.createElement("p", { className: "text-xs sm:text-sm text-slate-500 dark:text-slate-400" }, "مرجع سريع لجدول الترم الرسمي وتقسيم المواد الدراسية الخمس ومواعيد الزووم والحضور بالمدرج.")
      ),
      React.createElement(
        "div",
        { className: "flex items-center gap-2 flex-wrap" },
        onOpenLectures && React.createElement(
          "button",
          {
            type: "button",
            onClick: onOpenLectures,
            className: "px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
          },
          "🎙️ الذهاب للمحاضرات المسجلة"
        ),
        React.createElement(
          "a",
          {
            href: SCHEDULE_PDF_DOWNLOAD_URL,
            target: "_blank",
            rel: "noopener noreferrer",
            className: "px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold transition-all"
          },
          "⬇️ تحميل الجدول"
        )
      )
    ),

    // أزرار التبديل بين العرض التفاعلي وملف الجدول الأصلي وملف اللائحة
    React.createElement(
      "div",
      { className: "flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs" },
      [
        { id: "table", label: "📋 الجدول الرسمي المنسّق" },
        { id: "pdf", label: "📄 ملف الجدول الأصلي" },
        { id: "bylaws", label: "📜 لائحة المعهد" }
      ].map(function(tab) {
        var isAct = activeView === tab.id;
        return React.createElement(
          "button",
          {
            key: tab.id,
            type: "button",
            onClick: function() { setActiveView(tab.id); },
            className: "flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer " +
              (isAct
                ? "bg-slate-900 text-white dark:bg-emerald-600 shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800")
          },
          tab.label
        );
      })
    ),

    // 1. العرض التفاعلي للجدول والمواد الخمس
    activeView === "table" && React.createElement(
      "div",
      { className: "space-y-4" },
      // بطاقات المواد الخمس للتيرم الأول
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3" },
        React.createElement(
          "div",
          { className: "flex items-center justify-between flex-wrap gap-2" },
          React.createElement("h3", { className: "text-sm font-black text-slate-900 dark:text-white" }, "📚 المواد الدراسية الرسمية (التيرم الأول)"),
          subjectFilter !== "الكل" && React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setSubjectFilter("الكل"); },
              className: "text-xs font-bold text-emerald-600 dark:text-emerald-400 underline cursor-pointer"
            },
            "إظهار الجدول بالكامل"
          )
        ),
        React.createElement(
          "div",
          { className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setSubjectFilter("الكل"); },
              className: "p-2.5 rounded-2xl border text-right transition-all cursor-pointer " +
                (subjectFilter === "الكل"
                  ? "bg-slate-900 text-white border-slate-900 dark:bg-emerald-600 dark:border-emerald-600"
                  : "bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700")
            },
            React.createElement("div", { className: "text-xs font-black" }, "📋 كل الجدول"),
            React.createElement("div", { className: "text-[10px] opacity-80 mt-0.5" }, "24 لقاءً")
          ),
          officialSubjects.map(function(s) {
            var isSel = subjectFilter === s.name;
            return React.createElement(
              "button",
              {
                key: s.name,
                type: "button",
                onClick: function() { setSubjectFilter(isSel ? "الكل" : s.name); },
                className: "p-2.5 rounded-2xl border text-right transition-all cursor-pointer " +
                  (isSel
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400")
              },
              React.createElement("div", { className: "text-xs font-black truncate" }, s.icon + " " + s.name),
              React.createElement("div", { className: "text-[10px] opacity-80 mt-0.5" }, s.count + " محاضرات")
            );
          })
        )
      ),

      // دليل الخطوط (الأحمر زووم مقابل الأسود بالمدرج)
      React.createElement(
        "div",
        { className: "flex flex-wrap items-center gap-3 px-4 py-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 text-xs font-bold" },
        React.createElement("span", { className: "text-rose-600 dark:text-rose-400" }, "🔴 المحاضرات باللون الأحمر: عبر تطبيق زووم وفق المواعيد المعلنة بالجدول"),
        React.createElement("span", { className: "text-slate-300 dark:text-slate-700 hidden sm:inline" }, "|"),
        React.createElement("span", { className: "text-slate-800 dark:text-slate-200" }, "⚫ المحاضرات باللون الأسود: بالمدرج وفق المواعيد المعتادة (5:45 - 9 مساءً)")
      ),

      // جدول المحاضرات الكامل
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden" },
        React.createElement(
          "div",
          { className: "overflow-x-auto" },
          React.createElement(
            "table",
            { className: "w-full text-right border-collapse min-w-[680px]" },
            React.createElement(
              "thead",
              null,
              React.createElement(
                "tr",
                { className: "bg-sky-100/80 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-black border-b border-slate-200 dark:border-slate-700" },
                React.createElement("th", { className: "py-3 px-3 text-center w-12" }, "م"),
                React.createElement("th", { className: "py-3 px-3 w-44" }, "التاريخ والموعد"),
                React.createElement("th", { className: "py-3 px-3 w-40" }, "المادة"),
                React.createElement("th", { className: "py-3 px-3" }, "المحاضرة"),
                React.createElement("th", { className: "py-3 px-3 w-52" }, "المحاضر")
              )
            ),
            React.createElement(
              "tbody",
              { className: "divide-y divide-slate-100 dark:divide-slate-800 text-xs" },
              visibleRows.map(function(row) {
                var isZoom = row.mode === "zoom";
                var isExam = row.mode === "exam";
                var rowBg = isExam
                  ? "bg-emerald-50/70 dark:bg-emerald-950/25"
                  : (row.num % 2 === 1 ? "bg-amber-50/35 dark:bg-slate-900" : "bg-white dark:bg-slate-900/60");
                var textColor = isZoom
                  ? "text-rose-700 dark:text-rose-400 font-bold"
                  : (isExam ? "text-emerald-900 dark:text-emerald-300 font-black" : "text-slate-800 dark:text-slate-200 font-semibold");

                return React.createElement(
                  "tr",
                  { key: row.num, className: rowBg + " hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors" },
                  React.createElement("td", { className: "py-3 px-3 text-center font-black text-slate-500 dark:text-slate-400" }, row.num),
                  React.createElement(
                    "td",
                    { className: "py-3 px-3 " + textColor },
                    React.createElement("div", null, row.date),
                    row.timeNote && React.createElement("div", { className: "text-[11px] opacity-85 mt-0.5" }, row.timeNote)
                  ),
                  React.createElement(
                    "td",
                    { className: "py-3 px-3" },
                    React.createElement(
                      "span",
                      { className: "inline-block px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800 text-[11px] font-bold" },
                      row.subject
                    )
                  ),
                  React.createElement("td", { className: "py-3 px-3 " + textColor }, row.title),
                  React.createElement("td", { className: "py-3 px-3 " + textColor }, row.speaker)
                );
              })
            )
          )
        )
      )
    ),

    // 2. عارض ملف الجدول الرسمي الأصلي
    activeView === "pdf" && React.createElement(
      "div",
      { className: "bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-3 sm:p-4 space-y-3" },
      React.createElement(
        "div",
        { className: "flex items-center justify-between flex-wrap gap-2 px-1" },
        React.createElement("span", { className: "text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200" }, "📄 النسخة الرسمية المصورة لجدول التيرم الأول 2026 - 2027"),
        React.createElement(
          "div",
          { className: "flex items-center gap-2" },
          React.createElement(
            "a",
            {
              href: SCHEDULE_PDF_VIEW_URL,
              target: "_blank",
              rel: "noopener noreferrer",
              className: "px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700"
            },
            "↗️ فتح في نافذة مستقلة"
          ),
          React.createElement(
            "a",
            {
              href: SCHEDULE_PDF_DOWNLOAD_URL,
              target: "_blank",
              rel: "noopener noreferrer",
              className: "px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            },
            "⬇️ تحميل"
          )
        )
      ),
      React.createElement("iframe", {
        src: SCHEDULE_PDF_PREVIEW_URL,
        className: "w-full h-[75vh] min-h-[520px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950",
        allow: "autoplay"
      })
    ),

    // 3. عارض ملف لائحة معهد المشورة
    activeView === "bylaws" && React.createElement(
      "div",
      { className: "bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-3 sm:p-4 space-y-3" },
      React.createElement(
        "div",
        { className: "flex items-center justify-between flex-wrap gap-2 px-1" },
        React.createElement("span", { className: "text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200" }, "📜 لائحة معهد المشورة ونظام الدراسة"),
        React.createElement(
          "div",
          { className: "flex items-center gap-2" },
          onOpenGuide && React.createElement(
            "button",
            {
              type: "button",
              onClick: onOpenGuide,
              className: "px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-pointer"
            },
            "📋 فتح دليل الدارس"
          ),
          React.createElement(
            "a",
            {
              href: BYLAWS_PDF_DOWNLOAD_URL,
              target: "_blank",
              rel: "noopener noreferrer",
              className: "px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            },
            "⬇️ تحميل اللائحة"
          )
        )
      ),
      React.createElement("iframe", {
        src: BYLAWS_PDF_PREVIEW_URL,
        className: "w-full h-[75vh] min-h-[520px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950",
        allow: "autoplay"
      })
    )
  );
};
