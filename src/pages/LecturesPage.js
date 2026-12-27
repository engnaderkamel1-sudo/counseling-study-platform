// شاشة المحاضرات الرئيسية بعد التقسيم المعماري إلى مكونات مستقلة
window.LecturesPage = function(props) {
  var currentUser = props.currentUser || { role: "student" };
  var utils = window.APP_UTILS;
  var cfg = window.APP_CONFIG;
  var cloud = window.CloudSyncService;
  var ai = window.GeminiAIService;

  var [lectures, setLectures] = React.useState(function() {
    var cachedVer = utils.getLocal(cfg.storageKeys.lectures + "_ver", "");
    var currentVer = cfg.version || "";
    var local = (currentVer && cachedVer !== currentVer) ? [] : utils.getLocal(cfg.storageKeys.lectures, []);
    if (typeof window.mergeWithDefaultLectures === "function") {
      return window.mergeWithDefaultLectures(local, { isCloudSnapshot: false });
    }
    var defaults = (Array.isArray(window.DEFAULT_TERM1_LECTURES) && window.DEFAULT_TERM1_LECTURES.length > 0) ? window.DEFAULT_TERM1_LECTURES : [];
    return (Array.isArray(local) && local.length > 0) ? local : defaults;
  });
  var [isLoadingLectures, setIsLoadingLectures] = React.useState(function() {
    var cached = utils.getLocal(cfg.storageKeys.lectures, []);
    var hasLocal = Array.isArray(cached) && cached.length > 0;
    var hasDefault = Array.isArray(window.DEFAULT_TERM1_LECTURES) && window.DEFAULT_TERM1_LECTURES.length > 0;
    return !hasLocal && !hasDefault;
  });

  var [activeLecture, setActiveLecture] = React.useState(null);
  var [showAddModal, setShowAddModal] = React.useState(false);
  var [showFilterModal, setShowFilterModal] = React.useState(false);

  // وضع العرض المزدوج (عرض الجدول الزمني مقابل عرض المواد الدراسية) والتشغيل المتتالي
  var [viewMode, setViewMode] = React.useState(function() {
    return utils.getLocal("counsel_lectures_view_mode", "schedule") === "subjects" ? "subjects" : "schedule";
  });
  var [activeSubjectGroup, setActiveSubjectGroup] = React.useState(null);
  var [playlistAutoPlay, setPlaylistAutoPlay] = React.useState(function() {
    return utils.getLocal("counsel_lectures_autoplay", false) === true;
  });

  var normalizeSubjectName = function(subj) {
    var s = String(subj || "").trim().replace(/\s+/g, " ");
    return s || "عام";
  };

  var handleChangeViewMode = function(nextMode) {
    setViewMode(nextMode);
    utils.setLocal("counsel_lectures_view_mode", nextMode);
    if (nextMode === "subjects") {
      setActiveSubjectGroup(null);
    }
  };

  var handleTogglePlaylistAutoPlay = function(val) {
    var next = typeof val === "function" ? val(playlistAutoPlay) : !!val;
    setPlaylistAutoPlay(next);
    utils.setLocal("counsel_lectures_autoplay", next);
  };

  // حقول الفلترة والبحث
  var [searchQuery, setSearchQuery] = React.useState("");
  var [selectedSubject, setSelectedSubject] = React.useState("الكل");
  var [selectedSpeaker, setSelectedSpeaker] = React.useState("الكل");
  var [selectedDate, setSelectedDate] = React.useState("الكل");
  var [sortByDate, setSortByDate] = React.useState("asc"); // ترتيب تسلسلي افتراضي: الأقدم (البداية) للأحدث
  var [showQuestionBank, setShowQuestionBank] = React.useState(false);

  // سجل المحاضرات المكتملة والمدروسة
  var [completedIds, setCompletedIds] = React.useState(function() {
    return utils.getLocal("counsel_completed_lectures", []);
  });

  React.useEffect(function() {
    var onProgSync = function() {
      var refreshed = utils.getLocal("counsel_completed_lectures", []);
      if (Array.isArray(refreshed)) setCompletedIds(refreshed);
    };
    window.addEventListener("counsel_progress_synced", onProgSync);
    return function() { window.removeEventListener("counsel_progress_synced", onProgSync); };
  }, []);

  // فتح المحاضرة تلقائياً عند الضغط على زر استئناف المحاضرة من الشريط العلوي
  React.useEffect(function() {
    var tryOpenPending = function() {
      var pending = window.__PENDING_RESUME_LECTURE;
      if (!pending || !pending.lectureId || !Array.isArray(lectures) || lectures.length === 0) return;
      var found = lectures.find(function(l) { return l && l.id === pending.lectureId; });
      if (found) {
        setActiveLecture(found);
      }
    };
    tryOpenPending();
    window.addEventListener("counsel_resume_lecture", tryOpenPending);
    return function() { window.removeEventListener("counsel_resume_lecture", tryOpenPending); };
  }, [lectures]);

  var handleToggleCompleted = function(lecId, e) {
    if (e && e.stopPropagation) e.stopPropagation();
    var isNowDone = completedIds.indexOf(lecId) === -1;
    var next = isNowDone
      ? completedIds.concat([lecId])
      : completedIds.filter(function(id) { return id !== lecId; });
    setCompletedIds(next);
    utils.setLocal("counsel_completed_lectures", next);
    if (cloud && typeof cloud.recordStudyProgress === "function") {
      cloud.recordStudyProgress("completed", lecId, isNowDone, { flushNow: true });
    }
  };

  // حقول الإضافة والتعديل
  var [selectedFile, setSelectedFile] = React.useState(null);
  var [isDraggingFile, setIsDraggingFile] = React.useState(false);
  var [isUploading, setIsUploading] = React.useState(false);
  var [uploadStatusText, setUploadStatusText] = React.useState("");

  var [editingLecture, setEditingLecture] = React.useState(null);
  var [editModalTab, setEditModalTab] = React.useState("all");
  var [editingQuizText, setEditingQuizText] = React.useState("");
  var [editingHandoutUrl, setEditingHandoutUrl] = React.useState("");
  var [editingHandoutName, setEditingHandoutName] = React.useState("");
  var [isUploadingHandout, setIsUploadingHandout] = React.useState(false);

  var [newTitle, setNewTitle] = React.useState("");
  var [newSubject, setNewSubject] = React.useState("");
  var [newSpeaker, setNewSpeaker] = React.useState("");
  var [newDate, setNewDate] = React.useState(new Date().toISOString().split("T")[0]);
  var [newSessionOrder, setNewSessionOrder] = React.useState(1);
  var [newMediaUrl, setNewMediaUrl] = React.useState("");
  var [newHandoutUrl, setNewHandoutUrl] = React.useState("");
  var [newHandoutName, setNewHandoutName] = React.useState("");
  var [newAudioSummaryUrl, setNewAudioSummaryUrl] = React.useState("");
  var [newWrittenSummary, setNewWrittenSummary] = React.useState("");
  var [newQuizText, setNewQuizText] = React.useState("");
  var [newNotes, setNewNotes] = React.useState("");
  var [isAddingNextPart, setIsAddingNextPart] = React.useState(false);

  // حقول زوم للمحاضرة الجديدة
  var [newZoomUrl, setNewZoomUrl] = React.useState("");
  var [newMeetingId, setNewMeetingId] = React.useState("");
  var [newPasscode, setNewPasscode] = React.useState("");
  var [newZoomTimeStr, setNewZoomTimeStr] = React.useState("");
  var [newBroadcastZoom, setNewBroadcastZoom] = React.useState(true);

  // فحص وتحديد ما إذا كان العنصر امتحاناً أو تقييماً
  var isItemExam = function(lec) {
    if (!lec) return false;
    if (lec.isExam === true || lec.isExam === "true" || lec.itemType === "exam") return true;
    var text = ((lec.title || "") + " " + (lec.subject || "")).toLowerCase();
    return /امتحان|اختبار|فاينل|final|تقييم/.test(text);
  };

  // تحديد حالة المحاضرة
  var getLectureStatus = function(lec) {
    if (!lec) return { type: "unknown", label: "غير محدد", badgeClass: "bg-slate-100 text-slate-600" };
    var isExam = isItemExam(lec);
    var hasMedia = !!(lec.mediaUrl && lec.mediaUrl.trim());
    var todayStr = new Date().toISOString().split("T")[0];
    var lecDate = (lec.date || "").trim();

    if (isExam) {
      if (hasMedia || lec.handoutUrl) {
        return {
          type: "ready",
          label: "امتحان متاح",
          badgeClass: "bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
        };
      }
      if (lecDate && lecDate > todayStr) {
        return {
          type: "upcoming",
          label: "امتحان مجدول",
          badgeClass: "bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
        };
      }
      return {
        type: "waiting",
        label: "موعد الامتحان",
        badgeClass: "bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
      };
    }

    if (hasMedia) {
      return {
        type: "ready",
        label: "مرفوعة",
        badgeClass: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800"
      };
    }
    if (lecDate && lecDate > todayStr) {
      return {
        type: "upcoming",
        label: "مجدولة",
        badgeClass: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-200 dark:border-amber-800"
      };
    }
    return {
      type: "waiting",
      label: "لم تُرفع بعد",
      badgeClass: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
    };
  };

  // إغلاق النوافذ بمفتاح Escape
  React.useEffect(function() {
    var handleKeyDown = function(e) {
      if (e.key === "Escape") {
        if (showFilterModal) setShowFilterModal(false);
        else if (editingLecture) setEditingLecture(null);
        else if (showAddModal) setShowAddModal(false);
        else if (activeLecture) setActiveLecture(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return function() { window.removeEventListener("keydown", handleKeyDown); };
  }, [showFilterModal, editingLecture, showAddModal, activeLecture]);

  // تخفيف الحقول المكررة والثقيلة عند الحفظ في الذاكرة المحلية لتفادي تجاوز حد 5 ميجابايت
  var saveLecturesCache = function(list) {
    if (!Array.isArray(list) || list.length === 0) return;
    try {
      localStorage.setItem(cfg.storageKeys.lectures, JSON.stringify(list));
      utils.setLocal(cfg.storageKeys.lectures + "_ver", cfg.version || "");
    } catch (quotaErr) {
      try {
        var slimList = list.map(function(lec) {
          var copy = Object.assign({}, lec);
          delete copy.summaryDataJson;
          delete copy.visualsDataJson;
          delete copy.writtenSummary;
          delete copy.slidesData;
          delete copy.mindMapData;
          if (copy.transcript && copy.transcript.length > 220) copy.transcript = copy.transcript.slice(0, 220);
          if (copy.transcriptText && copy.transcriptText.length > 220) copy.transcriptText = copy.transcriptText.slice(0, 220);
          return copy;
        });
        localStorage.setItem(cfg.storageKeys.lectures, JSON.stringify(slimList));
        utils.setLocal(cfg.storageKeys.lectures + "_ver", cfg.version || "");
      } catch (e2) {}
    }
  };

  var applyCloudLectures = function(cloudList) {
    setIsLoadingLectures(false);
    var mergedList = (typeof window.mergeWithDefaultLectures === "function")
      ? window.mergeWithDefaultLectures(cloudList, { isCloudSnapshot: true })
      : (cloudList || []);
    if (!mergedList || mergedList.length === 0) return;

    setLectures(mergedList);
    saveLecturesCache(mergedList);
    setActiveLecture(function(prev) {
      return prev ? (mergedList.find(function(l) { return l.id === prev.id; }) || null) : null;
    });
  };

  // استقبال التحديثات الحية للمحاضرات من التطبيق الرئيسي لمنع تكرار الاشتراك مع فايربيز
  React.useEffect(function() {
    if (props.cloudLectures !== undefined) {
      if (Array.isArray(props.cloudLectures)) {
        if (props.cloudLectures.length > 0) {
          applyCloudLectures(props.cloudLectures);
        } else {
          setIsLoadingLectures(false);
        }
      }
      var safetyTimer = setTimeout(function() {
        setIsLoadingLectures(false);
      }, 4000);
      return function() { clearTimeout(safetyTimer); };
    }
    var unsubscribe = cloud.subscribeLectures(applyCloudLectures);
    return function() {
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, [props.cloudLectures]);

  var subjectsList = ["الكل"];
  var speakersList = ["الكل"];
  var datesList = ["الكل"];
  lectures.forEach(function(l) {
    var normSubj = normalizeSubjectName(l.subject);
    if (l.subject && subjectsList.indexOf(normSubj) === -1) subjectsList.push(normSubj);
    if (l.speaker && speakersList.indexOf(l.speaker) === -1) speakersList.push(l.speaker);
    if (l.date && datesList.indexOf(l.date) === -1) datesList.push(l.date);
  });

  // خريطة لتحديد تواريخ الأيام التي تضم أكثر من جلسة واحدة
  var dateSessionsCount = {};
  lectures.forEach(function(l) {
    var d = (l.date || "").trim();
    if (d) {
      dateSessionsCount[d] = (dateSessionsCount[d] || 0) + 1;
    }
  });

  // خريطة الترقيم التسلسلي الزمني التلقائي
  var chronoList = lectures.slice().sort(function(a, b) {
    var dateA = new Date(a.date).getTime() || 0;
    var dateB = new Date(b.date).getTime() || 0;
    if (dateA !== dateB) return dateA - dateB;
    return (a.sessionOrder || 1) - (b.sessionOrder || 1);
  });

  var itemSeqInfo = {};
  var lectureCounter = 0;
  var examCounter = 0;
  var passedLecturesCount = 0;
  var todayDateStr = new Date().toISOString().split("T")[0];

  chronoList.forEach(function(lec) {
    if (isItemExam(lec)) {
      examCounter++;
      itemSeqInfo[lec.id] = {
        isExam: true,
        num: null,
        titleBadge: "📝 امتحان",
        fullLabel: "الامتحان والتقييم النهائي"
      };
    } else {
      lectureCounter++;
      var lecDateStr = (lec.date || "").trim();
      if ((lecDateStr && lecDateStr <= todayDateStr) || (lec.mediaUrl && lec.mediaUrl.trim())) {
        passedLecturesCount++;
      }
      itemSeqInfo[lec.id] = {
        isExam: false,
        num: lectureCounter,
        titleBadge: "#" + lectureCounter,
        fullLabel: "المحاضرة رقم: " + lectureCounter
      };
    }
  });

  var totalLecturesCount = lectureCounter;

  var filteredLectures = lectures.filter(function(lec) {
    var matchQuery = (lec.title + " " + (lec.subject || "") + " " + (lec.speaker || "") + " " + (lec.notes || "")).toLowerCase().indexOf(searchQuery.toLowerCase()) !== -1;
    var matchSubject = selectedSubject === "الكل" || normalizeSubjectName(lec.subject) === selectedSubject;
    var matchSpeaker = selectedSpeaker === "الكل" || lec.speaker === selectedSpeaker;
    var matchDate = selectedDate === "الكل" || lec.date === selectedDate;
    return matchQuery && matchSubject && matchSpeaker && matchDate;
  });

  filteredLectures.sort(function(a, b) {
    var dateA = new Date(a.date).getTime() || 0;
    var dateB = new Date(b.date).getTime() || 0;
    if (sortByDate === "asc") {
      if (dateA !== dateB) return dateA - dateB;
      return (a.sessionOrder || 1) - (b.sessionOrder || 1);
    } else {
      if (dateA !== dateB) return dateB - dateA;
      return (b.sessionOrder || 1) - (a.sessionOrder || 1);
    }
  });
  var activeFiltersCount = (searchQuery.trim() ? 1 : 0) +
    (selectedSubject !== "الكل" ? 1 : 0) +
    (selectedSpeaker !== "الكل" ? 1 : 0) +
    (selectedDate !== "الكل" ? 1 : 0) +
    (sortByDate !== "asc" ? 1 : 0);
  var isFiltered = activeFiltersCount > 0;

  var resetFilters = function() {
    setSearchQuery("");
    setSelectedSubject("الكل");
    setSelectedSpeaker("الكل");
    setSelectedDate("الكل");
    setSortByDate("asc");
  };

  // تجميع وتوحيد المواد الدراسية بناءً على أسماء المواد المسجلة في الجدول الفعلي
  var getSubjectVisual = function(name) {
    var n = String(name || "");
    if (n.indexOf("النفس") !== -1 && n.indexOf("الشخصية") === -1) return { icon: "🧠", accent: "emerald" };
    if (n.indexOf("الشخصية") !== -1 || n.indexOf("الأنماط") !== -1) return { icon: "👤", accent: "indigo" };
    if (n.indexOf("الجسد") !== -1) return { icon: "📖", accent: "sky" };
    if (n.indexOf("المشورة (أ)") !== -1) return { icon: "🕊️", accent: "amber" };
    if (n.indexOf("المشورة (ب)") !== -1 || n.indexOf("أساسيات") !== -1 || n.indexOf("العلاقة") !== -1) return { icon: "🤝", accent: "teal" };
    if (n.indexOf("آبائية") !== -1 || n.indexOf("الاعتراف") !== -1) return { icon: "⛪", accent: "violet" };
    if (n.indexOf("الحيل") !== -1) return { icon: "🛡️", accent: "rose" };
    if (n.indexOf("امتحان") !== -1 || n.indexOf("تقييم") !== -1 || n.indexOf("التخرج") !== -1) return { icon: "📝", accent: "purple" };
    return { icon: "📚", accent: "slate" };
  };

  var subjectGroups = React.useMemo(function() {
    var map = {};
    var orderKeys = [];
    filteredLectures.forEach(function(lec) {
      if (isItemExam(lec)) return;
      var name = normalizeSubjectName(lec.subject);
      if (!map[name]) {
        map[name] = {
          name: name,
          lectures: [],
          speakers: []
        };
        orderKeys.push(name);
      }
      map[name].lectures.push(lec);
      if (lec.speaker && map[name].speakers.indexOf(lec.speaker) === -1) {
        map[name].speakers.push(lec.speaker);
      }
    });

    var groups = orderKeys.map(function(key) {
      var g = map[key];
      var chrono = g.lectures.slice().sort(function(a, b) {
        var dateA = new Date(a.date).getTime() || 0;
        var dateB = new Date(b.date).getTime() || 0;
        if (dateA !== dateB) return dateA - dateB;
        return (a.sessionOrder || 1) - (b.sessionOrder || 1);
      });
      var playable = chrono.filter(function(l) {
        return !!(l.mediaUrl && l.mediaUrl.trim());
      });
      var examOnly = g.lectures.every(function(l) { return isItemExam(l); });
      var pool = playable.length > 0 ? playable : chrono;
      var doneCount = pool.filter(function(l) { return completedIds.indexOf(l.id) !== -1; }).length;
      var firstDate = chrono[0] && chrono[0].date ? (new Date(chrono[0].date).getTime() || 0) : 0;
      return {
        name: g.name,
        lectures: g.lectures,
        chronologicalLectures: chrono,
        playableLectures: playable,
        speakers: g.speakers,
        isExamOnly: examOnly,
        doneCount: doneCount,
        targetCount: pool.length,
        firstDate: firstDate,
        visual: getSubjectVisual(g.name)
      };
    });

    groups.sort(function(a, b) {
      if (a.isExamOnly !== b.isExamOnly) return a.isExamOnly ? 1 : -1;
      if (b.playableLectures.length !== a.playableLectures.length) {
        return b.playableLectures.length - a.playableLectures.length;
      }
      if (b.lectures.length !== a.lectures.length) {
        return b.lectures.length - a.lectures.length;
      }
      return a.firstDate - b.firstDate;
    });

    return groups;
  }, [filteredLectures, completedIds]);

  var currentSubjectGroupObj = React.useMemo(function() {
    if (!activeSubjectGroup) return null;
    return subjectGroups.find(function(g) { return g.name === activeSubjectGroup; }) || null;
  }, [activeSubjectGroup, subjectGroups]);

  var handlePlaySubjectPlaylist = function(group, startLec) {
    if (!group) return;
    var queue = group.playableLectures || [];
    var target = startLec || queue[0] || (group.chronologicalLectures && group.chronologicalLectures[0]) || null;
    if (!target) return;
    setActiveSubjectGroup(group.name);
    handleTogglePlaylistAutoPlay(true);
    setActiveLecture(target);
  };

  var processSelectedFile = function(file) {
    if (!file) return;
    setSelectedFile(file);
    if (!newTitle.trim()) {
      setNewTitle(file.name.replace(/\.[^/.]+$/, ""));
    }
  };

  var handleFileSelect = function(e) {
    var file = e.target.files && e.target.files[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  var parseQuizInput = function(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    var trimmed = String(raw).trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        var parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch(e) {}
    }
    var rawBlocks = trimmed.split(/\n\s*\n/);
    var questions = [];
    rawBlocks.forEach(function(block) {
      var lines = block.split("\n").map(function(l) { return l.trim(); }).filter(Boolean);
      if (lines.length < 2) return;
      var qText = "";
      var options = [];
      var correct = 0;
      var explanation = "";

      lines.forEach(function(line) {
        if (line.match(/^(سؤال|س|q|question)[:\s]/i) || (!qText && !line.match(/^([أ-يa-d0-9][\.\-\)]|\*|\-)/i))) {
          qText = line.replace(/^(سؤال|س|q|question)[:\s]*/i, "").trim();
        } else if (line.match(/^(إجابة|الاجابة|حل|correct|answer)[:\s]/i)) {
          var ansStr = line.replace(/^(إجابة|الاجابة|حل|correct|answer)[:\s]*/i, "").trim();
          var num = parseInt(ansStr);
          if (!isNaN(num)) {
            correct = num > 0 ? num - 1 : 0;
          } else if (ansStr.startsWith("أ") || ansStr.toLowerCase().startsWith("a")) correct = 0;
          else if (ansStr.startsWith("ب") || ansStr.toLowerCase().startsWith("b")) correct = 1;
          else if (ansStr.startsWith("ج") || ansStr.toLowerCase().startsWith("c")) correct = 2;
          else if (ansStr.startsWith("د") || ansStr.toLowerCase().startsWith("d")) correct = 3;
        } else if (line.match(/^(شرح|الشرح|explanation)[:\s]/i)) {
          explanation = line.replace(/^(شرح|الشرح|explanation)[:\s]*/i, "").trim();
        } else {
          var opt = line.replace(/^([أ-يa-d0-9][\.\-\)]|\*|\-)\s*/i, "").trim();
          if (opt) options.push(opt);
        }
      });

      if (qText && options.length > 0) {
        questions.push({
          question: qText,
          options: options,
          correct: correct,
          explanation: explanation
        });
      }
    });
    return questions;
  };

  var handleAddSessionForLecture = function(targetLec) {
    if (!targetLec) return;
    var targetDate = (targetLec.date || "").trim() || new Date().toISOString().split("T")[0];
    var sameDateLectures = lectures.filter(function(l) {
      return (l.date || "").trim() === targetDate;
    });
    var maxSession = 1;
    sameDateLectures.forEach(function(l) {
      var s = parseInt(l.sessionOrder) || 1;
      if (s > maxSession) maxSession = s;
    });
    var nextSession = maxSession + 1;

    setNewDate(targetDate);
    setNewSessionOrder(nextSession);
    setNewSubject(targetLec.subject || "");
    setNewTitle("");
    setNewSpeaker("");
    setNewMediaUrl("");
    setNewHandoutUrl("");
    setNewHandoutName("");
    setNewAudioSummaryUrl("");
    setNewWrittenSummary("");
    setNewQuizText("");
    setNewNotes("");
    setNewZoomUrl("");
    setNewMeetingId("");
    setNewPasscode("");
    setNewZoomTimeStr("");
    setSelectedFile(null);

    setIsAddingNextPart(false);
    if (activeLecture) setActiveLecture(null);
    setShowAddModal(true);
  };

  var _extractPartNumberAndBase = function(rawTitle) {
    var title = (rawTitle || "").trim();
    var partMap = {
      "الأول": 1, "الاول": 1,
      "الثاني": 2, "التاني": 2,
      "الثالث": 3, "التالت": 3,
      "الرابع": 4, "الخامس": 5,
      "السادس": 6, "السابع": 7,
      "الثامن": 8, "التاسع": 9, "العاشر": 10
    };
    var re = /\s*[-–—]?\s*\(?\s*الجزء\s+(الأول|الاول|الثاني|التاني|الثالث|التالت|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|\d+)\s*\)?\s*$/i;
    var m = title.match(re);
    var partNum = 1;
    var baseTitle = title;
    if (m) {
      var token = (m[1] || "").trim();
      partNum = partMap[token] || parseInt(token, 10) || 1;
      baseTitle = title.replace(re, "").trim();
    }
    return { baseTitle: baseTitle || title, partNum: partNum };
  };

  var _formatPartLabel = function(num) {
    var labels = {
      1: "الجزء الأول",
      2: "الجزء الثاني",
      3: "الجزء الثالث",
      4: "الجزء الرابع",
      5: "الجزء الخامس",
      6: "الجزء السادس",
      7: "الجزء السابع",
      8: "الجزء الثامن",
      9: "الجزء التاسع",
      10: "الجزء العاشر"
    };
    return labels[num] || ("الجزء " + num);
  };

  var handleAddNextPartForLecture = function(targetLec) {
    if (!targetLec) return;
    var targetDate = (targetLec.date || "").trim() || new Date().toISOString().split("T")[0];
    var sameDateLectures = lectures.filter(function(l) {
      return (l.date || "").trim() === targetDate;
    });
    var maxSession = 1;
    sameDateLectures.forEach(function(l) {
      var s = parseInt(l.sessionOrder) || 1;
      if (s > maxSession) maxSession = s;
    });

    var parsedInfo = _extractPartNumberAndBase(targetLec.title);
    var maxPartNum = parsedInfo.partNum || 1;
    sameDateLectures.forEach(function(l) {
      var info = _extractPartNumberAndBase(l.title);
      if (info.baseTitle === parsedInfo.baseTitle && info.partNum > maxPartNum) {
        maxPartNum = info.partNum;
      }
    });
    var nextPartTitle = parsedInfo.baseTitle + " - " + _formatPartLabel(maxPartNum + 1);

    var firstHandout = (Array.isArray(targetLec.handouts) && targetLec.handouts.length > 0) ? targetLec.handouts[0] : null;
    var copiedHandoutUrl = (targetLec.handoutUrl || (firstHandout && firstHandout.url) || "").trim();
    var copiedHandoutName = (targetLec.handoutName || (firstHandout && firstHandout.name) || "").trim();

    setNewDate(targetDate);
    setNewSessionOrder(maxSession + 1);
    setNewSubject(targetLec.subject || "");
    setNewSpeaker(targetLec.speaker || "");
    setNewTitle(nextPartTitle);
    setNewMediaUrl("");
    setNewHandoutUrl(copiedHandoutUrl);
    setNewHandoutName(copiedHandoutName);
    setNewAudioSummaryUrl("");
    setNewWrittenSummary("");
    setNewQuizText("");
    setNewNotes("");
    setNewZoomUrl("");
    setNewMeetingId("");
    setNewPasscode("");
    setNewZoomTimeStr("");
    setSelectedFile(null);

    setIsAddingNextPart(true);
    if (activeLecture) setActiveLecture(null);
    setShowAddModal(true);
  };

  var handleAddLecture = async function(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!newTitle.trim()) return;

    var finalUrl = newMediaUrl.trim();

    if (selectedFile) {
      try {
        setIsUploading(true);
        setUploadStatusText("جاري قراءة وتجهيز الملف من جهازك...");
        var base64Data = await new Promise(function(resolve, reject) {
          var reader = new FileReader();
          reader.onload = function() {
            var result = reader.result;
            var base64 = typeof result === "string" && result.includes(",") ? result.split(",")[1] : result;
            resolve(base64);
          };
          reader.onerror = reject;
          reader.readAsDataURL(selectedFile);
        });

        setUploadStatusText("جاري الرفع المباشر إلى التخزين السحابي...");
        var response = await fetch(cfg.driveUploadEndpoint, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            fileName: selectedFile.name,
            mimeType: selectedFile.type || "application/octet-stream",
            base64Data: base64Data
          })
        });

        var resData = await response.json();
        if (resData.status === "success" && (resData.fileUrl || resData.fileId)) {
          finalUrl = resData.fileUrl || ("https://drive.google.com/file/d/" + resData.fileId + "/view");
        } else {
          throw new Error(resData.message || "تعذر إكمال الرفع");
        }
      } catch (err) {
        alert("تنبيه: حدث خطأ أثناء الرفع السحابي: " + err.message);
        setIsUploading(false);
        setUploadStatusText("");
        return;
      }
    }

    var parsedQuiz = parseQuizInput(newQuizText);
    var hasZoom = !!(newZoomUrl && newZoomUrl.trim());
    var newLec = {
      id: "lec-" + Date.now(),
      title: newTitle.trim(),
      subject: newSubject.trim() || "عام",
      speaker: newSpeaker.trim() || "غير محدد",
      date: newDate,
      sessionOrder: parseInt(newSessionOrder) || 1,
      mediaUrl: finalUrl,
      zoomUrl: newZoomUrl.trim(),
      meetingId: newMeetingId.trim(),
      passcode: newPasscode.trim(),
      zoomTimeStr: newZoomTimeStr.trim(),
      handoutUrl: newHandoutUrl.trim(),
      handoutName: newHandoutName.trim() || (newHandoutUrl.trim() ? "ملف المرفقات (Handout)" : ""),
      audioSummaryUrl: newAudioSummaryUrl.trim(),
      writtenSummary: newWrittenSummary.trim(),
      quizQuestions: parsedQuiz,
      notes: newNotes.trim(),
      lastPosition: 0,
      podcastDialogue: ""
    };

    cloud.saveLecture(newLec).then(function(syncedLec) {
      if (syncedLec && syncedLec.contentDriveFileId) {
        setLectures(function(prev) {
          var next = prev.map(function(l) { return l.id === syncedLec.id ? Object.assign({}, l, syncedLec) : l; });
          saveLecturesCache(next);
          return next;
        });
      }
    }).catch(function(err) {
      console.error("saveLecture (add) error:", err);
    });
    if (hasZoom && newBroadcastZoom && window.NotificationService && typeof window.NotificationService.broadcastZoomLinkNotification === "function") {
      window.NotificationService.broadcastZoomLinkNotification(newLec);
    } else if (window.NotificationService && typeof window.NotificationService.broadcastNewLectureNotification === "function") {
      window.NotificationService.broadcastNewLectureNotification(newLec);
    }
    setShowAddModal(false);
    setIsAddingNextPart(false);
    setIsUploading(false);
    setSelectedFile(null);
    setNewTitle("");
    setNewSubject("");
    setNewSpeaker("");
    setNewMediaUrl("");
    setNewZoomUrl("");
    setNewMeetingId("");
    setNewPasscode("");
    setNewZoomTimeStr("");
    setNewHandoutUrl("");
    setNewHandoutName("");
    setNewAudioSummaryUrl("");
    setNewWrittenSummary("");
    setNewQuizText("");
    setNewNotes("");
  };

  var openEditModal = function(lec, targetTab) {
    if (!lec) return;
    setEditingLecture(Object.assign({}, lec));
    setEditModalTab(targetTab || "all");
    setEditingHandoutUrl(lec.handoutUrl || "");
    setEditingHandoutName(lec.handoutName || "");
    setEditingQuizText(
      Array.isArray(lec.quizQuestions) && lec.quizQuestions.length > 0
        ? JSON.stringify(lec.quizQuestions, null, 2)
        : (typeof lec.quizQuestions === "string" ? lec.quizQuestions : "")
    );

    // إذا كان للمحاضرة حزمة مخزنة على Google Drive أحدث أو غير محملة بالكامل في الذاكرة، نستدعيها قبل التعديل
    var needsBundle = Boolean(
      lec.contentDriveFileId &&
      (
        !lec.summaryData ||
        !(lec.transcript && lec.transcript.trim()) ||
        (lec._bundledDriveFileId !== lec.contentDriveFileId && lec._hydratedDriveFileId !== lec.contentDriveFileId)
      )
    );
    if (needsBundle && cloud && typeof cloud.fetchLectureBundleFromDrive === "function") {
      cloud.fetchLectureBundleFromDrive(lec).then(function(bundle) {
        if (!bundle || typeof bundle !== "object") return;
        setEditingLecture(function(prev) {
          if (!prev || prev.id !== lec.id) return prev;
          return Object.assign({}, prev, {
            transcript: bundle.transcript || prev.transcript || "",
            transcriptText: bundle.transcript || prev.transcriptText || "",
            writtenSummary: bundle.writtenSummary || prev.writtenSummary || "",
            summaryData: bundle.summaryData || prev.summaryData || null,
            summaryDataJson: bundle.summaryData ? JSON.stringify(bundle.summaryData) : (prev.summaryDataJson || ""),
            visualsData: bundle.visualsData || prev.visualsData || null,
            visualsDataJson: bundle.visualsData ? JSON.stringify(bundle.visualsData) : (prev.visualsDataJson || ""),
            quizQuestions: (Array.isArray(bundle.quizQuestions) && bundle.quizQuestions.length > 0) ? bundle.quizQuestions : (prev.quizQuestions || []),
            _hydratedDriveFileId: lec.contentDriveFileId
          });
        });
        if (Array.isArray(bundle.quizQuestions) && bundle.quizQuestions.length > 0) {
          setEditingQuizText(JSON.stringify(bundle.quizQuestions, null, 2));
        }
      }).catch(function() {});
    }
  };

  var handleUploadHandout = async function(fileOrFiles) {
    if (!fileOrFiles) return;
    var files = [];
    if (fileOrFiles.length !== undefined && typeof fileOrFiles.length === "number") {
      for (var fIdx = 0; fIdx < fileOrFiles.length; fIdx++) {
        files.push(fileOrFiles[fIdx]);
      }
    } else {
      files.push(fileOrFiles);
    }
    if (files.length === 0) return;

    try {
      setIsUploadingHandout(true);
      var uploadedItems = [];
      for (var i = 0; i < files.length; i++) {
        var file = files[i];
        var base64Data = await new Promise(function(resolve, reject) {
          var reader = new FileReader();
          reader.onload = function() {
            var result = reader.result;
            var base64 = typeof result === "string" && result.includes(",") ? result.split(",")[1] : result;
            resolve(base64);
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        var response = await fetch(cfg.driveUploadEndpoint, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || "application/pdf",
            base64Data: base64Data
          })
        });

        var resData = await response.json();
        if (resData.status === "success" && (resData.fileUrl || resData.fileId)) {
          var finalFileUrl = resData.fileUrl || ("https://drive.google.com/file/d/" + resData.fileId + "/view");
          uploadedItems.push({
            id: "h-" + Date.now() + "-" + Math.random().toString(36).substr(2, 4),
            url: finalFileUrl,
            name: file.name
          });
        } else {
          throw new Error(resData.message || ("فشل رفع الملف: " + file.name));
        }
      }

      setEditingLecture(function(prev) {
        if (!prev) return prev;
        var existing = Array.isArray(prev.handouts)
          ? prev.handouts.slice()
          : (prev.handoutUrl ? [{ id: "h-0", url: prev.handoutUrl, name: prev.handoutName || "ملف الهاند آوت" }] : []);
        var combined = existing.concat(uploadedItems);
        return Object.assign({}, prev, {
          handouts: combined,
          handoutUrl: combined[0] ? combined[0].url : "",
          handoutName: combined[0] ? combined[0].name : ""
        });
      });

      if (window.NotificationService && typeof window.NotificationService.broadcastHandoutNotification === "function" && editingLecture) {
        window.NotificationService.broadcastHandoutNotification(editingLecture);
      }
      alert(uploadedItems.length > 1 ? "✅ تم رفع " + uploadedItems.length + " مرفقات بنجاح!" : "✅ تم رفع الملف وإضافته للمرفقات بنجاح!");
    } catch(err) {
      alert("خطأ أثناء رفع المرفقات: " + err.message);
    } finally {
      setIsUploadingHandout(false);
    }
  };

  var handleSaveEdit = function(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!editingLecture || !editingLecture.title.trim()) return;
    var parsedQuiz = parseQuizInput(editingQuizText);

    var currentHandouts = Array.isArray(editingLecture.handouts)
      ? editingLecture.handouts.filter(function(h) { return h && h.url && h.url.trim(); })
      : (editingLecture.handoutUrl ? [{ id: "h-0", url: editingLecture.handoutUrl.trim(), name: editingLecture.handoutName || "ملف الهاند آوت" }] : []);

    var shouldBroadcastZoom = !!(editingLecture.zoomUrl && editingLecture.zoomUrl.trim() && (editingLecture.broadcastZoomImmediately !== false));

    var trimmedMediaUrl = (editingLecture.mediaUrl || "").trim();
    var newZoomTrimmed = (editingLecture.zoomUrl || "").trim();
    var newZoomTimeTrimmed = (editingLecture.zoomTimeStr || "").trim();
    var origLec = lectures.find(function(l) { return l.id === editingLecture.id; });
    var zoomChanged = !!(newZoomTrimmed && (!origLec || (origLec.zoomUrl || "").trim() !== newZoomTrimmed || (origLec.zoomTimeStr || "").trim() !== newZoomTimeTrimmed));

    var updated = Object.assign({}, editingLecture, {
      title: editingLecture.title.trim(),
      subject: (editingLecture.subject || "").trim() || "عام",
      speaker: (editingLecture.speaker || "").trim() || "غير محدد",
      date: (editingLecture.date || "").trim(),
      sessionOrder: parseInt(editingLecture.sessionOrder) || 1,
      isExam: !!editingLecture.isExam,
      itemType: editingLecture.itemType || (editingLecture.isExam ? "exam" : "lecture"),
      notes: (editingLecture.notes || "").trim(),
      mediaUrl: trimmedMediaUrl,
      mediaUrlCleared: !trimmedMediaUrl,
      zoomUrl: newZoomTrimmed,
      meetingId: (editingLecture.meetingId || "").trim(),
      passcode: (editingLecture.passcode || "").trim(),
      zoomTimeStr: newZoomTimeTrimmed,
      handouts: currentHandouts,
      handoutUrl: currentHandouts[0] ? currentHandouts[0].url : (editingHandoutUrl || "").trim(),
      handoutName: currentHandouts[0] ? currentHandouts[0].name : (editingHandoutName || "").trim(),
      audioSummaryUrl: (editingLecture.audioSummaryUrl || "").trim(),
      writtenSummary: (editingLecture.writtenSummary || "").trim(),
      summaryData: editingLecture.summaryData || null,
      summaryDataJson: editingLecture.summaryDataJson || "",
      visualsData: editingLecture.visualsData || null,
      visualsDataJson: editingLecture.visualsDataJson || "",
      quizQuestions: (Array.isArray(parsedQuiz) && parsedQuiz.length > 0) ? parsedQuiz : (editingLecture.quizQuestions || [])
    });
    if (zoomChanged) {
      updated.zoomReminder1dSent = false;
      updated.zoomReminder1hSent = false;
      updated.zoomReminderSoonSent = false;
      updated.zoomReminderOpenSent = false;
      updated.zoomExpiredAt = "";
    }
    cloud.saveLecture(updated, {
      allowEmptyMedia: true
    }).then(function(syncedLec) {
      if (syncedLec && syncedLec.contentDriveFileId) {
        setLectures(function(prev) {
          var next = prev.map(function(l) { return l.id === syncedLec.id ? Object.assign({}, l, syncedLec) : l; });
          saveLecturesCache(next);
          return next;
        });
        setActiveLecture(function(prevAct) {
          return (prevAct && prevAct.id === syncedLec.id) ? Object.assign({}, prevAct, syncedLec) : prevAct;
        });
      }
    }).catch(function(err) {
      console.error("saveLecture error:", err);
      alert("تعذر حفظ التعديلات سحابياً: " + ((err && err.message) || err));
    });
    setLectures(function(prev) {
      var next = prev.map(function(l) { return l.id === updated.id ? Object.assign({}, l, updated) : l; });
      saveLecturesCache(next);
      return next;
    });
    if (shouldBroadcastZoom && window.NotificationService && typeof window.NotificationService.broadcastZoomLinkNotification === "function") {
      window.NotificationService.broadcastZoomLinkNotification(updated);
    }
    if (activeLecture && activeLecture.id === updated.id) {
      setActiveLecture(updated);
    }
    setEditingLecture(null);
  };

  var handleDeleteLecture = async function(lec) {
    if (!lec) return;
    if (!window.confirm("هل ترغب في نقل محاضرة «" + (lec.title || "هذه المحاضرة") + "» إلى سلة المحذوفات؟\n\n💡 سيتم الاحتفاظ بالمحاضرة لمدة 7 أيام ويمكنك استرجاعها في أي وقت بضغطة زر.")) return;
    try {
      if (cloud && cloud.moveToRecycleBin) {
        await cloud.moveToRecycleBin(lec, "lecture", currentUser);
      } else {
        await cloud.deleteDocument("lectures", lec.id);
      }
      setLectures(function(prev) { return prev.filter(function(l) { return l.id !== lec.id; }); });
      if (activeLecture && activeLecture.id === lec.id) {
        setActiveLecture(null);
      }
      alert("🗑️ تم نقل المحاضرة إلى سلة المحذوفات بنجاح. يمكنك استرجاعها خلال 7 أيام من سلة المحذوفات.");
    } catch(err) {
      alert("خطأ أثناء النقل لسلة المحذوفات: " + (err.message || err));
    }
  };

  // إلغاء ومسح رابط الزوم للمحاضرة فوراً (في حال إلغاء اللقاء أو تغييره)
  var handleClearZoomLink = function(lec) {
    if (!lec) return;
    if (!window.confirm("هل تريد بالتأكيد إلغاء ومسح رابط الزوم لمحاضرة «" + (lec.title || "") + "»؟\n(في حال إلغاء اللقاء المباشر)")) return;
    var updated = Object.assign({}, lec, {
      zoomUrl: "",
      meetingId: "",
      passcode: "",
      zoomTimeStr: ""
    });
    cloud.saveLecture(updated);
    if (activeLecture && activeLecture.id === updated.id) {
      setActiveLecture(updated);
    }
  };

  var handleSavePosition = function(sec) {
    if (!activeLecture) return;
    setActiveLecture(Object.assign({}, activeLecture, { lastPosition: sec }));
    if (cloud && typeof cloud.recordStudyProgress === "function") {
      cloud.recordStudyProgress("lecPos", activeLecture.id, sec, { flushNow: true });
    } else if (cloud && typeof cloud.updatePlaybackPosition === "function") {
      cloud.updatePlaybackPosition(activeLecture.id, sec);
    }
  };

  return React.createElement(
    "div",
    { className: "space-y-6 pb-12" },

    // ترويسة
    React.createElement(
      "div",
      { className: "flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm" },
      React.createElement(
        "div",
        { className: "flex items-center gap-3 flex-wrap" },
        React.createElement("h2", { className: "text-lg sm:text-xl font-bold text-slate-900 dark:text-white" }, "المحاضرات الدراسية"),
        totalLecturesCount > 0 && React.createElement(
          "div",
          { className: "inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-semibold" },
          React.createElement("span", { className: "w-2 h-2 rounded-full bg-emerald-500 animate-pulse" }),
          React.createElement("span", null, "السنة الأولى • الترم الأول: " + passedLecturesCount + " من " + totalLecturesCount + " محاضرة")
        )
      ),
      React.createElement(
        "div",
        { className: "flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end" },
        // زر بنك الأسئلة المجمع وطباعة PDF (ملف موحد مباشر من جوجل درايف بدون استهلاك لـ Vercel)
        lectures.length > 0 && React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { setShowQuestionBank(true); },
            title: "تجميع كل أسئلة المحاضرات وإجاباتها مع إمكانية طباعة PDF",
            className: "px-3.5 py-2.5 rounded-xl text-xs md:text-sm font-bold flex items-center gap-2 transition-all shadow-xs active:scale-95 bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-700/20"
          },
          React.createElement("span", null, "📚"),
          React.createElement("span", null, "بنك الأسئلة و PDF")
        ),
        // زر الفلترة والبحث المخصص لجميع المستخدمين
        lectures.length > 0 && React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { setShowFilterModal(true); },
            className: "px-3.5 py-2.5 rounded-xl text-xs md:text-sm font-bold flex items-center gap-2 transition-all shadow-xs active:scale-95 border " +
              (isFiltered
                ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700"
                : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-750")
          },
          React.createElement("span", null, "🔍"),
          React.createElement("span", null, "تصفية وبحث"),
          isFiltered && React.createElement(
            "span",
            { className: "px-1.5 py-0.5 text-[10px] bg-emerald-600 text-white rounded-full font-bold" },
            activeFiltersCount
          )
        ),
        currentUser.role === "admin" && props.onOpenRecycleBin && React.createElement(
          "button",
          {
            type: "button",
            onClick: props.onOpenRecycleBin,
            title: "سلة المحذوفات والأرشيف المؤقت (حفظ واسترجاع العناصر المحذوفة لمدة 7 أيام)",
            className: "px-3.5 py-2.5 rounded-xl text-xs md:text-sm font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 transition-all shadow-xs active:scale-95"
          },
          React.createElement("span", null, "🗑️"),
          React.createElement("span", null, "سلة المحذوفات")
        ),
        currentUser.role === "admin" && React.createElement(
          "button",
          {
            onClick: function() { setIsAddingNextPart(false); setShowAddModal(true); },
            className: "bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl font-bold text-xs md:text-sm shadow-md flex items-center gap-2"
          },
          React.createElement("span", null, "➕"),
          React.createElement("span", null, "إضافة محاضرة")
        )
      )
    ),

    // كارت العد التنازلي التفاعلي المباشر لأقرب محاضرة زوم قادمة بتصميم عصري وأنيق
    (function() {
      var zoomLectures = lectures.filter(function(l) {
        if (!l || !l.zoomUrl || !l.date) return false;
        // إخفاء كارت العد التنازلي التفاعلي فوراً عند الساعة 9:00 مساءً من يوم المحاضرة
        if (utils && utils.isZoomExpired && utils.isZoomExpired(l.date, l.zoomTimeStr || l.startTime, l.notes)) {
          return false;
        }
        return true;
      });
      if (zoomLectures.length === 0) return null;

      var bestLec = null;
      var bestCd = null;

      for (var i = 0; i < zoomLectures.length; i++) {
        var l = zoomLectures[i];
        var cd = (utils && utils.getCountdownInfo) ? utils.getCountdownInfo(l.date, l.zoomTimeStr || l.startTime) : null;
        if (cd && (cd.status === "live" || cd.status === "upcoming")) {
          if (!bestCd || cd.diffMs < bestCd.diffMs) {
            bestLec = l;
            bestCd = cd;
          }
        }
      }

      if (!bestLec || !bestCd) return null;

      var isLive = bestCd.status === "live";

      // تنسيق الوقت المكتوب بأسلوب نظيف
      var displayTime = bestLec.zoomTimeStr ? bestLec.zoomTimeStr.replace(/Oct\s*\d+,\s*\d+\s*/i, "").trim() : "05:45 مساءً";

      return React.createElement(
        "div",
        {
          className: "p-5 sm:p-6 rounded-3xl border transition-all shadow-md flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-5 " +
            (isLive
              ? "bg-gradient-to-r from-rose-50 via-red-50 to-orange-50 dark:from-rose-950/60 dark:to-slate-900 border-rose-300 dark:border-rose-800"
              : "bg-gradient-to-r from-blue-50/90 via-white to-indigo-50/80 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/50 border-blue-200/80 dark:border-slate-800")
        },
        // قسم اليمين: معلومات وتفاصيل المحاضرة
        React.createElement(
          "div",
          { className: "space-y-2 min-w-0 flex-1" },
          React.createElement(
            "div",
            { className: "flex items-center gap-2 flex-wrap" },
            React.createElement(
              "span",
              {
                className: "px-3 py-1 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-2xs " +
                  (isLive ? "bg-rose-500 text-white animate-pulse" : "bg-blue-600 text-white")
              },
              isLive ? "🔴 المحاضرة جارية الآن" : "🎥 اللقاء القادم عبر زوم"
            ),
            bestLec.subject && React.createElement(
              "span",
              { className: "px-2.5 py-1 rounded-xl bg-indigo-100/80 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 text-xs font-bold border border-indigo-200/60 dark:border-indigo-800" },
              bestLec.subject
            ),
            React.createElement(
              "span",
              { className: "px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-mono font-bold border border-slate-200 dark:border-slate-700" },
              "📅 " + bestLec.date + " (" + displayTime + ")"
            )
          ),
          React.createElement(
            "h3",
            { className: "text-lg sm:text-xl font-black text-slate-900 dark:text-white pt-0.5 tracking-tight" },
            bestLec.title
          ),
          React.createElement(
            "p",
            { className: "text-xs font-semibold text-slate-600 dark:text-slate-400" },
            "المحاضر: " + bestLec.speaker
          )
        ),

        // قسم المنتصف: مربعات العداد الرقمي الأنيقة (Countdown Blocks)
        !isLive && React.createElement(
          "div",
          { className: "flex items-center justify-center gap-2 bg-white/80 dark:bg-slate-800/80 p-2.5 rounded-2xl border border-blue-100 dark:border-slate-700/80 shadow-2xs self-center lg:self-auto shrink-0" },
          bestCd.days > 0 && React.createElement(
            "div",
            { className: "text-center px-3 py-1.5 rounded-xl bg-blue-50/70 dark:bg-slate-900 min-w-[54px]" },
            React.createElement("div", { className: "text-base font-black text-blue-700 dark:text-blue-400 font-mono" }, bestCd.days),
            React.createElement("div", { className: "text-[10px] font-bold text-slate-500" }, "أيام")
          ),
          React.createElement(
            "div",
            { className: "text-center px-3 py-1.5 rounded-xl bg-blue-50/70 dark:bg-slate-900 min-w-[54px]" },
            React.createElement("div", { className: "text-base font-black text-blue-700 dark:text-blue-400 font-mono" }, bestCd.hours || 0),
            React.createElement("div", { className: "text-[10px] font-bold text-slate-500" }, "ساعة")
          ),
          React.createElement(
            "div",
            { className: "text-center px-3 py-1.5 rounded-xl bg-blue-50/70 dark:bg-slate-900 min-w-[54px]" },
            React.createElement("div", { className: "text-base font-black text-blue-700 dark:text-blue-400 font-mono" }, bestCd.mins || 0),
            React.createElement("div", { className: "text-[10px] font-bold text-slate-500" }, "دقيقة")
          )
        ),

        // قسم اليسار: زر الدخول وبيانات الاجتماع بنسخ سريع
        React.createElement(
          "div",
          { className: "flex flex-col sm:flex-row lg:flex-col items-center justify-center gap-2.5 shrink-0" },
          React.createElement(
            "a",
            {
              href: bestLec.zoomUrl,
              target: "_blank",
              rel: "noopener noreferrer",
              className: "w-full px-6 py-3 rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-md hover:scale-102 transition-all active:scale-95 " +
                (isLive
                  ? "bg-rose-600 hover:bg-rose-700 text-white animate-pulse shadow-rose-500/20"
                  : "bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/20")
            },
            React.createElement("span", { className: "text-base" }, "🎥"),
            React.createElement("span", null, isLive ? "دخول الزوم الآن 🚀" : "دخول قاعة زوم")
          ),
          (bestLec.meetingId || bestLec.passcode) && React.createElement(
            "div",
            { className: "flex items-center gap-1.5 w-full justify-center" },
            bestLec.meetingId && React.createElement(
              "button",
              {
                type: "button",
                onClick: function() {
                  if (navigator.clipboard) {
                    navigator.clipboard.writeText(bestLec.meetingId);
                    alert("تم نسخ Meeting ID: " + bestLec.meetingId);
                  }
                },
                title: "اضغط لنسخ المعرّف",
                className: "px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-mono font-bold flex items-center gap-1 transition-colors shadow-2xs"
              },
              "ID: " + bestLec.meetingId,
              React.createElement("span", null, "📋")
            ),
            bestLec.passcode && React.createElement(
              "button",
              {
                type: "button",
                onClick: function() {
                  if (navigator.clipboard) {
                    navigator.clipboard.writeText(bestLec.passcode);
                    alert("تم نسخ كلمة السر: " + bestLec.passcode);
                  }
                },
                title: "اضغط لنسخ كلمة السر",
                className: "px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-mono font-bold flex items-center gap-1 transition-colors shadow-2xs"
              },
              "Pass: " + bestLec.passcode,
              React.createElement("span", null, "📋")
            )
          )
        )
      );
    })(),

    // بطاقة شريط إنجاز ومتابعة المنهج الدراسي (Progress Tracker)
    (function() {
      if (!lectures || lectures.length === 0) return null;
      var totalAll = lectures.length;
      
      // المحاضرات المرفوعة والمتاحة للدراسة فعلياً حتى الآن (التي لها تسجيل صوت/فيديو أو ملخصات أو ملفات)
      var availableLectures = lectures.filter(function(l) {
        var hasMedia = !!(l.mediaUrl && l.mediaUrl.trim());
        var hasHandout = !!(l.handoutUrl && l.handoutUrl.trim());
        var hasAudio = !!(l.audioSummaryUrl && l.audioSummaryUrl.trim());
        var hasWritten = !!(l.writtenSummary && l.writtenSummary.trim());
        return hasMedia || hasHandout || hasAudio || hasWritten;
      });

      var targetPool = availableLectures.length > 0 ? availableLectures : lectures;
      var totalTarget = targetPool.length;
      var isAvailableMode = availableLectures.length > 0;

      var done = targetPool.filter(function(l) {
        return completedIds.indexOf(l.id) !== -1;
      }).length;
      var pct = totalTarget > 0 ? Math.min(100, Math.round((done / totalTarget) * 100)) : 0;

      return React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3 transition-all animate-in fade-in duration-300" },
        React.createElement(
          "div",
          { className: "flex items-center justify-between gap-3 flex-wrap" },
          React.createElement(
            "div",
            { className: "flex items-center gap-3" },
            React.createElement("span", { className: "text-2xl sm:text-3xl" }, "🎓"),
            React.createElement(
              "div",
              null,
              React.createElement(
                "h4",
                { className: "text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight" },
                isAvailableMode ? "إنجازك في المحاضرات المتاحة حتى الآن" : "إنجازك الدراسي في محاضرات الترم"
              ),
              React.createElement(
                "p",
                { className: "text-[11px] text-slate-500 dark:text-slate-400 mt-1" },
                pct === 100
                  ? "🎉 أحسنت! أنت مواكب للمنهج تماماً وأتممت دراسة كافة المحاضرات المتاحة حالياً."
                  : (done > 0
                      ? ("أتممت دراسة " + done + " من أصل " + totalTarget + " محاضرة متاحة حتى الآن 🌿")
                      : "لم تسجل أي محاضرة مدروسة بعد • اضغط على المربع (✓) بجانب المحاضرة عند إنهائها لاحتسابها.")
              )
            )
          ),
          React.createElement(
            "div",
            { className: "flex items-center gap-2 mr-auto sm:mr-0" },
            React.createElement(
              "span",
              { className: "text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800" },
              done + " من " + totalTarget + " متاحة"
            ),
            React.createElement(
              "span",
              { className: "text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 font-mono" },
              pct + "%"
            )
          )
        ),
        // شريط التقدم المرئي
        React.createElement(
          "div",
          { className: "w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-200/60 dark:border-slate-700/60" },
          pct > 0 && React.createElement(
            "div",
            {
              className: "h-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-400 rounded-full transition-all duration-500 shadow-xs",
              style: { width: pct + "%" }
            }
          )
        ),
        // سطر إيضاح إجمالي محاضرات جدول الترم
        isAvailableMode && React.createElement(
          "div",
          { className: "flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 pt-0.5 px-0.5" },
          React.createElement("span", null, "تم رفع " + totalTarget + " من إجمالي " + totalAll + " محاضرة مجدولة بالترم"),
          React.createElement("span", { className: "font-mono" }, "المرفوع: " + Math.round((totalTarget / totalAll) * 100) + "%")
        )
      );
    })(),

    // شريط إشعار وتنبيه بسيط عند وجود فلترة نشطة مع زر لإلغائها سريعاً
    isFiltered && React.createElement(
      "div",
      { className: "flex items-center justify-between bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-4 py-2.5 rounded-xl text-xs text-emerald-800 dark:text-emerald-300" },
      React.createElement(
        "div",
        { className: "flex items-center gap-2" },
        React.createElement("span", null, "🎯"),
        React.createElement("span", { className: "font-medium" }, "النتائج معروضة حسب الفلترة المحددة (" + filteredLectures.length + " من " + lectures.length + ")")
      ),
      React.createElement(
        "button",
        {
          type: "button",
          onClick: resetFilters,
          className: "text-[11px] font-bold underline hover:text-emerald-950 dark:hover:text-white"
        },
        "إلغاء الفلترة"
      )
    ),

    // نافذة الفلترة والبحث المنبثقة
    showFilterModal && React.createElement(
      "div",
      {
        className: "fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn",
        onClick: function(e) {
          if (e.target === e.currentTarget) setShowFilterModal(false);
        }
      },
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto" },
        
        // ترويسة المودال
        React.createElement(
          "div",
          { className: "flex items-center justify-between pb-3 border-b border-slate-150 dark:border-slate-800" },
          React.createElement(
            "div",
            { className: "flex items-center gap-2" },
            React.createElement("span", { className: "text-lg" }, "🔍"),
            React.createElement("h3", { className: "font-bold text-sm text-slate-900 dark:text-white" }, "تصفية وبحث المحاضرات")
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setShowFilterModal(false); },
              className: "w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 font-bold text-xs"
            },
            "✕"
          )
        ),

        // حقول الفلترة
        React.createElement(
          "div",
          { className: "space-y-3" },
          React.createElement(
            "div",
            null,
            React.createElement("label", { className: "block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1" }, "بحث بالكلمة"),
            React.createElement("input", {
              type: "text",
              value: searchQuery,
              onChange: function(e) { setSearchQuery(e.target.value); },
              placeholder: "عنوان المحاضرة، اسم المادة، المحاضر...",
              className: "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
            })
          ),
          React.createElement(
            "div",
            null,
            React.createElement("label", { className: "block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1" }, "المادة الدراسية"),
            React.createElement("select", {
              value: selectedSubject,
              onChange: function(e) { setSelectedSubject(e.target.value); },
              className: "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none"
            }, subjectsList.map(function(sub) { return React.createElement("option", { key: sub, value: sub }, sub); }))
          ),
          React.createElement(
            "div",
            null,
            React.createElement("label", { className: "block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1" }, "المحاضر"),
            React.createElement("select", {
              value: selectedSpeaker,
              onChange: function(e) { setSelectedSpeaker(e.target.value); },
              className: "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none"
            }, speakersList.map(function(s) { return React.createElement("option", { key: s, value: s }, s); }))
          ),
          React.createElement(
            "div",
            null,
            React.createElement("label", { className: "block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1" }, "يوم وتاريخ معين"),
            React.createElement("select", {
              value: selectedDate,
              onChange: function(e) { setSelectedDate(e.target.value); },
              className: "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none"
            }, datesList.map(function(d) { return React.createElement("option", { key: d, value: d }, d); }))
          ),
          React.createElement(
            "div",
            null,
            React.createElement("label", { className: "block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1" }, "ترتيب العرض"),
            React.createElement("select", {
              value: sortByDate,
              onChange: function(e) { setSortByDate(e.target.value); },
              className: "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none"
            }, [
              React.createElement("option", { key: "asc", value: "asc" }, "تسلسلي (المحاضرة 1 ⬅ الأخيرة)"),
              React.createElement("option", { key: "desc", value: "desc" }, "عكسي (الأحدث أولاً)")
            ])
          )
        ),

        // أزرار التحكم
        React.createElement(
          "div",
          { className: "flex items-center gap-2 pt-3 border-t border-slate-150 dark:border-slate-800" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setShowFilterModal(false); },
              className: "flex-1 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all active:scale-95"
            },
            "عرض النتائج (" + filteredLectures.length + ")"
          ),
          isFiltered && React.createElement(
            "button",
            {
              type: "button",
              onClick: resetFilters,
              className: "px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
            },
            "مسح الكل"
          )
        )
      )
    ),

    // مبدّل العرض المزدوج: عرض الجدول الزمني مقابل عرض المواد الدراسية
    !isLoadingLectures && lectures.length > 0 && React.createElement(
      "div",
      { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-2.5 sm:px-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs" },
      React.createElement(
        "div",
        { className: "inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 w-full sm:w-auto" },
        React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { handleChangeViewMode("schedule"); },
            className: "flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer " +
              (viewMode === "schedule"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs border border-slate-200/70 dark:border-slate-700"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white")
          },
          React.createElement("span", null, "📅"),
          React.createElement("span", null, "عرض الجدول الزمني")
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { handleChangeViewMode("subjects"); },
            className: "flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer " +
              (viewMode === "subjects"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white")
          },
          React.createElement("span", null, "📚"),
          React.createElement("span", null, "عرض بالمواد"),
          React.createElement(
            "span",
            {
              className: "px-1.5 py-0.5 rounded-full text-[10px] font-black " +
                (viewMode === "subjects"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300")
            },
            subjectGroups.length
          )
        )
      ),
      React.createElement(
        "p",
        { className: "text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1" },
        viewMode === "subjects"
          ? "اختر أي مادة لعرض محاضراتها مجمّعة وتشغيلها وراء بعض تلقائياً"
          : "جميع المحاضرات مرتبة حسب جدول الترم وأيام الجمعة والسبت"
      )
    ),

    // دليل ألوان جدول المحاضرات (الجمعة مقابل السبت، النهار مقابل المساء، والامتحانات) - يظهر في عرض الجدول أو داخل تفاصيل المادة
    !isLoadingLectures && filteredLectures.length > 0 && (viewMode === "schedule" || currentSubjectGroupObj) && React.createElement(
      "div",
      { className: "flex items-center flex-wrap gap-2 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-[11px] font-bold shadow-2xs" },
      React.createElement("span", { className: "text-slate-500 dark:text-slate-400 ml-1" }, "دليل الألوان:"),
      React.createElement("span", { className: "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-sky-100 text-sky-800 dark:bg-sky-900/70 dark:text-sky-200 border border-sky-300 dark:border-sky-700" }, "📅 الجمعة"),
      React.createElement("span", { className: "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 dark:bg-amber-900/70 dark:text-amber-200 border border-amber-300 dark:border-amber-700" }, "📅 السبت"),
      React.createElement("span", { className: "text-slate-300 dark:text-slate-700 hidden sm:inline" }, "|"),
      React.createElement("span", { className: "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-orange-100 text-orange-900 dark:bg-orange-900/65 dark:text-orange-200 border border-orange-300 dark:border-orange-700" }, "☀️ 11:45 ص / 12:00 ظهراً"),
      React.createElement("span", { className: "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-violet-100 text-violet-900 dark:bg-violet-900/65 dark:text-violet-200 border border-violet-300 dark:border-violet-700" }, "🌙 05:45 / 06:00 مساءً"),
      React.createElement("span", { className: "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-200 border border-purple-300 dark:border-purple-700" }, "📝 امتحان (بدون ساعة)")
    ),

    // قائمة أسطر المحاضرات أو عرض المواد الدراسية المجمّعة
    isLoadingLectures ? React.createElement(
      "div",
      { className: "p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 animate-pulse" },
      React.createElement("div", { className: "text-3xl animate-spin inline-block" }, "⏳"),
      React.createElement("h3", { className: "text-base font-bold text-slate-900 dark:text-white" }, "في انتظار تحميل المحاضرات..."),
      React.createElement("p", { className: "text-xs text-slate-500 max-w-sm mx-auto" }, "جاري الاتصال بقاعدة البيانات ومزامنة أحدث المحاضرات والملفات الدراسية.")
    ) : (filteredLectures.length > 0 ? (
      viewMode === "subjects" ? (
        currentSubjectGroupObj ? (function() {
          var g = currentSubjectGroupObj;
          var pct = g.targetCount > 0 ? Math.min(100, Math.round((g.doneCount / g.targetCount) * 100)) : 0;
          return React.createElement(
            "div",
            { className: "space-y-3" },
            // بطاقة رأس المادة مع زر الرجوع وزر التشغيل المتتالي
            React.createElement(
              "div",
              { className: "bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-emerald-200/80 dark:border-emerald-800/60 shadow-sm space-y-3" },
              React.createElement(
                "div",
                { className: "flex flex-col md:flex-row md:items-center justify-between gap-3" },
                React.createElement(
                  "div",
                  { className: "flex items-start sm:items-center gap-3 min-w-0" },
                  React.createElement(
                    "button",
                    {
                      type: "button",
                      onClick: function() { setActiveSubjectGroup(null); },
                      className: "px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer"
                    },
                    React.createElement("span", null, "➡"),
                    React.createElement("span", null, "كل المواد")
                  ),
                  React.createElement(
                    "div",
                    { className: "min-w-0" },
                    React.createElement(
                      "div",
                      { className: "flex items-center gap-2 flex-wrap" },
                      React.createElement("span", { className: "text-xl" }, g.visual.icon),
                      React.createElement("h3", { className: "text-base sm:text-lg font-black text-slate-900 dark:text-white" }, g.name),
                      React.createElement(
                        "span",
                        { className: "px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold" },
                        g.playableLectures.length + " متاحة من " + g.lectures.length
                      )
                    ),
                    g.speakers.length > 0 && React.createElement(
                      "p",
                      { className: "text-xs text-slate-500 dark:text-slate-400 mt-1" },
                      "المحاضرون: " + g.speakers.join(" • ")
                    )
                  )
                ),
                React.createElement(
                  "div",
                  { className: "flex items-center gap-2 flex-wrap shrink-0" },
                  g.playableLectures.length > 0 && React.createElement(
                    "button",
                    {
                      type: "button",
                      onClick: function() { handlePlaySubjectPlaylist(g); },
                      className: "w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer"
                    },
                    React.createElement("span", null, g.playableLectures.length > 1 ? "🔁" : "▶"),
                    React.createElement("span", null, g.playableLectures.length > 1 ? ("تشغيل الـ " + g.playableLectures.length + " محاضرات وراء بعض") : "تشغيل المحاضرة المتاحة")
                  )
                )
              ),
              // شريط تقدم المادة
              React.createElement(
                "div",
                { className: "flex items-center gap-3 pt-1" },
                React.createElement(
                  "div",
                  { className: "flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden" },
                  pct > 0 && React.createElement("div", {
                    className: "h-full bg-emerald-500 rounded-full transition-all duration-500",
                    style: { width: pct + "%" }
                  })
                ),
                React.createElement(
                  "span",
                  { className: "text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0 font-mono" },
                  g.doneCount + "/" + g.targetCount + " (" + pct + "%)"
                )
              )
            ),
            // قائمة محاضرات المادة المختارة
            React.createElement(
              "div",
              { className: "space-y-2" },
              g.chronologicalLectures.map(function(lec) {
                var seq = itemSeqInfo[lec.id] || { isExam: isItemExam(lec), num: 1, titleBadge: "#1", fullLabel: "المحاضرة" };
                var st = getLectureStatus(lec);
                var isCurrent = activeLecture && activeLecture.id === lec.id;
                var isDone = completedIds.indexOf(lec.id) !== -1;
                var hasMultiSessions = (dateSessionsCount[(lec.date || "").trim()] || 0) > 1;

                return React.createElement(window.LectureRow, {
                  key: lec.id,
                  lec: lec,
                  seq: seq,
                  st: st,
                  isCurrent: isCurrent,
                  isCompleted: isDone,
                  hasMultipleSessions: hasMultiSessions,
                  onToggleCompleted: handleToggleCompleted,
                  currentUser: currentUser,
                  utils: utils,
                  onSelect: function(item) { setActiveLecture(item); },
                  onEdit: function(item) { openEditModal(item); },
                  onDelete: function(item) { handleDeleteLecture(item); },
                  onClearZoom: function(item) { handleClearZoomLink(item); },
                  onAddSession: handleAddSessionForLecture,
                  onAddNextPart: handleAddNextPartForLecture
                });
              })
            )
          );
        })() : React.createElement(
          "div",
          { className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" },
          subjectGroups.map(function(g) {
            var pct = g.targetCount > 0 ? Math.min(100, Math.round((g.doneCount / g.targetCount) * 100)) : 0;
            var hasPlayable = g.playableLectures.length > 0;
            return React.createElement(
              "div",
              {
                key: g.name,
                onClick: function() { setActiveSubjectGroup(g.name); },
                className: "group bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-600 p-4 sm:p-5 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-4"
              },
              React.createElement(
                "div",
                { className: "space-y-3" },
                // رأس البطاقة
                React.createElement(
                  "div",
                  { className: "flex items-start justify-between gap-2.5" },
                  React.createElement(
                    "div",
                    { className: "flex items-center gap-2.5 min-w-0" },
                    React.createElement(
                      "div",
                      { className: "w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-xl shrink-0" },
                      g.visual.icon
                    ),
                    React.createElement(
                      "div",
                      { className: "min-w-0" },
                      React.createElement("h3", { className: "text-sm sm:text-base font-black text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors leading-snug" }, g.name),
                      g.speakers.length > 0 && React.createElement("p", { className: "text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5" }, g.speakers.join(" • "))
                    )
                  ),
                  React.createElement(
                    "span",
                    {
                      className: "px-2.5 py-1 rounded-xl text-[11px] font-black shrink-0 border " +
                        (hasPlayable
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                          : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700")
                    },
                    g.lectures.length + " محاضرة"
                  )
                ),
                // شريط التقدم وحالة التوافر
                React.createElement(
                  "div",
                  { className: "space-y-1.5" },
                  React.createElement(
                    "div",
                    { className: "flex items-center justify-between text-[11px] font-bold" },
                    React.createElement("span", { className: hasPlayable ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400" },
                      hasPlayable ? ("🎬 متاح للتشغيل: " + g.playableLectures.length + " من " + g.lectures.length) : "⏳ لم تُرفع التسجيلات بعد"
                    ),
                    React.createElement("span", { className: "font-mono text-slate-500 dark:text-slate-400" }, pct + "%")
                  ),
                  React.createElement(
                    "div",
                    { className: "w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden" },
                    pct > 0 && React.createElement("div", {
                      className: "h-full bg-emerald-500 rounded-full transition-all duration-500",
                      style: { width: pct + "%" }
                    })
                  )
                ),
                // قائمة محاضرات المادة وحالة رفع كل محاضرة بوضوح
                React.createElement(
                  "div",
                  { className: "space-y-1.5 bg-slate-50/80 dark:bg-slate-800/40 rounded-2xl p-2.5 border border-slate-100 dark:border-slate-800/80" },
                  g.chronologicalLectures.map(function(item, idx) {
                    var hasVid = !!(item.mediaUrl && item.mediaUrl.trim());
                    var isItemDone = completedIds.indexOf(item.id) !== -1;
                    return React.createElement(
                      "div",
                      { key: item.id, className: "flex items-center justify-between gap-2 text-[11px]" },
                      React.createElement(
                        "span",
                        { className: "truncate text-slate-700 dark:text-slate-300 font-medium flex items-center gap-1" },
                        isItemDone && React.createElement("span", { title: "أتممت دراستها", className: "text-emerald-600 dark:text-emerald-400 font-black shrink-0" }, "✓"),
                        React.createElement("span", { className: "truncate" }, (idx + 1) + ". " + item.title)
                      ),
                      React.createElement(
                        "span",
                        {
                          className: "shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-bold border " +
                            (hasVid
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                              : "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700")
                        },
                        hasVid ? "🎬 مرفوعة" : "⏳ لم تُرفع"
                      )
                    );
                  })
                )
              ),
              // أزرار البطاقة
              React.createElement(
                "div",
                { className: "flex items-center gap-2 pt-1" },
                React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function(e) {
                      e.stopPropagation();
                      setActiveSubjectGroup(g.name);
                    },
                    className: "flex-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition-all cursor-pointer"
                  },
                  "📂 عرض المحاضرات"
                ),
                hasPlayable && React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function(e) {
                      e.stopPropagation();
                      handlePlaySubjectPlaylist(g);
                    },
                    className: "py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1 shadow-xs transition-all active:scale-95 cursor-pointer shrink-0"
                  },
                  React.createElement("span", null, g.playableLectures.length > 1 ? "🔁" : "▶"),
                  React.createElement("span", null, g.playableLectures.length > 1 ? "تشغيل متتالي" : "تشغيل")
                )
              )
            );
          })
        )
      ) : React.createElement(
        "div",
        { className: "space-y-2" },
        filteredLectures.map(function(lec) {
          var seq = itemSeqInfo[lec.id] || { isExam: isItemExam(lec), num: 1, titleBadge: "#1", fullLabel: "المحاضرة" };
          var st = getLectureStatus(lec);
          var isCurrent = activeLecture && activeLecture.id === lec.id;
          var isDone = completedIds.indexOf(lec.id) !== -1;

          var hasMultiSessions = (dateSessionsCount[(lec.date || "").trim()] || 0) > 1;

          return React.createElement(window.LectureRow, {
            key: lec.id,
            lec: lec,
            seq: seq,
            st: st,
            isCurrent: isCurrent,
            isCompleted: isDone,
            hasMultipleSessions: hasMultiSessions,
            onToggleCompleted: handleToggleCompleted,
            currentUser: currentUser,
            utils: utils,
            onSelect: function(item) { setActiveLecture(item); },
            onEdit: function(item) { openEditModal(item); },
            onDelete: function(item) { handleDeleteLecture(item); },
            onClearZoom: function(item) { handleClearZoomLink(item); },
            onAddSession: handleAddSessionForLecture,
            onAddNextPart: handleAddNextPartForLecture
          });
        })
      )
    ) : React.createElement(
      "div",
      { className: "p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 space-y-3" },
      React.createElement("div", { className: "text-3xl" }, "🎧"),
      React.createElement("h3", { className: "text-base font-bold text-slate-900 dark:text-white" },
        currentUser.role === "admin" ? "لا توجد محاضرات مضافة بعد" : "لا توجد محاضرات متاحة حالياً"
      ),
      React.createElement("p", { className: "text-xs text-slate-500 max-w-sm mx-auto" },
        currentUser.role === "admin"
          ? "يمكنك إضافة رابط يوتيوب مباشر أو رفع ملف المحاضرة من جهازك."
          : "سيتم إشعارك فور قيام المشرف برفع وإتاحة محاضرات جديدة للمنهج الدراسي."
      )
    )),

    // مشغل المحاضرة ومحتواها التفاعلي في نافذة منبثقة مستقلة
    activeLecture && React.createElement(window.LectureViewerModal, {
      activeLecture: activeLecture,
      onClose: function() { setActiveLecture(null); },
      currentUser: currentUser,
      utils: utils,
      cloud: cloud,
      ai: ai,
      itemSeqInfo: itemSeqInfo,
      isItemExam: isItemExam,
      getLectureStatus: getLectureStatus,
      openEditModal: openEditModal,
      handleDeleteLecture: handleDeleteLecture,
      handleClearZoom: handleClearZoomLink,
      handleSavePosition: handleSavePosition,
      filteredLectures: (viewMode === "subjects" && currentSubjectGroupObj) ? currentSubjectGroupObj.chronologicalLectures : filteredLectures,
      playlistLectures: (viewMode === "subjects" && currentSubjectGroupObj) ? currentSubjectGroupObj.chronologicalLectures : filteredLectures,
      playlistTitle: (viewMode === "subjects" && currentSubjectGroupObj)
        ? ("مادة: " + currentSubjectGroupObj.name)
        : (selectedSubject !== "الكل" ? ("مادة: " + selectedSubject) : "قائمة المحاضرات"),
      isPlaylistMode: playlistAutoPlay,
      onTogglePlaylistMode: handleTogglePlaylistAutoPlay,
      completedIds: completedIds,
      onToggleCompleted: handleToggleCompleted,
      onSelectLecture: function(item) {
        setActiveLecture(item);
        setLectures(function(prev) {
          var next = prev.map(function(l) { return l.id === item.id ? Object.assign({}, l, item) : l; });
          saveLecturesCache(next);
          return next;
        });
      },
      hasMultipleSessions: activeLecture && ((dateSessionsCount[(activeLecture.date || "").trim()] || 0) > 1),
      onAddSession: handleAddSessionForLecture,
      onAddNextPart: handleAddNextPartForLecture
    }),

    // نافذة إضافة محاضرة جديدة (للمسؤول فقط)
    showAddModal && React.createElement(window.AddLectureModal, {
      isOpen: showAddModal,
      onClose: function() { setShowAddModal(false); setIsAddingNextPart(false); },
      onSubmit: handleAddLecture,
      isNextPartMode: isAddingNextPart,
      newMediaUrl: newMediaUrl,
      setNewMediaUrl: setNewMediaUrl,
      selectedFile: selectedFile,
      setSelectedFile: setSelectedFile,
      isDraggingFile: isDraggingFile,
      setIsDraggingFile: setIsDraggingFile,
      isUploading: isUploading,
      uploadStatusText: uploadStatusText,
      processSelectedFile: processSelectedFile,
      handleFileSelect: handleFileSelect,
      newSubject: newSubject,
      setNewSubject: setNewSubject,
      subjectsList: subjectsList,
      newDate: newDate,
      setNewDate: setNewDate,
      newSessionOrder: newSessionOrder,
      setNewSessionOrder: setNewSessionOrder,
      newSpeaker: newSpeaker,
      setNewSpeaker: setNewSpeaker,
      newTitle: newTitle,
      setNewTitle: setNewTitle,
      newHandoutUrl: newHandoutUrl,
      setNewHandoutUrl: setNewHandoutUrl,
      newHandoutName: newHandoutName,
      setNewHandoutName: setNewHandoutName,
      newNotes: newNotes,
      setNewNotes: setNewNotes,
      newAudioSummaryUrl: newAudioSummaryUrl,
      setNewAudioSummaryUrl: setNewAudioSummaryUrl,
      newWrittenSummary: newWrittenSummary,
      setNewWrittenSummary: setNewWrittenSummary,
      newQuizText: newQuizText,
      setNewQuizText: setNewQuizText,
      newZoomUrl: newZoomUrl,
      setNewZoomUrl: setNewZoomUrl,
      newMeetingId: newMeetingId,
      setNewMeetingId: setNewMeetingId,
      newPasscode: newPasscode,
      setNewPasscode: setNewPasscode,
      newZoomTimeStr: newZoomTimeStr,
      setNewZoomTimeStr: setNewZoomTimeStr,
      newBroadcastZoom: newBroadcastZoom,
      setNewBroadcastZoom: setNewBroadcastZoom
    }),

    // نافذة إدارة وتعديل المحاضرة (للمسؤول فقط)
    editingLecture && React.createElement(window.LectureEditModal, {
      editingLecture: editingLecture,
      setEditingLecture: setEditingLecture,
      editModalTab: editModalTab,
      setEditModalTab: setEditModalTab,
      editingHandoutUrl: editingHandoutUrl,
      editingHandoutName: editingHandoutName,
      isUploadingHandout: isUploadingHandout,
      handleUploadHandout: handleUploadHandout,
      editingQuizText: editingQuizText,
      setEditingQuizText: setEditingQuizText,
      onSave: handleSaveEdit,
      onClose: function() { setEditingLecture(null); },
      subjectsList: subjectsList
    }),

    // نافذة بنك الأسئلة المجمع وطباعة PDF (ملف واحد موحد من Google Drive)
    showQuestionBank && window.QuestionBankModal && React.createElement(window.QuestionBankModal, {
      isOpen: showQuestionBank,
      onClose: function() { setShowQuestionBank(false); },
      lectures: lectures,
      isAdmin: currentUser.role === "admin"
    })
  );
};
