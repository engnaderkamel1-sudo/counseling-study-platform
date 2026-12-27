// نافذة مشغل المحاضرة التفاعلي بجميع ألسنتها مع أزرار التحكم والتنقل
window.LectureViewerModal = function(props) {
  var activeLecture = props.activeLecture;
  var onClose = props.onClose;
  var currentUser = props.currentUser || {};
  var utils = props.utils || window.APP_UTILS;
  var cloud = props.cloud || window.CloudSyncService;
  var ai = props.ai || window.GeminiAIService;
  var itemSeqInfo = props.itemSeqInfo || {};
  var isItemExam = props.isItemExam;
  var getLectureStatus = props.getLectureStatus;
  var openEditModal = props.openEditModal;
  var handleDeleteLecture = props.handleDeleteLecture;
  var handleSavePosition = props.handleSavePosition;
  var filteredLectures = props.filteredLectures || [];
  var playlistLectures = (Array.isArray(props.playlistLectures) && props.playlistLectures.length > 0)
    ? props.playlistLectures
    : filteredLectures;
  var playlistTitle = props.playlistTitle || "";
  var isPlaylistModeProp = props.isPlaylistMode;
  var onTogglePlaylistMode = props.onTogglePlaylistMode;
  var completedIdsProp = Array.isArray(props.completedIds) ? props.completedIds : [];
  var onToggleCompletedProp = props.onToggleCompleted;
  var onSelectLecture = props.onSelectLecture;
  var isCurrentCompleted = !!(activeLecture && activeLecture.id && completedIdsProp.indexOf(activeLecture.id) !== -1);

  var [activeSubTab, setActiveSubTab] = React.useState("hub"); // 'hub', 'media', 'summary', 'transcript', 'quiz', 'curriculum', 'handout', 'notes'
  var [selectedCurrUrl, setSelectedCurrUrl] = React.useState("");
  var modalScrollRef = React.useRef(null);
  var activeSubTabRef = React.useRef("hub");
  activeSubTabRef.current = activeSubTab;
  var TAB_LABELS_AR = {
    media: "الفيديو",
    transcript: "التفريغ النصي",
    summary: "الملخص",
    quiz: "الكويز",
    curriculum: "المنهج",
    handout: "الملازم",
    notes: "الملاحظات"
  };

  // مطابقة ذكية لمحاضرة الجدول مع ملف المنهج المقابل لها (دون أي طلبات سحابية)
  var normalizeArTitle = function(s) {
    return String(s || "")
      .replace(/[\u064b-\u065f\u0670]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/[^\u0621-\u064a0-9a-zA-Z\s]/g, " ")
      .replace(/\bال/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  };

  var matchedCurriculum = React.useMemo(function() {
    var cd = window.CURRICULUM_DATA;
    if (!cd || !Array.isArray(cd.subjects) || cd.subjects.length === 0) return null;
    var lecTitle = normalizeArTitle(activeLecture ? activeLecture.title : "");
    var lecSubject = normalizeArTitle(activeLecture ? activeLecture.subject : "");
    var lecTokens = lecTitle.split(" ").filter(function(w) { return w.length >= 3; });

    var bestLec = null;
    var bestSubj = null;
    var bestScore = 0;

    cd.subjects.forEach(function(subj) {
      var sNorm = normalizeArTitle(subj.title);
      var subjMatches = lecSubject && (sNorm.indexOf(lecSubject) !== -1 || lecSubject.indexOf(sNorm) !== -1);
      if (subjMatches && !bestSubj) bestSubj = subj;
      (subj.lectures || []).forEach(function(cl) {
        var cNorm = normalizeArTitle(cl.title);
        var score = 0;
        if (lecTitle && cNorm && (lecTitle.indexOf(cNorm) !== -1 || cNorm.indexOf(lecTitle) !== -1)) {
          score += 10;
        }
        var cTokens = cNorm.split(" ").filter(function(w) { return w.length >= 3; });
        lecTokens.forEach(function(tk) {
          if (cTokens.some(function(ct) { return ct === tk || (tk.length >= 4 && ct.indexOf(tk) !== -1) || (ct.length >= 4 && tk.indexOf(ct) !== -1); })) {
            score += 2;
          }
        });
        if (subjMatches) score += 1;
        if (score > bestScore) {
          bestScore = score;
          bestLec = cl;
          bestSubj = subj;
        }
      });
    });

    var matchedLec = (bestScore >= 2) ? bestLec : null;
    var matchedSubj = bestSubj || cd.subjects[0];
    var defaultUrl = (matchedLec && matchedLec.pdfUrl)
      ? matchedLec.pdfUrl
      : ((matchedSubj && matchedSubj.downloadUrl) ? matchedSubj.downloadUrl : (cd.pdfUrl || "./curriculum/oula_mashora_smart.pdf"));

    return {
      curriculumData: cd,
      subject: matchedSubj,
      lecture: matchedLec,
      defaultUrl: defaultUrl,
      allSubjects: cd.subjects
    };
  }, [activeLecture ? activeLecture.id : null, activeLecture ? activeLecture.title : "", activeLecture ? activeLecture.subject : ""]);

  React.useEffect(function() {
    setSelectedCurrUrl(matchedCurriculum ? matchedCurriculum.defaultUrl : "");
  }, [activeLecture ? activeLecture.id : null, matchedCurriculum ? matchedCurriculum.defaultUrl : ""]);

  var getModalScrollPct = function() {
    var el = modalScrollRef.current;
    if (!el) return 0;
    var maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 20) return 0;
    return Math.max(0, Math.min(100, Math.round((el.scrollTop / maxScroll) * 100)));
  };

  var saveLectureReadingProgress = function(tabId, pctOverride, flushNow) {
    if (!activeLecture || !activeLecture.id) return;
    var tId = tabId || activeSubTabRef.current;
    if (!tId || tId === "hub") return;
    var pctVal = (typeof pctOverride === "number") ? pctOverride : getModalScrollPct();
    var rec = {
      lectureId: String(activeLecture.id),
      title: String(activeLecture.title || "محاضرة"),
      tab: String(tId),
      tabLabel: TAB_LABELS_AR[tId] || "الملخص",
      pct: Math.max(0, Math.min(100, Math.round(pctVal))),
      updatedAt: Date.now()
    };
    try {
      localStorage.setItem("counsel_last_lecture_progress", JSON.stringify(rec));
      window.dispatchEvent(new Event("counsel_lecture_progress_change"));
    } catch (e) {}
    if (cloud && typeof cloud.recordStudyProgress === "function") {
      cloud.recordStudyProgress("lastLecture", "active", rec, { flushNow: Boolean(flushNow) });
    }
  };

  var handleCloseWithProgress = function() {
    try { saveLectureReadingProgress(activeSubTabRef.current, undefined, true); } catch (e) {}
    if (onClose) onClose();
  };

  var skipNextTabSaveRef = React.useRef(false);

  // حفظ آخر تبويب عند الانتقال بين ألسنة المحاضرة + عند إخفاء أو إغلاق الصفحة (صفر كتابات أثناء التمرير)
  React.useEffect(function() {
    if (!activeLecture || !activeLecture.id) return;
    if (skipNextTabSaveRef.current) {
      skipNextTabSaveRef.current = false;
      return;
    }
    if (activeSubTab && activeSubTab !== "hub") {
      saveLectureReadingProgress(activeSubTab, 0, false);
    }
  }, [activeLecture ? activeLecture.id : null, activeSubTab]);

  React.useEffect(function() {
    var onVis = function() {
      if (document.visibilityState === "hidden") {
        saveLectureReadingProgress(activeSubTabRef.current, undefined, true);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return function() {
      saveLectureReadingProgress(activeSubTabRef.current, undefined, true);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [activeLecture ? activeLecture.id : null]);
  var [isDisclaimerDismissed, setIsDisclaimerDismissed] = React.useState(false);
  var [mediaStartSeconds, setMediaStartSeconds] = React.useState(null);
  var [activeJumpTimestamp, setActiveJumpTimestamp] = React.useState("");

  var [localPlaylistMode, setLocalPlaylistMode] = React.useState(function() {
    return (utils && utils.getLocal) ? (utils.getLocal("counsel_lectures_autoplay", false) === true) : false;
  });
  var isPlaylistMode = isPlaylistModeProp !== undefined ? !!isPlaylistModeProp : localPlaylistMode;
  var handleSetPlaylistMode = function(val) {
    var next = typeof val === "function" ? val(isPlaylistMode) : !!val;
    if (onTogglePlaylistMode) onTogglePlaylistMode(next);
    setLocalPlaylistMode(next);
    if (utils && utils.setLocal) utils.setLocal("counsel_lectures_autoplay", next);
  };

  var playableQueue = React.useMemo(function() {
    return (playlistLectures || []).filter(function(l) {
      return !!(l && l.mediaUrl && l.mediaUrl.trim());
    });
  }, [playlistLectures]);
  var currentPlayableIdx = activeLecture ? playableQueue.findIndex(function(l) { return l.id === activeLecture.id; }) : -1;
  var prevPlayableLecture = currentPlayableIdx > 0 ? playableQueue[currentPlayableIdx - 1] : null;
  var nextPlayableLecture = (currentPlayableIdx >= 0 && currentPlayableIdx < playableQueue.length - 1) ? playableQueue[currentPlayableIdx + 1] : null;

  var ytId = (activeLecture && activeLecture.mediaUrl && utils && utils.getYouTubeVideoId)
    ? utils.getYouTubeVideoId(activeLecture.mediaUrl)
    : "";
  var [ytApiReady, setYtApiReady] = React.useState(function() {
    return !!(typeof window !== "undefined" && window.YT && window.YT.Player);
  });
  var [ytFallbackMode, setYtFallbackMode] = React.useState(false);
  var ytContainerRef = React.useRef(null);
  var ytPlayerRef = React.useRef(null);
  var ytLoadedVideoIdRef = React.useRef("");
  var isPlaylistModeRef = React.useRef(isPlaylistMode);
  var nextPlayableLectureRef = React.useRef(nextPlayableLecture);
  var onSelectLectureRef = React.useRef(onSelectLecture);
  var shouldAutoPlayNextRef = React.useRef(false);

  isPlaylistModeRef.current = isPlaylistMode;
  nextPlayableLectureRef.current = nextPlayableLecture;
  onSelectLectureRef.current = onSelectLecture;

  var handleSelectFromQueue = function(targetLec) {
    if (!targetLec || !onSelectLecture) return;
    shouldAutoPlayNextRef.current = true;
    setActiveSubTab("media");
    onSelectLecture(targetLec);
  };

  React.useEffect(function() {
    if (!ytId) return;
    if (window.YT && window.YT.Player) {
      setYtApiReady(true);
      return;
    }
    var isMounted = true;
    var prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function() {
      if (typeof prevReady === "function") {
        try { prevReady(); } catch (e) {}
      }
      if (isMounted) setYtApiReady(true);
    };
    if (!document.getElementById("counsel-yt-iframe-api")) {
      var tag = document.createElement("script");
      tag.id = "counsel-yt-iframe-api";
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      var firstScript = document.getElementsByTagName("script")[0];
      if (firstScript && firstScript.parentNode) {
        firstScript.parentNode.insertBefore(tag, firstScript);
      } else if (document.head) {
        document.head.appendChild(tag);
      }
    }
    var pollCount = 0;
    var pollTimer = setInterval(function() {
      pollCount++;
      if (window.YT && window.YT.Player) {
        clearInterval(pollTimer);
        if (isMounted) setYtApiReady(true);
      } else if (pollCount >= 20) {
        clearInterval(pollTimer);
        if (isMounted) setYtFallbackMode(true);
      }
    }, 200);
    return function() {
      isMounted = false;
      clearInterval(pollTimer);
    };
  }, [ytId]);

  React.useEffect(function() {
    var cleanupPlayer = function() {
      if (ytPlayerRef.current) {
        try { ytPlayerRef.current.destroy(); } catch (e) {}
        ytPlayerRef.current = null;
      }
      ytLoadedVideoIdRef.current = "";
      if (ytContainerRef.current) {
        ytContainerRef.current.innerHTML = "";
      }
    };

    if (activeSubTab !== "media" || !ytId || !ytApiReady || ytFallbackMode || !ytContainerRef.current) {
      cleanupPlayer();
      return;
    }

    var startSec = (mediaStartSeconds !== null && mediaStartSeconds >= 0) ? mediaStartSeconds : 0;

    if (ytPlayerRef.current && typeof ytPlayerRef.current.loadVideoById === "function") {
      if (ytLoadedVideoIdRef.current === ytId) {
        if (mediaStartSeconds !== null && mediaStartSeconds >= 0) {
          try {
            ytPlayerRef.current.seekTo(startSec, true);
            ytPlayerRef.current.playVideo();
          } catch (e) {}
        }
      } else {
        try {
          ytPlayerRef.current.loadVideoById({ videoId: ytId, startSeconds: startSec });
          ytLoadedVideoIdRef.current = ytId;
          shouldAutoPlayNextRef.current = false;
        } catch (e) {
          cleanupPlayer();
        }
      }
      return;
    }

    cleanupPlayer();
    var hostDiv = document.createElement("div");
    hostDiv.style.width = "100%";
    hostDiv.style.height = "100%";
    ytContainerRef.current.appendChild(hostDiv);

    var shouldAutoStart = !!(shouldAutoPlayNextRef.current || isPlaylistModeRef.current || (mediaStartSeconds !== null && mediaStartSeconds >= 0));
    shouldAutoPlayNextRef.current = false;
    ytLoadedVideoIdRef.current = ytId;

    try {
      ytPlayerRef.current = new window.YT.Player(hostDiv, {
        width: "100%",
        height: "100%",
        videoId: ytId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          autoplay: shouldAutoStart ? 1 : 0,
          start: startSec > 0 ? startSec : undefined
        },
        events: {
          onStateChange: function(ev) {
            if (ev && ev.data === 0 && isPlaylistModeRef.current) {
              var nextLec = nextPlayableLectureRef.current;
              if (nextLec && onSelectLectureRef.current) {
                shouldAutoPlayNextRef.current = true;
                setActiveSubTab("media");
                onSelectLectureRef.current(nextLec);
              }
            }
          }
        }
      });
    } catch (e) {
      cleanupPlayer();
      setYtFallbackMode(true);
    }
  }, [activeSubTab, ytId, ytApiReady, ytFallbackMode, mediaStartSeconds]);

  React.useEffect(function() {
    return function() {
      if (ytPlayerRef.current) {
        try { ytPlayerRef.current.destroy(); } catch (e) {}
        ytPlayerRef.current = null;
      }
      ytLoadedVideoIdRef.current = "";
    };
  }, []);

  React.useEffect(function() {
    setIsDisclaimerDismissed(false);
    setMediaStartSeconds(null);
    setActiveJumpTimestamp("");
    var pending = window.__PENDING_RESUME_LECTURE;
    if (pending && activeLecture && pending.lectureId === activeLecture.id && pending.tab) {
      window.__PENDING_RESUME_LECTURE = null;
      skipNextTabSaveRef.current = true;
      setActiveSubTab(pending.tab);
      var targetPct = Number(pending.pct || 0);
      if (targetPct > 0) {
        var doScroll = function() {
          var el = modalScrollRef.current;
          if (!el) return;
          var maxS = el.scrollHeight - el.clientHeight;
          if (maxS > 20) {
            el.scrollTo({ top: Math.round((targetPct / 100) * maxS), behavior: "smooth" });
          }
        };
        setTimeout(doScroll, 250);
        setTimeout(doScroll, 1200);
      }
      return;
    }
    if (shouldAutoPlayNextRef.current) {
      setActiveSubTab("media");
      if (!ytId || ytFallbackMode) {
        shouldAutoPlayNextRef.current = false;
      }
    } else {
      setActiveSubTab("hub");
    }
  }, [activeLecture ? activeLecture.id : null]);
  var [showPackageModal, setShowPackageModal] = React.useState(false);
  var [showPublishModal, setShowPublishModal] = React.useState(false);
  var [showClearPackageModal, setShowClearPackageModal] = React.useState(false);
  var [showSummaryAuditModal, setShowSummaryAuditModal] = React.useState(false);
  var [clearItemsSelection, setClearItemsSelection] = React.useState({
    summary: true,
    quiz: true,
    transcript: false
  });
  var [isClearingPackage, setIsClearingPackage] = React.useState(false);
  var [genSummaryPages, setGenSummaryPages] = React.useState(function() {
    return (utils && utils.getLocal) ? (parseInt(utils.getLocal("counsel_gen_summary_pages", 5), 10) || 5) : 5;
  });
  var [genSlidesCount, setGenSlidesCount] = React.useState(function() {
    return (utils && utils.getLocal) ? (parseInt(utils.getLocal("counsel_gen_slides_count", 15), 10) || 15) : 15;
  });
  var [genQuizCount, setGenQuizCount] = React.useState(function() {
    return (utils && utils.getLocal) ? (parseInt(utils.getLocal("counsel_gen_quiz_count", 10), 10) || 10) : 10;
  });
  var [genCustomPrompt, setGenCustomPrompt] = React.useState("");
  var [genSelected, setGenSelected] = React.useState({ transcript: true, summary: true, visuals: true, quiz: true });
  var [isFetchingYouTubeTranscript, setIsFetchingYouTubeTranscript] = React.useState(false);
  var [packageGenStatus, setPackageGenStatus] = React.useState("");
  var [packageGenPercent, setPackageGenPercent] = React.useState(0);
  var [packageGenStepKey, setPackageGenStepKey] = React.useState("");
  var [packageGenIsLong, setPackageGenIsLong] = React.useState(false);
  var [packageGenModelInfo, setPackageGenModelInfo] = React.useState(null);
  var [packageGenFailureReason, setPackageGenFailureReason] = React.useState("");
  var [packageGenElapsedSec, setPackageGenElapsedSec] = React.useState(0);
  var [savedCheckpoint, setSavedCheckpoint] = React.useState(null);
  var packageAbortRef = React.useRef(null);
  var activeLectureIdRef = React.useRef(activeLecture ? activeLecture.id : null);
  var isUnmountedRef = React.useRef(false);
  var [aiEditTarget, setAiEditTarget] = React.useState(null);
  var [aiEditPrompt, setAiEditPrompt] = React.useState("");
  var [isRefining, setIsRefining] = React.useState(false);
  var [isAiGenerating, setIsAiGenerating] = React.useState(false);

  React.useEffect(function() {
    isUnmountedRef.current = false;
    return function() {
      isUnmountedRef.current = true;
      if (packageAbortRef.current) {
        try { packageAbortRef.current.abort(); } catch (e) {}
        packageAbortRef.current = null;
      }
    };
  }, []);

  React.useEffect(function() {
    var nextId = activeLecture ? activeLecture.id : null;
    if (activeLectureIdRef.current && nextId && activeLectureIdRef.current !== nextId && packageAbortRef.current) {
      try { packageAbortRef.current.abort(); } catch (e) {}
      packageAbortRef.current = null;
      setIsAiGenerating(false);
      setPackageGenStatus("");
    }
    activeLectureIdRef.current = nextId;
  }, [activeLecture && activeLecture.id]);

  React.useEffect(function() {
    if (!showPackageModal || isAiGenerating || !activeLecture || !window.EducationalAIService || typeof window.EducationalAIService.getPackageCheckpoint !== "function") {
      if (!showPackageModal) setSavedCheckpoint(null);
      return;
    }
    var src = (activeLecture.transcript || activeLecture.transcriptText || "").trim();
    var ck = window.EducationalAIService.getPackageCheckpoint(activeLecture.id, src, genCustomPrompt, activeLecture.title);
    setSavedCheckpoint(ck);
  }, [showPackageModal, isAiGenerating, activeLecture && activeLecture.id, genCustomPrompt]);

  // استرجاع مباشر للمحاضرة من السحابة إذا فتحت وكان التفريغ أو الكويز لم يصل بعد بسبب حجم المجموعة
  React.useEffect(function() {
    if (!activeLecture || !activeLecture.id || !cloud) return;
    var hasTrans = Boolean((activeLecture.transcript && activeLecture.transcript.trim()) || (activeLecture.transcriptText && activeLecture.transcriptText.trim()));
    var hasQuiz = Array.isArray(activeLecture.quizQuestions) && activeLecture.quizQuestions.length > 0;
    var hasSum = Boolean(activeLecture.summaryData && Array.isArray(activeLecture.summaryData.sections) && activeLecture.summaryData.sections.length > 0);
    var needsNewerDriveBundle = Boolean(
      activeLecture.contentDriveFileId &&
      activeLecture._bundledDriveFileId !== activeLecture.contentDriveFileId &&
      activeLecture._hydratedDriveFileId !== activeLecture.contentDriveFileId
    );
    if (hasTrans && hasQuiz && hasSum && !needsNewerDriveBundle) return;

    var cancelled = false;
    var hydrate = async function() {
      var patched = Object.assign({}, activeLecture);
      var changed = false;

      if (activeLecture.contentDriveFileId && typeof cloud.fetchLectureBundleFromDrive === "function") {
        var bundle = await cloud.fetchLectureBundleFromDrive(activeLecture);
        if (!cancelled && bundle && typeof bundle === "object") {
          if (bundle.transcript && (!hasTrans || needsNewerDriveBundle)) {
            patched.transcript = bundle.transcript;
            patched.transcriptText = bundle.transcript;
            changed = true;
          }
          if (bundle.writtenSummary && (!patched.writtenSummary || needsNewerDriveBundle)) {
            patched.writtenSummary = bundle.writtenSummary;
            changed = true;
          }
          if (bundle.summaryData && (!hasSum || needsNewerDriveBundle)) {
            patched.summaryData = bundle.summaryData;
            patched.summaryDataJson = JSON.stringify(bundle.summaryData);
            changed = true;
          }
          if (bundle.visualsData && (!patched.visualsData || needsNewerDriveBundle)) {
            patched.visualsData = bundle.visualsData;
            patched.visualsDataJson = JSON.stringify(bundle.visualsData);
            changed = true;
          }
          if (Array.isArray(bundle.quizQuestions) && bundle.quizQuestions.length > 0 && (!hasQuiz || needsNewerDriveBundle)) {
            patched.quizQuestions = bundle.quizQuestions;
            changed = true;
          }
          patched._hydratedDriveFileId = activeLecture.contentDriveFileId;
          changed = true;
        }
      }

      if (!changed && typeof cloud.fetchLectureById === "function" && (!hasTrans || !hasQuiz)) {
        var freshDoc = await cloud.fetchLectureById(activeLecture.id);
        if (!cancelled && freshDoc && freshDoc.id === activeLecture.id) {
          if (!hasTrans && ((freshDoc.transcript && freshDoc.transcript.trim()) || (freshDoc.transcriptText && freshDoc.transcriptText.trim()))) {
            patched.transcript = freshDoc.transcript || freshDoc.transcriptText;
            patched.transcriptText = freshDoc.transcriptText || freshDoc.transcript;
            changed = true;
          }
          if (!hasQuiz && Array.isArray(freshDoc.quizQuestions) && freshDoc.quizQuestions.length > 0) {
            patched.quizQuestions = freshDoc.quizQuestions;
            changed = true;
          }
          if (!patched.summaryData && freshDoc.summaryData) {
            patched.summaryData = freshDoc.summaryData;
            changed = true;
          }
        }
      }

      if (!cancelled && changed && onSelectLecture) {
        onSelectLecture(patched);
      }
    };
    hydrate().catch(function() {});
    return function() { cancelled = true; };
  }, [activeLecture && activeLecture.id, activeLecture && activeLecture.contentDriveFileId]);

  var getParsedActiveSummary = function(lec) {
    if (!lec) return null;
    if (lec.summaryData && Array.isArray(lec.summaryData.sections) && lec.summaryData.sections.length > 0) {
      return lec.summaryData;
    }
    if (lec.summaryDataJson && typeof lec.summaryDataJson === "string" && lec.summaryDataJson.trim().length > 10) {
      try {
        var parsed = JSON.parse(lec.summaryDataJson);
        if (parsed && Array.isArray(parsed.sections) && parsed.sections.length > 0) return parsed;
      } catch (e) {}
    }
    return null;
  };

  React.useEffect(function() {
    if (!isAiGenerating) return;
    setPackageGenElapsedSec(0);
    var startedAt = Date.now();
    var timerId = setInterval(function() {
      setPackageGenElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return function() { clearInterval(timerId); };
  }, [isAiGenerating]);

  var formatElapsedClock = function(totalSec) {
    var s = Math.max(0, parseInt(totalSec, 10) || 0);
    var mins = Math.floor(s / 60);
    var secs = s % 60;
    return (mins < 10 ? "0" + mins : String(mins)) + ":" + (secs < 10 ? "0" + secs : String(secs));
  };

  var handleCancelPackageGen = function() {
    if (packageAbortRef.current) {
      packageAbortRef.current.abort();
      setPackageGenStatus("جاري إيقاف عملية التوليد وإلغاء الطلب...");
    }
  };
  var [quizUserAnswers, setQuizUserAnswers] = React.useState({});
  var [quizSubmitted, setQuizSubmitted] = React.useState(false);
  var [selectedHandoutIndex, setSelectedHandoutIndex] = React.useState(0);
  var [isHandoutFullScreen, setIsHandoutFullScreen] = React.useState(false);
  var [handoutRotation, setHandoutRotation] = React.useState(0); // 0, 90, 180, 270
  var [handoutZoom, setHandoutZoom] = React.useState(100); // 100%, 125%, 150%, 175%, 200%
  var [handoutCurrentPage, setHandoutCurrentPage] = React.useState(function() {
    var saved = utils.getLocal ? utils.getLocal("handout_page_" + (activeLecture ? activeLecture.id : ""), 1) : 1;
    return parseInt(saved) || 1;
  });
  // حالة وحجم خط القراءة لجميع أركان المحاضرة
  var [readingFontSize, setReadingFontSize] = React.useState(function() {
    return (utils.getLocal ? utils.getLocal("counsel_reader_font_size", "md") : "md");
  });

  var handleSetFontSize = function(sz) {
    setReadingFontSize(sz);
    if (utils.setLocal) utils.setLocal("counsel_reader_font_size", sz);
  };

  var fontPixelSize = (readingFontSize === "sm")
    ? "15px"
    : (readingFontSize === "lg")
      ? "19px"
      : (readingFontSize === "xl")
        ? "22px"
        : "17px";

  var subFontPixelSize = (readingFontSize === "sm")
    ? "13.5px"
    : (readingFontSize === "lg")
      ? "17px"
      : (readingFontSize === "xl")
        ? "19.5px"
        : "15px";

  var fontTextClass = (readingFontSize === "sm")
    ? "text-sm"
    : (readingFontSize === "lg")
      ? "text-lg"
      : (readingFontSize === "xl")
        ? "text-xl"
        : "text-base";

  var renderFontSizeBar = function() {
    return React.createElement(
      "div",
      { className: "flex items-center gap-1.5" },
      React.createElement("span", { className: "text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1" },
        React.createElement("span", null, "🔍"),
        React.createElement("span", null, "حجم الخط:")
      ),
      React.createElement(
        "div",
        { className: "flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xs" },
        [
          { id: "sm", label: "A-", title: "خط مدمج (15 بكسل)" },
          { id: "md", label: "عادي", title: "خط قياسي مريح (17 بكسل)" },
          { id: "lg", label: "A+", title: "خط كبير وواضح (19 بكسل)" },
          { id: "xl", label: "A++", title: "خط فائق الكبر والوضوح (22 بكسل)" }
        ].map(function(fBtn) {
          var isAct = readingFontSize === fBtn.id;
          return React.createElement(
            "button",
            {
              key: fBtn.id,
              type: "button",
              onClick: function() { handleSetFontSize(fBtn.id); },
              title: fBtn.title,
              className: "px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer " +
                (isAct
                  ? "bg-indigo-600 text-white shadow-2xs scale-102"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800")
            },
            fBtn.label
          );
        })
      )
    );
  };

  var [quickNoteText, setQuickNoteText] = React.useState("");
  var [lectureNotesList, setLectureNotesList] = React.useState([]);
  var [isSavingQuickNote, setIsSavingQuickNote] = React.useState(false);
  var [noteSavedToast, setNoteSavedToast] = React.useState(false);

  // حالة تعديل ولصق التفريغ النصي يدوياً للمسؤول
  var [isEditingTranscript, setIsEditingTranscript] = React.useState(false);
  var [editTranscriptText, setEditTranscriptText] = React.useState("");

  // إعادة ضبط إجابات الكويز والهاند آوت وتحميل الملاحظات عند تغيير المحاضرة
  React.useEffect(function() {
    setQuizUserAnswers({});
    setQuizSubmitted(false);
    setSelectedHandoutIndex(0);
    setIsHandoutFullScreen(false);
    setHandoutRotation(0);
    setHandoutZoom(100);
    setQuickNoteText("");
    if (activeLecture && activeLecture.id) {
      if (utils.getLocal) {
        var saved = utils.getLocal("handout_page_" + activeLecture.id, 1);
        setHandoutCurrentPage(parseInt(saved) || 1);

        var userIdentifier = currentUser ? (currentUser.id || currentUser.email || "user") : "guest";
        var userKey = "counsel_study_personal_notes_" + userIdentifier;
        var allNotes = utils.getLocal(userKey, []) || [];
        var matching = allNotes.filter(function(n) {
          return (n.lectureId && n.lectureId === activeLecture.id) || (n.lectureRef && n.lectureRef === activeLecture.title);
        });
        setLectureNotesList(matching);
      }
    }
  }, [activeLecture ? activeLecture.id : null]);

  var handleSaveQuickNote = function(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!quickNoteText.trim() || !activeLecture) return;
    setIsSavingQuickNote(true);

    var userIdentifier = currentUser ? (currentUser.id || currentUser.email || "user") : "guest";
    var userKey = "counsel_study_personal_notes_" + userIdentifier;
    var allN = utils.getLocal ? utils.getLocal(userKey, []) : [];

    var newNote = {
      id: "note-" + Date.now(),
      title: "خاطرة: " + (activeLecture.title || "المحاضرة"),
      date: new Date().toISOString().split("T")[0],
      lectureRef: activeLecture.title || "محاضرة",
      lectureId: activeLecture.id || "",
      content: quickNoteText.trim(),
      userId: userIdentifier
    };

    var updated = [newNote].concat(allN);
    if (utils.setLocal) utils.setLocal(userKey, updated);
    if (cloud && cloud.saveNote) cloud.saveNote(newNote, currentUser);

    setLectureNotesList([newNote].concat(lectureNotesList));
    setQuickNoteText("");
    setIsSavingQuickNote(false);
    setNoteSavedToast(true);
    setTimeout(function() { setNoteSavedToast(false); }, 3000);
  };

  var handleHandoutPageChange = function(newPage) {
    var p = Math.max(1, newPage);
    setHandoutCurrentPage(p);
    if (activeLecture && activeLecture.id && utils.setLocal) {
      utils.setLocal("handout_page_" + activeLecture.id, p);
    }
  };

  var handoutScrollContainerRef = React.useRef(null);

  var handleRotateHandout = function() {
    setHandoutRotation(function(prev) { return (prev + 90) % 360; });
  };

  var handleHandoutPageUp = function() {
    if (handoutScrollContainerRef.current) {
      handoutScrollContainerRef.current.scrollBy({ top: -window.innerHeight * 0.8, behavior: "smooth" });
    }
  };

  var handleHandoutPageDown = function() {
    if (handoutScrollContainerRef.current) {
      handoutScrollContainerRef.current.scrollBy({ top: window.innerHeight * 0.8, behavior: "smooth" });
    }
  };

  if (!activeLecture) return null;

  var st = getLectureStatus ? getLectureStatus(activeLecture) : {};
  var actSeq = itemSeqInfo[activeLecture.id] || { isExam: isItemExam && isItemExam(activeLecture), num: 1, titleBadge: "#1", fullLabel: "المحاضرة" };

  // إعادة توليد الدليل الدراسي المصور بأسلوب NotebookLM المعمق والمخططات المدمجة
  var handleRegenerateSummaryOnly = async function() {
    if (!activeLecture || currentUser.role !== "admin") return;
    var pages = parseInt(genSummaryPages, 10) || 5;
    var confirmMsg = "هل تريد إعادة بناء الدليل الدراسي المصور (الملخص والمخططات التفاعلية المدمجة - " + pages + " صفحات) بدقة من صلب تفريغ المحاضرة؟";
    if (!window.confirm(confirmMsg)) return;

    var content = (activeLecture.transcript || activeLecture.transcriptText || "").trim();
    if (typeof content === "string") {
      content = content
        .replace(/محاضرة\s+أونلاين\s+عبر\s+زووم\s*\([^)]*\)\s*[-–—]?/gi, "")
        .replace(/عبر\s+زووم/gi, "")
        .replace(/\(من\s+\d+\s+إلى\s+\d+\s+(مساءً|صباحاً|ظهراً)\)/gi, "")
        .trim();
    }
    if (!content || content.length < 100) {
      alert("⚠️ تنبيه أمانة علمية:\n\nلا يمكن بناء الدليل الدراسي المصور لعدم توفر تفريغ نصي مسجل للمحاضرة.\n\nيرجى فتح تبويب (📜 تفريغ المحاضرة من الفيديو) وتوفير التفريغ أولاً عبر جلبه من يوتيوب أو لصقه يدوياً.");
      return;
    }

    setIsAiGenerating(true);
    setPackageGenStatus("جاري صياغة الدليل الدراسي المصور وبناء المخططات البصرية سياقياً...");
    try {
      var summaryRes = await window.EducationalAIService.generateSummaryOnly(
        activeLecture.title,
        content,
        pages
      );
      var updated = Object.assign({}, activeLecture, {
        summaryData: summaryRes,
        summaryDataJson: JSON.stringify(summaryRes)
      });
      await cloud.saveLecture(updated);
      if (onSelectLecture) onSelectLecture(updated);
      alert("تمت إعادة بناء الدليل الدراسي المصور بنجاح مع المخططات البصرية المدمجة!");
    } catch (err) {
      alert("خطأ أثناء إعادة بناء الدليل المصور: " + err.message);
    } finally {
      setIsAiGenerating(false);
      setPackageGenStatus("");
    }
  };

  // إعادة توليد الكويز فقط بالمعايير الصارمة الجديدة والاقتباسات المرجعية
  var handleRegenerateQuizOnly = async function() {
    if (!activeLecture || currentUser.role !== "admin") return;

    var summaryData = (function() {
      if (activeLecture.summaryDataJson) {
        try { return JSON.parse(activeLecture.summaryDataJson); } catch(e) {}
      }
      return activeLecture.summaryData || null;
    })();
    var secList = (summaryData && Array.isArray(summaryData.sections)) ? summaryData.sections : [];

    // القاعدة العضوية الصارمة: سؤالان لكل محور معتمد في الدليل الدراسي
    var targetQCount = secList.length > 0 ? (secList.length * 2) : 10;
    var confirmMsg = "هل تريد استخراج وتوليد أسئلة الكويز العضوي الشامل (" + targetQCount + " سؤال: سؤالان لكل محور) بالمعايير الصارمة الجديدة مع المقتطفات المرجعية من صلب تفريغ المحاضرة؟";
    if (!window.confirm(confirmMsg)) return;

    var content = (activeLecture.transcript || activeLecture.transcriptText || "").trim();
    if (typeof content === "string") {
      content = content
        .replace(/محاضرة\s+أونلاين\s+عبر\s+زووم\s*\([^)]*\)\s*[-–—]?/gi, "")
        .replace(/عبر\s+زووم/gi, "")
        .replace(/\(من\s+\d+\s+إلى\s+\d+\s+(مساءً|صباحاً|ظهراً)\)/gi, "")
        .trim();
    }
    if (!content || content.length < 100) {
      alert("⚠️ تنبيه أمانة علمية:\n\nلا يمكن استخراج وتوليد أسئلة الكويز لعدم توفر تفريغ نصي مسجل للمحاضرة.\n\nيرجى فتح تبويب (📜 تفريغ المحاضرة من الفيديو) وتوفير التفريغ أولاً عبر جلبه من يوتيوب أو لصقه يدوياً.");
      return;
    }

    setIsAiGenerating(true);
    setPackageGenStatus("جاري استخراج " + targetQCount + " سؤالاً مقتبساً يغطي محاور المحاضرة...");
    try {
      var quizRes = await window.EducationalAIService.generateQuizOnly(
        activeLecture.title,
        content,
        targetQCount,
        "",
        secList
      );
      var questions = Array.isArray(quizRes.questions) ? quizRes.questions : (Array.isArray(quizRes) ? quizRes : []);
      
      // التخيير الصريح للمستخدم في حال كان العدد المستخرج أقل من المطلوب
      if (questions.length < targetQCount) {
        var keepIncomplete = window.confirm(
          "تنبيه حول عدد أسئلة الكويز:\n\n" +
          "تم استخراج وتوثيق " + questions.length + " سؤالاً من أصل " + targetQCount + " سؤالاً (المطلوب سؤالان لكل نقطة من نقاط الدليل الدراسي الـ " + secList.length + ").\n\n" +
          "• اضغط (موافق / OK) لاعتماد وحفظ هذه الأسئلة (" + questions.length + " سؤال).\n" +
          "• اضغط (إلغاء / Cancel) لعدم الحفظ وإعادة المحاولة لتوليد سؤالين لكل نقطة بالكامل."
        );
        if (!keepIncomplete) {
          setIsAiGenerating(false);
          setPackageGenStatus("");
          return;
        }
      }

      var updated = Object.assign({}, activeLecture, {
        quizQuestions: questions
      });
      await cloud.saveLecture(updated);
      if (onSelectLecture) onSelectLecture(updated);
      alert("تم اعتماد أسئلة الكويز بنجاح (" + questions.length + " سؤال) مع المقتطفات المرجعية وزر المساعدة!");
    } catch (err) {
      alert("خطأ أثناء إعادة توليد الكويز: " + err.message);
    } finally {
      setIsAiGenerating(false);
      setPackageGenStatus("");
    }
  };

  var handleGenerateSummary = handleRegenerateSummaryOnly;

  // فحص حالة المسودة لكل ركن
  var getIsDraft = function(comp) {
    if (!activeLecture) return false;
    var ps = activeLecture.publishStatus || {};
    if (ps[comp] !== undefined) return !ps[comp];
    if (comp === "quiz" && activeLecture.quizQuestions && activeLecture.quizQuestions.isPublished !== undefined) {
      return !activeLecture.quizQuestions.isPublished;
    }
    if (comp === "summary" && activeLecture.summaryData && activeLecture.summaryData.isPublished !== undefined) {
      return !activeLecture.summaryData.isPublished;
    }
    if (comp === "visuals" && activeLecture.visualsData && activeLecture.visualsData.isPublished !== undefined) {
      return !activeLecture.visualsData.isPublished;
    }
    return false;
  };

  // تبديل حالة النشر لركن محدد (نشر أو حجب كمسودة)
  var handlePublishToggle = function(comp, shouldPublish) {
    if (!activeLecture || currentUser.role !== "admin") return;
    var ps = Object.assign({}, activeLecture.publishStatus || {});
    ps[comp] = shouldPublish;
    var updated = Object.assign({}, activeLecture, { publishStatus: ps });
    if (comp === "quiz" && updated.quizQuestions) updated.quizQuestions.isPublished = shouldPublish;
    if (comp === "summary" && updated.summaryData) updated.summaryData.isPublished = shouldPublish;
    if (comp === "visuals" && updated.visualsData) updated.visualsData.isPublished = shouldPublish;
    if (cloud && cloud.saveLecture) cloud.saveLecture(updated);
    if (onSelectLecture) onSelectLecture(updated);
  };

  // نشر الحزمة كاملة لجميع الطلاب بنقرة واحدة
  var handlePublishAll = function() {
    if (!activeLecture || currentUser.role !== "admin") return;
    var ps = { transcript: true, summary: true, visuals: true, quiz: true };
    var updated = Object.assign({}, activeLecture, { publishStatus: ps });
    if (updated.quizQuestions) updated.quizQuestions.isPublished = true;
    if (updated.summaryData) updated.summaryData.isPublished = true;
    if (updated.visualsData) updated.visualsData.isPublished = true;
    if (cloud && cloud.saveLecture) cloud.saveLecture(updated);
    if (onSelectLecture) onSelectLecture(updated);
    alert("تم اعتماد ونشر الحزمة التعليمية كاملة لجميع الطلاب بنجاح! 🚀");
  };

  // حجب الحزمة بالكامل عن الطلاب وتحويلها لمسودة للمراجعة بنقرة واحدة
  var handleUnpublishAll = function() {
    if (!activeLecture || currentUser.role !== "admin") return;
    if (!window.confirm("هل تريد حجب الحزمة التعليمية بالكامل عن الطلاب وتحويل كافة الأركان إلى مسودة خاصة للمراجعة؟\n\n(سيبقى المحتوى محفوظاً بالكامل للمسؤولين ولن يظهر للطلاب حتى تعيد نشره).")) return;
    var ps = { transcript: false, summary: false, visuals: false, quiz: false };
    var updated = Object.assign({}, activeLecture, { publishStatus: ps });
    if (updated.quizQuestions) updated.quizQuestions.isPublished = false;
    if (updated.summaryData) updated.summaryData.isPublished = false;
    if (updated.visualsData) updated.visualsData.isPublished = false;
    if (cloud && cloud.saveLecture) cloud.saveLecture(updated);
    if (onSelectLecture) onSelectLecture(updated);
    alert("تم حجب الحزمة التعليمية عن الطلاب بنجاح وتحويل كافة الأركان إلى مسودة خاصة للمراجعة والتدقيق! 🔒");
  };

  // توليد الحزمة التعليمية الشاملة بالأرقام المرنة
  // دالة جلب التفريغ الحرفي المعتمد عبر Google Antigravity
  var fetchTranscriptSmart = function(mediaUrl) {
    return new Promise(function(resolve, reject) {
      reject(new Error("نظراً لقيود الخصوصية والحماية في يوتيوب، يتم استخراج التفريغ الحرفي وتدقيقه حصرياً عبر Google Antigravity لضمان أعلى دقة علمية."));
    });
  };

  // جلب تفريغ المحاضرة الحرفي وتوجيه المستخدم لمساعد Google Antigravity
  var handleFetchYouTubeTranscriptDirectly = async function() {
    if (!activeLecture || !activeLecture.mediaUrl) {
      alert("🎙️ استخراج وتدقيق التفريغ الحرفي للمحاضرة:\n\nهذه المحاضرة لا تحتوي على رابط فيديو يوتيوب مسجل في بياناتها حتى الآن.\n\nبمجرد توفر رابط الفيديو، كل ما عليك هو إرساله في محادثة Google Antigravity، وسيتولى استخراج النص الحرفي كاملاً بالدقائق والثواني ورفعه للمنصة فوراً.");
      return;
    }

    var videoUrl = activeLecture.mediaUrl;
    var copyNotice = "";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(videoUrl);
        copyNotice = "\n\n📋 تم نسخ رابط الفيديو تلقائياً إلى الحافظة (Clipboard)، يمكنك لصقه مباشرة في محادثة Antigravity بمجرد الضغط على Ctrl + V.";
      } catch (e) {}
    }

    var msg = "🎙️ استخراج وتدقيق التفريغ الحرفي للمحاضرة:\n\n" +
      "نظراً لقيود الخصوصية والحماية المفروضة من موقع يوتيوب، يتم استخراج التفريغ الحرفي وتدقيقه بأعلى دقة عبر:\n" +
      "Google Antigravity\n\n" +
      "كل ما عليك هو إرسال رابط المحاضرة في محادثة Antigravity، وسيتولى استخراج النص الحرفي كاملاً بالدقائق والثواني ورفعه للمنصة فوراً." +
      copyNotice;

    alert(msg);
  };
  // توليد المخططات البصرية التفاعلية بالذكاء الاصطناعي بأسلوب NotebookLM
  var handleGenerateVisualsDirectly = async function() {
    if (!window.EducationalAIService || currentUser.role !== "admin") return;
    setIsAiGenerating(true);
    setPackageGenStatus("جاري استخراج المخططات البصرية المعمقة بأسلوب NotebookLM وتحليل المحاضرة...");
    try {
      var sourceContent = (activeLecture.transcript || activeLecture.transcriptText || "").trim();

      // محاولة استخراج تفريغ اليوتيوب تلقائياً إن لم يكن موجوداً
      if (!sourceContent && activeLecture.mediaUrl) {
        try {
          setPackageGenStatus("جاري فحص وجلب تفريغ فيديو اليوتيوب للمحاضرة...");
          var transData = await fetchTranscriptSmart(activeLecture.mediaUrl);
          if (transData.success && transData.transcript) {
            activeLecture.transcript = transData.transcript;
            activeLecture.transcriptText = transData.transcriptText || transData.transcript;
            sourceContent = transData.transcript.trim();
          }
        } catch(tErr) {
          console.warn("Transcript auto-fetch skipped:", tErr);
        } finally {
          setPackageGenStatus("");
        }
      }

      if (typeof sourceContent === "string") {
        sourceContent = sourceContent
          .replace(/محاضرة\s+أونلاين\s+عبر\s+زووم\s*\([^)]*\)\s*[-–—]?/gi, "")
          .replace(/عبر\s+زووم/gi, "")
          .replace(/\(من\s+\d+\s+إلى\s+\d+\s+(مساءً|صباحاً|ظهراً)\)/gi, "")
          .trim();
      }

      if (!sourceContent || sourceContent.length < 100) {
        alert("⚠️ تنبيه أمانة علمية:\n\nلا يمكن استخراج المخططات البصرية لعدم توفر تفريغ نصي مسجل للمحاضرة.\n\nيرجى توفير تفريغ المحاضرة أولاً.");
        return;
      }

      var parsed = await window.EducationalAIService.generateVisualsOnly(
        activeLecture.title,
        sourceContent,
        genCustomPrompt || ""
      );

      var updated = Object.assign({}, activeLecture, {
        visualsData: parsed,
        visualsDataJson: JSON.stringify(parsed)
      });
      if (cloud && cloud.saveLecture) {
        await cloud.saveLecture(updated, {
          allowEmptySummary: Boolean(clearItemsSelection.summary),
          allowEmptyQuiz: Boolean(clearItemsSelection.quiz),
          allowEmptyTranscript: Boolean(clearItemsSelection.transcript)
        });
      }
      if (onSelectLecture) onSelectLecture(updated);
      alert("✅ تم استخراج وتحديث المخططات البصرية الشاملة بنجاح!");
    } catch(err) {
      alert("خطأ أثناء استخراج المخططات: " + (err && err.message ? err.message : err));
    } finally {
      setIsAiGenerating(false);
      setPackageGenStatus("");
    }
  };

  var handleGenerateFullPackage = async function(resumeMode) {
    if (!window.EducationalAIService) {
      alert("خدمة الذكاء الاصطناعي التعليمية قيد التهيئة...");
      return;
    }
    var targetLecId = activeLecture ? activeLecture.id : null;
    var isStaleRun = function() {
      return isUnmountedRef.current || activeLectureIdRef.current !== targetLecId;
    };
    var shouldResume = (resumeMode === false) ? false : true;
    var abortCtrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    packageAbortRef.current = abortCtrl;
    setIsAiGenerating(true);
    setPackageGenPercent(5);
    setPackageGenStepKey("prepare");
    setPackageGenIsLong(false);
    setPackageGenModelInfo(null);
    setPackageGenStatus(shouldResume && savedCheckpoint ? "جاري استعادة الخطوات المحفوظة والاستكمال..." : "جاري استماع النموذج وتحليل المحاضرة وتوليد الأركان المحددة بالذكاء الاصطناعي...");
    try {
      var sourceContent = (activeLecture.transcript || activeLecture.transcriptText || "").trim();

      // محاولة استخراج تفريغ اليوتيوب تلقائياً إن لم يكن موجوداً وحفظه فوراً بالسحابة
      if (!sourceContent && activeLecture.mediaUrl) {
        try {
          setPackageGenPercent(8);
          setPackageGenStatus("جاري فحص وجلب تفريغ فيديو اليوتيوب للمحاضرة...");
          var transData = await fetchTranscriptSmart(activeLecture.mediaUrl);
          if (transData.success && transData.transcript) {
            activeLecture.transcript = transData.transcript;
            activeLecture.transcriptText = transData.transcriptText || transData.transcript;
            sourceContent = transData.transcript.trim();
            if (cloud && cloud.saveLecture) {
              try {
                await cloud.saveLecture({
                  id: activeLecture.id,
                  transcript: activeLecture.transcript,
                  transcriptText: activeLecture.transcriptText
                });
              } catch (eSaveTr) {}
            }
          }
        } catch(tErr) {
          console.warn("Transcript auto-fetch in full package skipped:", tErr);
        } finally {
          setPackageGenStatus("");
        }
      }

      if (typeof sourceContent === "string") {
        sourceContent = sourceContent
          .replace(/محاضرة\s+أونلاين\s+عبر\s+زووم\s*\([^)]*\)\s*[-–—]?/gi, "")
          .replace(/عبر\s+زووم/gi, "")
          .replace(/\(من\s+\d+\s+إلى\s+\d+\s+(مساءً|صباحاً|ظهراً)\)/gi, "")
          .trim();
      }

      if (!sourceContent || sourceContent.length < 100) {
        alert("⚠️ تنبيه أمانة علمية صارم:\n\nلا يمكن توليد الحزمة التعليمية (الدليل الدراسي، المخططات، الكويز) لعدم توفر تفريغ نصي مسجل للمحاضرة.\n\nيرجى فتح تبويب (📜 تفريغ المحاضرة من الفيديو) ثم استخدام زر (كتابة أو لصق تفريغ يدوي) أو جلب التفريغ من يوتيوب أولاً لضمان عدم تأليف معلومات وهمية من خارج المحاضرة.");
        return;
      }
      var currentWorkingLecture = Object.assign({}, activeLecture);
      var summarySavedInStep = false;
      setPackageGenFailureReason("");
      var existingSummaryObj = getParsedActiveSummary(activeLecture);
      var existingQuizLen = Array.isArray(activeLecture.quizQuestions) ? activeLecture.quizQuestions.length : 0;
      var cloudNeedsQuizOnly = Boolean(
        existingSummaryObj &&
        genSelected.summary !== false &&
        genSelected.quiz !== false &&
        (existingQuizLen === 0 || existingQuizLen < (existingSummaryObj.sections.length * 2))
      );

      var result = await window.EducationalAIService.generateCompletePackage(
        activeLecture.title,
        sourceContent,
        {
          lectureId: activeLecture.id,
          resumeFromCheckpoint: shouldResume,
          skipSummaryIfExists: shouldResume && cloudNeedsQuizOnly,
          existingSummary: existingSummaryObj,
          summaryPages: parseInt(genSummaryPages, 10) || 5,
          slidesCount: parseInt(genSlidesCount, 10) || 15,
          quizCount: parseInt(genQuizCount, 10) || 10,
          customInstructions: genCustomPrompt,
          selectedComponents: genSelected,
          signal: abortCtrl ? abortCtrl.signal : null,
          onModelAttempt: function(info) {
            if (!isStaleRun() && info && info.modelName) {
              setPackageGenModelInfo(info);
            }
          },
          // حفظ مرحلي فوري أولاً بأول لضمان عدم ضياع أي مجهود مهما حدث
          onStepSuccess: async function(step, data) {
            if (step === "summary" && data.summary) {
              if (!isStaleRun()) {
                setPackageGenStatus("جاري حفظ الدليل الدراسي والمخططات البصرية سحابياً...");
                setPackageGenStepKey("save_summary");
                setPackageGenPercent(function(prev) { return Math.max(prev, 72); });
              }
              if (!currentWorkingLecture.publishStatus) {
                currentWorkingLecture.publishStatus = { summary: false, slides: false, mindMap: false, quiz: false };
              }
              currentWorkingLecture.summaryData = data.summary;
              currentWorkingLecture.summaryDataJson = JSON.stringify(data.summary);
              if (data.visuals) {
                currentWorkingLecture.visualsData = data.visuals;
                currentWorkingLecture.visualsDataJson = JSON.stringify(data.visuals);
              }
              var fullSummaryText = (data.summary.overview ? (data.summary.overview + "\n\n") : "");
              if (Array.isArray(data.summary.learningObjectives) && data.summary.learningObjectives.length > 0) {
                fullSummaryText += "🎯 أهداف التعلم:\n" + data.summary.learningObjectives.map(function(o) { return "• " + o; }).join("\n") + "\n\n";
              }
              if (Array.isArray(data.summary.sections)) {
                data.summary.sections.forEach(function(sec) {
                  fullSummaryText += "📌 " + sec.title + ":\n" + sec.content + "\n";
                  if (Array.isArray(sec.keyPoints) && sec.keyPoints.length > 0) {
                    fullSummaryText += sec.keyPoints.map(function(kp) { return "  - " + kp; }).join("\n") + "\n";
                  }
                  fullSummaryText += "\n";
                });
              }
              if (Array.isArray(data.summary.keyTakeaways) && data.summary.keyTakeaways.length > 0) {
                fullSummaryText += "🌟 خلاصات ونقاط جوهرية:\n" + data.summary.keyTakeaways.map(function(kt) { return "• " + kt; }).join("\n") + "\n\n";
              }
              if (Array.isArray(data.summary.glossary) && data.summary.glossary.length > 0) {
                fullSummaryText += "📖 معجم المصطلحات والمفاهيم المفتاحية:\n" + data.summary.glossary.map(function(g) { return "• " + (g.term || "") + ": " + (g.definition || ""); }).join("\n") + "\n\n";
              }
              if (Array.isArray(data.summary.reflectionQuestions) && data.summary.reflectionQuestions.length > 0) {
                fullSummaryText += "❓ أسئلة للتأمل والتقييم الذاتي:\n" + data.summary.reflectionQuestions.map(function(q) { return "• " + q; }).join("\n") + "\n\n";
              }
              currentWorkingLecture.writtenSummary = fullSummaryText.trim();
              currentWorkingLecture.publishStatus.summary = false;
              if (cloud && cloud.saveLecture) {
                await Promise.race([
                  cloud.saveLecture(currentWorkingLecture),
                  new Promise(function(resolve) { setTimeout(resolve, 12000); })
                ]);
                summarySavedInStep = true;
              }
              if (onSelectLecture && !isStaleRun()) onSelectLecture(currentWorkingLecture);
            }
          }
        },
        function(percent, msg, meta) {
          if (isStaleRun()) return;
          if (typeof percent === "number") setPackageGenPercent(percent);
          if (msg) setPackageGenStatus(msg);
          if (meta && meta.stepKey) setPackageGenStepKey(meta.stepKey);
          if (meta && meta.quizError) setPackageGenFailureReason(meta.quizError);
          if (meta && typeof meta.isLongLecture === "boolean") setPackageGenIsLong(meta.isLongLecture);
        }
      );

      if (isStaleRun()) return;

      var updated = Object.assign({}, currentWorkingLecture);
      if (!updated.publishStatus) {
        updated.publishStatus = { summary: false, slides: false, mindMap: false, quiz: false };
      }

      if (result.summary && !updated.summaryData) {
        updated.summaryData = result.summary;
        updated.summaryDataJson = JSON.stringify(result.summary);
      }
      if (result.visuals && !updated.visualsData) {
        updated.visualsData = result.visuals;
        updated.visualsDataJson = JSON.stringify(result.visuals);
      }

      if (result.quiz && Array.isArray(result.quiz.questions) && result.quiz.questions.length > 0) {
        updated.quizQuestions = result.quiz.questions;
        updated.publishStatus.quiz = false;
      }

      // تم استبعاد توليد التفريغ من هنا ليكون التفريغ الحرفي حصرياً عبر Google Antigravity بأعلى دقة

      var hasNewQuiz = Boolean(result.quiz && Array.isArray(result.quiz.questions) && result.quiz.questions.length > 0);
      if (result.quizError) setPackageGenFailureReason(result.quizError);

      if (cloud && cloud.saveLecture && (!result.quizError || !summarySavedInStep || hasNewQuiz)) {
        await Promise.race([
          cloud.saveLecture(updated, {
            allowEmptySummary: Boolean(clearItemsSelection.summary),
            allowEmptyQuiz: Boolean(clearItemsSelection.quiz),
            allowEmptyTranscript: Boolean(clearItemsSelection.transcript)
          }),
          new Promise(function(resolve) { setTimeout(resolve, 12000); })
        ]);
      }
      if (isStaleRun()) return;
      if (onSelectLecture) onSelectLecture(updated);
      setShowPackageModal(false);

      if (result.quizError) {
        alert(
          "✅ تم بنجاح توليد وحفظ الدليل الدراسي المصور والمخططات البصرية سحابياً دون أي نقص!\n\n" +
          "⚠️ تعذر استخراج أسئلة الكويز مؤقتاً (" + result.quizError + ").\n\n" +
          "💡 كافة بياناتك السابقة والجديدة محفوظة بالكامل. يمكنك الدخول لتبويب [الاختبار التفاعلي] والضغط على [إعادة استخراج وتوليد الكويز] لتوليده بمفرده في ثوانٍ دون إعادة الحزمة بأكملها."
        );
      } else {
        alert("✅ تم توليد وحفظ الحزمة التعليمية الشاملة بنجاح 100%! تم حفظ كافة الأركان كمسودة للمراجعة والاعتماد.");
      }
    } catch (err) {
      if (isStaleRun()) return;
      if (err && err.isUserCancelled) {
        alert("⏹️ تم إيقاف توليد الحزمة بناءً على طلبك. أي ركن اكتمل قبل الإيقاف تم حفظه بأمان.");
      } else {
        alert("خطأ أثناء توليد الحزمة: " + err.message);
      }
    } finally {
      if (!isStaleRun()) {
        packageAbortRef.current = null;
        setIsAiGenerating(false);
        setPackageGenStatus("");
        setPackageGenPercent(0);
        setPackageGenStepKey("");
        setPackageGenModelInfo(null);
        setPackageGenFailureReason("");
      }
    }
  };

  // فتح نافذة تخصيص مسح أركان الحزمة المولدة
  var handleOpenClearPackageModal = function() {
    if (!activeLecture || currentUser.role !== "admin") return;
    setClearItemsSelection({
      summary: Boolean((activeLecture.writtenSummary && activeLecture.writtenSummary.trim()) || (activeLecture.summaryData && Object.keys(activeLecture.summaryData).length > 0)),
      quiz: Boolean(Array.isArray(activeLecture.quizQuestions) && activeLecture.quizQuestions.length > 0),
      transcript: false // حماية تفريغ المحاضرة: غير محدد افتراضياً
    });
    setShowClearPackageModal(true);
  };

  // تنفيذ مسح الأركان المحددة فقط من الحزمة
  var handleExecuteClearPackageSelection = async function() {
    if (!activeLecture || currentUser.role !== "admin") return;

    var hasSelection = clearItemsSelection.summary || clearItemsSelection.quiz || clearItemsSelection.transcript;
    if (!hasSelection) {
      alert("يرجى اختيار ركن واحد على الأقل للمسح.");
      return;
    }

    var selectedLabels = [];
    if (clearItemsSelection.summary) selectedLabels.push("الدليل الدراسي المصور");
    if (clearItemsSelection.quiz) selectedLabels.push("الاختبار التفاعلي");
    if (clearItemsSelection.transcript) selectedLabels.push("⚠️ تفريغ المحاضرة من الفيديو");

    var confirmMsg = "هل أنت متأكد من مسح الأركان المحددة التالية من هذه المحاضرة؟\n\n" +
      "• " + selectedLabels.join("\n• ") + "\n\n" +
      "✅ ستبقى كافة العناصر والأركان الأخرى غير المحددة محفوظة بالكامل في المحاضرة وقاعدة البيانات.";
    if (!window.confirm(confirmMsg)) return;

    setIsClearingPackage(true);
    try {
      var updated = Object.assign({}, activeLecture);
      var currentPublish = Object.assign({}, activeLecture.publishStatus || {});

      if (clearItemsSelection.summary) {
        updated.writtenSummary = "";
        updated.summaryData = null;
        updated.summaryDataJson = "";
        updated.visualsData = null;
        updated.visualsDataJson = "";
        updated.presentationSlides = null;
        updated.slidesData = null;
        updated.slidesDataJson = "";
        updated.mindMapData = null;
        updated.mindMapDataJson = "";
        currentPublish.summary = false;
        currentPublish.visuals = false;
      }

      if (clearItemsSelection.quiz) {
        updated.quizQuestions = [];
        currentPublish.quiz = false;
      }

      if (clearItemsSelection.transcript) {
        updated.transcript = "";
        updated.transcriptText = "";
        currentPublish.transcript = false;
      }

      updated.publishStatus = currentPublish;

      if (cloud && cloud.saveLecture) {
        await cloud.saveLecture(updated, {
          allowEmptySummary: Boolean(clearItemsSelection.summary),
          allowEmptyQuiz: Boolean(clearItemsSelection.quiz),
          allowEmptyTranscript: Boolean(clearItemsSelection.transcript)
        });
      }
      if (onSelectLecture) {
        onSelectLecture(updated);
      }
      setShowClearPackageModal(false);
      alert("تم مسح الأركان المحددة بنجاح مع بقاء باقي محتويات المحاضرة سليمة ومحفوظة!");
    } catch (err) {
      alert("حدث خطأ أثناء مسح الأركان: " + (err && err.message ? err.message : err));
    } finally {
      setIsClearingPackage(false);
    }
  };

  // ربط الدالة القديمة بالنافذة الجديدة للحفاظ على التوافق التام
  var handleClearAiPackage = handleOpenClearPackageModal;

  // تطبيق تعديل فردي بالذكاء الاصطناعي على ركن محدد
  var handleApplyRefinement = async function() {
    if (!aiEditTarget || !aiEditPrompt.trim()) return;
    setIsRefining(true);
    try {
      var currentData = null;
      if (aiEditTarget === "slides") currentData = activeLecture.presentationSlides;
      else if (aiEditTarget === "mindMap") currentData = activeLecture.mindMapData;
      else if (aiEditTarget === "quiz") currentData = activeLecture.quizQuestions;
      else if (aiEditTarget === "summary") currentData = activeLecture.summaryData || activeLecture.writtenSummary;

      var refined = await window.EducationalAIService.refineComponent(
        aiEditTarget,
        currentData,
        activeLecture.title,
        activeLecture.notes || activeLecture.writtenSummary,
        aiEditPrompt
      );

      var updated = Object.assign({}, activeLecture);
      if (aiEditTarget === "slides") updated.presentationSlides = refined;
      else if (aiEditTarget === "mindMap") updated.mindMapData = refined;
      else if (aiEditTarget === "quiz") updated.quizQuestions = Array.isArray(refined.questions) ? refined.questions : (Array.isArray(refined) ? refined : [refined]);
      else if (aiEditTarget === "summary") {
        updated.summaryData = refined;
        if (refined.overview || refined.sections) {
          updated.writtenSummary = refined.overview || activeLecture.writtenSummary;
        }
      }

      var ps = Object.assign({}, updated.publishStatus || {});
      ps[aiEditTarget] = false;
      updated.publishStatus = ps;

      cloud.saveLecture(updated);
      if (onSelectLecture) onSelectLecture(updated);
      setAiEditTarget(null);
      setAiEditPrompt("");
      alert("تم تحديث الركن بالذكاء الاصطناعي بنجاح وحفظه كمسودة للمراجعة!");
    } catch (err) {
      alert("خطأ أثناء تعديل الركن: " + err.message);
    } finally {
      setIsRefining(false);
    }
  };
  return React.createElement(
    "div",
    {
      className: "fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5 overflow-y-auto",
      onClick: function(e) { if (e.target === e.currentTarget) handleCloseWithProgress(); }
    },
    React.createElement(
      "div",
      {
        ref: modalScrollRef,
        className: "bg-white dark:bg-slate-900 w-full max-w-4xl rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3 sm:space-y-4 max-h-[95vh] sm:max-h-[92vh] overflow-y-auto my-auto"
      },

      // رأس المحاضرة داخل النافذة
      React.createElement(
        "div",
        { className: "flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4" },
        React.createElement(
          "div",
          null,
          React.createElement("div", { className: "flex flex-wrap items-center gap-2 mb-1" },
            activeLecture.subject && React.createElement("span", { className: "text-xs font-bold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 rounded-lg border border-indigo-200 dark:border-indigo-800" }, "📚 " + activeLecture.subject),
            React.createElement("span", { className: "text-xs font-bold bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-lg" }, "تاريخ: " + (activeLecture.date || "غير محدد")),
            actSeq.isExam
              ? React.createElement("span", { className: "text-xs font-bold bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 px-2.5 py-0.5 rounded-lg border border-purple-200 dark:border-purple-800" }, "📝 امتحان وتقييم نهائي")
              : React.createElement("span", { className: "text-xs font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 px-2.5 py-0.5 rounded-lg" }, "المحاضرة رقم: " + actSeq.num),
            (props.hasMultipleSessions) && React.createElement(
              "span",
              { className: "text-xs font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 px-2.5 py-0.5 rounded-lg border border-amber-200 dark:border-amber-800" },
              "الجلسة رقم: " + activeLecture.sessionOrder
            ),
            React.createElement("span", { className: "text-xs font-bold px-2.5 py-0.5 rounded-lg " + (st.badgeClass || "") }, st.label || "")
          ),
          React.createElement("h3", { className: "text-lg font-bold text-slate-900 dark:text-white" }, activeLecture.title),
          React.createElement("p", { className: "text-xs text-slate-500 mt-0.5" }, "المحاضر: " + activeLecture.speaker)
        ),
        React.createElement(
          "div",
          { className: "flex items-center gap-2 flex-wrap" },
          renderFontSizeBar(),
          currentUser.role === "admin" && React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { if (openEditModal) openEditModal(activeLecture); },
              title: "تعديل المادة أو بيانات المحاضرة",
              className: "px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 flex items-center gap-1 shadow-2xs cursor-pointer"
            },
            React.createElement("span", null, "✏️"),
            React.createElement("span", null, "تعديل")
          ),

          (onToggleCompletedProp && activeLecture && activeLecture.id) && React.createElement(
            "button",
            {
              type: "button",
              onClick: function(e) { onToggleCompletedProp(activeLecture.id, e); },
              title: isCurrentCompleted ? "إلغاء تحديد المحاضرة كمكتملة" : "تحديد المحاضرة كمكتملة لاحتسابها في إنجازك الدراسي",
              className: "px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-all shadow-xs cursor-pointer border " +
                (isCurrentCompleted
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                  : "bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800")
            },
            React.createElement("span", null, "✓"),
            React.createElement("span", null, isCurrentCompleted ? "مكتملة" : "أنهيت المحاضرة")
          ),

          React.createElement(
            "button",
            {
              type: "button",
              onClick: handleCloseWithProgress,
              className: "px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 transition-all shadow-xs cursor-pointer"
            },
            React.createElement("span", null, "✕"),
            React.createElement("span", null, "إغلاق والعودة للجدول")
          )
        )
      ),

      // شريط أزرار التحكم السريع للمسؤول
      currentUser.role === "admin" && React.createElement(
        "div",
        { className: "flex flex-wrap items-center gap-2 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60" },
        React.createElement("span", { className: "text-xs font-bold text-slate-500 dark:text-slate-400 ml-1" }, "إدارة المحتوى:"),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { if (openEditModal) openEditModal(activeLecture, "all"); },
            className: "px-3 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-emerald-600 dark:hover:bg-emerald-700 text-xs font-bold transition-all flex items-center gap-1 shadow-2xs"
          },
          "تعديل البيانات والروابط"
        ),
        props.onAddNextPart && React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { props.onAddNextPart(activeLecture); },
            className: "px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 text-xs font-bold transition-all flex items-center gap-1 shadow-2xs border border-emerald-200 dark:border-emerald-900",
            title: "إضافة الجزء التالي لنفس المحاضرة (ينسخ المحاضر والعنوان والهاند آوت تلقائياً)"
          },
          React.createElement("span", null, "➕"),
          React.createElement("span", null, "إضافة الجزء التالي لنفس المحاضرة")
        ),
        props.onAddSession && React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { props.onAddSession(activeLecture); },
            className: "px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 text-xs font-bold transition-all flex items-center gap-1 shadow-2xs border border-indigo-200 dark:border-indigo-900",
            title: "إضافة محاضرة أو جلسة تالية لنفس تاريخ هذا اليوم"
          },
          React.createElement("span", null, "➕"),
          React.createElement("span", null, "إضافة جلسة ثانية لهذا اليوم")
        ),
        currentUser.role === "admin" && React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { setShowPackageModal(true); },
            className: "px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
          },
          React.createElement("span", null, "✨"),
          React.createElement("span", null, "توليد الحزمة التعليمية الشاملة")
        ),
        currentUser.role === "admin" && React.createElement(
          "div",
          { className: "flex items-center gap-1.5 flex-wrap" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: handlePublishAll,
              title: "اعتماد ونشر كافة أركان الحزمة لجميع الطلاب دفعة واحدة",
              className: "px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
            },
            React.createElement("span", null, "🚀"),
            React.createElement("span", null, "نشر الحزمة كاملة")
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: handleUnpublishAll,
              title: "حجب كافة أركان الحزمة عن الطلاب وتحويلها إلى مسودة خاصة للمراجعة والتدقيق",
              className: "px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
            },
            React.createElement("span", null, "🔒"),
            React.createElement("span", null, "حجب الحزمة (مسودة)")
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setShowPublishModal(true); },
              title: "تخصيص حالة كل ركن على حدة (نشر أو حجب ركن معين للمراجعة)",
              className: "px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
            },
            React.createElement("span", null, "⚙️"),
            React.createElement("span", null, "تخصيص نشر الأركان")
          )
        ),
        currentUser.role === "admin" && (activeLecture.writtenSummary || activeLecture.summaryData || (activeLecture.summaryDataJson && activeLecture.summaryDataJson.trim().length > 10) || activeLecture.presentationSlides || activeLecture.slidesData || activeLecture.slidesDataJson || activeLecture.mindMapData || activeLecture.mindMapDataJson || (activeLecture.quizQuestions && activeLecture.quizQuestions.length > 0) || activeLecture.transcript) && React.createElement(
          "button",
          {
            type: "button",
            onClick: handleOpenClearPackageModal,
            className: "px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs active:scale-95 cursor-pointer",
            title: "تخصيص ومسح عناصر من الحزمة المولدة مع حماية التفريغ الصوتي"
          },
          React.createElement("span", null, "🗑️"),
          React.createElement("span", null, "مسح الحزمة")
        ),
        activeLecture.zoomUrl && React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { if (props.handleClearZoom) props.handleClearZoom(activeLecture); },
            className: "px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 text-xs font-bold transition-all flex items-center gap-1 shadow-2xs border border-amber-200 dark:border-amber-900",
            title: "مسح رابط الزوم فقط وإبقاء المحاضرة"
          },
          React.createElement("span", null, "🚫"),
          React.createElement("span", null, "مسح رابط الزوم")
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { if (handleDeleteLecture) handleDeleteLecture(activeLecture); },
            className: "px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 dark:text-rose-300 text-xs font-bold transition-all flex items-center gap-1 shadow-2xs border border-rose-200 dark:border-rose-900 mr-auto",
            title: "نقل المحاضرة كاملة إلى المحذوفات"
          },
          "حذف المحاضرة كاملة"
        )
      ),

      // كارت قاعة زوم المباشرة المستقل (يظهر في الأعلى بشكل بارز ومستقل عن مشغل الفيديو)
      (activeLecture.zoomUrl && !(utils && utils.isZoomExpired && utils.isZoomExpired(activeLecture.date, activeLecture.zoomTimeStr || activeLecture.startTime, activeLecture.notes))) && (function() {
        var cd = (utils && utils.getCountdownInfo) ? utils.getCountdownInfo(activeLecture.date, activeLecture.zoomTimeStr || activeLecture.startTime) : null;
        var isLive = cd && cd.status === "live";

        return React.createElement(
          "div",
          {
            className: "p-4 sm:p-5 rounded-2xl text-white shadow-lg border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 " +
              (isLive
                ? "bg-gradient-to-r from-rose-900 via-rose-800 to-red-900 border-rose-500/50"
                : "bg-gradient-to-r from-blue-900 to-indigo-900 border-blue-700/60")
          },
          React.createElement(
            "div",
            { className: "space-y-1.5" },
            React.createElement(
              "div",
              { className: "flex items-center gap-2 flex-wrap" },
              React.createElement("span", { className: "px-2.5 py-0.5 rounded-full bg-blue-500/30 border border-blue-400/40 text-[11px] font-bold text-blue-200" }, "🎥 بث زوم المباشر"),
              cd && React.createElement("span", { className: "text-xs font-mono font-bold text-amber-300" }, cd.label),
              activeLecture.zoomTimeStr && React.createElement("span", { className: "text-xs font-mono text-blue-200" }, "⏰ " + activeLecture.zoomTimeStr)
            ),
            React.createElement("h4", { className: "text-base font-bold text-white" }, "رابط قاعة الزوم متاح الآن لحضور المحاضرة"),
            React.createElement(
              "div",
              { className: "flex flex-wrap items-center gap-3 text-xs text-blue-200 pt-0.5" },
              activeLecture.meetingId && React.createElement(
                "span",
                {
                  onClick: function() {
                    if (navigator.clipboard) {
                      navigator.clipboard.writeText(activeLecture.meetingId);
                      alert("تم نسخ Meeting ID: " + activeLecture.meetingId);
                    }
                  },
                  className: "cursor-pointer hover:underline bg-white/10 px-2.5 py-1 rounded-lg flex items-center gap-1 font-mono",
                  title: "اضغط للنسخ"
                },
                "ID: " + activeLecture.meetingId + " 📋"
              ),
              activeLecture.passcode && React.createElement(
                "span",
                {
                  onClick: function() {
                    if (navigator.clipboard) {
                      navigator.clipboard.writeText(activeLecture.passcode);
                      alert("تم نسخ Passcode: " + activeLecture.passcode);
                    }
                  },
                  className: "cursor-pointer hover:underline bg-white/10 px-2.5 py-1 rounded-lg flex items-center gap-1 font-mono",
                  title: "اضغط للنسخ"
                },
                "Passcode: " + activeLecture.passcode + " 📋"
              )
            )
          ),
          React.createElement(
            "div",
            { className: "flex flex-col sm:flex-row items-center gap-2 w-full md:w-auto shrink-0" },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() {
                  if (utils && utils.addToCalendarPrompt) {
                    utils.addToCalendarPrompt(activeLecture);
                  }
                },
                title: "إضافة للتقويم وتفعيل منبه الموبايل قبل المحاضرة بيوم وقبلها بربع ساعة",
                className: "w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center justify-center gap-1.5 border border-white/20 transition-all active:scale-95"
              },
              React.createElement("span", null, "📅"),
              React.createElement("span", null, "منبه التقويم")
            ),
            React.createElement(
              "a",
              {
                href: activeLecture.zoomUrl,
                target: "_blank",
                rel: "noopener noreferrer",
                className: "w-full sm:w-auto px-6 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md hover:scale-102 transition-all active:scale-95 shrink-0"
              },
              React.createElement("span", { className: "text-base" }, "🚀"),
              React.createElement("span", null, isLive ? "دخول زوم الآن" : "دخول زوم المباشر")
            )
          )
        );
      })(),

      // شاشة الأيقونات الرئيسية عند فتح المحاضرة، أو الشريط العلوي للتنقل المباشر بعد الدخول لأي قسم
      (function() {
        var lectureHandoutsList = [];
        if (Array.isArray(activeLecture.handouts) && activeLecture.handouts.length > 0) {
          lectureHandoutsList = activeLecture.handouts.filter(function(h) { return h && (h.url || h.name); });
        } else if (activeLecture.handoutUrl) {
          lectureHandoutsList = [{
            id: "legacy",
            name: activeLecture.handoutName || "ملف الهاند آوت للمحاضرة",
            url: activeLecture.handoutUrl
          }];
        }

        var hasMediaData = Boolean(activeLecture.mediaUrl && activeLecture.mediaUrl.trim());
        var hasTranscriptData = Boolean((activeLecture.transcript && activeLecture.transcript.trim()) || (activeLecture.transcriptText && activeLecture.transcriptText.trim()));
        var hasSummaryData = Boolean((activeLecture.writtenSummary && activeLecture.writtenSummary.trim()) || (activeLecture.summaryData && Object.keys(activeLecture.summaryData).length > 0) || (activeLecture.summaryDataJson && activeLecture.summaryDataJson.trim().length > 10));
        var quizCountVal = Array.isArray(activeLecture.quizQuestions) ? activeLecture.quizQuestions.length : 0;
        var hasQuizData = quizCountVal > 0;
        var hasHandoutData = lectureHandoutsList.length > 0;

        var allSectionTabs = [
          {
            id: "media",
            icon: "📺",
            title: "الفيديو",
            label: "📺 الفيديو",
            desc: "مشاهدة شرح المحاضرة",
            iconBg: "bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-300",
            cardHover: "hover:border-rose-300 dark:hover:border-rose-700 hover:bg-rose-50/40 dark:hover:bg-rose-950/20",
            hasData: hasMediaData
          },
          {
            id: "transcript",
            icon: "📜",
            title: "التفريغ النصي",
            label: "📜 التفريغ النصي",
            desc: "نص كلام المحاضر كاملاً",
            iconBg: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200",
            cardHover: "hover:border-slate-400 dark:hover:border-slate-600 hover:bg-slate-50/80 dark:hover:bg-slate-800/60",
            isDraft: getIsDraft("transcript"),
            hasData: hasTranscriptData
          },
          {
            id: "summary",
            icon: "📄",
            title: "الملخص",
            label: "📄 الملخص",
            desc: "الأفكار الرئيسية والنقاط الهامة",
            iconBg: "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-300",
            cardHover: "hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20",
            isDraft: getIsDraft("summary"),
            hasData: hasSummaryData
          },
          {
            id: "quiz",
            icon: "📝",
            title: "الامتحان",
            label: "📝 الامتحان",
            desc: quizCountVal > 0 ? (quizCountVal + " سؤال تفاعلي") : "اختبار تفاعلي على المحاضرة",
            iconBg: "bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300",
            cardHover: "hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20",
            isDraft: getIsDraft("quiz"),
            hasData: hasQuizData
          },
          {
            id: "curriculum",
            icon: "📘",
            title: "المنهج",
            label: "📘 المنهج",
            desc: (matchedCurriculum && matchedCurriculum.lecture)
              ? ("صفحات " + (matchedCurriculum.lecture.printedPages || matchedCurriculum.lecture.startPage) + " من المنهج")
              : ((matchedCurriculum && matchedCurriculum.subject) ? ("مادة " + matchedCurriculum.subject.title) : "تصفح ملف المنهج"),
            iconBg: "bg-sky-100 dark:bg-sky-900/50 text-sky-600 dark:text-sky-300",
            cardHover: "hover:border-sky-300 dark:hover:border-sky-700 hover:bg-sky-50/40 dark:hover:bg-sky-950/20",
            hasData: !!matchedCurriculum
          },
          {
            id: "handout",
            icon: "📁",
            title: "المرفقات",
            label: "📁 المرفقات",
            desc: hasHandoutData ? (lectureHandoutsList.length + " ملف مرفق") : "لا توجد ملفات مرفقة",
            iconBg: "bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-300",
            cardHover: "hover:border-amber-300 dark:hover:border-amber-700 hover:bg-amber-50/40 dark:hover:bg-amber-950/20",
            hasData: hasHandoutData
          },
          {
            id: "notes",
            icon: "✍️",
            title: "الملاحظات",
            label: "✍️ الملاحظات",
            desc: lectureNotesList.length > 0 ? (lectureNotesList.length + " ملاحظة محفوظة") : "دوّن ملاحظاتك الشخصية",
            iconBg: "bg-teal-100 dark:bg-teal-900/50 text-teal-600 dark:text-teal-300",
            cardHover: "hover:border-teal-300 dark:hover:border-teal-700 hover:bg-teal-50/40 dark:hover:bg-teal-950/20",
            hasData: true
          }
        ];

        var visibleSectionTabs = allSectionTabs.filter(function(tab) {
          if (currentUser.role === "admin") return true;
          if (tab.id === "notes") return true;
          if (tab.id === "curriculum") return tab.hasData;
          if (tab.id === "media" || tab.id === "handout") return tab.hasData;
          return tab.hasData && !tab.isDraft;
        });

        var renderAdminBadge = function(tab) {
          if (currentUser.role !== "admin" || tab.id === "notes") return null;
          if (!tab.hasData) {
            return React.createElement(
              "span",
              {
                className: "px-1.5 py-0.5 rounded-md text-[10px] font-black transition-all bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-300/60 dark:border-slate-700"
              },
              "غير متوفر"
            );
          }
          if (tab.isDraft === undefined) {
            return React.createElement(
              "span",
              {
                className: "px-1.5 py-0.5 rounded-md text-[10px] font-black transition-all bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300/60"
              },
              "متوفر"
            );
          }
          return React.createElement(
            "span",
            {
              className: "px-1.5 py-0.5 rounded-md text-[10px] font-black transition-all " +
                (tab.isDraft
                  ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300/60"
                  : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300/60")
            },
            tab.isDraft ? "🔒 مسودة" : "✓ منشور"
          );
        };

        if (activeSubTab === "hub") {
          return React.createElement(
            "div",
            { className: "space-y-4 py-2 animate-in fade-in duration-200" },
            React.createElement(
              "div",
              { className: "text-center sm:text-right space-y-1" },
              React.createElement("h4", { className: "text-sm sm:text-base font-black text-slate-900 dark:text-white" }, "أقسام المحاضرة"),
              React.createElement("p", { className: "text-xs text-slate-500 dark:text-slate-400" }, "اختر القسم الذي تريد فتحه الآن")
            ),
            React.createElement(
              "div",
              { className: "grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4" },
              visibleSectionTabs.map(function(tab) {
                return React.createElement(
                  "button",
                  {
                    key: tab.id,
                    type: "button",
                    onClick: function() { setActiveSubTab(tab.id); },
                    className: "group p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all active:scale-95 flex flex-col items-center text-center gap-2.5 cursor-pointer " + tab.cardHover
                  },
                  React.createElement(
                    "div",
                    { className: "w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center text-3xl sm:text-4xl shadow-2xs transition-transform group-hover:scale-105 " + tab.iconBg },
                    tab.icon
                  ),
                  React.createElement(
                    "div",
                    { className: "space-y-0.5" },
                    React.createElement("div", { className: "text-sm sm:text-base font-black text-slate-900 dark:text-white" }, tab.title),
                    React.createElement("div", { className: "text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-snug" }, tab.desc)
                  ),
                  renderAdminBadge(tab)
                );
              })
            )
          );
        }

        return React.createElement(
          "div",
          { className: "flex items-center border-b border-slate-200 dark:border-slate-800 gap-3 sm:gap-5 overflow-x-auto scrollbar-thin pb-0.5" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setActiveSubTab("hub"); },
              className: "mb-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold whitespace-nowrap flex items-center gap-1 shrink-0 transition-all cursor-pointer"
            },
            React.createElement("span", null, "⊞"),
            React.createElement("span", null, "الأقسام")
          ),
          visibleSectionTabs.map(function(tab) {
            var isCurrent = activeSubTab === tab.id;
            return React.createElement(
              "button",
              {
                key: tab.id,
                type: "button",
                onClick: function() { setActiveSubTab(tab.id); },
                className: "pb-2.5 text-xs sm:text-sm font-bold transition-all border-b-2 whitespace-nowrap flex items-center gap-1.5 cursor-pointer shrink-0 " +
                  (isCurrent ? "border-emerald-600 dark:border-emerald-500 text-emerald-600 dark:text-emerald-400" : "border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300")
              },
              React.createElement("span", null, tab.label),
              renderAdminBadge(tab)
            );
          })
        );
      })(),

      // شريط التنبيه وإخلاء المسؤولية للحزمة الذكية (الملخص الموسع، شرائح العرض، الخريطة الذهنية، الاختبار التفاعلي)
      (activeSubTab === "summary" || activeSubTab === "quiz") && !isDisclaimerDismissed && React.createElement(
        "div",
        {
          className: "flex items-start sm:items-center justify-between gap-3 p-3 sm:px-4 sm:py-2.5 rounded-2xl bg-amber-500/10 dark:bg-amber-400/10 border border-amber-500/20 dark:border-amber-400/20 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-medium transition-all shadow-xs animate-fadeIn"
        },
        React.createElement(
          "div",
          { className: "flex items-start sm:items-center gap-2 sm:gap-2.5 flex-1 leading-relaxed" },
          React.createElement("span", { className: "text-base sm:text-lg shrink-0 mt-0.5 sm:mt-0" }, "💡"),
          React.createElement(
            "p",
            null,
            React.createElement("strong", { className: "font-black ml-1 text-amber-800 dark:text-amber-300" }, "تنبيه استرشادي:"),
            "هذه الملخصات والأدوات الذكية أُنشئت آلياً للمساعدة في المراجعة السريعة وترتيب الأفكار، ولا تغني بأي حال عن الرجوع للمحاضرة الأصلية والمرجع المعتمد."
          )
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: function() { setIsDisclaimerDismissed(true); },
            title: "إخفاء التنبيه لهذه الجلسة",
            className: "p-1.5 rounded-xl text-amber-700 hover:text-amber-900 dark:text-amber-300 dark:hover:text-amber-100 hover:bg-amber-500/20 dark:hover:bg-amber-400/20 transition-all shrink-0 cursor-pointer flex items-center justify-center",
            "aria-label": "إغلاق التنبيه"
          },
          React.createElement(
            "svg",
            { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", strokeWidth: "2.5" },
            React.createElement("path", { strokeLinecap: "round", strokeLinejoin: "round", d: "M6 18L18 6M6 6l12 12" })
          )
        )
      ),

      // 1. تبويب الفيديو والمشغل
      activeSubTab === "media" && React.createElement(
        "div",
        { className: "space-y-4" },

        activeLecture.mediaUrl ? React.createElement(
          "div",
          { className: "space-y-2.5" },
          mediaStartSeconds !== null && mediaStartSeconds > 0 && React.createElement(
            "div",
            { className: "p-2.5 px-3.5 rounded-2xl bg-amber-500/10 dark:bg-amber-400/10 border border-amber-500/30 text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2 animate-fadeIn" },
            React.createElement("span", { className: "flex items-center gap-1.5" },
              React.createElement("span", null, "🎯"),
              React.createElement("span", null, "تم توجيه المشغل تلقائياً لموضع إجابة السؤال عند: " + (activeJumpTimestamp || (mediaStartSeconds + " ثانية")))
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setMediaStartSeconds(null); setActiveJumpTimestamp(""); },
                className: "px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-[11px] text-amber-900 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-slate-700 font-bold transition-all cursor-pointer"
              },
              "إعادة الفيديو من البداية ⏪"
            )
          ),
          React.createElement(
            "div",
            { className: "w-full rounded-2xl overflow-hidden bg-slate-950 aspect-video md:aspect-[21/9] flex items-center justify-center relative shadow-inner" },
            (ytId && ytApiReady && !ytFallbackMode)
              ? React.createElement("div", { ref: ytContainerRef, className: "w-full h-full" })
              : React.createElement("iframe", {
                  key: "media-player-" + activeLecture.id + "-" + (mediaStartSeconds !== null ? mediaStartSeconds : "default"),
                  src: (function() {
                    var baseEmbed = utils.getMediaEmbedUrl(activeLecture.mediaUrl);
                    if (mediaStartSeconds !== null && mediaStartSeconds >= 0) {
                      var sep = baseEmbed.indexOf("?") >= 0 ? "&" : "?";
                      return baseEmbed + sep + "start=" + mediaStartSeconds + "&autoplay=1";
                    }
                    return baseEmbed;
                  })(),
                  className: "w-full h-full border-0",
                  allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
                  allowFullScreen: true
                })
          ),
          // شريط التشغيل المتتالي وقائمة محاضرات المادة
          playableQueue.length > 0 && React.createElement(
            "div",
            { className: "p-3 sm:p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700/80 space-y-2.5" },
            React.createElement(
              "div",
              { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-2" },
              React.createElement(
                "div",
                { className: "flex items-center gap-2 flex-wrap" },
                playlistTitle && React.createElement(
                  "span",
                  { className: "px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800 text-[11px] font-black" },
                  "📚 " + playlistTitle
                ),
                currentPlayableIdx >= 0 && React.createElement(
                  "span",
                  { className: "text-[11px] font-bold text-slate-600 dark:text-slate-300" },
                  "المحاضرة " + (currentPlayableIdx + 1) + " من " + playableQueue.length
                )
              ),
              React.createElement(
                "div",
                { className: "flex items-center gap-1.5 flex-wrap" },
                playableQueue.length > 1 && React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { handleSetPlaylistMode(!isPlaylistMode); },
                    className: "px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 transition-all cursor-pointer border " +
                      (isPlaylistMode
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800")
                  },
                  React.createElement("span", null, "🔁"),
                  React.createElement("span", null, isPlaylistMode ? "التشغيل التلقائي مفعّل" : "تشغيل وراء بعض تلقائياً")
                ),
                prevPlayableLecture && React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { handleSelectFromQueue(prevPlayableLecture); },
                    className: "px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  },
                  "◀ السابقة"
                ),
                nextPlayableLecture && React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { handleSelectFromQueue(nextPlayableLecture); },
                    className: "px-2.5 py-1.5 rounded-xl bg-slate-900 dark:bg-emerald-700 text-white text-[11px] font-bold hover:opacity-90 cursor-pointer"
                  },
                  "التالية ▶"
                )
              )
            ),
            playableQueue.length > 1 && React.createElement(
              "div",
              { className: "flex items-center gap-2 overflow-x-auto pb-1" },
              playableQueue.map(function(qLec, qIdx) {
                var isNow = activeLecture && qLec.id === activeLecture.id;
                var isQueueDone = completedIdsProp.indexOf(qLec.id) !== -1;
                return React.createElement(
                  "button",
                  {
                    key: qLec.id,
                    type: "button",
                    onClick: function() { handleSelectFromQueue(qLec); },
                    className: "shrink-0 max-w-[220px] px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1.5 cursor-pointer " +
                      (isNow
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400")
                  },
                  React.createElement("span", { className: "font-mono opacity-80" }, (qIdx + 1) + "."),
                  React.createElement("span", { className: "truncate" }, qLec.title),
                  isNow
                    ? React.createElement("span", { className: "shrink-0 text-[10px]" }, "▶")
                    : (isQueueDone ? React.createElement("span", { className: "shrink-0 text-emerald-500 text-[10px]" }, "✓") : null)
                );
              })
            ),
            (!ytId && isPlaylistMode && playableQueue.length > 1) && React.createElement(
              "p",
              { className: "text-[10px] text-amber-700 dark:text-amber-300 font-medium" },
              "💡 هذا التسجيل مرفوع خارج يوتيوب؛ عند انتهائه اضغط «التالية ▶» للانتقال للمحاضرة التالية."
            )
          )
        ) : (function() {
          return React.createElement(
            "div",
            { className: "p-8 md:p-12 text-center bg-slate-50 dark:bg-slate-800/40 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 space-y-3" },
            React.createElement("div", { className: "text-3xl" }, st.type === "upcoming" ? "⏳" : "🎬"),
            React.createElement("h4", { className: "text-sm font-bold text-slate-800 dark:text-slate-200" },
              st.type === "upcoming"
                ? "محاضرة قادمة مجدولة بتاريخ: " + (activeLecture.date || "قريباً")
                : "تسجيل المحاضرة غير متوفر حالياً"
            ),
            React.createElement("p", { className: "text-xs text-slate-500 max-w-md mx-auto leading-relaxed" },
              st.type === "upcoming"
                ? "ستقام المحاضرة في موعدها المحدد، وسيتم رفع التسجيل وروابط المشاهدة فور انتهاء الجلسة."
                : "جاري تجهيز ورفع تسجيل المحاضرة من قبل الإدارة وسيكون متاحاً هنا فور توفره."
            ),
            currentUser.role === "admin" && React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { if (openEditModal) openEditModal(activeLecture, "video"); },
                className: "inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold shadow-sm hover:scale-102 transition-all mt-2"
              },
              "📺 إضافة أو تعديل رابط الفيديو الآن"
            )
          );
        })(),
        // أزرار التحكم
        React.createElement(
          "div",
          { className: "flex items-center justify-between text-xs pt-1" },
          React.createElement(
            "div",
            { className: "flex items-center gap-2" },
            React.createElement("button", {
              onClick: function() { if (handleSavePosition) handleSavePosition(Math.max(0, (activeLecture.lastPosition || 0) - 15)); },
              className: "px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold"
            }, "◀ 15 ثانية"),
            React.createElement("button", {
              onClick: function() { if (handleSavePosition) handleSavePosition((activeLecture.lastPosition || 0) + 15); },
              className: "px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold"
            }, "15 ثانية ▶")
          ),
          React.createElement("span", { className: "text-slate-400" }, "يتم حفظ واستئناف موضع التوقف تلقائياً")
        )
      ),

        // 2. تبويب الهاند آوت والمرفقات (PDF / PPT)
        activeSubTab === "handout" && (function() {
          var handoutsList = [];
          if (Array.isArray(activeLecture.handouts) && activeLecture.handouts.length > 0) {
            handoutsList = activeLecture.handouts.filter(function(h) { return h && (h.url || h.name); });
          } else if (activeLecture.handoutUrl) {
            handoutsList = [{
              id: "legacy",
              name: activeLecture.handoutName || "ملف الهاند آوت للمحاضرة",
              url: activeLecture.handoutUrl
            }];
          }

          var activeIdx = Math.min(Math.max(0, selectedHandoutIndex), Math.max(0, handoutsList.length - 1));
          var currentHandout = handoutsList[activeIdx] || null;

          return React.createElement(
            "div",
            { className: "space-y-4" },
            currentUser.role === "admin" && React.createElement(
              "div",
              { className: "flex items-center justify-between p-3 rounded-2xl bg-indigo-50/60 dark:bg-slate-800/40 border border-indigo-100 dark:border-slate-800" },
              React.createElement("div", { className: "text-xs text-indigo-900 dark:text-indigo-200 font-bold flex items-center gap-1.5" },
                React.createElement("span", null, "📂"),
                React.createElement("span", null, "إدارة هاند آوت المحاضرة (" + (handoutsList.length > 0 ? (handoutsList.length + " ملفات مرفقة") : "ملف PDF أو عرض تقديمي") + ")")
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  onClick: function() { if (openEditModal) openEditModal(activeLecture, "handout"); },
                  className: "px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-all flex items-center gap-1 shadow-sm"
                },
                React.createElement("span", null, "⬆️"),
                React.createElement("span", null, handoutsList.length > 0 ? "إدارة ورفع المزيد" : "رفع هاند آوت جديد")
              )
            ),
            handoutsList.length > 0 ? React.createElement(
              "div",
              { className: "space-y-3" },
              // شريط التنقل بين ملفات الهاند آوت إذا وُجد أكثر من ملف
              handoutsList.length > 1 && React.createElement(
                "div",
                { className: "flex items-center gap-2 overflow-x-auto pb-1 p-1.5 bg-slate-100/80 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700/60" },
                handoutsList.map(function(item, idx) {
                  var isSelected = idx === activeIdx;
                  return React.createElement(
                    "button",
                    {
                      key: item.id || idx,
                      type: "button",
                      onClick: function() { setSelectedHandoutIndex(idx); },
                      className: "px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 " + (
                        isSelected
                          ? "bg-indigo-600 text-white shadow-sm"
                          : "bg-white dark:bg-slate-700/50 text-slate-600 dark:text-slate-300 hover:bg-white/80"
                      )
                    },
                    React.createElement("span", null, "📄"),
                    React.createElement("span", { className: "max-w-[180px] truncate" }, item.name || ("ملف " + (idx + 1))),
                    React.createElement("span", { className: "text-[10px] opacity-70 px-1.5 py-0.2 bg-black/10 dark:bg-white/10 rounded-full" }, idx + 1)
                  );
                })
              ),
              // بطاقة الملف النشط وروابط الفتح/التحميل
              currentHandout && React.createElement(
                "div",
                { className: "flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-xs" },
                React.createElement(
                  "div",
                  { className: "flex items-center gap-3 min-w-0" },
                  React.createElement("div", { className: "w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center text-xl shrink-0" }, "📄"),
                  React.createElement(
                    "div",
                    { className: "min-w-0" },
                    React.createElement("h4", { className: "text-sm font-bold text-slate-900 dark:text-white truncate" }, currentHandout.name || "ملف الهاند آوت والعرض التقديمي للمحاضرة"),
                    React.createElement("p", { className: "text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate" },
                      handoutsList.length > 1 ? ("الملف " + (activeIdx + 1) + " من أصل " + handoutsList.length + " - متاح للتحميل والقراءة المباشرة") : "متاح للتحميل والقراءة المباشرة أثناء متابعة المحاضرة"
                    )
                  )
                ),
                React.createElement(
                  "div",
                  { className: "flex items-center gap-2 w-full sm:w-auto shrink-0" },
                  React.createElement(
                    "button",
                    {
                      type: "button",
                      onClick: function() { setIsHandoutFullScreen(true); },
                      className: "flex-1 sm:flex-none text-center px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 active:scale-95"
                    },
                    React.createElement("span", null, "⛶"),
                    React.createElement("span", null, "قراءة بملء الشاشة في التطبيق")
                  ),
                  handoutCurrentPage > 1 && React.createElement(
                    "span",
                    { className: "text-[11px] font-bold px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800" },
                    "🔖 صفحة " + handoutCurrentPage
                  ),
                  React.createElement(
                    "a",
                    {
                      href: currentHandout.url,
                      download: true,
                      target: "_blank",
                      rel: "noopener noreferrer",
                      className: "px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all flex items-center gap-1.5"
                    },
                    React.createElement("span", null, "⬇️"),
                    React.createElement("span", null, "تحميل")
                  )
                )
              ),
              // عارض الملفات المباشر المضمن
              currentHandout && currentHandout.url && React.createElement(
                "div",
                { className: "relative w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 aspect-[4/3] md:aspect-[16/10] shadow-inner flex items-center justify-center" },
                React.createElement("iframe", {
                  key: "tab-handout",
                  src: (function() {
                    var url = currentHandout.url;
                    if (url.includes("drive.google.com/file/d/")) {
                      return url.replace(/\/view(\?.*)?$/, "/preview");
                    }
                    return url;
                  })(),
                  className: "w-full h-full border-0",
                  title: currentHandout.name || "Handout Viewer"
                })
              ),
              // قائمة تنزيل سريعة لكافة الملفات إذا كان هناك أكثر من ملف
              handoutsList.length > 1 && React.createElement(
                "div",
                { className: "p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2" },
                React.createElement("div", { className: "text-xs font-bold text-slate-700 dark:text-slate-300 mb-1" }, "📥 قائمة جميع الملفات المرفقة للتحميل المباشر:"),
                React.createElement(
                  "div",
                  { className: "grid grid-cols-1 sm:grid-cols-2 gap-2" },
                  handoutsList.map(function(h, i) {
                    return React.createElement(
                      "div",
                      { key: h.id || i, className: "flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 text-xs" },
                      React.createElement("span", { className: "font-medium text-slate-800 dark:text-slate-200 truncate pr-2" }, (i + 1) + ". " + (h.name || ("ملف " + (i + 1)))),
                      React.createElement(
                        "a",
                        {
                          href: h.url,
                          target: "_blank",
                          rel: "noopener noreferrer",
                          download: true,
                          className: "px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 font-bold hover:bg-indigo-100 transition-colors shrink-0 flex items-center gap-1"
                        },
                        React.createElement("span", null, "⬇️"),
                        React.createElement("span", null, "تحميل")
                      )
                    );
                  })
                )
              )
            ) : React.createElement(
              "div",
              { className: "p-10 text-center bg-slate-50 dark:bg-slate-800/40 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 space-y-3" },
              React.createElement("div", { className: "text-3xl" }, "📂"),
              React.createElement("h4", { className: "text-sm font-bold text-slate-800 dark:text-slate-200" }, "لم يتم إرفاق ملفات أو مذكرات لهذه المحاضرة بعد"),
              React.createElement("p", { className: "text-xs text-slate-500 max-w-sm mx-auto leading-relaxed" },
                "في حال وفر المحاضر عرض تقديمي أو مذكرات ملحقة، سيتم رفعها هنا تلقائياً لتكون متاحة للقراءة والتحميل."
              ),
              currentUser.role === "admin" && React.createElement(
                "button",
                {
                  type: "button",
                  onClick: function() { if (openEditModal) openEditModal(activeLecture, "handout"); },
                  className: "inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold shadow-sm hover:scale-102 transition-all mt-2"
                },
                "⬆️ رفع ملفات أو مرفقات الآن"
              )
            )
          );
        })(),

      // 3. تبويب الدليل الدراسي المصور (الملخص الأكاديمي مع المخططات البصرية المدمجة سياقياً)
      activeSubTab === "summary" && (function() {
        var summaryData = (function() {
          var fromJson = null;
          if (activeLecture.summaryDataJson) {
            try { fromJson = JSON.parse(activeLecture.summaryDataJson); } catch(e) {}
          }
          var fromObj = activeLecture.summaryData;
          if (fromJson && Array.isArray(fromJson.sections)) {
            if (!fromObj || !Array.isArray(fromObj.sections) || fromJson.sections.length >= fromObj.sections.length) {
              return fromJson;
            }
          }
          return fromObj || fromJson || null;
        })();

        var legacyCharts = (activeLecture.visualsData && Array.isArray(activeLecture.visualsData.charts))
          ? activeLecture.visualsData.charts
          : (function() {
              try {
                var p = JSON.parse(activeLecture.visualsDataJson);
                return (p && Array.isArray(p.charts)) ? p.charts : [];
              } catch(e) { return []; }
            })();

        var summaryAudit = (window.LectureAuditHelper && activeLecture)
          ? window.LectureAuditHelper.auditSummary(activeLecture, summaryData)
          : null;



        return React.createElement(
          "div",
          { className: "space-y-5 animate-in fade-in duration-200" },

          // خيارات المسؤول (نشر، تعديل، إعادة توليد، تدقيق)
          currentUser.role === "admin" && React.createElement(
            "div",
            { className: "flex items-center justify-end p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 gap-2 flex-wrap" },
              summaryAudit && React.createElement(
                "button",
                {
                  type: "button",
                  onClick: function() { setShowSummaryAuditModal(true); },
                  className: "px-3 py-1.5 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 text-xs font-bold flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer",
                  title: "تدقيق نسبة المطابقة والتغطية الأكاديمية للدليل الدراسي"
                },
                React.createElement("span", null, "📊"),
                React.createElement("span", null, "فحص التغطية والمطابقة"),
                React.createElement(
                  "span",
                  { className: "px-2 py-0.5 rounded-full text-[10px] font-black border " + summaryAudit.badgeBg },
                  summaryAudit.percentage + "%"
                )
              ),
              getIsDraft("summary") && React.createElement(
                "span",
                { className: "px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[10px] font-black" },
                "🔒 مسودة"
              ),
              (activeLecture.writtenSummary || summaryData || (activeLecture.summaryDataJson && activeLecture.summaryDataJson.trim().length > 10)) && React.createElement(
                "button",
                {
                  type: "button",
                  onClick: function() { handlePublishToggle("summary", getIsDraft("summary")); },
                  className: "px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer " +
                    (getIsDraft("summary")
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : "bg-amber-100 hover:bg-amber-200 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800")
                },
                React.createElement("span", null, getIsDraft("summary") ? "🚀 نشر" : "🔒 حجب")
              ),
              React.createElement(
                "button",
                {
                  onClick: function() { if (openEditModal) openEditModal(activeLecture, "summary"); },
                  className: "px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
                },
                React.createElement("span", null, activeLecture.writtenSummary ? "✏️ تعديل" : "✍️ ملخص")
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  onClick: handleRegenerateSummaryOnly,
                  disabled: isAiGenerating,
                  className: "px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold flex items-center gap-1.5 transition-all shadow-2xs disabled:opacity-50 cursor-pointer"
                },
                React.createElement("span", null, "🔄"),
                React.createElement("span", null, isAiGenerating ? "جاري التوليد..." : "إعادة التوليد")
              )
            ),

          // عرض الدليل الدراسي المنظم والمصور بأسلوب NotebookLM
          summaryData ? React.createElement(
            "div",
            { className: "space-y-6" },

            // 1. الملخص التنفيذي وسياق المحاضرة
            summaryData.overview && React.createElement(
              "div",
              { className: "p-5 sm:p-6 rounded-3xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/50 space-y-2.5" },
              React.createElement(
                "div",
                { className: "flex items-center gap-2 text-indigo-900 dark:text-indigo-200 font-black text-sm" },
                React.createElement("span", { className: "text-lg" }, "📌"),
                React.createElement("span", null, "الملخص التنفيذي وسياق المحاضرة")
              ),
              React.createElement("p", { className: fontTextClass + " text-slate-700 dark:text-slate-300 leading-relaxed font-sans", style: { fontSize: fontPixelSize } }, summaryData.overview)
            ),

            // 2. أهداف التعلم
            Array.isArray(summaryData.learningObjectives) && summaryData.learningObjectives.length > 0 && React.createElement(
              "div",
              { className: "p-5 rounded-3xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3" },
              React.createElement(
                "div",
                { className: "flex items-center gap-2 text-slate-800 dark:text-slate-200 font-black text-xs sm:text-sm" },
                React.createElement("span", null, "🎯"),
                React.createElement("span", null, "أهداف التعلم ومخرجات اللقاء:")
              ),
              React.createElement(
                "div",
                { className: "grid grid-cols-1 sm:grid-cols-2 gap-2" },
                summaryData.learningObjectives.map(function(obj, oIdx) {
                  return React.createElement(
                    "div",
                    { key: oIdx, className: "flex items-start gap-2.5 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-2xs", style: { fontSize: fontPixelSize } },
                    React.createElement("span", { className: "text-emerald-600 dark:text-emerald-400 font-bold shrink-0 mt-0.5" }, "✓"),
                    React.createElement("span", { className: "text-slate-700 dark:text-slate-300 leading-relaxed font-sans" }, obj)
                  );
                })
              )
            ),

            // 3. المحاور الدراسية التفصيلية وتتخللها المخططات البصرية في أماكنها
            Array.isArray(summaryData.sections) && React.createElement(
              "div",
              { className: "space-y-6 pt-2" },
              summaryData.sections.map(function(sec, sIdx) {
                // فحص ما إذا كان للمحور مخطط مدمج مباشرة، أو مخطط سابق متوافق بالترتيب
                var inlineChart = sec.visualDiagram || (legacyCharts && legacyCharts[sIdx]) || null;

                return React.createElement(
                  "div",
                  {
                    key: sIdx,
                    className: "p-5 sm:p-7 rounded-3xl bg-slate-50/60 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800 space-y-4"
                  },
                  // رأس المحور
                  React.createElement(
                    "div",
                    { className: "flex items-center gap-2.5 pb-3 border-b border-slate-200/60 dark:border-slate-700/60" },
                    React.createElement("span", { className: "w-7 h-7 rounded-xl bg-indigo-600 text-white font-mono font-black text-xs flex items-center justify-center shrink-0 shadow-2xs" }, sIdx + 1),
                    React.createElement("h4", { className: "text-sm sm:text-base font-black text-slate-900 dark:text-white" }, sec.title)
                  ),
                  // نص الشرح الأكاديمي بحجم الخط المختار
                  React.createElement(
                    "div",
                    { className: fontTextClass + " text-slate-800 dark:text-slate-200 leading-loose whitespace-pre-wrap font-sans select-text", style: { fontSize: fontPixelSize } },
                    sec.content
                  ),
                  // النقاط الجوهرية للمحور
                  Array.isArray(sec.keyPoints) && sec.keyPoints.length > 0 && React.createElement(
                    "div",
                    { className: "p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 space-y-1.5" },
                    React.createElement("span", { className: "text-[11px] font-bold text-slate-500 block mb-1" }, "📌 نقاط جوهرية في هذا المحور:"),
                    React.createElement(
                      "ul",
                      { className: "space-y-1.5 text-slate-700 dark:text-slate-300", style: { fontSize: fontPixelSize } },
                      sec.keyPoints.map(function(kp, kIdx) {
                        return React.createElement(
                          "li",
                          { key: kIdx, className: "flex items-start gap-2.5" },
                          React.createElement("span", { className: "text-indigo-500 font-bold shrink-0 mt-0.5" }, "•"),
                          React.createElement("span", { className: "leading-relaxed font-sans" }, kp)
                        );
                      })
                    )
                  ),
                  // ════════════════════════════════════════════════
                  // المخطط البصري التفاعلي المدمج في موضعه الطبيعي
                  // ════════════════════════════════════════════════
                  inlineChart && window.SingleVisualChartCard && React.createElement(
                    "div",
                    { className: "pt-1" },
                    React.createElement(window.SingleVisualChartCard, { chart: inlineChart, fontSize: readingFontSize })
                  )
                );
              })
            ),

            // 4. الخلاصات العملية للمشير
            Array.isArray(summaryData.keyTakeaways) && summaryData.keyTakeaways.length > 0 && React.createElement(
              "div",
              { className: "p-5 rounded-3xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/50 space-y-3" },
              React.createElement(
                "div",
                { className: "flex items-center gap-2 text-emerald-950 dark:text-emerald-200 font-black text-xs sm:text-sm" },
                React.createElement("span", null, "🌟"),
                React.createElement("span", null, "خلاصات عملية وتطبيقية للمشير في الخدمة والحياة:")
              ),
              React.createElement(
                "div",
                { className: "space-y-2 text-xs" },
                summaryData.keyTakeaways.map(function(kt, tIdx) {
                  return React.createElement(
                    "div",
                    { key: tIdx, className: "flex items-start gap-2.5 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-100 dark:border-emerald-900/30 shadow-2xs", style: { fontSize: fontPixelSize } },
                    React.createElement("span", { className: "text-emerald-600 font-bold shrink-0 mt-0.5" }, "★"),
                    React.createElement("span", { className: "text-slate-800 dark:text-slate-200 leading-relaxed font-sans" }, kt)
                  );
                })
              )
            ),

            // 5. معجم المفاهيم والمصطلحات
            Array.isArray(summaryData.glossary) && summaryData.glossary.length > 0 && React.createElement(
              "div",
              { className: "p-5 rounded-3xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3" },
              React.createElement(
                "div",
                { className: "flex items-center gap-2 text-slate-800 dark:text-slate-200 font-black text-xs sm:text-sm" },
                React.createElement("span", null, "📖"),
                React.createElement("span", null, "معجم المصطلحات والمفاهيم المفتاحية:")
              ),
              React.createElement(
                "div",
                { className: "grid grid-cols-1 sm:grid-cols-2 gap-2.5" },
                summaryData.glossary.map(function(g, gIdx) {
                  return React.createElement(
                    "div",
                    { key: gIdx, className: "p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 space-y-1 shadow-2xs" },
                    React.createElement("span", { className: "font-black text-indigo-700 dark:text-indigo-400 block font-sans", style: { fontSize: fontPixelSize } }, g.term || ""),
                    React.createElement("p", { className: "text-slate-600 dark:text-slate-300 leading-relaxed font-sans", style: { fontSize: subFontPixelSize } }, g.definition || "")
                  );
                })
              )
            ),

            // 6. أسئلة للتأمل والتقييم الذاتي
            Array.isArray(summaryData.reflectionQuestions) && summaryData.reflectionQuestions.length > 0 && React.createElement(
              "div",
              { className: "p-5 rounded-3xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 space-y-3" },
              React.createElement(
                "div",
                { className: "flex items-center gap-2 text-amber-950 dark:text-amber-200 font-black text-xs sm:text-sm" },
                React.createElement("span", null, "❓"),
                React.createElement("span", null, "أسئلة للتأمل والتقييم الذاتي وتطوير الخدمة:")
              ),
              React.createElement(
                "div",
                { className: "space-y-2 text-xs" },
                summaryData.reflectionQuestions.map(function(rq, qIdx) {
                  return React.createElement(
                    "div",
                    { key: qIdx, className: "flex items-start gap-2.5 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-amber-100 dark:border-amber-900/30 shadow-2xs", style: { fontSize: fontPixelSize } },
                    React.createElement("span", { className: "text-amber-600 font-bold shrink-0 mt-0.5" }, "•"),
                    React.createElement("span", { className: "text-slate-800 dark:text-slate-200 leading-relaxed font-sans" }, rq)
                  );
                })
              )
            )
          ) : activeLecture.writtenSummary ? React.createElement(
            "div",
            { className: "space-y-6" },
            React.createElement(
              "div",
              { className: "p-6 sm:p-8 rounded-3xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 " + fontTextClass + " text-slate-800 dark:text-slate-200 leading-loose whitespace-pre-wrap font-sans select-text shadow-2xs", style: { fontSize: fontPixelSize } },
              activeLecture.writtenSummary
            ),
            // عرض المخططات السابقة تحت النص إن وجدت لضمان عدم ضياعها
            legacyCharts && legacyCharts.length > 0 && window.SingleVisualChartCard && React.createElement(
              "div",
              { className: "space-y-4 pt-2" },
              React.createElement("h4", { className: "text-xs font-black text-slate-700 dark:text-slate-300" }, "📊 المخططات والرسوم البصرية التوضيحية الملحقة:"),
              legacyCharts.map(function(c, idx) {
                return React.createElement(window.SingleVisualChartCard, { key: c.id || idx, chart: c, fontSize: readingFontSize });
              })
            )
          ) : React.createElement(
            "div",
            { className: "p-10 text-center bg-slate-50 dark:bg-slate-800/40 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs space-y-3" },
            React.createElement("div", { className: "text-3xl" }, "📄"),
            React.createElement("h4", { className: "text-sm font-bold text-slate-800 dark:text-slate-200" }, "هذا المحتوى غير متوفر حالياً جاري إعداده"),
            React.createElement("p", { className: "text-xs text-slate-500 max-w-sm mx-auto leading-relaxed" },
              "سيتم توفير ونشر الدليل الدراسي المصور فور الانتهاء من إعداده وتدقيقه."
            ),
            currentUser.role === "admin" && React.createElement(
              "div",
              { className: "pt-2 flex items-center justify-center gap-2" },
              React.createElement(
                "button",
                {
                  type: "button",
                  disabled: isAiGenerating,
                  onClick: handleGenerateSummary,
                  className: "inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                },
                React.createElement("span", null, isAiGenerating ? "⏳" : "✨"),
                React.createElement("span", null, isAiGenerating ? "جاري بناء الدليل المصور..." : "توليد الدليل الدراسي المصور الآن")
              )
            )
          )
        );
      })(),

      // 4. تبويب الملخص الصوتي المسموع
      
      // تبويب تفريغ المحاضرة الكامل
      activeSubTab === "transcript" && React.createElement(
        "div",
        { className: "space-y-4 animate-in fade-in duration-200" },
        (function() {
          var transcriptText = activeLecture.transcript || activeLecture.transcriptText || "";
          var wordCount = transcriptText ? transcriptText.split(/\s+/).filter(Boolean).length : 0;
          return React.createElement(
            "div",
            { className: "space-y-3" },
            React.createElement(
              "div",
              { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60" },
              React.createElement(
                "div",
                { className: "flex items-center gap-2 flex-wrap" },
                currentUser.role === "admin" && (activeLecture.transcript || activeLecture.transcriptText) && React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { handlePublishToggle("transcript", getIsDraft("transcript")); },
                    className: "px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer " +
                      (getIsDraft("transcript")
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : "bg-amber-100 hover:bg-amber-200 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800")
                  },
                  React.createElement("span", null, getIsDraft("transcript") ? "🚀 نشر التفريغ للطلاب" : "🔒 حجب التفريغ (مسودة)")
                ),
                React.createElement("span", { className: "text-xs font-bold text-slate-700 dark:text-slate-300" }, "📜 تفريغ المحاضرة الكامل من واقع الصوت"),
                wordCount > 0 && React.createElement(
                  "span",
                  { className: "px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-black" },
                  wordCount + " كلمة مسجلة"
                )
              ),
              React.createElement(
                "div",
                { className: "flex items-center gap-2 flex-wrap" },
                currentUser.role === "admin" && (activeLecture.transcript || activeLecture.transcriptText) && React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { handlePublishToggle("transcript", getIsDraft("transcript")); },
                    className: "px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer " +
                      (getIsDraft("transcript")
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : "bg-amber-100 hover:bg-amber-200 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800")
                  },
                  React.createElement("span", null, getIsDraft("transcript") ? "🚀 نشر التفريغ للطلاب" : "🔒 حجب التفريغ (مسودة)")
                ),
                currentUser.role === "admin" && React.createElement(
                  "button",
                  {
                    type: "button",
                    disabled: isFetchingYouTubeTranscript,
                    onClick: handleFetchYouTubeTranscriptDirectly,
                    className: "px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 flex items-center justify-center gap-1.5 transition-all shadow-2xs disabled:opacity-50"
                  },
                  React.createElement("span", null, isFetchingYouTubeTranscript ? "⏳" : "⚡"),
                  React.createElement("span", null, "جلب التفريغ عبر Google Antigravity")
                ),
                currentUser.role === "admin" && React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() {
                      setEditTranscriptText(transcriptText);
                      setIsEditingTranscript(true);
                    },
                    className: "px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 flex items-center justify-center gap-1.5 transition-all shadow-2xs"
                  },
                  React.createElement("span", null, "✏️"),
                  React.createElement("span", null, transcriptText ? "تعديل التفريغ" : "كتابة / لصق تفريغ")
                ),
                wordCount > 0 && React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() {
                      navigator.clipboard.writeText(transcriptText);
                      alert("تم نسخ تفريغ المحاضرة بالكامل إلى الحافظة بنجاح!");
                    },
                    className: "px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 flex items-center justify-center gap-1.5 transition-all shadow-2xs"
                  },
                  React.createElement("span", null, "📋"),
                  React.createElement("span", null, "نسخ النص كاملاً")
                )
              )
            ),
            transcriptText ? React.createElement(
              "div",
              { className: "p-6 sm:p-8 rounded-3xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 " + fontTextClass + " text-slate-800 dark:text-slate-200 leading-loose whitespace-pre-wrap font-sans select-text shadow-2xs", style: { fontSize: fontPixelSize } },
              transcriptText
            ) : React.createElement(
              "div",
              { className: "p-10 text-center bg-slate-50 dark:bg-slate-800/40 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs space-y-3" },
              React.createElement("div", { className: "text-3xl" }, "📜"),
              React.createElement("p", { className: "font-bold text-slate-600 dark:text-slate-300" }, "لا يوجد تفريغ نصي مسجل لهذه المحاضرة حتى الآن."),
              currentUser.role === "admin" && React.createElement(
                "div",
                { className: "flex flex-wrap items-center justify-center gap-3 pt-2" },
                React.createElement(
                  "button",
                  {
                    type: "button",
                    disabled: isFetchingYouTubeTranscript,
                    onClick: handleFetchYouTubeTranscriptDirectly,
                    className: "px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md inline-flex items-center gap-2 active:scale-95 transition-all disabled:opacity-50"
                  },
                  React.createElement("span", null, "⚡"),
                  React.createElement("span", null, "جلب وتدقيق التفريغ عبر Google Antigravity")
                ),
                React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { setEditTranscriptText(""); setIsEditingTranscript(true); },
                    className: "px-4 py-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 text-xs font-bold shadow-2xs hover:bg-slate-100 inline-flex items-center gap-1.5 active:scale-95 transition-all"
                  },
                  React.createElement("span", null, "✍️"),
                  React.createElement("span", null, "كتابة أو لصق تفريغ يدوي")
                )
              )
            )
          );
        })()
      ),





      // 5. تبويب الكويز والاختبار التفاعلي
      activeSubTab === "quiz" && React.createElement(
        "div",
        { className: "space-y-4" },
        window.InteractiveQuizViewer ? React.createElement(
          window.InteractiveQuizViewer,
          {
            key: (activeLecture && activeLecture.id) ? activeLecture.id : "quiz",
            lecture: activeLecture,
            quiz: activeLecture.quizQuestions,
            isDraft: getIsDraft("quiz"),
            isAdmin: currentUser.role === "admin",
            isGenerating: isAiGenerating,
            generatingStatus: packageGenStatus,
            onPublishToggle: handlePublishToggle,
            onRequestEdit: function(comp) { setAiEditTarget(comp); },
            onUpdateQuiz: function(newQuestions) {
              var updated = Object.assign({}, activeLecture, { quizQuestions: newQuestions });
              cloud.saveLecture(updated);
              if (onSelectLecture) onSelectLecture(updated);
            },
            onRegenerateQuiz: handleRegenerateQuizOnly,
            isCompleted: isCurrentCompleted,
            onMarkCompleted: onToggleCompletedProp ? function(e) { if (!isCurrentCompleted) onToggleCompletedProp(activeLecture.id, e); } : null,
            mediaUrl: activeLecture.mediaUrl,
            onJumpToTimestamp: function(timeStr) {
              if (!timeStr) return;
              var sec = (utils && typeof utils.parseTimeToSeconds === "function")
                ? utils.parseTimeToSeconds(timeStr)
                : 0;
              if (sec <= 0) {
                var clean = timeStr.toString().replace(/[^0-9:]/g, "");
                var parts = clean.split(":").map(function(p) { return parseInt(p, 10) || 0; });
                if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
                else if (parts.length === 2) sec = parts[0] * 60 + parts[1];
                else sec = parseInt(clean, 10) || 0;
              }

              setMediaStartSeconds(sec);
              setActiveJumpTimestamp(timeStr);
              setActiveSubTab("media");
            }
          }
        ) : React.createElement(
          "div",
          { className: "space-y-4" },
          currentUser.role === "admin" && React.createElement(
            "div",
            { className: "flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800" },
            React.createElement("span", { className: "text-xs font-bold text-slate-600 dark:text-slate-300" }, "إدارة أسئلة الكويز الذاتي"),
            React.createElement(
              "button",
              {
                onClick: function() { if (openEditModal) openEditModal(activeLecture, "quiz"); },
                className: "px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold hover:bg-slate-100 flex items-center gap-1"
              },
              React.createElement("span", null, "📝"),
              React.createElement("span", null, (activeLecture.quizQuestions && activeLecture.quizQuestions.length > 0) ? "تعديل أسئلة الكويز" : "إضافة أسئلة كويز")
            )
          ),
          (activeLecture.quizQuestions && activeLecture.quizQuestions.length > 0) ? React.createElement(
          "div",
          { className: "space-y-4" },
          activeLecture.quizQuestions.map(function(q, qIdx) {
            var userAns = quizUserAnswers[qIdx];
            var isAnswered = userAns !== undefined;
            var isCorrect = userAns === q.correct;
            return React.createElement(
              "div",
              { key: qIdx, className: "p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3" },
              React.createElement(
                "div",
                { className: "flex items-start gap-2" },
                React.createElement("span", { className: "w-6 h-6 rounded-full bg-slate-900 text-white dark:bg-emerald-600 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5" }, qIdx + 1),
                React.createElement("h4", { className: "text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug" }, q.question)
              ),
              React.createElement(
                "div",
                { className: "grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1" },
                q.options.map(function(opt, oIdx) {
                  var selected = userAns === oIdx;
                  var showSuccess = quizSubmitted && oIdx === q.correct;
                  var showDanger = quizSubmitted && selected && !isCorrect;
                  var btnClass = "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-400";
                  if (selected && !quizSubmitted) btnClass = "border-slate-900 dark:border-emerald-500 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold ring-1 ring-slate-900 dark:ring-emerald-500";
                  if (showSuccess) btnClass = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold ring-1 ring-emerald-500";
                  if (showDanger) btnClass = "border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 font-bold ring-1 ring-rose-500";

                  return React.createElement(
                    "button",
                    {
                      key: oIdx,
                      type: "button",
                      disabled: quizSubmitted,
                      onClick: function() {
                        setQuizUserAnswers(function(prev) {
                          var n = Object.assign({}, prev);
                          n[qIdx] = oIdx;
                          return n;
                        });
                      },
                      className: "p-3 rounded-xl border text-right text-xs transition-all flex items-center gap-2 " + btnClass
                    },
                    React.createElement("span", { className: "w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 text-[11px] font-bold flex items-center justify-center shrink-0" },
                      String.fromCharCode(65 + oIdx)
                    ),
                    React.createElement("span", { className: "flex-1" }, opt)
                  );
                })
              ),
              quizSubmitted && q.explanation && React.createElement(
                "div",
                { className: "p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-1" },
                React.createElement("span", { className: "font-bold text-slate-800 dark:text-slate-200 block" }, "💡 الشرح والتوضيح:"),
                React.createElement("p", null, q.explanation)
              )
            );
          }),
          React.createElement(
            "div",
            { className: "flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800" },
            !quizSubmitted ? React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setQuizSubmitted(true); },
                className: "px-6 py-2 rounded-xl bg-slate-900 text-white dark:bg-emerald-600 text-xs font-bold hover:opacity-90 shadow-sm"
              },
              "تسليم الإجابات والتحقق ✓"
            ) : (function() {
              var total = activeLecture.quizQuestions.length;
              var score = 0;
              activeLecture.quizQuestions.forEach(function(q, i) {
                if (quizUserAnswers[i] === q.correct) score++;
              });
              var pct = Math.round((score / total) * 100);
              return React.createElement(
                "div",
                { className: "flex items-center gap-3" },
                React.createElement(
                  "div",
                  { className: "text-xs font-bold text-slate-800 dark:text-slate-200" },
                  "نتيجتك: " + score + " من " + total + " (" + pct + "%) " + (pct >= 70 ? "🎉 أحسنت عمل رائع!" : "💡 راجع الملاحظات وحاول مجدداً")
                ),
                React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() {
                      setQuizUserAnswers({});
                      setQuizSubmitted(false);
                    },
                    className: "px-4 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-slate-700 text-xs font-bold hover:bg-slate-800"
                  },
                  "🔄 إعادة حل الكويز"
                )
              );
            })()
          )
        ) : React.createElement(
          "div",
          { className: "p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 text-slate-400 text-xs space-y-2" },
          React.createElement("p", null, "لم يتم وضع أسئلة كويز لهذه المحاضرة بعد."),
          currentUser.role === "admin" && React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { if (openEditModal) openEditModal(activeLecture, "quiz"); },
              className: "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold shadow-sm"
            },
            "📝 إعداد أسئلة الكويز الآن"
          )
        )
        )
      ),

      // 5.5 تبويب المنهج الدراسي المرتبط بالمحاضرة
      activeSubTab === "curriculum" && matchedCurriculum && (function() {
        var cd = matchedCurriculum.curriculumData;
        var subj = matchedCurriculum.subject;
        var lec = matchedCurriculum.lecture;
        var activeUrl = selectedCurrUrl || matchedCurriculum.defaultUrl;
        var selectedCurrLec = null;
        var selectedCurrSubj = subj;
        if (cd && Array.isArray(cd.subjects)) {
          cd.subjects.forEach(function(s) {
            if (s.downloadUrl === activeUrl) { selectedCurrSubj = s; }
            (s.lectures || []).forEach(function(l) {
              if (l.pdfUrl === activeUrl) {
                selectedCurrLec = l;
                selectedCurrSubj = s;
              }
            });
          });
        }
        var iframeSrc = activeUrl ? (activeUrl + "#page=1&navpanes=0&pagemode=none&view=FitH") : "";

        return React.createElement(
          "div",
          { className: "space-y-3 animate-in fade-in duration-200" },
          React.createElement(
            "div",
            { className: "p-3.5 sm:p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/60 space-y-3" },
            React.createElement(
              "div",
              { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-2.5" },
              React.createElement(
                "div",
                { className: "space-y-0.5 min-w-0" },
                React.createElement(
                  "div",
                  { className: "flex flex-wrap items-center gap-1.5" },
                  React.createElement("span", { className: "text-sm font-black text-slate-900 dark:text-white" },
                    "📘 " + (selectedCurrLec ? selectedCurrLec.title : (selectedCurrSubj ? ("مادة " + selectedCurrSubj.title) : "المنهج الدراسي"))
                  ),
                  selectedCurrLec && selectedCurrLec.printedPages && React.createElement(
                    "span",
                    { className: "px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200" },
                    "ص " + selectedCurrLec.printedPages
                  ),
                  !lec && activeUrl === matchedCurriculum.defaultUrl && React.createElement(
                    "span",
                    { className: "px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200" },
                    "اختر الدرس من القائمة"
                  )
                ),
                selectedCurrSubj && React.createElement(
                  "p",
                  { className: "text-[11px] font-semibold text-slate-600 dark:text-slate-300" },
                  (selectedCurrSubj.icon ? (selectedCurrSubj.icon + " ") : "") + "المادة: " + selectedCurrSubj.title
                )
              ),
              activeUrl && React.createElement(
                "a",
                {
                  href: activeUrl,
                  target: "_blank",
                  rel: "noopener noreferrer",
                  className: "shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition-all"
                },
                "↗ فتح الملف في نافذة جديدة"
              )
            ),
            React.createElement(
              "div",
              { className: "flex flex-col sm:flex-row sm:items-center gap-2" },
              React.createElement("label", { className: "text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0" }, "التبديل لجزء آخر من المنهج:"),
              React.createElement(
                "select",
                {
                  value: activeUrl,
                  onChange: function(e) { setSelectedCurrUrl(e.target.value); },
                  className: "flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                },
                (matchedCurriculum.allSubjects || []).map(function(s) {
                  return React.createElement(
                    "optgroup",
                    { key: s.id, label: (s.icon ? (s.icon + " ") : "") + s.title },
                    (s.lectures || []).map(function(l) {
                      return React.createElement(
                        "option",
                        { key: l.id, value: l.pdfUrl },
                        l.title + (l.printedPages ? (" (ص " + l.printedPages + ")") : "")
                      );
                    }),
                    s.downloadUrl && React.createElement(
                      "option",
                      { key: s.id + "-full", value: s.downloadUrl },
                      "📘 ملزمة مادة " + s.title + " كاملة"
                    )
                  );
                }),
                cd && cd.pdfUrl && React.createElement(
                  "option",
                  { value: cd.pdfUrl },
                  "📚 منهج السنة الأولى بالكامل"
                )
              )
            ),
            selectedCurrLec && (selectedCurrLec.summary || (Array.isArray(selectedCurrLec.topics) && selectedCurrLec.topics.length > 0)) && React.createElement(
              "div",
              { className: "pt-2 border-t border-sky-200/70 dark:border-sky-800/50 space-y-1.5" },
              selectedCurrLec.summary && React.createElement(
                "p",
                { className: "text-xs text-slate-700 dark:text-slate-300 leading-relaxed" },
                selectedCurrLec.summary
              ),
              Array.isArray(selectedCurrLec.topics) && selectedCurrLec.topics.length > 0 && React.createElement(
                "div",
                { className: "flex flex-wrap gap-1.5" },
                selectedCurrLec.topics.map(function(tp, idx) {
                  return React.createElement(
                    "span",
                    {
                      key: idx,
                      className: "px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-sky-200 dark:border-sky-800/60 text-[11px] font-semibold text-sky-900 dark:text-sky-200"
                    },
                    tp
                  );
                })
              )
            )
          ),
          React.createElement(
            "div",
            { className: "rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 shadow-xs" },
            React.createElement("iframe", {
              key: activeUrl,
              src: iframeSrc,
              title: selectedCurrLec ? selectedCurrLec.title : "ملف المنهج الدراسي",
              className: "w-full h-[65vh] min-h-[420px] bg-white",
              loading: "lazy"
            })
          ),
          React.createElement(
            "p",
            { className: "text-[11px] text-slate-500 dark:text-slate-400 text-center" },
            "إذا لم تظهر الصفحات داخل الإطار على الهاتف، استخدم زر «فتح الملف في نافذة جديدة» بالأعلى."
          )
        );
      })(),

      // 6. تبويب تدوين الملاحظات السريعة للمحاضرة
      activeSubTab === "notes" && React.createElement(
        "div",
        { className: "space-y-4 animate-in fade-in duration-200" },
        // نموذج كتابة ملاحظة جديدة
        React.createElement(
          "div",
          { className: "p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3" },
          React.createElement(
            "div",
            { className: "flex items-center justify-between" },
            React.createElement("h4", { className: "text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5" },
              React.createElement("span", null, "✍️"),
              "تدوين فكرة أو ملخص لمحاضرة: " + activeLecture.title
            ),
            noteSavedToast && React.createElement("span", { className: "text-xs font-bold text-emerald-600 dark:text-emerald-400 animate-pulse" }, "✓ تم حفظ الملاحظة بنجاح!")
          ),
          React.createElement("textarea", {
            rows: 4,
            value: quickNoteText,
            onChange: function(e) { setQuickNoteText(e.target.value); },
            placeholder: "سجل أفكارك وتأملاتك العميقة أثناء استماعك للمحاضرة...",
            className: "w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 leading-relaxed"
          }),
          React.createElement(
            "div",
            { className: "flex items-center justify-between pt-1" },
            React.createElement("span", { className: "text-[11px] text-slate-400" }, "تُحفظ تلقائياً في حسابك ومزامنة مع صفحة ملاحظاتي"),
            React.createElement("button", {
              type: "button",
              disabled: isSavingQuickNote || !quickNoteText.trim(),
              onClick: handleSaveQuickNote,
              className: "px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all active:scale-95 disabled:opacity-50 flex items-center gap-1.5"
            },
              React.createElement("span", null, "💾"),
              React.createElement("span", null, isSavingQuickNote ? "جاري الحفظ..." : "حفظ الملاحظة")
            )
          )
        ),
        // قائمة الملاحظات السابقة المسجلة لهذه المحاضرة
        lectureNotesList.length > 0 ? React.createElement(
          "div",
          { className: "space-y-2 pt-2" },
          React.createElement("h5", { className: "text-xs font-bold text-slate-500 dark:text-slate-400" }, "ملاحظاتك المسجلة على هذه المحاضرة (" + lectureNotesList.length + "):"),
          lectureNotesList.map(function(n) {
            return React.createElement(
              "div",
              { key: n.id, className: "p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5 shadow-2xs" },
              React.createElement(
                "div",
                { className: "flex items-center justify-between text-[11px] text-slate-400" },
                React.createElement("span", { className: "font-mono font-bold text-emerald-600 dark:text-emerald-400" }, n.date),
                React.createElement("button", {
                  type: "button",
                  onClick: function() {
                    var shareTxt = "📝 *" + (activeLecture.title || "محاضرة") + "*\n" + n.content;
                    var u = "https://api.whatsapp.com/send?text=" + encodeURIComponent(shareTxt);
                    window.open(u, "_blank");
                  },
                  className: "text-[11px] text-emerald-600 dark:text-emerald-400 font-bold hover:underline flex items-center gap-1"
                }, "💬 مشاركة بالواتساب")
              ),
              React.createElement("p", { className: "text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap" }, n.content)
            );
          })
        ) : React.createElement(
          "div",
          { className: "p-6 text-center text-slate-400 text-xs border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl" },
          "لا توجد ملاحظات سابقة مسجلة على هذه المحاضرة بعد. ابدأ بكتابة أول فكرة أعلاه!"
        )
      ),

      // تذييل النافذة للتنقل بين المحاضرات
      (function() {
        var currentIdx = filteredLectures.findIndex(function(l) { return l.id === activeLecture.id; });
        var prevLec = currentIdx > 0 ? filteredLectures[currentIdx - 1] : null;
        var nextLec = currentIdx >= 0 && currentIdx < filteredLectures.length - 1 ? filteredLectures[currentIdx + 1] : null;
        return React.createElement(
          "div",
          { className: "flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3 text-xs" },
          prevLec ? React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { if (onSelectLecture) onSelectLecture(prevLec); },
              className: "px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5 transition-all text-slate-700 dark:text-slate-200"
            },
            "◀ " + (itemSeqInfo[prevLec.id] ? itemSeqInfo[prevLec.id].titleBadge : "") + " " + prevLec.title
          ) : React.createElement("div"),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { if (onClose) onClose(); },
              className: "px-4 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-emerald-600 font-bold hover:opacity-90 transition-all text-xs"
            },
            "العودة للجدول الكامل ✓"
          ),
          nextLec ? React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { if (onSelectLecture) onSelectLecture(nextLec); },
              className: "px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5 transition-all text-slate-700 dark:text-slate-200"
            },
            nextLec.title + " " + (itemSeqInfo[nextLec.id] ? itemSeqInfo[nextLec.id].titleBadge : "") + " ▶"
          ) : React.createElement("div")
        );
      })()
    ),

    // عارض الهاند آوت بملء الشاشة المدمج في التطبيق مع شريط التقليب العائم وحفظ الموضع
    isHandoutFullScreen && (function() {
      var handoutsList = [];
      if (Array.isArray(activeLecture.handouts) && activeLecture.handouts.length > 0) {
        handoutsList = activeLecture.handouts.filter(function(h) { return h && (h.url || h.name); });
      } else if (activeLecture.handoutUrl) {
        handoutsList = [{ id: "legacy", name: activeLecture.handoutName || "ملف الهاند آوت", url: activeLecture.handoutUrl }];
      }
      var activeIdx = Math.min(Math.max(0, selectedHandoutIndex), Math.max(0, handoutsList.length - 1));
      var currentHandout = handoutsList[activeIdx] || null;
      if (!currentHandout || !currentHandout.url) return null;

      return React.createElement(
        "div",
        { className: "fixed inset-0 z-[70] bg-slate-950 flex flex-col font-cairo text-white animate-in fade-in duration-200" },
        // شريط ترويسة عارض الهاند آوت
        React.createElement(
          "div",
          { className: "h-14 px-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0 z-10" },
          React.createElement(
            "div",
            { className: "flex items-center gap-2.5 min-w-0" },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setIsHandoutFullScreen(false); },
                className: "px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 border border-slate-700 shadow-sm active:scale-95 transition-all"
              },
              "✕ رجوع للمحاضرة"
            ),
            React.createElement("div", { className: "min-w-0" },
              React.createElement("h4", { className: "text-xs sm:text-sm font-bold text-white truncate max-w-[200px] sm:max-w-md" }, currentHandout.name || activeLecture.title),
              React.createElement("p", { className: "text-[10px] text-slate-400 hidden sm:block truncate" }, (activeLecture.subject || "") + " • " + (activeLecture.speaker || ""))
            )
          ),
          React.createElement(
            "div",
            { className: "flex items-center gap-2" },
            React.createElement(
              "a",
              {
                href: currentHandout.url,
                download: true,
                target: "_blank",
                rel: "noopener noreferrer",
                className: "px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all border border-slate-700 flex items-center gap-1.5 shadow-sm active:scale-95"
              },
              React.createElement("span", null, "⬇️"),
              React.createElement("span", null, "تحميل")
            )
          )
        ),

        // مساحة عرض الـ PDF كاملة الشاشة داخل التطبيق مع دعم التدوير
        React.createElement(
          "div",
          {
            ref: handoutScrollContainerRef,
            className: "flex-1 w-full h-[calc(100vh-56px)] bg-slate-950 relative overflow-y-auto overflow-x-hidden flex items-start justify-center"
          },
          React.createElement("iframe", {
            key: "fullscreen-handout",
            src: (function() {
              var url = currentHandout.url;
              if (url.includes("drive.google.com/file/d/")) {
                return url.replace(/\/view(\?.*)?$/, "/preview");
              }
              return url;
            })(),
            className: "w-full h-full border-0 transition-transform duration-300",
            style: {
              transform: handoutRotation ? ("rotate(" + handoutRotation + "deg)") : "none",
              transformOrigin: "center center",
              minHeight: handoutRotation % 180 !== 0 ? "100vw" : "100%",
              minWidth: handoutRotation % 180 !== 0 ? "100vh" : "100%"
            },
            title: currentHandout.name || "Handout Fullscreen Viewer"
          }),

          // شريط الأدوات العائم الزجاجي الشفاف بمتناول الإبهام بالأسفل
          React.createElement(
            "div",
            {
              className: "fixed bottom-5 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/40 backdrop-blur-md text-white border border-white/15 shadow-2xl transition-all hover:bg-slate-950/60"
            },
            // زر التدوير 90 درجة
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleRotateHandout,
                title: "تدوير الصفحة 90 درجة",
                className: "px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-teal-300 font-bold flex items-center gap-1 active:scale-95 transition-all text-xs border border-white/10"
              },
              React.createElement("span", null, "🔄"),
              React.createElement("span", { className: "font-mono text-[11px]" }, handoutRotation + "°")
            ),
            // خط فاصل رفيع
            React.createElement("div", { className: "w-[1px] h-4 bg-white/20 mx-0.5" }),
            // زر الصفحة السابقة (Page Up)
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleHandoutPageUp,
                title: "الصفحة السابقة (Page Up)",
                className: "w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold flex items-center justify-center active:scale-95 transition-all text-xs border border-white/10"
              },
              "▲"
            ),
            // نص أو أيقونة التصفح
            React.createElement(
              "span",
              { className: "text-[11px] font-bold text-slate-300 px-1 select-none" },
              "صفحة"
            ),
            // زر الصفحة التالية (Page Down)
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleHandoutPageDown,
                title: "الصفحة التالية (Page Down)",
                className: "w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold flex items-center justify-center active:scale-95 transition-all text-xs border border-white/10"
              },
              "▼"
            )
          )
        )
      );
    })(),

    // نافذة توليد الحزمة التعليمية الشاملة بالأرقام المرنة
    // نافذة إدارة وتخصيص نشر أركان المحاضرة للطلاب
    showPublishModal && React.createElement(
      "div",
      {
        className: "fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fadeIn",
        onClick: function(e) { if (e.target === e.currentTarget) setShowPublishModal(false); }
      },
      React.createElement(
        "div",
        {
          className: "relative w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5 animate-scaleUp"
        },
        // رأس النافذة
        React.createElement(
          "div",
          { className: "flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800" },
          React.createElement(
            "div",
            { className: "flex items-center gap-2.5" },
            React.createElement("span", { className: "text-2xl" }, "⚙️"),
            React.createElement(
              "div",
              null,
              React.createElement("h3", { className: "text-sm sm:text-base font-black text-slate-900 dark:text-white" }, "تخصيص وإدارة نشر أركان المحاضرة للطلاب"),
              React.createElement("p", { className: "text-[11px] text-slate-500" }, "تحكم في كل ركن على حدة: انشر الجاهز واحجب ما زال قيد المراجعة")
            )
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setShowPublishModal(false); },
              className: "w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center text-sm font-bold cursor-pointer"
            },
            "✕"
          )
        ),

        // قائمة الأركان الذكية الأربعة
        React.createElement(
          "div",
          { className: "space-y-3" },
          [
            { id: "transcript", label: "📜 تفريغ المحاضرة من الفيديو", desc: "النص الحرفي الكامل لكلام المحاضر مع التوقيتات الدقيقة", hasData: Boolean(activeLecture.transcript || activeLecture.transcriptText) },
            { id: "summary", label: "📄 الدليل الدراسي المصور", desc: "الشرح الأكاديمي الشامل متضمناً المخططات والمقارنات البصرية المدمجة", hasData: Boolean(activeLecture.writtenSummary || activeLecture.summaryData || (activeLecture.summaryDataJson && activeLecture.summaryDataJson.trim().length > 10)) },
            { id: "quiz", label: "📝 الاختبار التفاعلي", desc: "أسئلة الكويز الذاتي والتفسيرات التعليمية", hasData: Boolean(activeLecture.quizQuestions && activeLecture.quizQuestions.length > 0) }
          ].map(function(item) {
            var isDraft = getIsDraft(item.id);
            var isPublished = !isDraft;
            return React.createElement(
              "div",
              {
                key: item.id,
                className: "p-3.5 sm:p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 " +
                  (isPublished
                    ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60"
                    : "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/60")
              },
              React.createElement(
                "div",
                { className: "space-y-1 flex-1 pr-1" },
                React.createElement(
                  "div",
                  { className: "flex items-center gap-2" },
                  React.createElement("h4", { className: "text-xs sm:text-sm font-black text-slate-900 dark:text-white" }, item.label),
                  !item.hasData && React.createElement("span", { className: "text-[10px] text-slate-400 font-normal" }, "(لا يوجد محتوى بعد)")
                ),
                React.createElement("p", { className: "text-[11px] text-slate-500 leading-relaxed" }, item.desc)
              ),
              React.createElement(
                "div",
                { className: "flex items-center gap-2 shrink-0" },
                React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { handlePublishToggle(item.id, isDraft); },
                    className: "px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer " +
                      (isPublished
                        ? "bg-amber-100 hover:bg-amber-200 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-800"
                        : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm")
                  },
                  React.createElement("span", null, isPublished ? "🔒 حجب (مسودة)" : "🚀 نشر للطلاب")
                )
              )
            );
          })
        ),

        // أزرار التحكم السريعة في الأسفل
        React.createElement(
          "div",
          { className: "flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 flex-wrap" },
          React.createElement(
            "div",
            { className: "flex items-center gap-2" },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handlePublishAll,
                className: "px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs cursor-pointer flex items-center gap-1"
              },
              React.createElement("span", null, "🚀"),
              React.createElement("span", null, "نشر الكل")
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleUnpublishAll,
                className: "px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-xs font-bold cursor-pointer flex items-center gap-1"
              },
              React.createElement("span", null, "🔒"),
              React.createElement("span", null, "حجب الكل")
            )
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setShowPublishModal(false); },
              className: "px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
            },
            "إغلاق"
          )
        )
      )
    ),

    showPackageModal && React.createElement(
      "div",
      {
        className: "fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200",
        onClick: function(e) { if (e.target === e.currentTarget && !isAiGenerating) setShowPackageModal(false); }
      },
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl p-5 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5" },

        // رأس النافذة
        React.createElement(
          "div",
          { className: "flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3" },
          React.createElement(
            "div",
            { className: "flex items-center gap-2" },
            React.createElement("span", { className: "text-2xl" }, "✨"),
            React.createElement(
              "div",
              null,
              React.createElement("h3", { className: "text-base font-bold text-slate-900 dark:text-white" }, "توليد الحزمة التعليمية الشاملة"),
              React.createElement("p", { className: "text-xs text-slate-500" }, "توليد أكاديمي ذكي ومتوافق تلقائياً مع حجم وكثافة المحاضرة")
            )
          ),
          React.createElement(
            "button",
            {
              type: "button",
              disabled: isAiGenerating,
              onClick: function() { setShowPackageModal(false); },
              className: "w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 flex items-center justify-center text-sm font-bold"
            },
            "✕"
          )
        ),

        // جسم النافذة: حقول الأرقام المرنة
        React.createElement(
          "div",
          { className: "space-y-4" },

          // 1. لوحة المعايير الأكاديمية الذكية والتلقائية (صفر أرقام يدوية)
          React.createElement(
            "div",
            { className: "p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/50 space-y-3" },
            React.createElement(
              "div",
              { className: "flex items-start gap-2.5" },
              React.createElement("span", { className: "text-base mt-0.5 shrink-0" }, "✨"),
              React.createElement(
                "div",
                { className: "space-y-1 text-xs" },
                React.createElement("p", { className: "font-black text-indigo-950 dark:text-indigo-200" }, "معايير التوليد التلقائي المعتمدة للمنصة:"),
                React.createElement(
                  "ul",
                  { className: "space-y-1.5 text-indigo-900/90 dark:text-indigo-300/90 font-medium pt-1" },
                  React.createElement(
                    "li",
                    { className: "flex items-start gap-1.5" },
                    React.createElement("span", { className: "text-indigo-600 dark:text-indigo-400 font-bold" }, "•"),
                    React.createElement("span", null, React.createElement("strong", { className: "font-bold text-indigo-950 dark:text-indigo-100" }, "الدليل الدراسي المصور: "), "تغطية عضوية شاملة لكافة محاور ومصطلحات المحاضرة دون حد مقيد للصفحات، مع رسم مخطط بصري منضبط لكل محور.")
                  ),
                  React.createElement(
                    "li",
                    { className: "flex items-start gap-1.5" },
                    React.createElement("span", { className: "text-indigo-600 dark:text-indigo-400 font-bold" }, "•"),
                    React.createElement("span", null, React.createElement("strong", { className: "font-bold text-indigo-950 dark:text-indigo-100" }, "الكويز التفاعلي: "), "توليد سؤالين متكاملين لكل محور جوهري (سؤال مفاهيمي ولغوي + سؤال تطبيقي ورعائي).")
                  )
                )
              )
            )
          ),

          // 4. خيارات التحديد المخصصة
          React.createElement(
            "div",
            { className: "p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-2" },
            React.createElement("span", { className: "text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1" }, "الأركان المطلوب توليدها:"),
            React.createElement(
              "div",
              { className: "grid grid-cols-2 gap-2" },
              [
                { id: "summary", label: "📄 الدليل الدراسي المصور (الملخص والمخططات المدمجة)" },
                { id: "quiz", label: "📝 الكويز التفاعلي" }
              ].map(function(item) {
                var checked = genSelected[item.id] !== false;
                return React.createElement(
                  "label",
                  { key: item.id, className: "flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer" },
                  React.createElement("input", {
                    type: "checkbox",
                    checked: checked,
                    onChange: function(e) {
                      var n = Object.assign({}, genSelected);
                      n[item.id] = e.target.checked;
                      setGenSelected(n);
                    },
                    className: "rounded text-indigo-600 focus:ring-indigo-500"
                  }),
                  item.label
                );
              })
            )
          ),

          // 5. ملاحظات وتوجيهات خاصة
          React.createElement(
            "div",
            { className: "space-y-1" },
            React.createElement("label", { className: "text-xs font-bold text-slate-700 dark:text-slate-300" }, "ملاحظات أو توجيهات خاصة (اختياري):"),
            React.createElement("textarea", {
              rows: 2,
              value: genCustomPrompt,
              onChange: function(e) { setGenCustomPrompt(e.target.value); },
              placeholder: "مثال: ركز على الأمثلة العملية للتشجيع وقاعدة 1 إلى 9...",
              className: "w-full p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            })
          )
        ),

        // لوحة المتابعة الحية أثناء التوليد (شريط تقدم مئوي + عداد ثوانٍ + خطوات مرئية + النموذج النشط)
        isAiGenerating && (function() {
          var stepsList = [{ key: "prepare", label: "تهيئة" }];
          if (genSelected.summary !== false) {
            if (packageGenIsLong) {
              stepsList.push({ key: "outline", label: "المحاور" });
              stepsList.push({ key: "summary_p1", label: "النصف ١" });
              stepsList.push({ key: "summary_p2", label: "النصف ٢" });
            } else {
              stepsList.push({ key: "summary_full", label: "الدليل والمخططات" });
            }
            stepsList.push({ key: "save_summary", label: "حفظ الدليل" });
          }
          if (genSelected.quiz !== false) {
            stepsList.push({ key: "quiz", label: "الكويز" });
            stepsList.push({ key: "save_quiz", label: "حفظ الكويز" });
          }
          var isQuizFailed = packageGenStepKey === "quiz_failed";
          var currentIdx = isQuizFailed
            ? stepsList.findIndex(function(st) { return st.key === "quiz"; })
            : stepsList.findIndex(function(st) { return st.key === packageGenStepKey; });
          if (packageGenStepKey === "done") currentIdx = stepsList.length;
          var safePct = Math.max(5, Math.min(100, parseInt(packageGenPercent, 10) || 5));

          return React.createElement(
            "div",
            { className: "p-4 rounded-2xl border space-y-3 " + (isQuizFailed ? "bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800" : "bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800") },
            // صف العنوان + العداد الزمني + النسبة المئوية
            React.createElement(
              "div",
              { className: "flex items-center justify-between gap-2" },
              React.createElement(
                "div",
                { className: "flex items-center gap-2 min-w-0" },
                React.createElement("span", { className: "w-2.5 h-2.5 rounded-full shrink-0 " + (isQuizFailed ? "bg-amber-500" : "bg-indigo-600 animate-ping") }),
                React.createElement("span", { className: "text-xs font-bold truncate " + (isQuizFailed ? "text-amber-900 dark:text-amber-200" : "text-indigo-800 dark:text-indigo-200") }, packageGenStatus || "جاري التوليد...")
              ),
              React.createElement(
                "div",
                { className: "flex items-center gap-2 shrink-0" },
                React.createElement("span", { className: "px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-indigo-200/70 dark:border-indigo-700 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300" }, "⏱ " + formatElapsedClock(packageGenElapsedSec)),
                React.createElement("span", { className: "text-xs font-black font-mono " + (isQuizFailed ? "text-amber-700 dark:text-amber-300" : "text-indigo-700 dark:text-indigo-300") }, safePct + "%")
              )
            ),
            // شريط التقدم المئوي المتحرك
            React.createElement(
              "div",
              { className: "w-full h-2.5 rounded-full bg-indigo-100 dark:bg-slate-800 overflow-hidden shadow-inner" },
              React.createElement("div", {
                className: "h-full rounded-full " + (isQuizFailed ? "bg-amber-500" : "bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600 animate-pulse"),
                style: { width: safePct + "%", transition: "width 0.5s ease" }
              })
            ),
            // خطوات التوليد المرئية
            React.createElement(
              "div",
              { className: "flex flex-wrap items-center gap-1.5" },
              stepsList.map(function(st, idx) {
                var isDone = currentIdx > idx;
                var isFailedStep = isQuizFailed && st.key === "quiz";
                var isCurrent = !isQuizFailed && currentIdx === idx;
                var pillClass = isFailedStep
                  ? "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700"
                  : isDone
                    ? "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700"
                    : isCurrent
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-2xs"
                      : "bg-white/70 text-slate-400 border-slate-200 dark:bg-slate-900/50 dark:text-slate-500 dark:border-slate-700";
                var prefix = isFailedStep ? "✕ " : (isDone ? "✓ " : (isCurrent ? "● " : "○ "));
                return React.createElement(
                  "span",
                  { key: st.key, className: "px-2 py-0.5 rounded-full border text-[10px] font-bold transition-all " + pillClass },
                  prefix + st.label
                );
              })
            ),
            // شارة النموذج النشط حالياً ورقم المحاولة وسبب التبديل إن وجد
            packageGenModelInfo && packageGenModelInfo.modelName && React.createElement(
              "div",
              { className: "pt-1.5 border-t border-indigo-200/60 dark:border-indigo-800/60 space-y-1" },
              React.createElement(
                "div",
                { className: "flex items-center justify-between text-[11px] text-indigo-700/80 dark:text-indigo-300/80" },
                React.createElement(
                  "span",
                  { className: "font-medium" },
                  "🤖 النموذج النشط: ",
                  React.createElement("strong", { className: "font-mono" }, packageGenModelInfo.modelName),
                  (packageGenModelInfo.totalKeys > 1) && React.createElement("span", { className: "mr-2 text-[10px] font-bold text-emerald-700 dark:text-emerald-300" }, "• 🔑 مفتاح " + packageGenModelInfo.keyIndex + "/" + packageGenModelInfo.totalKeys)
                ),
                React.createElement("span", { className: "font-bold" }, "المحاولة " + packageGenModelInfo.attempt + " من " + packageGenModelInfo.totalAttempts)
              ),
              packageGenModelInfo.attempt > 1 && packageGenModelInfo.prevErrorReason && React.createElement(
                "div",
                { className: "text-[10px] font-medium text-amber-700 dark:text-amber-300" },
                "↪ سبب الانتقال: " + packageGenModelInfo.prevErrorReason
              ),
              isQuizFailed && packageGenFailureReason && React.createElement(
                "div",
                { className: "text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-2 py-1 mt-1" },
                "⚠️ سبب توقف الكويز: " + packageGenFailureReason
              )
            )
          );
        })(),

        // تنبيه وجود نقطة استئناف محفوظة أو دليل محفوظ سحابياً ينتظر الكويز
        !isAiGenerating && (function() {
          var existingSum = getParsedActiveSummary(activeLecture);
          var existingQuizCount = Array.isArray(activeLecture.quizQuestions) ? activeLecture.quizQuestions.length : 0;
          var cloudSummaryNeedsQuiz = Boolean(
            existingSum &&
            genSelected.summary !== false &&
            genSelected.quiz !== false &&
            (existingQuizCount === 0 || existingQuizCount < (existingSum.sections.length * 2))
          );

          if (!savedCheckpoint && !cloudSummaryNeedsQuiz) return null;

          var doneParts = [];
          var nextStageLabel = "استكمال التوليد";
          if (savedCheckpoint) {
            if (savedCheckpoint.outline) doneParts.push("المحاور");
            if (Array.isArray(savedCheckpoint.sectionsPart1) && savedCheckpoint.sectionsPart1.length > 0) doneParts.push("النصف ١");
            if (Array.isArray(savedCheckpoint.sectionsPart2) && savedCheckpoint.sectionsPart2.length > 0) doneParts.push("النصف ٢");
            if (savedCheckpoint.summaryDone || cloudSummaryNeedsQuiz) {
              doneParts = ["الدليل الدراسي كاملاً"];
              if (Array.isArray(savedCheckpoint.quizBatch1) && savedCheckpoint.quizBatch1.length > 0) {
                doneParts.push("الدفعة ١ من الكويز");
                nextStageLabel = "الانتقال مباشرة للدفعة ٢ من الكويز (٩٠٪)";
              } else {
                nextStageLabel = "الانتقال مباشرة لأسئلة الكويز (٨٢٪)";
              }
            } else if (Array.isArray(savedCheckpoint.sectionsPart1) && savedCheckpoint.sectionsPart1.length > 0) {
              nextStageLabel = "البدء مباشرة من النصف ٢ (٦٥٪)";
            } else if (savedCheckpoint.outline) {
              nextStageLabel = "البدء مباشرة من النصف ١ (٤٥٪)";
            }
          } else if (cloudSummaryNeedsQuiz) {
            doneParts = ["الدليل الدراسي كاملاً في السحابة"];
            nextStageLabel = "الانتقال مباشرة لتوليد الكويز (٨٢٪) دون إعادة التلخيص";
          }
          if (doneParts.length === 0) return null;

          return React.createElement(
            "div",
            { className: "p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1.5" },
            React.createElement(
              "div",
              { className: "flex items-center gap-2 text-xs font-black text-emerald-800 dark:text-emerald-200" },
              React.createElement("span", null, "💾"),
              React.createElement("span", null, "تم العثور على تقدم محفوظ لهذه المحاضرة!")
            ),
            React.createElement(
              "p",
              { className: "text-[11px] font-medium text-emerald-700 dark:text-emerald-300" },
              "المراحل المنجزة: " + doneParts.join(" ✓ • ") + " ✓ — " + nextStageLabel
            )
          );
        })(),

        // أزرار التحكم السفلية
        (function() {
          var existingSumBtn = getParsedActiveSummary(activeLecture);
          var existingQuizBtn = Array.isArray(activeLecture.quizQuestions) ? activeLecture.quizQuestions.length : 0;
          var hasResumeOption = Boolean(
            savedCheckpoint ||
            (existingSumBtn && genSelected.summary !== false && genSelected.quiz !== false && (existingQuizBtn === 0 || existingQuizBtn < (existingSumBtn.sections.length * 2)))
          );

          return React.createElement(
            "div",
            { className: "flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800" },
            (activeLecture.writtenSummary || activeLecture.summaryData || (activeLecture.summaryDataJson && activeLecture.summaryDataJson.trim().length > 10) || activeLecture.presentationSlides || activeLecture.slidesData || activeLecture.slidesDataJson || activeLecture.mindMapData || activeLecture.mindMapDataJson || (activeLecture.quizQuestions && activeLecture.quizQuestions.length > 0) || activeLecture.transcript) && React.createElement(
              "button",
              {
                type: "button",
                disabled: isAiGenerating,
                onClick: function() {
                  setShowPackageModal(false);
                  handleOpenClearPackageModal();
                },
                className: "mr-auto px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-40"
              },
              React.createElement("span", null, "🗑️"),
              React.createElement("span", null, "مسح الحزمة")
            ),
            isAiGenerating ? React.createElement(
              "button",
              {
                type: "button",
                onClick: handleCancelPackageGen,
                className: "px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 transition-all cursor-pointer"
              },
              "⏹️ إيقاف التوليد"
            ) : React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setShowPackageModal(false); },
                className: "px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100"
              },
              "إلغاء"
            ),
            !isAiGenerating && hasResumeOption && React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { handleGenerateFullPackage(false); },
                className: "px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-bold transition-all cursor-pointer"
              },
              "🔄 البدء من جديد"
            ),
            React.createElement(
              "button",
              {
                type: "button",
                disabled: isAiGenerating,
                onClick: function() { handleGenerateFullPackage(true); },
                className: "px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white text-xs font-bold shadow-md flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              },
              React.createElement("span", null, isAiGenerating ? "🚀" : (hasResumeOption ? "⚡" : "🚀")),
              React.createElement("span", null, isAiGenerating ? ("جاري التوليد (" + Math.max(5, Math.min(100, parseInt(packageGenPercent, 10) || 5)) + "%)") : (hasResumeOption ? "استكمال من حيث توقفنا" : "بدء التوليد الذكي الآن"))
            )
          );
        })()
      )
    ),

    // نافذة تخصيص ومسح محتويات الحزمة
    showClearPackageModal && React.createElement(
      "div",
      {
        className: "fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200",
        onClick: function(e) { if (e.target === e.currentTarget && !isClearingPackage) setShowClearPackageModal(false); }
      },
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4" },
        // رأس النافذة
        React.createElement(
          "div",
          { className: "flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3" },
          React.createElement(
            "div",
            { className: "flex items-center gap-2.5" },
            React.createElement("span", { className: "text-2xl" }, "🗑️"),
            React.createElement(
              "div",
              null,
              React.createElement("h3", { className: "text-base font-bold text-slate-900 dark:text-white" }, "تخصيص ومسح أركان الحزمة"),
              React.createElement("p", { className: "text-xs text-slate-500" }, "حدد الأركان التي ترغب في مسحها فقط مع بقاء باقي محتويات المحاضرة محفوظة")
            )
          ),
          React.createElement(
            "button",
            {
              type: "button",
              disabled: isClearingPackage,
              onClick: function() { setShowClearPackageModal(false); },
              className: "w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 flex items-center justify-center text-sm font-bold cursor-pointer"
            },
            "✕"
          )
        ),

        // تنبيه حماية تفريغ المحاضرة
        React.createElement(
          "div",
          { className: "p-3 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 flex items-start gap-2.5 text-xs text-indigo-900 dark:text-indigo-200 leading-relaxed" },
          React.createElement("span", { className: "text-base shrink-0" }, "🛡️"),
          React.createElement(
            "div",
            null,
            React.createElement("span", { className: "font-bold" }, "حماية تفريغ المحاضرة: "),
            React.createElement("span", null, "تم استثناء تفريغ المحاضرة تلقائياً لحمايته من المسح العرضي. يمكنك تحديده يدوياً إن أردت مسحه.")
          )
        ),

        // أزرار التحديد السريع
        React.createElement(
          "div",
          { className: "flex items-center gap-2 pt-1 flex-wrap" },
          React.createElement(
            "button",
            {
              type: "button",
              disabled: isClearingPackage,
              onClick: function() {
                setClearItemsSelection({
                  summary: true,
                  quiz: true,
                  transcript: false
                });
              },
              className: "px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold cursor-pointer transition-all"
            },
            "تحديد الكل (دون التفريغ)"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              disabled: isClearingPackage,
              onClick: function() {
                setClearItemsSelection({
                  summary: true,
                  quiz: true,
                  transcript: true
                });
              },
              className: "px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/50 text-[11px] font-bold cursor-pointer transition-all"
            },
            "تحديد الكل شاملاً التفريغ"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              disabled: isClearingPackage,
              onClick: function() {
                setClearItemsSelection({
                  summary: false,
                  quiz: false,
                  transcript: false
                });
              },
              className: "px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-500 text-[11px] font-bold cursor-pointer transition-all mr-auto"
            },
            "إلغاء التحديد"
          )
        ),

        // قائمة الأركان الثلاثة
        React.createElement(
          "div",
          { className: "space-y-2 py-1" },
          [
            {
              id: "summary",
              label: "📄 الدليل الدراسي المصور",
              desc: "الشرح الأكاديمي الشامل متضمناً المخططات والمقارنات البصرية المدمجة",
              hasData: Boolean((activeLecture.writtenSummary && activeLecture.writtenSummary.trim()) || (activeLecture.summaryData && Object.keys(activeLecture.summaryData).length > 0) || (activeLecture.summaryDataJson && activeLecture.summaryDataJson.trim().length > 10))
            },
            {
              id: "quiz",
              label: "📝 الاختبار التفاعلي",
              desc: "أسئلة الكويز الذاتي والتفسيرات التعليمية",
              hasData: Boolean(Array.isArray(activeLecture.quizQuestions) && activeLecture.quizQuestions.length > 0)
            },
            {
              id: "transcript",
              label: "📜 تفريغ المحاضرة من الفيديو",
              desc: "النص الحرفي الكامل لكلام المحاضر مع التوقيتات الدقيقة",
              hasData: Boolean((activeLecture.transcript && activeLecture.transcript.trim()) || (activeLecture.transcriptText && activeLecture.transcriptText.trim())),
              isTranscript: true
            }
          ].map(function(item) {
            var isChecked = Boolean(clearItemsSelection[item.id]);
            return React.createElement(
              "label",
              {
                key: item.id,
                className: "flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer select-none transition-all " +
                  (isChecked
                    ? (item.isTranscript
                        ? "bg-rose-50/80 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800"
                        : "bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800")
                    : "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/60 hover:border-slate-300")
              },
              React.createElement("input", {
                type: "checkbox",
                checked: isChecked,
                disabled: isClearingPackage,
                onChange: function(e) {
                  var val = e.target.checked;
                  setClearItemsSelection(function(prev) {
                    var next = Object.assign({}, prev);
                    next[item.id] = val;
                    return next;
                  });
                },
                className: "mt-1 w-4 h-4 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
              }),
              React.createElement(
                "div",
                { className: "flex-1 min-w-0" },
                React.createElement(
                  "div",
                  { className: "flex items-center justify-between gap-2" },
                  React.createElement("span", { className: "text-xs sm:text-sm font-bold text-slate-900 dark:text-white" }, item.label),
                  React.createElement(
                    "span",
                    { className: "text-[10px] font-semibold " + (item.hasData ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400") },
                    item.hasData ? "متوفر بالمحاضرة" : "غير متوفر"
                  )
                ),
                React.createElement("p", { className: "text-[11px] text-slate-500 leading-relaxed mt-0.5" }, item.desc)
              )
            );
          })
        ),

        // أزرار التحكم في الأسفل
        React.createElement(
          "div",
          { className: "flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800" },
          React.createElement(
            "button",
            {
              type: "button",
              disabled: isClearingPackage,
              onClick: function() { setShowClearPackageModal(false); },
              className: "px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
            },
            "إلغاء"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              disabled: isClearingPackage,
              onClick: handleExecuteClearPackageSelection,
              className: "px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            },
            React.createElement("span", null, isClearingPackage ? "⏳" : "🗑️"),
            React.createElement("span", null, isClearingPackage ? "جاري المسح..." : "تأكيد مسح الأركان المحددة")
          )
        )
      )
    ),

    // نافذة تحرير ولصق التفريغ النصي للمسؤول
    isEditingTranscript && React.createElement(
      "div",
      {
        className: "fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200",
        onClick: function(e) { if (e.target === e.currentTarget) setIsEditingTranscript(false); }
      },
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl p-5 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto" },
        React.createElement(
          "div",
          { className: "flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3" },
          React.createElement(
            "div",
            { className: "flex items-center gap-2" },
            React.createElement("span", { className: "text-2xl" }, "📜"),
            React.createElement("h3", { className: "text-base font-bold text-slate-900 dark:text-white" }, "تحرير أو لصق التفريغ النصي للمحاضرة")
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setIsEditingTranscript(false); },
              className: "w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 flex items-center justify-center text-sm font-bold"
            },
            "✕"
          )
        ),
        React.createElement("p", { className: "text-xs text-slate-500" }, "يمكنك كتابة أو تعديل أو لصق تفريغ المحاضرة بالكامل هنا، وسيتم حفظه فوراً في السحابة:"),
        React.createElement("textarea", {
          rows: 15,
          value: editTranscriptText,
          onChange: function(e) { setEditTranscriptText(e.target.value); },
          placeholder: "الصق نص تفريغ المحاضرة هنا...",
          className: "w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white font-sans leading-loose focus:outline-none focus:ring-2 focus:ring-indigo-500"
        }),
        React.createElement(
          "div",
          { className: "flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setIsEditingTranscript(false); },
              className: "px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100"
            },
            "إلغاء"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() {
                var updated = Object.assign({}, activeLecture, { transcript: editTranscriptText.trim() });
                cloud.saveLecture(updated);
                if (onSelectLecture) onSelectLecture(updated);
                setIsEditingTranscript(false);
                alert("تم حفظ التفريغ النصي للمحاضرة بنجاح!");
              },
              className: "px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition-all flex items-center gap-1.5"
            },
            React.createElement("span", null, "💾"),
            React.createElement("span", null, "حفظ التفريغ النصي")
          )
        )
      )
    ),

    // نافذة التعديل وإعادة الصياغة بالذكاء الاصطناعي لركن محدد


    // نافذة تدقيق المطابقة والتغطية للدليل الدراسي للمسؤول
    showSummaryAuditModal && (function() {
      var sAudit = (window.LectureAuditHelper && activeLecture)
        ? window.LectureAuditHelper.auditSummary(activeLecture)
        : null;
      if (!sAudit) return null;

      return React.createElement(
        "div",
        {
          className: "fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200",
          onClick: function(e) { if (e.target === e.currentTarget) setShowSummaryAuditModal(false); }
        },
        React.createElement(
          "div",
          { className: "bg-white dark:bg-slate-900 w-full max-w-xl rounded-3xl p-5 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto text-right" },

          // الرأس
          React.createElement(
            "div",
            { className: "flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3" },
            React.createElement(
              "div",
              { className: "flex items-center gap-2.5" },
              React.createElement("span", { className: "text-2xl" }, "📊"),
              React.createElement(
                "div",
                null,
                React.createElement("h3", { className: "text-base font-bold text-slate-900 dark:text-white" }, "تقرير فحص مطابقة وتغطية الدليل الدراسي"),
                React.createElement("p", { className: "text-xs text-slate-500" }, activeLecture.title)
              )
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setShowSummaryAuditModal(false); },
                className: "w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 flex items-center justify-center text-sm font-bold cursor-pointer"
              },
              "✕"
            )
          ),

          // بطاقة النسبة الإجمالية والحالة
          React.createElement(
            "div",
            { className: "p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3" },
            React.createElement(
              "div",
              { className: "flex items-center justify-between" },
              React.createElement(
                "div",
                null,
                React.createElement("span", { className: "text-xs text-slate-500 block font-medium" }, "نسبة المطابقة والتغطية التقديرية"),
                React.createElement("span", { className: "text-3xl font-black text-slate-900 dark:text-white" }, sAudit.percentage + "%")
              ),
              React.createElement(
                "span",
                { className: "px-3 py-1 rounded-full text-xs font-bold border " + sAudit.badgeBg },
                sAudit.statusText
              )
            ),
            React.createElement(
              "div",
              { className: "w-full h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden" },
              React.createElement("div", {
                className: "h-full transition-all duration-500 " + (sAudit.percentage >= 88 ? "bg-emerald-500" : (sAudit.percentage >= 70 ? "bg-amber-500" : "bg-rose-500")),
                style: { width: sAudit.percentage + "%" }
              })
            )
          ),

          // شبكة المؤشرات الأربعة
          React.createElement(
            "div",
            { className: "grid grid-cols-2 gap-3" },
            React.createElement(
              "div",
              { className: "p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1" },
              React.createElement("span", { className: "text-[11px] text-slate-500 block" }, "كثافة وعمق الشرح الأكاديمي"),
              React.createElement("div", { className: "flex items-baseline gap-1" },
                React.createElement("span", { className: "text-lg font-black text-slate-800 dark:text-slate-100" }, (sAudit.totalContentLen || 0).toLocaleString()),
                React.createElement("span", { className: "text-[11px] text-slate-400" }, "حرف عبر " + sAudit.secCount + " محاور")
              )
            ),
            React.createElement(
              "div",
              { className: "p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1" },
              React.createElement("span", { className: "text-[11px] text-slate-500 block" }, "المخططات البصرية والرسوم"),
              React.createElement("div", { className: "flex items-baseline gap-1" },
                React.createElement("span", { className: "text-lg font-black text-slate-800 dark:text-slate-100" }, sAudit.diagramsCount),
                React.createElement("span", { className: "text-[11px] text-slate-400" }, "مخطط تخصصي (" + sAudit.diagramScore + "/25)")
              )
            ),
            React.createElement(
              "div",
              { className: "p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1" },
              React.createElement("span", { className: "text-[11px] text-slate-500 block" }, "اكتمال الأركان الأكاديمية"),
              React.createElement("span", { className: "text-xs font-bold text-emerald-600 dark:text-emerald-400 block" },
                (sAudit.hasOverview && sAudit.hasObjectives && sAudit.hasGlossary) ? "✅ سياق + أهداف + معجم" : "⚠️ بحاجة لبعض الأركان"
              )
            ),
            React.createElement(
              "div",
              { className: "p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1" },
              React.createElement("span", { className: "text-[11px] text-slate-500 block" }, "الأمانة وتصفية الشوائب"),
              React.createElement("span", { className: "text-xs font-bold " + (sAudit.adminViolations === 0 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-500") },
                sAudit.adminViolations === 0 ? "✅ نقي من الشوائب الإدارية" : "⚠️ يتضمن هوامش تنظيمية"
              )
            )
          ),

          // بيان المحاور المستخرجة
          React.createElement(
            "div",
            { className: "space-y-2 pt-1" },
            React.createElement("h4", { className: "text-xs font-bold text-slate-700 dark:text-slate-300" }, "قائمة المحاور المشمولة في الدليل:"),
            React.createElement(
              "div",
              { className: "space-y-1.5 max-h-48 overflow-y-auto pr-1" },
              sAudit.sections.map(function(sec) {
                return React.createElement(
                  "div",
                  { key: sec.order, className: "flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-xs" },
                  React.createElement("div", { className: "flex items-center gap-2 truncate pl-2" },
                    React.createElement("span", { className: "w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold text-[10px] shrink-0" }, sec.order),
                    React.createElement("span", { className: "truncate font-medium text-slate-800 dark:text-slate-200" }, sec.title)
                  ),
                  sec.hasDiagram ? React.createElement(
                    "span",
                    { className: "px-2 py-0.5 rounded-md bg-teal-100 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 text-[10px] font-bold shrink-0" },
                    "🎨 " + sec.diagramType
                  ) : React.createElement(
                    "span",
                    { className: "text-[10px] text-slate-400 shrink-0" },
                    "بدون رسم"
                  )
                );
              })
            )
          ),

          // زر الإغلاق
          React.createElement(
            "div",
            { className: "pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end" },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setShowSummaryAuditModal(false); },
                className: "px-5 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-200 text-xs font-bold transition-all cursor-pointer"
              },
              "إغلاق"
            )
          )
        )
      );
    })(),

        aiEditTarget && React.createElement(
      "div",
      {
        className: "fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200",
        onClick: function(e) { if (e.target === e.currentTarget && !isRefining) setAiEditTarget(null); }
      },
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4" },
        React.createElement(
          "div",
          { className: "flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5" },
          React.createElement("h4", { className: "text-sm font-bold text-slate-900 dark:text-white" }, "✨ طلب تعديل بالذكاء الاصطناعي: " + aiEditTarget),
          React.createElement("button", {
            type: "button",
            onClick: function() { setAiEditTarget(null); },
            className: "text-slate-400 hover:text-slate-600 font-bold"
          }, "✕")
        ),
        React.createElement("p", { className: "text-xs text-slate-500" }, "اكتب توجيهاتك بدقة ليقوم النموذج بتعديل هذا الركن فقط وإعادة حفظه كمسودة للمراجعة:"),
        React.createElement("textarea", {
          rows: 3,
          value: aiEditPrompt,
          onChange: function(e) { setAiEditPrompt(e.target.value); },
          placeholder: "مثال: أعد صياغة النقطة الثالثة واجعلها أكثر عمقاً...",
          className: "w-full p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
        }),
        React.createElement(
          "div",
          { className: "flex items-center justify-end gap-2 pt-2" },
          React.createElement("button", {
            type: "button",
            disabled: isRefining,
            onClick: function() { setAiEditTarget(null); },
            className: "px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500"
          }, "إلغاء"),
          React.createElement("button", {
            type: "button",
            disabled: isRefining || !aiEditPrompt.trim(),
            onClick: handleApplyRefinement,
            className: "px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 shadow-xs"
          }, isRefining ? "جاري التعديل..." : "تطبيق التعديل الآن")
        )
      )
    )
  );
};
