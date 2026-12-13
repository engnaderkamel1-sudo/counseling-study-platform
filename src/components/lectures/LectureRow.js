// مكون سطر المحاضرة المدمج والخفيف لجدول المحاضرات
window.LectureRow = function(props) {
  var lec = props.lec;
  var seq = props.seq;
  var st = props.st;
  var isCurrent = props.isCurrent;
  var currentUser = props.currentUser || {};
  var utils = props.utils || window.APP_UTILS;
  var onSelect = props.onSelect;
  var onEdit = props.onEdit;
  var onDelete = props.onDelete;

  var sched = (utils && utils.getLectureScheduleInfo)
    ? utils.getLectureScheduleInfo(lec, seq)
    : { isExam: !!(seq && seq.isExam), dayName: "", dayKey: "other", hasExplicitTime: false, timePeriod: "unscheduled", timeLabel: "" };

  var rowColorClass = isCurrent
    ? "bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-400 dark:border-emerald-700 border-r-4 border-r-emerald-500"
    : sched.isExam
      ? "bg-purple-50/45 dark:bg-purple-950/20 border-purple-200/90 dark:border-purple-800/60 border-r-4 border-r-purple-500 hover:bg-purple-50/80 dark:hover:bg-purple-950/35"
      : sched.dayKey === "friday"
        ? "bg-sky-50/45 dark:bg-sky-950/20 border-sky-200/90 dark:border-sky-800/60 border-r-4 border-r-sky-500 hover:bg-sky-50/80 dark:hover:bg-sky-950/35"
        : sched.dayKey === "saturday"
          ? "bg-amber-50/45 dark:bg-amber-950/20 border-amber-200/90 dark:border-amber-800/60 border-r-4 border-r-amber-500 hover:bg-amber-50/80 dark:hover:bg-amber-950/35"
          : "bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-700";

  var dayBadgeClass = sched.dayKey === "friday"
    ? "bg-sky-100 text-sky-800 dark:bg-sky-900/70 dark:text-sky-200 border-sky-300 dark:border-sky-700"
    : sched.dayKey === "saturday"
      ? "bg-amber-100 text-amber-900 dark:bg-amber-900/70 dark:text-amber-200 border-amber-300 dark:border-amber-700"
      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700";

  var timeBadgeClass = sched.timePeriod === "morning"
    ? "bg-orange-100 text-orange-900 dark:bg-orange-900/65 dark:text-orange-200 border-orange-300 dark:border-orange-700"
    : sched.timePeriod === "evening"
      ? "bg-violet-100 text-violet-900 dark:bg-violet-900/65 dark:text-violet-200 border-violet-300 dark:border-violet-700"
      : "bg-slate-100 text-slate-500 dark:bg-slate-800/80 dark:text-slate-400 border-slate-200 dark:border-slate-700";

  var dateBadgeClass = sched.dayKey === "friday"
    ? "bg-sky-100/70 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800"
    : sched.dayKey === "saturday"
      ? "bg-amber-100/70 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 border-amber-200 dark:border-amber-800"
      : "bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-slate-200/50 dark:border-slate-700/50";

  return React.createElement(
    "div",
    {
      onClick: function() { if (onSelect) onSelect(lec); },
      className: "group flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl border transition-all cursor-pointer shadow-2xs hover:shadow-xs " + rowColorClass
    },
    // قسم اليمين: الترتيب + التاريخ + العنوان والمادة والمحاضر
    React.createElement(
      "div",
      { className: "flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1" },
      // زر تحديد إتمام دراسة المحاضرة
      React.createElement(
        "button",
        {
          type: "button",
          onClick: function(e) {
            if (props.onToggleCompleted) props.onToggleCompleted(lec.id, e);
          },
          title: props.isCompleted ? "تمت دراستها بنجاح (اضغط للإلغاء)" : "اضغط لتحديد إتمام دراسة المحاضرة",
          className: "w-6 h-6 rounded-lg flex items-center justify-center transition-all shrink-0 cursor-pointer " +
            (props.isCompleted
              ? "bg-emerald-500 text-white shadow-xs scale-105"
              : "border border-slate-300 dark:border-slate-700 text-slate-300 dark:text-slate-600 hover:border-emerald-400 hover:text-emerald-500")
        },
        React.createElement("span", { className: "text-xs font-black" }, props.isCompleted ? "✓" : "")
      ),
      // الشارة
      sched.isExam ? React.createElement(
        "span",
        { className: "px-2.5 py-1 rounded-xl text-xs font-black bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 border border-purple-200 dark:border-purple-800 shrink-0 shadow-2xs flex items-center gap-1" },
        "📝 امتحان"
      ) : React.createElement(
        "span",
        { className: "w-8 h-8 rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-black flex items-center justify-center shrink-0 shadow-2xs" },
        "#" + seq.num
      ),
      // تاريخ المحاضرة
      React.createElement(
        "span",
        { className: "text-[11px] font-mono shrink-0 hidden md:inline-block px-2 py-0.5 rounded-lg border " + dateBadgeClass },
        lec.date || "قريباً"
      ),
      // العنوان والمحاضر واليوم والساعة
      React.createElement(
        "div",
        { className: "min-w-0 flex-1" },
        React.createElement(
          "div",
          { className: "flex items-center gap-2 flex-wrap" },
          React.createElement("span", { className: "text-xs sm:text-sm font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate" }, lec.title),
          lec.subject && React.createElement("span", { className: "text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-800 shrink-0" }, lec.subject),
          (props.hasMultipleSessions) && React.createElement(
            "span",
            { className: "text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800 shrink-0" },
            "جلسة " + (lec.sessionOrder || 1)
          )
        ),
        React.createElement(
          "div",
          { className: "flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex-wrap" },
          React.createElement("span", { className: "font-medium" }, lec.speaker),
          React.createElement("span", { className: "md:hidden font-mono text-slate-500 dark:text-slate-400" }, "• " + (lec.date || "")),
          sched.dayName && React.createElement(
            "span",
            { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-extrabold " + dayBadgeClass },
            "📅 " + sched.dayName
          ),
          (!sched.isExam && sched.timeLabel) && React.createElement(
            "span",
            { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-extrabold " + timeBadgeClass },
            (sched.timePeriod === "morning" ? "☀️ " : (sched.timePeriod === "evening" ? "🌙 " : "🕒 ")) + sched.timeLabel
          ),
          (lec.lastPosition > 0) && React.createElement("span", { className: "text-[10px] text-emerald-600 dark:text-emerald-400 font-medium" }, "• التوقف: " + utils.formatDuration(lec.lastPosition))
        )
      )
    ),
    // قسم اليسار: مؤشرات المحتوى + شارة الحالة + أزرار الإجراءات
    React.createElement(
      "div",
      { className: "flex items-center justify-between sm:justify-end gap-2.5 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100 dark:border-slate-800/80" },
      // الأيقونات والمؤشرات
      React.createElement(
        "div",
        { className: "flex items-center flex-wrap gap-1.5 text-[11px]" },
        (lec.zoomUrl && !(utils && utils.isZoomExpired && utils.isZoomExpired(lec.date, lec.zoomTimeStr || lec.startTime, lec.notes))) && React.createElement(
          "div",
          { className: "flex items-center gap-1" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function(e) {
                e.stopPropagation();
                if (utils && utils.addToCalendarPrompt) utils.addToCalendarPrompt(lec);
              },
              title: "إضافة لمنبه تقويم الهاتف (تنبيه قبلها بيوم وقبلها بربع ساعة)",
              className: "px-2 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200 dark:border-indigo-800 transition-all active:scale-95 text-[11px] shadow-2xs"
            },
            "📅"
          ),
          React.createElement(
            "a",
            {
              href: lec.zoomUrl,
              target: "_blank",
              rel: "noopener noreferrer",
              onClick: function(e) { e.stopPropagation(); },
              title: "انضم إلى زوم مباشرة: " + (lec.meetingId ? "ID: " + lec.meetingId : ""),
              className: "px-2.5 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1 shadow-xs hover:shadow-sm active:scale-95 transition-all animate-pulse"
            },
            React.createElement("span", null, "🎥"),
            React.createElement("span", { className: "hidden xs:inline" }, "دخول زوم")
          )
        ),
        lec.mediaUrl && React.createElement("span", { title: "فيديو متاح", className: "px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 font-bold border border-emerald-200 dark:border-emerald-800/50" }, "فيديو"),
        ((Array.isArray(lec.handouts) && lec.handouts.length > 0) || lec.handoutUrl) && (function() {
          var count = Array.isArray(lec.handouts) && lec.handouts.length > 0 ? lec.handouts.length : 1;
          return React.createElement(
            "span",
            {
              title: count + " ملف متاح للمحاضرة",
              className: "px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 font-bold border border-indigo-200 dark:border-indigo-800/50"
            },
            count + " ملف"
          );
        })(),
        (function() {
          // صمام أمان صارم: يُمنع منعاً باتاً اعتبار أي ملخص أو إظهار شارة له إذا لم تكن المحاضرة مرفوعة برابط أو تفريغ حقيقي
          var transcriptText = (lec.transcript || lec.transcriptText || "").trim();
          var hasTranscript = Boolean(lec.hasTranscript || transcriptText.length >= 100 || (lec.transcriptLength && lec.transcriptLength >= 100));
          var hasLectureContent = Boolean(
            (lec.mediaUrl && lec.mediaUrl.trim()) ||
            hasTranscript
          );
          if (!hasLectureContent) return null;

          var sectionsCount = 0;
          if (lec.summaryData && Array.isArray(lec.summaryData.sections)) {
            sectionsCount = lec.summaryData.sections.length;
          } else if (lec.summaryDataJson && lec.summaryDataJson.trim().length > 30) {
            try {
              var parsedSum = JSON.parse(lec.summaryDataJson);
              if (parsedSum && Array.isArray(parsedSum.sections)) {
                sectionsCount = parsedSum.sections.length;
              }
            } catch (eSum) {}
          } else if (typeof lec.summarySectionsCount === "number" && lec.summarySectionsCount > 0) {
            sectionsCount = lec.summarySectionsCount;
          }

          var hasRealSummary = Boolean(
            (lec.audioSummaryUrl && lec.audioSummaryUrl.trim()) ||
            (lec.writtenSummary && lec.writtenSummary.trim().length > 30) ||
            sectionsCount > 0 ||
            (lec.summaryDataJson && lec.summaryDataJson.trim().length > 30)
          );
          var quizCount = (Array.isArray(lec.quizQuestions) && lec.quizQuestions.length > 0)
            ? lec.quizQuestions.length
            : (typeof lec.quizCount === "number" ? lec.quizCount : 0);
          var hasQuiz = quizCount > 0;
          var expectedQuizCount = sectionsCount > 0 ? (sectionsCount * 2) : 0;
          var isQuizShort = hasQuiz && expectedQuizCount > 0 && quizCount < expectedQuizCount;
          var isDraft = (lec.publishStatus && lec.publishStatus.summary === false);

          // للطلاب: إظهار شارة الملخص المنشور فقط دون تفاصيل إدارية
          if (currentUser.role !== "admin") {
            if (!hasRealSummary || isDraft) return null;
            return React.createElement(
              "span",
              {
                title: "ملخص متاح",
                className: "px-2 py-0.5 rounded-md font-bold border bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/50"
              },
              "ملخص"
            );
          }

          // للمسؤول: إظهار شارة الملخص (إن وجد) + شارة حالة اكتمال الحزمة بوضوح من الخارج
          var ckpt = (hasTranscript && window.EducationalAIService && typeof window.EducationalAIService.peekPackageCheckpoint === "function")
            ? window.EducationalAIService.peekPackageCheckpoint(lec.id, transcriptText, lec.title)
            : null;

          var summaryBadge = hasRealSummary ? React.createElement(
            "span",
            {
              key: "sum",
              title: isDraft ? "ملخص متاح (🔒 مسودة خاصة للمشرف)" : "ملخص متاح",
              className: "px-2 py-0.5 rounded-md font-bold border " +
                (isDraft
                  ? "bg-amber-100/80 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800/60"
                  : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/50")
            },
            isDraft ? "ملخص (مسودة)" : "ملخص"
          ) : null;

          var pkgBadge = null;
          var isFullyComplete = hasRealSummary && hasQuiz && !isQuizShort;

          if (ckpt && !isFullyComplete) {
            var ckptText = "⏳ حزمة غير مكتملة";
            var ckptTitle = "توقف توليد الحزمة في المنتصف ويمكن الاستكمال من حيث توقفت";
            if (ckpt.summaryDone || hasRealSummary) {
              if (Array.isArray(ckpt.quizBatch1) && ckpt.quizBatch1.length > 0) {
                ckptText = "⏳ غير مكتملة (ناقص: دفعة ٢ كويز)";
                ckptTitle = "تم حفظ الدليل والدفعة ١ من الكويز — جاهز للاستكمال عند ٩٠٪";
              } else {
                ckptText = "⏳ غير مكتملة (ناقص: الكويز)";
                ckptTitle = "تم حفظ الدليل الدراسي — جاهز للاستكمال عند الكويز (٨٢٪)";
              }
            } else if (Array.isArray(ckpt.sectionsPart1) && ckpt.sectionsPart1.length > 0) {
              ckptText = "⏳ غير مكتملة (متوقف: النصف ٢)";
              ckptTitle = "تم حفظ المحاور والنصف ١ — جاهز للاستكمال من ٦٥٪";
            } else if (ckpt.outline) {
              ckptText = "⏳ غير مكتملة (متوقف: النصف ١)";
              ckptTitle = "تم حفظ خريطة المحاور — جاهز للاستكمال من ٤٥٪";
            }
            pkgBadge = React.createElement(
              "span",
              {
                key: "pkg",
                title: ckptTitle,
                className: "px-2 py-0.5 rounded-md font-bold border bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-300 border-orange-300 dark:border-orange-700"
              },
              ckptText
            );
          } else if (hasRealSummary && !hasQuiz) {
            pkgBadge = React.createElement(
              "span",
              {
                key: "pkg",
                title: "تم حفظ الدليل الدراسي، لكن الكويز التفاعلي لم يُولّد بعد",
                className: "px-2 py-0.5 rounded-md font-bold border bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800"
              },
              "⚠️ حزمة غير مكتملة (ناقص: الكويز)"
            );
          } else if (!hasRealSummary && hasQuiz) {
            pkgBadge = React.createElement(
              "span",
              {
                key: "pkg",
                title: "الكويز موجود، لكن الدليل الدراسي لم يُولّد بعد",
                className: "px-2 py-0.5 rounded-md font-bold border bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800"
              },
              "⚠️ حزمة غير مكتملة (ناقص: الدليل)"
            );
          } else if (isQuizShort) {
            pkgBadge = React.createElement(
              "span",
              {
                key: "pkg",
                title: "عدد أسئلة الكويز (" + quizCount + ") أقل من المطلوب (" + expectedQuizCount + ")",
                className: "px-2 py-0.5 rounded-md font-bold border bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700"
              },
              "⚠️ كويز ناقص (" + quizCount + "/" + expectedQuizCount + ")"
            );
          } else if (hasTranscript && !hasRealSummary && !hasQuiz) {
            pkgBadge = React.createElement(
              "span",
              {
                key: "pkg",
                title: "يتوفر تفريغ نصي لهذه المحاضرة ولم يبدأ توليد الحزمة التعليمية لها بعد",
                className: "px-2 py-0.5 rounded-md font-bold border bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800"
              },
              "📋 بدون حزمة"
            );
          } else if (isFullyComplete) {
            pkgBadge = React.createElement(
              "span",
              {
                key: "pkg",
                title: "الدليل الدراسي والكويز مكتملان (" + quizCount + " سؤال)",
                className: "px-2 py-0.5 rounded-md font-bold border bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
              },
              "✓ حزمة مكتملة"
            );
          }

          return [summaryBadge, pkgBadge];
        })()
      ),
      // شارة الحالة
      React.createElement("span", { className: "text-[11px] font-bold px-2.5 py-0.5 rounded-md shrink-0 " + st.badgeClass }, st.label),
      // أزرار المسؤول (تعديل وحذف وإضافة جلسة تالية)
      currentUser.role === "admin" && React.createElement(
        "div",
        { className: "flex items-center gap-1" },
        props.onAddNextPart && React.createElement(
          "button",
          {
            type: "button",
            onClick: function(e) {
              e.stopPropagation();
              props.onAddNextPart(lec);
            },
            title: "إضافة الجزء التالي لنفس المحاضرة (ينسخ المحاضر والعنوان والهاند آوت تلقائياً)",
            className: "p-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900 transition-colors font-bold flex items-center gap-0.5 shadow-2xs"
          },
          React.createElement("span", null, "➕"),
          React.createElement("span", { className: "hidden xl:inline text-[10px]" }, "الجزء التالي")
        ),
        props.onAddSession && React.createElement(
          "button",
          {
            type: "button",
            onClick: function(e) {
              e.stopPropagation();
              props.onAddSession(lec);
            },
            title: "إضافة جلسة أو محاضرة ثانية لهذا اليوم (" + (lec.date || "") + ")",
            className: "p-1.5 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 text-xs text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900 transition-colors font-bold flex items-center gap-0.5 shadow-2xs"
          },
          React.createElement("span", null, "➕"),
          React.createElement("span", { className: "hidden xl:inline text-[10px]" }, "جلسة ثانية")
        ),
        (lec.zoomUrl && !(utils && utils.isZoomExpired && utils.isZoomExpired(lec.date, lec.zoomTimeStr || lec.startTime, lec.notes))) && React.createElement(
          "button",
          {
            type: "button",
            onClick: function(e) {
              e.stopPropagation();
              if (props.onClearZoom) props.onClearZoom(lec);
            },
            title: "إلغاء ومسح رابط الزوم لهذه المحاضرة",
            className: "p-1.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-600 hover:bg-rose-100 transition-colors"
          },
          "🚫"
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: function(e) {
              e.stopPropagation();
              if (onEdit) onEdit(lec);
            },
            title: "تعديل بيانات المحاضرة أو الروابط",
            className: "p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-300 text-xs transition-colors"
          },
          "✏️"
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: function(e) {
              e.stopPropagation();
              if (onDelete) onDelete(lec);
            },
            title: "نقل إلى المحذوفات",
            className: "p-1.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-600 hover:bg-rose-100 transition-colors"
          },
          "🗑️"
        )
      ),
      // مؤشر الفتح والتنقل (Chevron ناعم يعبر عن إمكانية فتح السطر)
      React.createElement(
        "span",
        {
          className: "hidden sm:flex w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:bg-emerald-50 dark:group-hover:bg-emerald-950/50 items-center justify-center text-xs font-black transition-all shrink-0"
        },
        "◀"
      )
    )
  );
};
