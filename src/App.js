// المكون الرئيسي App.js مع دمج نظام التقاط وبلاغات الأعطال
function App() {
  var utils = window.APP_UTILS;
  var cfg = window.APP_CONFIG;
  var cloud = window.CloudSyncService;

  var [showSplash, setShowSplash] = React.useState(true);

  var [activeTab, setActiveTab] = React.useState(function() {
    var hash = (window.location.hash || "").replace("#", "").trim();
    var saved = utils.getLocal("counsel_active_tab");
    var validTabs = ["lectures", "term_schedule", "books", "student_guide", "guide", "curriculum", "notes", "rating", "tasks", "summary_podcast", "users_admin", "users", "error_reports", "errors", "settings", "updates"];
    if (hash === "guide") hash = "student_guide";
    if (hash && validTabs.indexOf(hash) !== -1) return hash;
    if (saved === "guide") saved = "student_guide";
    if (saved && validTabs.indexOf(saved) !== -1) return saved;
    return "lectures";
  });

  React.useEffect(function() {
    utils.setLocal("counsel_active_tab", activeTab);
    if (window.location.hash !== "#" + activeTab) {
      try {
        history.replaceState(null, "", "#" + activeTab);
      } catch (e) {
        window.location.hash = activeTab;
      }
    }
  }, [activeTab]);

  var [hasVisitedBooks, setHasVisitedBooks] = React.useState(function() {
    return activeTab === "books";
  });
  var [hasVisitedLectures, setHasVisitedLectures] = React.useState(function() {
    return activeTab === "lectures";
  });

  React.useEffect(function() {
    if (activeTab === "books") setHasVisitedBooks(true);
    if (activeTab === "lectures") setHasVisitedLectures(true);
  }, [activeTab]);

  var [floatingAudio, setFloatingAudio] = React.useState(null);
  var [lastAudioRecord, setLastAudioRecord] = React.useState(function() {
    return (utils && utils.resolveLastAudioRecord) ? utils.resolveLastAudioRecord() : null;
  });
  var [isTopResumeDismissed, setIsTopResumeDismissed] = React.useState(false);
  var [isLastAudioDismissed, setIsLastAudioDismissed] = React.useState(false);
  var [lastLectureRecord, setLastLectureRecord] = React.useState(function() {
    try {
      var raw = localStorage.getItem("counsel_last_lecture_progress");
      var parsed = raw ? JSON.parse(raw) : null;
      return (parsed && parsed.lectureId) ? parsed : null;
    } catch (e) { return null; }
  });
  var [isLectureResumeDismissed, setIsLectureResumeDismissed] = React.useState(false);

  var handleGlobalResumeLecture = function() {
    var rec = lastLectureRecord;
    if (!rec) {
      try {
        var r2 = localStorage.getItem("counsel_last_lecture_progress");
        rec = r2 ? JSON.parse(r2) : null;
      } catch (e) { rec = null; }
    }
    if (!rec || !rec.lectureId) return;
    window.__PENDING_RESUME_LECTURE = rec;
    setActiveTab("lectures");
    setTimeout(function() {
      try { window.dispatchEvent(new Event("counsel_resume_lecture")); } catch (e) {}
    }, 60);
  };

  var handleGlobalResumeAudio = function() {
    var record = lastAudioRecord || (utils && utils.resolveLastAudioRecord ? utils.resolveLastAudioRecord() : null);
    if (!record || !record.bookId) return;

    // استخراج رابط البث الصوتي الفوري لتشغيله في نفس اللحظة عبر إيماءة نقرة المستخدم (User Gesture)
    var streamUrl = "";
    if (record.chapterAudioUrl) {
      streamUrl = (utils && utils.getAudioStreamUrl) ? utils.getAudioStreamUrl(record.chapterAudioUrl) : record.chapterAudioUrl;
    }
    if (!streamUrl) {
      var booksList = (utils && utils.getLocal) ? utils.getLocal(cfg.storageKeys.books, []) : [];
      var targetBook = Array.isArray(booksList) ? booksList.find(function(b) { return b && b.id === record.bookId; }) : null;
      var cachedBook = (utils && utils.getLocal) ? utils.getLocal("counsel_book_data_" + record.bookId) : null;
      if (cachedBook) targetBook = Object.assign({}, targetBook || {}, cachedBook);
      if (targetBook) {
        if (record.type === "track1") {
          streamUrl = (utils && utils.getAudioStreamUrl) ? utils.getAudioStreamUrl(targetBook.audioTrack1Url) : targetBook.audioTrack1Url;
        } else if (targetBook.audioChapters) {
          var ch = targetBook.audioChapters.find(function(c) { return c && c.id === record.chapterId; });
          if (ch && ch.audioUrl) {
            streamUrl = (utils && utils.getAudioStreamUrl) ? utils.getAudioStreamUrl(ch.audioUrl) : ch.audioUrl;
          }
        }
      }
    }

    // تشغيل مباشر عبر إيماءة نقرة المستخدم على العنصر الصوتي الدائم
    var audio = (utils && utils.getPersistentAudioElement) ? utils.getPersistentAudioElement() : null;
    if (audio && streamUrl) {
      try {
        var isSameSrc = audio.src && (audio.src === streamUrl || audio.src.endsWith(streamUrl));
        if (!isSameSrc) {
          if (utils && utils.resetAudioFallback) {
            var rawResumeUrl = record.chapterAudioUrl || (targetBook && (record.type === "track1" ? targetBook.audioTrack1Url : "")) || "";
            if (rawResumeUrl) utils.resetAudioFallback(audio, rawResumeUrl);
          }
          audio.src = streamUrl;
        }
        if (record.position && record.position > 0) {
          try { audio.currentTime = record.position; } catch (e) {}
        }
        var p = audio.play();
        if (p && typeof p.catch === "function") {
          p.catch(function(err) {
            console.warn("Immediate resume play warning:", err);
          });
        }
      } catch (errSync) {
        console.warn("Immediate audio setup warning:", errSync);
      }
    }

    try {
      localStorage.setItem("counsel_active_book_id", record.bookId);
    } catch (e) {}
    window.__PENDING_AUTO_RESUME_AUDIO = Object.assign({}, record);
    setHasVisitedBooks(true);
    setActiveTab("books");
    var dispatchTrigger = function() {
      try { window.dispatchEvent(new Event("counsel_trigger_resume_audio")); } catch (e) {}
    };
    dispatchTrigger();
    setTimeout(dispatchTrigger, 120);
  };

  // حماية صارمة لمنع التشغيل التلقائي عند فتح التطبيق
  React.useEffect(function() {
    try {
      localStorage.removeItem("counsel_auto_resume_audio");
      window.__PENDING_AUTO_RESUME_AUDIO = null;
    } catch (e) {}
  }, []);

  React.useEffect(function() {
    var updateAudioState = function() {
      if (window.__ACTIVE_PLAYING_AUDIO) {
        setFloatingAudio(Object.assign({}, window.__ACTIVE_PLAYING_AUDIO));
      } else {
        setFloatingAudio(null);
      }
      try {
        var rec = (utils && utils.resolveLastAudioRecord) ? utils.resolveLastAudioRecord() : null;
        setLastAudioRecord(rec);
      } catch (e) {}
    };
    window.addEventListener("counsel_audio_state_change", updateAudioState);
    var updateLectureResume = function() {
      try {
        var raw = localStorage.getItem("counsel_last_lecture_progress");
        var parsed = raw ? JSON.parse(raw) : null;
        if (parsed && parsed.lectureId) {
          setLastLectureRecord(parsed);
          setIsLectureResumeDismissed(false);
        }
      } catch (e) {}
    };
    window.addEventListener("counsel_lecture_progress_change", updateLectureResume);
    window.addEventListener("counsel_progress_synced", updateLectureResume);
    return function() {
      window.removeEventListener("counsel_audio_state_change", updateAudioState);
      window.removeEventListener("counsel_lecture_progress_change", updateLectureResume);
      window.removeEventListener("counsel_progress_synced", updateLectureResume);
    };
  }, []);

  // تنظيف فوري ومضمون عند إقلاع التطبيق لأي مخلفات لكتب محذوفة (Zero Ghost Books)
  React.useEffect(function() {
    try {
      localStorage.removeItem("counsel_book_data_book-1791664075112");
      localStorage.removeItem("counsel_book_page_book-1791664075112");
      var rawB = localStorage.getItem("counsel_books_data");
      if (rawB) {
        var parsed = JSON.parse(rawB);
        if (Array.isArray(parsed)) {
          var cleaned = parsed.filter(function(b) {
            if (!b) return false;
            var id = String(b.id || "").trim();
            var title = String(b.title || "").trim();
            return id !== "book-1791664075112" && title !== "تتت" && title !== "ت ت ت" && title !== "ت ت" && !b.isDeleted;
          });
          if (cleaned.length !== parsed.length) {
            localStorage.setItem("counsel_books_data", JSON.stringify(cleaned));
          }
        }
      }
    } catch (e) {}
  }, []);

  React.useEffect(function() {
    var handleHash = function() {
      var h = (window.location.hash || "").replace("#", "").trim();
      if (h && h !== activeTab) {
        setActiveTab(h);
      }
    };
    window.addEventListener("hashchange", handleHash);
    return function() { window.removeEventListener("hashchange", handleHash); };
  }, [activeTab]);
  var [isSidebarOpen, setIsSidebarOpen] = React.useState(false);
  var [isAuthOpen, setIsAuthOpen] = React.useState(false);
  var [isErrorReportOpen, setIsErrorReportOpen] = React.useState(false);
  var [isFeatureRequestOpen, setIsFeatureRequestOpen] = React.useState(false);
  var [isAppRatingOpen, setIsAppRatingOpen] = React.useState(false);
  var [isAppRatingReRate, setIsAppRatingReRate] = React.useState(false);
  var [ratingUsageMinutes, setRatingUsageMinutes] = React.useState(0);
  var [ratingLoginCount, setRatingLoginCount] = React.useState(0);
  var [isRecycleBinOpen, setIsRecycleBinOpen] = React.useState(false);
  var [isNotificationCenterOpen, setIsNotificationCenterOpen] = React.useState(false);
  var [notificationsList, setNotificationsList] = React.useState([]);
  var [readNotifIds, setReadNotifIds] = React.useState(function() {
    return utils.getLocal("counsel_read_notif_ids", []);
  });
  var [dismissedNotifIds, setDismissedNotifIds] = React.useState(function() {
    return utils.getLocal("counsel_dismissed_notifs", []);
  });

  var [activeToast, setActiveToast] = React.useState(null);

  var [appLectures, setAppLectures] = React.useState(function() {
    var cachedVer = utils.getLocal(cfg.storageKeys.lectures + "_ver", "");
    var currentVer = cfg.version || "";
    var local = (currentVer && cachedVer !== currentVer) ? [] : utils.getLocal(cfg.storageKeys.lectures, []);
    if (typeof window.mergeWithDefaultLectures === "function") {
      return window.mergeWithDefaultLectures(local, { isCloudSnapshot: Array.isArray(local) && local.length > 0 });
    }
    var defaults = (Array.isArray(window.DEFAULT_TERM1_LECTURES) && window.DEFAULT_TERM1_LECTURES.length > 0) ? window.DEFAULT_TERM1_LECTURES.filter(function(d) { return d && !d.isDeleted; }) : [];
    return (Array.isArray(local) && local.length > 0) ? local : defaults;
  });
  var [isTopZoomDismissed, setIsTopZoomDismissed] = React.useState(false);

  var [cloudLecturesPayload, setCloudLecturesPayload] = React.useState(null);
  var [cloudBooksPayload, setCloudBooksPayload] = React.useState(null);

  // المزامنة الحية لقائمة المحاضرات من السحابة لضمان دقة منبهات الزوم
  React.useEffect(function() {
    var cloudService = cloud || window.CloudSyncService;
    if (cloudService && typeof cloudService.subscribeLectures === "function") {
      var unsubscribe = cloudService.subscribeLectures(function(cloudList) {
        if (cloudList && Array.isArray(cloudList)) {
          setCloudLecturesPayload(cloudList);
          var mergedList = (typeof window.mergeWithDefaultLectures === "function")
            ? window.mergeWithDefaultLectures(cloudList, { isCloudSnapshot: true })
            : cloudList;
          setAppLectures(mergedList);
          utils.setLocal(cfg.storageKeys.lectures, mergedList);
          utils.setLocal(cfg.storageKeys.lectures + "_ver", cfg.version || "");
        }
      });
      return function() {
        if (typeof unsubscribe === "function") unsubscribe();
      };
    }
  }, []);

  // المزامنة الحية لقائمة الكتب وفصولها لضمان الاستئناف الفوري والقراءة الصوتية الذكية من أي مكان
  React.useEffect(function() {
    var cloudService = cloud || window.CloudSyncService;
    if (cloudService && typeof cloudService.subscribeBooks === "function") {
      var unsubscribe = cloudService.subscribeBooks(function(cloudBooks) {
        if (cloudBooks && Array.isArray(cloudBooks) && cloudBooks.length > 0) {
          setCloudBooksPayload(cloudBooks);
          utils.setLocal(cfg.storageKeys.books, cloudBooks);
        }
      });
      return function() {
        if (typeof unsubscribe === "function") unsubscribe();
      };
    }
  }, []);

  // حساب المحاضرة القادمة أو الجارية عبر زوم (اليوم أو غداً) لعرض شريط التنبيه العاجل
  var upcomingZoomInfo = React.useMemo(function() {
    if (!Array.isArray(appLectures) || appLectures.length === 0) return null;
    var now = (utils && utils.getCairoNowDate) ? utils.getCairoNowDate() : new Date();
    var candidates = [];
    appLectures.forEach(function(lec) {
      if (!lec || !lec.zoomUrl || !lec.date) return;
      if (utils && utils.isZoomExpired && utils.isZoomExpired(lec.date, lec.zoomTimeStr || lec.startTime, lec.notes)) return;
      var parsed = (utils && utils.parseLectureDateTime)
        ? utils.parseLectureDateTime(lec.date, lec.zoomTimeStr || lec.startTime, lec.notes)
        : null;
      if (!parsed || !parsed.isValid || !parsed.targetDate) return;
      var diffMs = parsed.targetDate.getTime() - now.getTime();
      var diffMinutes = Math.round(diffMs / 60000);

      // تشمل المحاضرة الجارية (حتى 3 ساعات بعد البداية) أو القادمة خلال 36 ساعة
      if (diffMinutes >= -180 && diffMinutes <= 36 * 60) {
        var cd = (utils && utils.getCountdownInfo)
          ? utils.getCountdownInfo(lec.date, lec.zoomTimeStr || lec.startTime, lec.notes)
          : null;
        var isLive = cd && cd.status === "live";
        var isToday = (diffMinutes >= -180 && diffMinutes <= 16 * 60);

        candidates.push({
          lecture: lec,
          parsed: parsed,
          diffMinutes: diffMinutes,
          countdown: cd,
          isToday: isToday,
          isLive: isLive
        });
      }
    });

    if (candidates.length === 0) return null;
    candidates.sort(function(a, b) {
      if (a.isLive && !b.isLive) return -1;
      if (!a.isLive && b.isLive) return 1;
      return a.diffMinutes - b.diffMinutes;
    });
    return candidates[0];
  }, [appLectures]);

  React.useEffect(function() {
    if (activeToast) {
      var t = setTimeout(function() { setActiveToast(null); }, 7000);
      return function() { clearTimeout(t); };
    }
  }, [activeToast]);

  var [isAccountModalOpen, setIsAccountModalOpen] = React.useState(false);
  var [accountModalInitialEdit, setAccountModalInitialEdit] = React.useState(false);
  var [isPhoneBannerDismissed, setIsPhoneBannerDismissed] = React.useState(false);
  var isIOSDevice = React.useMemo(function() {
    try {
      var ua = (typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "";
      return (/iPad|iPhone|iPod/.test(ua) && !window.MSStream) ||
        (/Macintosh/.test(ua) && typeof navigator.maxTouchPoints === "number" && navigator.maxTouchPoints > 1);
    } catch (e) { return false; }
  }, []);
  var [isInstallPromptOpen, setIsInstallPromptOpen] = React.useState(false);
  var [deferredPrompt, setDeferredPrompt] = React.useState(null);
  var [isAppInstalled, setIsAppInstalled] = React.useState(function() {
    try {
      return !!(
        (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
        window.navigator.standalone === true ||
        (document.referrer && document.referrer.indexOf("android-app://") === 0)
      );
    } catch (e) { return false; }
  });
  var [isInstallBannerDismissed, setIsInstallBannerDismissed] = React.useState(false);
  var handleBannerInstallClick = async function() {
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        var choiceResult = await deferredPrompt.userChoice;
        setDeferredPrompt(null);
        if (choiceResult && choiceResult.outcome === "accepted") {
          setIsAppInstalled(true);
          alert("تهانينا! تم تثبيت تطبيق منصة المشورة بنجاح على جهازك.");
          return;
        }
      } catch (err) {
        setDeferredPrompt(null);
      }
    }
    setIsInstallPromptOpen(true);
  };
  var [isNotifPromptOpen, setIsNotifPromptOpen] = React.useState(false);
  var [isActivationGuideOpen, setIsActivationGuideOpen] = React.useState(false);
  var [localPreviewApprovalData, setLocalPreviewApprovalData] = React.useState(null);
  var isLocalPreviewEnv = React.useMemo(function() {
    try {
      return window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    } catch (e) { return false; }
  }, []);
  var [hasNotificationPermission, setHasNotificationPermission] = React.useState(function() {
    return ("Notification" in window) && Notification.permission === "granted";
  });
  var [isNotifBannerDismissed, setIsNotifBannerDismissed] = React.useState(false);

  var [hasUpdateAvailable, setHasUpdateAvailable] = React.useState(false);

  // التقاط حدث تثبيت التطبيق PWA
  React.useEffect(function() {
    var handleBeforeInstall = function(e) {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    var handleAppInstalled = function() {
      setDeferredPrompt(null);
      setIsAppInstalled(true);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    // الاستماع للإشعارات الواردة وحمايتها من التنبيهات القديمة
    var unsubscribeNotifs = function() {};
    if (window.NotificationService && typeof window.NotificationService.subscribeNotifications === "function") {
      var initialLoad = true;
      var lastNotifiedId = null;

      unsubscribeNotifs = window.NotificationService.subscribeNotifications(function(list) {
        var curDismissed = utils.getLocal("counsel_dismissed_notifs", []);
        setDismissedNotifIds(curDismissed);
        setNotificationsList(list || []);

        if (list && list.length > 0) {
          var latest = list[0];
          var readNotifs = utils.getLocal("counsel_read_notif_ids", []);
          var alertedNotifs = utils.getLocal("counsel_alerted_notif_ids", []);

          // استخراج وتدقيق وقت إنشاء الإشعار
          var notifTime = 0;
          if (latest.createdAt && latest.createdAt.toMillis) notifTime = latest.createdAt.toMillis();
          else if (latest.createdAt && latest.createdAt.seconds) notifTime = latest.createdAt.seconds * 1000;
          else if (latest.createdAt) notifTime = new Date(latest.createdAt).getTime() || 0;

          // 1. قاعدة ذهبية صارمة: أي إشعار مر على إنشائه أكثر من ساعة لا يطلق رنين أو تنبيه منبثق
          var nowMs = Date.now();
          var isRecent = notifTime > 0 && (nowMs - notifTime) < (60 * 60 * 1000);

          // 2. فحص إذا كان الإشعار قد تم تنبيه المستخدم به سابقاً في الذاكرة المحلية
          var isAlreadyAlerted = (latest.id && alertedNotifs.indexOf(latest.id) !== -1);
          var isAlreadySeen = (latest.id && (curDismissed.indexOf(latest.id) !== -1 || readNotifs.indexOf(latest.id) !== -1));

          // 3. فحص خاص بمحاضرات وتذكيرات زووم: إذا كان موعد المحاضرة قد انقضى لا يتم التنبيه
          var isZoomAlert = (latest.type === "zoom_reminder" || latest.type === "zoom_link" || !!latest.zoomUrl);
          var isZoomExpired = false;
          if (isZoomAlert) {
            var lectures = (Array.isArray(appLectures) && appLectures.length > 0)
              ? appLectures
              : utils.getLocal(cfg.storageKeys.lectures, []);
            var relatedLec = latest.lectureId ? lectures.find(function(l) { return l.id === latest.lectureId; }) : null;
            if (relatedLec && relatedLec.date && utils.parseLectureDateTime) {
              var parsedLec = utils.parseLectureDateTime(relatedLec.date, relatedLec.zoomTimeStr || relatedLec.startTime, relatedLec.notes);
              if (parsedLec && parsedLec.targetDate) {
                // إذا انقضى موعد البدء بأكثر من 30 دقيقة نعتبره منتهياً ولا ننبه عنه
                if ((nowMs - parsedLec.targetDate.getTime()) > (30 * 60 * 1000)) {
                  isZoomExpired = true;
                }
              }
            } else if (!isRecent) {
              isZoomExpired = true;
            }
          }

          // عند التحميل الأولي للتطبيق: نمنع أي تنبيهات مباغتة لإشعارات سابقة
          if (initialLoad) {
            lastNotifiedId = latest.id;
            initialLoad = false;
            if (!isRecent || isAlreadyAlerted || isAlreadySeen || isZoomExpired) {
              return;
            }
          }

          if (latest.id === lastNotifiedId) {
            return;
          }
          lastNotifiedId = latest.id;

          // التحقق من الصلاحية قبل التنبيه
          if (!isRecent || isAlreadyAlerted || isAlreadySeen || isZoomExpired) {
            return;
          }

          var shouldNotify = false;
          var isAdmin = !!(currentUser && currentUser.role === "admin");
          var isRegistration = latest.type === "user_registration";
          var isErrorReport = latest.type === "error_report" || latest.target === "admin";

          // تصنيف وفلترة مستلمي الإشعار بدقة
          if (latest.target === "user") {
            var currentUserId = currentUser ? (currentUser.id || "") : "";
            var currentUserEmail = currentUser ? (currentUser.email || "").toLowerCase().trim() : "";
            var targetId = latest.targetUserId || "";
            var targetEmail = (latest.targetUserEmail || "").toLowerCase().trim();

            if ((targetId && targetId === currentUserId) || (targetEmail && targetEmail === currentUserEmail)) {
              shouldNotify = true;
            } else {
              shouldNotify = false;
            }
          } else if (isRegistration || isErrorReport) {
            if (isAdmin) {
              shouldNotify = true;
            }
          } else {
            shouldNotify = true;
          }

          if (shouldNotify) {
            // تسجيل الإشعار في قائمة التنبيهات لمنع تكراره مستقبلاً
            if (latest.id) {
              alertedNotifs.push(latest.id);
              if (alertedNotifs.length > 150) alertedNotifs = alertedNotifs.slice(-150);
              utils.setLocal("counsel_alerted_notif_ids", alertedNotifs);
            }

            // تشغيل الرنين والاهتزاز
            if (window.NotificationService && typeof window.NotificationService.playNotificationChime === "function") {
              window.NotificationService.playNotificationChime();
            }

            // إظهار تنبيه بصري عاجل داخل التطبيق (In-App Visual Toast)
            setActiveToast({
              id: latest.id || Date.now(),
              title: latest.title,
              body: latest.body,
              linkTab: latest.linkTab || (latest.type === "error_report" ? "errors" : (latest.type === "user_registration" ? "users" : "lectures"))
            });

            if (("Notification" in window) && Notification.permission === "granted") {
              try {
                var notifOptions = {
                  body: latest.body,
                  icon: "icon-192.png",
                  badge: "icon-192.png",
                  vibrate: [250, 100, 250],
                  dir: "rtl",
                  lang: "ar",
                  tag: latest.id || "counsel_notify",
                  renotify: true,
                  data: {
                    url: latest.zoomUrl || (window.location.origin + window.location.pathname + "#lectures"),
                    zoomUrl: latest.zoomUrl || "",
                    linkTab: latest.linkTab || "",
                    lectureId: latest.lectureId || ""
                  }
                };

                if (navigator.serviceWorker && navigator.serviceWorker.ready) {
                  navigator.serviceWorker.ready.then(function(reg) {
                    if (reg && reg.showNotification) {
                      reg.showNotification(latest.title, notifOptions);
                    } else {
                      showFallbackNotification();
                    }
                  }).catch(function() {
                    showFallbackNotification();
                  });
                } else {
                  showFallbackNotification();
                }

                function showFallbackNotification() {
                  try {
                    var notif = new Notification(latest.title, notifOptions);
                    notif.onclick = function() {
                      window.focus();
                      if (latest.zoomUrl) {
                        window.open(latest.zoomUrl, "_blank");
                      }
                      if (latest.linkTab) setActiveTab(latest.linkTab);
                      else if (latest.lectureId) setActiveTab("lectures");
                      notif.close();
                    };
                  } catch(eNotif) {}
                }
              } catch (err) {}
            }
          }
        }
        initialLoad = false;
      });
    }

    return function() {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
      if (typeof unsubscribeNotifs === "function") unsubscribeNotifs();
    };
  }, [currentUser]);

  // فحص دوري دقيق لتذكيرات الزوم (قبل المحاضرة بيوم، وقبلها بساعة، وعند موعد البدء فقط)
  React.useEffect(function() {
    var checkZoomReminders = function() {
      try {
        var lectures = (Array.isArray(appLectures) && appLectures.length > 0)
          ? appLectures
          : utils.getLocal(cfg.storageKeys.lectures, []);
        if (!Array.isArray(lectures) || lectures.length === 0) return;

        // مزامنة محاضرات الزوم مع الـ Service Worker للعمل في الخلفية
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
          try {
            navigator.serviceWorker.controller.postMessage({
              type: "SYNC_ZOOM_LECTURES",
              lectures: lectures
            });
          } catch (swMsgErr) {}
        }

        var now = (utils && utils.getCairoNowDate) ? utils.getCairoNowDate() : new Date();
        var realNowMs = Date.now();
        var sentReminders = utils.getLocal("counsel_sent_zoom_reminders", {});
        var activeUser = utils.getLocal("counsel_current_user", null);
        var isAdminUser = !!(activeUser && activeUser.role === "admin");

        lectures.forEach(function(lec) {
          if (!lec || !lec.zoomUrl || !lec.date) return;
          var isRecentlyUpdated = false;
          if (lec.updatedAt) {
            try {
              var uTime = lec.updatedAt.toDate ? lec.updatedAt.toDate().getTime() : new Date(lec.updatedAt).getTime();
              if (realNowMs - uTime < 12 * 3600 * 1000) isRecentlyUpdated = true;
            } catch(eUp) {}
          }
          if (!isRecentlyUpdated && utils && utils.isZoomExpired && utils.isZoomExpired(lec.date, lec.zoomTimeStr || lec.startTime, lec.notes)) {
            if (isAdminUser && window.db && lec.id) {
              window.db.collection("lectures").doc(lec.id).update({
                zoomUrl: "",
                meetingId: "",
                passcode: "",
                zoomExpiredAt: new Date().toISOString()
              }).then(function() {
                if (cloud && typeof cloud.bumpSyncVersion === "function") {
                  cloud.bumpSyncVersion("lectures");
                }
              }).catch(function() {});
            }
            return;
          }

          // استخراج وتحديد التوقيت الدقيق للمحاضرة عبر المحلل الذكي الشامل (بتوقيت القاهرة)
          var parsed = (utils && utils.parseLectureDateTime)
            ? utils.parseLectureDateTime(lec.date, lec.zoomTimeStr || lec.startTime, lec.notes)
            : null;
          if (!parsed || !parsed.isValid || !parsed.targetDate) return;

          var targetDate = parsed.targetDate;
          var diffMs = targetDate.getTime() - now.getTime();
          var diffMinutes = Math.round(diffMs / 60000);
          var formattedTime = parsed.formattedTime || parsed.timeStr;

          var reminder1DayKey = lec.id + "_1day";
          var reminder1HourKey = lec.id + "_1h";
          var reminderSoonKey = lec.id + "_soon";
          var reminderOpenKey = lec.id + "_opening";

          // 1. تذكير قبل المحاضرة بيوم كامل (بين 22 و 26 ساعة قبل الموعد)
          if (diffMinutes >= (22 * 60) && diffMinutes <= (26 * 60) && !sentReminders[reminder1DayKey]) {
            sentReminders[reminder1DayKey] = Date.now();
            utils.setLocal("counsel_sent_zoom_reminders", sentReminders);
            if (window.NotificationService && typeof window.NotificationService.showSystemNotification === "function") {
              window.NotificationService.showSystemNotification("📅 تذكير: غداً موعد محاضرة " + (lec.title || ""), {
                body: "الموعد: غداً (" + (lec.date || "") + ") الساعة " + (formattedTime || "") + " عبر زووم • استعد وجهّز نفسك!",
                tag: reminder1DayKey,
                data: { url: lec.zoomUrl, zoomUrl: lec.zoomUrl, linkTab: "lectures", lectureId: lec.id }
              });
            }
            if (isAdminUser && window.NotificationService && typeof window.NotificationService.broadcastZoomReminder === "function") {
              window.NotificationService.broadcastZoomReminder(lec, "1day", formattedTime);
            }
            setActiveToast({
              id: "toast_" + reminder1DayKey,
              title: "📅 تذكير: غداً موعد محاضرة " + (lec.title || ""),
              body: "غداً بإذن ربنا الساعة " + (formattedTime || "") + " عبر زووم • جهّز مكانك واستعد!",
              linkTab: "lectures",
              zoomUrl: lec.zoomUrl
            });
          }

          // 2. تذكير قبل المحاضرة بساعة (بين 40 إلى 85 دقيقة قبل الموعد)
          if (diffMinutes >= 40 && diffMinutes <= 85 && !sentReminders[reminder1HourKey]) {
            sentReminders[reminder1HourKey] = Date.now();
            utils.setLocal("counsel_sent_zoom_reminders", sentReminders);
            if (window.NotificationService && typeof window.NotificationService.showSystemNotification === "function") {
              window.NotificationService.showSystemNotification("⏰ تذكير: محاضرة " + (lec.title || "") + " تبدأ خلال ساعة", {
                body: "الموعد: " + (formattedTime || "") + " عبر زووم • جهّز نفسك، القاعة تفتح قريباً!",
                tag: reminder1HourKey,
                data: { url: lec.zoomUrl, zoomUrl: lec.zoomUrl, linkTab: "lectures", lectureId: lec.id }
              });
            }
            if (isAdminUser && window.NotificationService && typeof window.NotificationService.broadcastZoomReminder === "function") {
              window.NotificationService.broadcastZoomReminder(lec, "1hour", formattedTime);
            }
            setActiveToast({
              id: "toast_" + reminder1HourKey,
              title: "⏰ تذكير: محاضرة " + (lec.title || "") + " تبدأ خلال ساعة",
              body: "الموعد: " + (formattedTime || "") + " عبر زووم • جهّز مكان هادئ واستعد للدخول!",
              linkTab: "lectures",
              zoomUrl: lec.zoomUrl
            });
          }

          // 3. تذكير قبل المحاضرة على طول (بين 5 إلى 35 دقيقة قبل الموعد)
          if (diffMinutes >= 5 && diffMinutes <= 35 && !sentReminders[reminderSoonKey]) {
            sentReminders[reminderSoonKey] = Date.now();
            utils.setLocal("counsel_sent_zoom_reminders", sentReminders);
            if (window.NotificationService && typeof window.NotificationService.showSystemNotification === "function") {
              window.NotificationService.showSystemNotification("🔔 اقترب الموعد: محاضرة " + (lec.title || "") + " تبدأ بعد قليل", {
                body: "الموعد: " + (formattedTime || "") + " عبر زووم • استعد الآن واضغط للدخول المباشر!",
                tag: reminderSoonKey,
                data: { url: lec.zoomUrl, zoomUrl: lec.zoomUrl, linkTab: "lectures", lectureId: lec.id }
              });
            }
            if (isAdminUser && window.NotificationService && typeof window.NotificationService.broadcastZoomReminder === "function") {
              window.NotificationService.broadcastZoomReminder(lec, "soon", formattedTime);
            }
            setActiveToast({
              id: "toast_" + reminderSoonKey,
              title: "🔔 اقترب الموعد: محاضرة " + (lec.title || "") + " تبدأ بعد قليل",
              body: "الموعد: " + (formattedTime || "") + " عبر زووم • اضغط هنا للدخول المباشر قبل البدء!",
              linkTab: "lectures",
              zoomUrl: lec.zoomUrl
            });
          }

          // 4. تذكير موعد بدء المحاضرة الفعلي (من قبل الموعد بـ 4 دقائق وحتى 15 دقيقة بعد البدء)
          if (diffMinutes >= -15 && diffMinutes <= 4 && !sentReminders[reminderOpenKey]) {
            sentReminders[reminderOpenKey] = Date.now();
            utils.setLocal("counsel_sent_zoom_reminders", sentReminders);
            if (window.NotificationService && typeof window.NotificationService.showSystemNotification === "function") {
              window.NotificationService.showSystemNotification("🚀 قاعة زووم مفتوحة الآن: " + (lec.title || ""), {
                body: "بدأت المحاضرة الآن! اضغط للدخول المباشر فوراً عبر زووم.",
                tag: reminderOpenKey,
                data: { url: lec.zoomUrl, zoomUrl: lec.zoomUrl, linkTab: "lectures", lectureId: lec.id }
              });
            }
            if (isAdminUser && window.NotificationService && typeof window.NotificationService.broadcastZoomReminder === "function") {
              window.NotificationService.broadcastZoomReminder(lec, "opening", formattedTime);
            }
            setActiveToast({
              id: "toast_" + reminderOpenKey,
              title: "🚀 قاعة زووم مفتوحة الآن: " + (lec.title || ""),
              body: "بدأت المحاضرة الآن! اضغط هنا للدخول المباشر إلى زووم.",
              linkTab: "lectures",
              zoomUrl: lec.zoomUrl
            });
          }
        });
      } catch (eLoop) {}
    };

    var zoomTimer = setInterval(checkZoomReminders, 30000);
    // تشغيل فحص محلي فوري عند التحميل (داخل المتصفح فقط بدون استهلاك خادم الاستضافة)
    checkZoomReminders();

    // محاولة تفعيل المزامنة الدورية بالخلفية لـ PWA Android إن توفرت
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.ready.then(function(reg) {
        if ("periodicSync" in reg) {
          try {
            reg.periodicSync.register("check-zoom-reminders", {
              minInterval: 15 * 60 * 1000
            }).catch(function() {});
          } catch (eSync) {}
        }
      }).catch(function() {});
    }

    // تشغيل فحص محلي عند عودة المستخدم للتطبيق أو فتح الشاشة
    var onWakeup = function() { checkZoomReminders(); };
    var onVisibilityWakeup = function() {
      if (!document.hidden) checkZoomReminders();
    };
    window.addEventListener("focus", onWakeup);
    document.addEventListener("visibilitychange", onVisibilityWakeup);

    return function() {
      clearInterval(zoomTimer);
      window.removeEventListener("focus", onWakeup);
      document.removeEventListener("visibilitychange", onVisibilityWakeup);
    };
  }, [appLectures]);


  var handleActivateNotifications = async function() {
    if (window.NotificationService && typeof window.NotificationService.requestPermission === "function") {
      var granted = await window.NotificationService.requestPermission();
      setHasNotificationPermission(granted);
      if (granted && window.WebPushService && typeof window.WebPushService.registerServiceWorkerAndSubscribe === "function") {
        await window.WebPushService.registerServiceWorkerAndSubscribe(currentUser, { sendWelcomePush: true });
      }
      return granted;
    }
    return false;
  };

  var handleToggleNotification = async function() {
    var ua = (typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "";
    var isInApp = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Telegram|Messenger|Line\/|MicroMessenger|wv\)/i.test(ua);
    var isIOS = (/iPad|iPhone|iPod/.test(ua) && !window.MSStream) ||
      (/Macintosh/.test(ua) && typeof navigator.maxTouchPoints === "number" && navigator.maxTouchPoints > 1);
    var isStandalone = false;
    try {
      isStandalone = !!(
        (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
        window.navigator.standalone === true ||
        (document.referrer && document.referrer.indexOf("android-app://") === 0)
      );
    } catch (e) {}

    if (hasNotificationPermission || isInApp || (isIOS && !isStandalone) || !("Notification" in window) || Notification.permission === "denied") {
      setIsNotifPromptOpen(true);
      return;
    }

    var granted = await handleActivateNotifications();
    if (!granted) {
      setIsNotifPromptOpen(true);
    }
  };

  // حالة المستخدم الحالي (فارغ افتراضياً لإلزام تسجيل الدخول)
  var [currentUser, setCurrentUser] = React.useState(function() {
    var saved = utils.getLocal("counsel_current_user", null);
    if (saved && typeof saved === "object" && saved.status === "approved") {
      return saved;
    }
    return null;
  });

  // مزامنة المستخدم الحالي في النطاق العام للخدمات السحابية
  React.useEffect(function() {
    window.currentUser = currentUser;
  }, [currentUser]);

  // وضع المعاينة كمستخدم (الرؤية كمستخدم) خاص بالمشرف للتأكد مما يراه الطالب
  var [previewAsStudent, setPreviewAsStudent] = React.useState(function() {
    return !!(utils && utils.getLocal && utils.getLocal("counsel_preview_as_student", false));
  });

  var isRealAdmin = !!(currentUser && currentUser.role === "admin");
  var isPreviewMode = isRealAdmin && previewAsStudent;
  var effectiveUser = isPreviewMode
    ? Object.assign({}, currentUser, { role: "student", isPreviewMode: true })
    : currentUser;

  var handleTogglePreviewMode = function() {
    if (!isRealAdmin) return;
    var nextVal = !previewAsStudent;
    setPreviewAsStudent(nextVal);
    if (utils && utils.setLocal) {
      utils.setLocal("counsel_preview_as_student", nextVal);
    }
    try {
      window.dispatchEvent(new CustomEvent("counsel_preview_mode_change", { detail: { previewAsStudent: nextVal } }));
    } catch (e) {}
  };

  React.useEffect(function() {
    var handleSync = function(e) {
      if (e && e.detail && e.detail.previewAsStudent !== undefined) {
        setPreviewAsStudent(e.detail.previewAsStudent);
      } else if (utils && utils.getLocal) {
        setPreviewAsStudent(!!utils.getLocal("counsel_preview_as_student", false));
      }
    };
    window.addEventListener("counsel_preview_mode_change", handleSync);
    return function() {
      window.removeEventListener("counsel_preview_mode_change", handleSync);
    };
  }, []);

  // عدد طلبات الانضمام المعلقة في انتظار المشرف
  var [pendingUsersCount, setPendingUsersCount] = React.useState(0);

  // مراقبة فورية لطلبات الانضمام الجديدة للمشرف
  React.useEffect(function() {
    if (!currentUser || currentUser.role !== "admin" || !window.db) return;
    try {
      var unsubscribePending = window.db.collection("users")
        .where("status", "==", "pending")
        .onSnapshot(function(snap) {
          setPendingUsersCount(snap.size);
        }, function(err) {
          console.warn("Pending users listener note:", err);
        });
      return function() { unsubscribePending(); };
    } catch (e) {}
  }, [currentUser]);

  // مراقبة حية لحالة الحساب وبياناته الشخصية (في حال تعديل البيانات أو تعليق الحساب من قِبل المشرف)
  React.useEffect(function() {
    if (!currentUser || !currentUser.id || !window.db) return;
    var isAdminAccount = (currentUser.role === "admin");
    try {
      var unsubscribeUser = window.db.collection("users").doc(currentUser.id).onSnapshot({ includeMetadataChanges: true }, function(doc) {
        if (doc.exists) {
          var uData = doc.data();
          if (doc.metadata && doc.metadata.fromCache && !isAdminAccount && uData.status !== "approved") {
            return;
          }

          if (isAdminAccount || uData.status === "approved") {
            // مزامنة التقدم الدراسي الخفيفة من نفس قراءة المستخدم الحالية (صفر قراءات إضافية على فايربيس)
            try {
              if (window.CloudSyncService && typeof window.CloudSyncService.mergeCloudStudyProgress === "function") {
                if (!(doc.metadata && doc.metadata.fromCache)) {
                  window.CloudSyncService.mergeCloudStudyProgress(currentUser.id, uData.studyProgressJson || "");
                }
              }
            } catch (progErr) {}

            setCurrentUser(function(prev) {
              if (!prev) return prev;
              var syncFields = [
                "fullName", "phone", "whatsapp", "church", "diocese",
                "governorate", "studyType", "studyYear", "password",
                "status", "approvedAt", "reviewedAt", "createdAt", "updatedAt"
              ];
              var hasChanges = syncFields.some(function(k) {
                var newVal = uData[k];
                if (newVal === undefined) return false;
                var curVal = prev[k];
                if (newVal && typeof newVal === "object" && curVal && typeof curVal === "object") {
                  return JSON.stringify(newVal) !== JSON.stringify(curVal);
                }
                return curVal !== newVal;
              });
              if (!hasChanges) return prev;
              var merged = Object.assign({}, prev, uData);
              delete merged.studyProgressJson;
              if (isAdminAccount) {
                merged.role = "admin";
                merged.status = "approved";
              }
              utils.setLocal("counsel_current_user", merged);
              return merged;
            });
          } else if (uData.status === "suspended" || (uData.status === "rejected" && uData.approvedAt)) {
            alert("تنبيه: تم تعليق حسابك مؤقتاً من قِبل مشرف المنصة. يرجى التواصل مع المشرف لإعادة التفعيل.");
            utils.removeLocal("counsel_current_user");
            utils.removeLocal("counsel_preview_as_student");
            setPreviewAsStudent(false);
            setCurrentUser(null);
          } else if (uData.status === "rejected") {
            alert("تنبيه: تم رفض أو إلغاء اعتماد هذا الحساب من قِبل مشرف المنصة.");
            utils.removeLocal("counsel_current_user");
            utils.removeLocal("counsel_preview_as_student");
            setPreviewAsStudent(false);
            setCurrentUser(null);
          } else if (uData.status === "pending") {
            alert("تنبيه: تم تعليق حسابك أو تعديل حالته من قِبل مشرف المنصة.");
            utils.removeLocal("counsel_current_user");
            utils.removeLocal("counsel_preview_as_student");
            setPreviewAsStudent(false);
            setCurrentUser(null);
          }
        } else if (!isAdminAccount && (!doc.metadata || !doc.metadata.fromCache)) {
          // المستخدم اتحذف من Firestore — تسجيل خروج فوري
          alert("تنبيه: تم حذف حسابك من المنصة من قِبل المشرف.");
          utils.removeLocal("counsel_current_user");
      utils.removeLocal("counsel_preview_as_student");
      setPreviewAsStudent(false);
          setCurrentUser(null);
        }
      }, function(err) {
        console.warn("User status listener warning:", err);
      });
      return function() { unsubscribeUser(); };
    } catch (e) {}
  }, [currentUser && currentUser.id]);

  // منع فتح تبويبات الإدارة إذا لم يكن مشرفاً
  React.useEffect(function() {
    if (effectiveUser && effectiveUser.role !== "admin") {
      if (activeTab === "users" || activeTab === "errors" || activeTab === "settings" || activeTab === "updates") {
        setActiveTab("lectures");
      }
    }
  }, [effectiveUser, activeTab]);

  var [theme, setTheme] = React.useState(function() {
    return utils.getLocal(cfg.storageKeys.theme, "light");
  });

  React.useEffect(function() {
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    utils.setLocal(cfg.storageKeys.theme, theme);
  }, [theme]);

  var handleToggleTheme = function() {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  var handleLoginSuccess = function(userData) {
    setCurrentUser(userData);
    utils.setLocal("counsel_current_user", userData);
    setIsAuthOpen(false);
  };

  var handleUpdateCurrentUser = function(updatedFields) {
    if (!updatedFields || typeof updatedFields !== "object") return;
    setCurrentUser(function(prev) {
      if (!prev) return prev;
      var nextUser = Object.assign({}, prev, updatedFields);
      if (prev.role === "admin") {
        nextUser.role = "admin";
        nextUser.status = "approved";
      }
      utils.setLocal("counsel_current_user", nextUser);
      return nextUser;
    });
  };

  // تسجيل جلسة الدخول ونبض التواجد الحي (Heartbeat) للدارس النشط
  React.useEffect(function() {
    if (currentUser && currentUser.status === "approved") {
      if (window.CloudSyncService && typeof window.CloudSyncService.recordLoginLog === "function") {
        window.CloudSyncService.recordLoginLog(currentUser);
      }
      if (window.WebPushService && typeof window.WebPushService.registerServiceWorkerAndSubscribe === "function") {
        if (("Notification" in window) && Notification.permission === "granted") {
          window.WebPushService.registerServiceWorkerAndSubscribe(currentUser).catch(function() {});
        }
      }

      // تذكير لطيف غير مزعج بدليل التفعيل ذي الخطوتين كل 3 أيام إذا لم يكتمل التثبيت أو الإشعارات
      var notifRemindTimer = null;
      var permNow = ("Notification" in window) ? Notification.permission : "unsupported";
      var needsSetupGuide = (!isAppInstalled || permNow !== "granted");
      if (needsSetupGuide) {
        try {
          var snoozeRaw = localStorage.getItem("counsel_activation_guide_snooze_until") || localStorage.getItem("counsel_notif_prompt_snooze_until");
          var snoozeUntil = snoozeRaw ? parseInt(snoozeRaw, 10) : 0;
          if (!snoozeUntil || isNaN(snoozeUntil) || Date.now() > snoozeUntil) {
            notifRemindTimer = setTimeout(function() {
              if (window.ActivationGuideModal) {
                setIsActivationGuideOpen(true);
              } else if (permNow !== "granted" && !(isIOSDevice && !isAppInstalled)) {
                setIsNotifPromptOpen(true);
              }
            }, 1800);
          }
        } catch (eSnooze) {}
      }
      var isSessionActiveForBeat = function() {
        var isVisible = (typeof document.visibilityState === "undefined" || document.visibilityState !== "hidden");
        var isAudioPlaying = false;
        try {
          if (window.__ACTIVE_PLAYING_AUDIO) isAudioPlaying = true;
        } catch (eAud) {}
        return isVisible || isAudioPlaying;
      };

      if (window.CloudSyncService && typeof window.CloudSyncService.sendPresenceHeartbeat === "function") {
        window.CloudSyncService.sendPresenceHeartbeat(currentUser);
      }

      // نبض دوري كل 5 دقائق فقط عندما يكون التطبيق ظاهراً أو الصوت يعمل (لترشيد استهلاك فايربيز)
      var heartbeatInterval = setInterval(function() {
        if (!isSessionActiveForBeat()) return;
        if (window.CloudSyncService && typeof window.CloudSyncService.sendPresenceHeartbeat === "function") {
          window.CloudSyncService.sendPresenceHeartbeat(currentUser);
        }
      }, 5 * 60 * 1000);

      // تحديث النبض عند عودة المستخدم للتطبيق فقط
      var onUserAction = function() {
        if (!isSessionActiveForBeat()) return;
        if (window.CloudSyncService && typeof window.CloudSyncService.sendPresenceHeartbeat === "function") {
          window.CloudSyncService.sendPresenceHeartbeat(currentUser);
        }
      };
      window.addEventListener("focus", onUserAction);
      document.addEventListener("visibilitychange", onUserAction);

      return function() {
        if (notifRemindTimer) clearTimeout(notifRemindTimer);
        clearInterval(heartbeatInterval);
        window.removeEventListener("focus", onUserAction);
        document.removeEventListener("visibilitychange", onUserAction);
      };
    }
  }, [currentUser && currentUser.id]);

  // تتبع الاستخدام الفعلي (ساعتين أو 5 مرات دخول) وإظهار بطاقة التقييم الجانبية بذكاء
  var getRatingMetaKey = function(userObj) {
    var u = userObj || currentUser || {};
    return "counsel_rating_meta_" + (u.id || (u.email || "guest").toLowerCase().trim());
  };

  var readRatingMeta = function(userObj) {
    var u = userObj || currentUser || {};
    var key = getRatingMetaKey(u);
    var saved = {};
    try {
      var raw = localStorage.getItem(key);
      if (raw) saved = JSON.parse(raw) || {};
    } catch (e) {}
    return {
      minutes: Math.max(Number(saved.minutes || 0), Number(u.totalMinutes || 0)),
      visits: Math.max(Number(saved.visits || 0), Number(u.loginCount || 0)),
      status: (saved.status === "rated" || u.appRatingStatus === "rated") ? "rated" : "pending",
      lastStars: Number(saved.lastStars || u.appRatingStars || 0) || null,
      dismissCount: Math.max(Number(saved.dismissCount || 0), Number(u.appRatingDismissCount || 0)),
      snoozeUntil: Math.max(Number(saved.snoozeUntil || 0), Number(u.appRatingSnoozeUntil || 0))
    };
  };

  var writeRatingMeta = function(userObj, patch) {
    var cur = readRatingMeta(userObj);
    var next = Object.assign({}, cur, patch || {});
    try {
      localStorage.setItem(getRatingMetaKey(userObj), JSON.stringify(next));
    } catch (e) {}
    return next;
  };

  React.useEffect(function() {
    if (!currentUser || currentUser.status !== "approved") return;
    var userKey = currentUser.id || (currentUser.email || "guest").toLowerCase().trim();
    var visitFlagKey = "counsel_rating_visit_counted_" + userKey;
    var currentMeta = readRatingMeta(currentUser);
    var countedNow = false;
    try {
      countedNow = !!sessionStorage.getItem(visitFlagKey);
      if (!countedNow) {
        sessionStorage.setItem(visitFlagKey, "1");
        currentMeta = writeRatingMeta(currentUser, { visits: currentMeta.visits + 1 });
      }
    } catch (e) {}

    setRatingUsageMinutes(currentMeta.minutes);
    setRatingLoginCount(currentMeta.visits);

    var minuteTimer = setInterval(function() {
      var isAudioPlaying = false;
      try {
        if (window.__ACTIVE_PLAYING_AUDIO) isAudioPlaying = true;
        else if (document.querySelector("audio:not([paused])")) isAudioPlaying = true;
      } catch (eAud) {}
      var isVisible = (typeof document.visibilityState === "undefined" || document.visibilityState !== "hidden");
      if (isVisible || isAudioPlaying) {
        var latest = readRatingMeta(currentUser);
        var updated = writeRatingMeta(currentUser, { minutes: latest.minutes + 1 });
        setRatingUsageMinutes(updated.minutes);
      }
    }, 60 * 1000);

    return function() {
      clearInterval(minuteTimer);
    };
  }, [currentUser && currentUser.id]);

  React.useEffect(function() {
    if (!effectiveUser || effectiveUser.role === "admin" || effectiveUser.status !== "approved") return;
    if (showSplash || isAppRatingOpen) return;
    if (isAuthOpen || isAccountModalOpen || isErrorReportOpen || isFeatureRequestOpen || isRecycleBinOpen || isInstallPromptOpen || isNotifPromptOpen || isNotificationCenterOpen) return;

    var meta = readRatingMeta(currentUser);
    if (meta.status === "rated") return;
    if (meta.dismissCount >= 2) return;
    if (meta.snoozeUntil && Date.now() < meta.snoozeUntil) return;

    var meetsCondition = (ratingUsageMinutes >= 120) || (ratingLoginCount >= 5);
    if (!meetsCondition) return;

    var openTimer = setTimeout(function() {
      setIsAppRatingReRate(false);
      setIsAppRatingOpen(true);
    }, 3000);

    return function() { clearTimeout(openTimer); };
  }, [
    effectiveUser, showSplash, isAppRatingOpen,
    isAuthOpen, isAccountModalOpen, isErrorReportOpen, isFeatureRequestOpen,
    isRecycleBinOpen, isInstallPromptOpen, isNotifPromptOpen, isNotificationCenterOpen,
    ratingUsageMinutes, ratingLoginCount
  ]);

  var handleOpenManualAppRating = function() {
    var meta = readRatingMeta(currentUser);
    setRatingUsageMinutes(meta.minutes);
    setRatingLoginCount(meta.visits);
    setIsAppRatingOpen(false);
    setActiveTab("rating");
  };

  var handleDismissAppRating = function() {
    setIsAppRatingOpen(false);
    if (isAppRatingReRate || !currentUser) return;
    var meta = readRatingMeta(currentUser);
    if (meta.status === "rated") return;

    var nextDismiss = meta.dismissCount + 1;
    var nextSnooze = nextDismiss === 1 ? (Date.now() + 3 * 24 * 60 * 60 * 1000) : meta.snoozeUntil;
    writeRatingMeta(currentUser, { dismissCount: nextDismiss, snoozeUntil: nextSnooze });

    if (currentUser.id && window.db) {
      try {
        window.db.collection("users").doc(currentUser.id).set({
          appRatingDismissCount: nextDismiss,
          appRatingSnoozeUntil: nextSnooze
        }, { merge: true }).catch(function() {});
      } catch (e) {}
    }
  };

  var handleAppRatingSubmitted = function(stars) {
    if (currentUser) {
      writeRatingMeta(currentUser, { status: "rated", lastStars: stars });
      var updatedUser = Object.assign({}, currentUser, {
        appRatingStatus: "rated",
        appRatingStars: stars
      });
      setCurrentUser(updatedUser);
      utils.setLocal("counsel_current_user", updatedUser);
    }
    setTimeout(function() {
      setIsAppRatingOpen(false);
    }, 2200);
  };

  var handleLogout = function() {
    if (confirm("هل تريد بالتأكيد تسجيل الخروج من حسابك؟")) {
      utils.removeLocal("counsel_current_user");
      utils.removeLocal("counsel_preview_as_student");
      setPreviewAsStudent(false);
      setCurrentUser(null);
      setIsSidebarOpen(false);
      if (window.auth && typeof window.auth.signOut === "function") {
        try { window.auth.signOut(); } catch (e) {}
      }
    }
  };

  var isIncompletePhone = React.useMemo(function() {
    if (!currentUser) return false;
    if (utils && typeof utils.getPhoneCompletenessStatus === "function") {
      return !utils.getPhoneCompletenessStatus(currentUser).isComplete;
    }
    return !(currentUser.whatsapp || currentUser.phone);
  }, [currentUser]);

  var topBarRef = React.useRef(null);
  var [topBarHeight, setTopBarHeight] = React.useState(88);
  React.useEffect(function() {
    var updateTopBarHeight = function() {
      if (topBarRef.current) {
        var h = topBarRef.current.offsetHeight;
        if (h > 0) setTopBarHeight(h);
      }
    };
    updateTopBarHeight();
    var ro = null;
    if (typeof ResizeObserver !== "undefined" && topBarRef.current) {
      ro = new ResizeObserver(updateTopBarHeight);
      ro.observe(topBarRef.current);
    }
    window.addEventListener("resize", updateTopBarHeight);
    return function() {
      window.removeEventListener("resize", updateTopBarHeight);
      if (ro) ro.disconnect();
    };
  }, [
    showSplash, currentUser, hasUpdateAvailable, isPreviewMode,
    upcomingZoomInfo, isTopZoomDismissed, lastAudioRecord, isTopResumeDismissed,
    hasNotificationPermission, isNotifBannerDismissed, isAppInstalled, isInstallBannerDismissed,
    isIncompletePhone, isPhoneBannerDismissed
  ]);

  // مكون مراقبة وفحص التحديثات التلقائية يعمل دائماً في الخلفية
  var autoUpdateElement = (window.AutoUpdateWatcher)
    ? React.createElement(window.AutoUpdateWatcher, {
        showSplash: showSplash,
        onUpdateAvailable: function(avail) {
          if (avail) setHasUpdateAvailable(true);
        }
      })
    : null;

  // شاشة البداية والترحيب بآية اليوم ومؤشر التحميل لمدة 5 ثوانٍ
  if (showSplash) {
    return React.createElement(
      React.Fragment,
      null,
      autoUpdateElement,
      React.createElement(window.SplashScreen, {
        onFinish: function() {
          setShowSplash(false);
        }
      })
    );
  }

  var localPreviewElements = isLocalPreviewEnv ? React.createElement(
    React.Fragment,
    null,
    window.ActivationGuideModal && React.createElement(window.ActivationGuideModal, {
      isOpen: isActivationGuideOpen,
      onClose: function() { setIsActivationGuideOpen(false); },
      onDismissLater: function() { setIsActivationGuideOpen(false); },
      isAppInstalled: isAppInstalled,
      hasNotificationPermission: hasNotificationPermission,
      isIOSDevice: isIOSDevice,
      onInstallClick: handleBannerInstallClick,
      onActivateNotifications: handleToggleNotification,
      isPreviewDemo: true
    }),
    (localPreviewApprovalData && window.ApprovalWhatsappModal) ? React.createElement(window.ApprovalWhatsappModal, {
      data: localPreviewApprovalData,
      isPreviewDemo: true,
      onClose: function() { setLocalPreviewApprovalData(null); }
    }) : null,
    React.createElement(window.InstallPromptModal, {
      isOpen: isInstallPromptOpen,
      onClose: function() { setIsInstallPromptOpen(false); },
      deferredPrompt: deferredPrompt,
      isAppInstalled: isAppInstalled,
      isAdmin: false,
      onClearDeferredPrompt: function() { setDeferredPrompt(null); },
      onInstalled: function() {
        setDeferredPrompt(null);
        setIsAppInstalled(true);
      }
    }),
    React.createElement(window.NotificationPromptModal, {
      isOpen: isNotifPromptOpen,
      onClose: function() { setIsNotifPromptOpen(false); },
      onDismissLater: function() { setIsNotifPromptOpen(false); },
      hasNotificationPermission: hasNotificationPermission,
      onActivate: handleActivateNotifications,
      onOpenInstallPrompt: function() { setIsInstallPromptOpen(true); }
    }),
    React.createElement(
      "div",
      {
        dir: "rtl",
        className: "fixed bottom-4 left-4 z-[60] bg-slate-900/95 text-white px-3 py-2.5 rounded-2xl shadow-2xl border border-emerald-500/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 backdrop-blur-md"
      },
      React.createElement("span", { className: "text-[11px] font-extrabold text-emerald-300 px-1" }, "🧪 معاينة محلية قبل الرفع:"),
      React.createElement(
        "button",
        {
          type: "button",
          onClick: function() { setIsActivationGuideOpen(true); },
          className: "px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs transition-all cursor-pointer"
        },
        "1️⃣ نافذة الطالب (الخطوتين)"
      ),
      React.createElement(
        "button",
        {
          type: "button",
          onClick: function() {
            if (typeof window.buildApprovalWhatsappPayload === "function") {
              setLocalPreviewApprovalData(window.buildApprovalWhatsappPayload({
                fullName: "مينا سمير",
                email: "mina.student@example.com",
                phone: "01012345678",
                password: "Hope@2026"
              }));
            }
          },
          className: "px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs transition-all cursor-pointer"
        },
        "2️⃣ رسالة التفعيل والصورة (للمشرف)"
      )
    )
  ) : null;

  // حائط الصد الأمني: إذا لم يسجل المستخدم دخوله، تظهر شاشة الدخول الإلزامية
  if (!currentUser) {
    return React.createElement(
      React.Fragment,
      null,
      autoUpdateElement,
      React.createElement(
        "div",
        { className: "min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-3 font-cairo" },
        React.createElement(window.AuthModal, {
          isOpen: true,
          isBlocking: true,
          onClose: null,
          onLoginSuccess: handleLoginSuccess
        })
      ),
      localPreviewElements
    );
  }

  return React.createElement(
    React.Fragment,
    null,
    autoUpdateElement,
    React.createElement(
      "div",
      { className: "min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-cairo" },

    React.createElement(window.Sidebar, {
      activeTab: activeTab,
      onTabChange: setActiveTab,
      currentUser: effectiveUser,
      onOpenAuth: function() { setIsAuthOpen(true); },
      onOpenAccount: function() { setIsAccountModalOpen(true); },
      onLogout: handleLogout,
      isRealAdmin: isRealAdmin,
      isPreviewMode: isPreviewMode,
      onTogglePreviewMode: handleTogglePreviewMode,
      pendingCount: pendingUsersCount,
      isOpen: isSidebarOpen,
      onClose: function() { setIsSidebarOpen(false); },
      hasNotificationPermission: hasNotificationPermission,
      onToggleNotification: handleToggleNotification,
      isAppInstalled: isAppInstalled,
      isAdmin: !!(isRealAdmin && !isPreviewMode),
      onOpenInstallPrompt: function() { setIsInstallPromptOpen(true); },
      onOpenErrorReport: function() { setIsErrorReportOpen(true); },
      onOpenFeatureRequest: function() { setIsFeatureRequestOpen(true); },
      onOpenAppRating: handleOpenManualAppRating,
      onOpenRecycleBin: function() { setIsRecycleBinOpen(true); }
    }),

    React.createElement(
      "div",
      { className: "flex-1 flex flex-col min-w-0 transition-all duration-300 w-full" },

      // شريط الترويسة العلوية مع شريط التحديث معاً في رأس ثابت مثبت في أعلى الشاشة دائماً (fixed)
      React.createElement(
        "div",
        { ref: topBarRef, className: "fixed top-0 inset-x-0 z-50 flex flex-col w-full shadow-md bg-white dark:bg-slate-900" },
        
        // شريط التنبيه بوجود تحديث جديد
        hasUpdateAvailable && React.createElement(
          "div",
          {
            className: "bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white px-3 sm:px-6 py-2 text-xs sm:text-sm font-bold flex items-center justify-between shadow-md border-b border-orange-600/80 animate-pulse"
          },
          React.createElement(
            "div",
            { className: "flex items-center gap-2 min-w-0" },
            React.createElement("span", { className: "text-base sm:text-lg shrink-0 animate-bounce" }, "🚀"),
            React.createElement("span", { className: "truncate sm:whitespace-normal font-bold drop-shadow-xs" }, "يتوفر تحديث جديد للمنصة الآن! اضغط لتطبيقه فوراً.")
          ),
          React.createElement(
            "button",
            {
              onClick: function() {
                if (typeof window.applyAppUpdateNow === "function") {
                  window.applyAppUpdateNow();
                  return;
                }
                try { localStorage.setItem("app_just_updated_at", Date.now().toString()); } catch (e) {}
                var cleanUrl = window.location.href.split("?")[0].split("#")[0] + "?v=" + Date.now() + (window.location.hash || "");
                var goReload = function() { window.location.href = cleanUrl; };
                if (utils && typeof utils.clearUiCachesOnly === "function") {
                  utils.clearUiCachesOnly().then(goReload, goReload);
                } else {
                  goReload();
                }
              },
              className: "bg-white text-orange-600 hover:text-orange-700 px-3.5 py-1.5 rounded-xl text-xs font-black hover:bg-orange-50 shadow-md transition-all active:scale-95 whitespace-nowrap shrink-0 border border-orange-200"
            },
            "اضغط هنا للتحديث 🔄"
          )
        ),

        // ترويسة التطبيق الرئيسية
        (function() {
          var currentDismissed = dismissedNotifIds || (utils.getLocal ? utils.getLocal("counsel_dismissed_notifs", []) : []);
          var unreadCount = notificationsList.filter(function(n) {
            if (currentDismissed.indexOf(n.id) !== -1) return false;
            if (n.type === "user_registration" && (!currentUser || currentUser.role !== "admin")) return false;
            if (n.type === "password_reset" && (!currentUser || currentUser.role !== "admin")) return false;
            return readNotifIds.indexOf(n.id) === -1;
          }).length;
          return React.createElement(window.Header, {
            isSidebarOpen: isSidebarOpen,
            onOpenSidebar: function() { setIsSidebarOpen(function(prev) { return !prev; }); },
            theme: theme,
            onToggleTheme: handleToggleTheme,
            currentUser: effectiveUser,
            isRealAdmin: isRealAdmin,
            isPreviewMode: isPreviewMode,
            onTogglePreviewMode: handleTogglePreviewMode,
            onOpenAuth: function() { setIsAuthOpen(true); },
            onOpenAccount: function() { setAccountModalInitialEdit(false); setIsAccountModalOpen(true); },
            onLogout: handleLogout,
            onOpenErrorReport: function() { setIsErrorReportOpen(true); },
            hasNotificationPermission: hasNotificationPermission,
            onToggleNotification: handleToggleNotification,
            onOpenInstallPrompt: function() { setIsInstallPromptOpen(true); },
            onOpenNotifications: function() { setIsNotificationCenterOpen(true); },
            unreadNotificationsCount: unreadCount,
            hasUpdateAvailable: hasUpdateAvailable,
            onApplyUpdate: function() {
              if (typeof window.applyAppUpdateNow === "function") {
                window.applyAppUpdateNow();
              } else {
                try { localStorage.setItem("app_just_updated_at", Date.now().toString()); } catch (e) {}
                window.location.reload(true);
              }
            },
            onTabChange: setActiveTab,
            activeTab: activeTab,
            lastAudioRecord: lastAudioRecord,
            isTopResumeDismissed: isTopResumeDismissed,
            onDismissTopResume: function() { setIsTopResumeDismissed(true); },
            lastLectureRecord: lastLectureRecord,
            isLectureResumeDismissed: isLectureResumeDismissed,
            onResumeLecture: handleGlobalResumeLecture,
            onDismissLectureResume: function() { setIsLectureResumeDismissed(true); },
            onResumeAudio: handleGlobalResumeAudio
          });
        })(),

        // شريط التنبيه الدائم بوضع الرؤية كمستخدم للأدمن
        isPreviewMode && React.createElement(
          "div",
          {
            className: "bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 text-slate-950 px-3 sm:px-6 py-2 text-xs font-bold flex items-center justify-between shadow-md border-b border-amber-600 animate-in fade-in"
          },
          React.createElement(
            "div",
            { className: "flex items-center gap-2 min-w-0 flex-1" },
            React.createElement("span", { className: "text-base shrink-0 animate-pulse" }, "👁️"),
            React.createElement(
              "div",
              { className: "truncate" },
              React.createElement("span", { className: "font-black" }, "وضع «الرؤية كمستخدم» مفعّل: "),
              React.createElement("span", { className: "text-slate-950/90 hidden xs:inline" }, "المنصة معروضة تماماً كما يراها الطالب (أدوات الإدارة مخفية).")
            )
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: handleTogglePreviewMode,
              className: "bg-slate-950 hover:bg-slate-900 text-amber-300 px-3 py-1 rounded-xl text-xs font-black shadow-md transition-all active:scale-95 shrink-0 flex items-center gap-1 mr-2"
            },
            "🔙 إنهاء المعاينة والعودة للمشرف"
          )
        ),

        // شريط تنبيه لطيف عند وجود رقم هاتف غير مكتمل أو مفقود
        (currentUser && isIncompletePhone && !isPhoneBannerDismissed) && React.createElement(
          "div",
          {
            className: "bg-gradient-to-r from-amber-50 via-amber-100/90 to-orange-50 dark:from-amber-950/90 dark:via-slate-900 dark:to-amber-950/90 text-amber-950 dark:text-amber-100 px-3 sm:px-6 py-2 text-xs font-bold flex items-center justify-between shadow-sm border-b border-amber-300/80 dark:border-amber-800/70 animate-in fade-in"
          },
          React.createElement(
            "div",
            { className: "flex items-center gap-2 min-w-0 flex-1" },
            React.createElement("span", { className: "text-base shrink-0" }, "📱"),
            React.createElement(
              "div",
              { className: "truncate" },
              React.createElement("span", { className: "font-black text-amber-800 dark:text-amber-300" }, "استكمال رقم الواتساب: "),
              React.createElement("span", { className: "hidden sm:inline" }, "رقم هاتفك المسجل حالياً غير مكتمل أو مفقود — يرجى استكماله لضمان تواصل الإدارة معك.")
            )
          ),
          React.createElement(
            "div",
            { className: "flex items-center gap-1.5 shrink-0 mr-2" },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() {
                  setAccountModalInitialEdit(true);
                  setIsAccountModalOpen(true);
                },
                className: "bg-amber-600 hover:bg-amber-700 text-white px-3 py-1 rounded-xl text-[11px] font-black shadow-xs transition-all active:scale-95 cursor-pointer"
              },
              "استكمال الرقم ✏️"
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setIsPhoneBannerDismissed(true); },
                className: "text-amber-800/70 dark:text-amber-300/70 hover:text-amber-950 dark:hover:text-white px-1.5 py-1 text-xs cursor-pointer",
                title: "إخفاء مؤقت"
              },
              "✕"
            )
          )
        ),

        // شريط تنبيه بث زوم المباشر أو التذكير بمحاضرة اليوم / غداً
        (function() {
          if (!upcomingZoomInfo || isTopZoomDismissed) return null;
          var uz = upcomingZoomInfo;
          var lec = uz.lecture;
          var isLive = uz.isLive;
          var isToday = uz.isToday;

          if (isToday || isLive) {
            return React.createElement(
              "div",
              {
                className: "bg-gradient-to-r from-red-600 via-rose-600 to-indigo-800 text-white px-3 sm:px-6 py-2 text-xs sm:text-sm font-bold flex items-center justify-between shadow-lg border-b border-rose-700/80 animate-in fade-in duration-300"
              },
              React.createElement(
                "div",
                { className: "flex items-center gap-2 min-w-0 flex-1" },
                React.createElement("span", { className: "text-base sm:text-lg shrink-0 " + (isLive ? "animate-pulse" : "") }, isLive ? "🔴" : "⏰"),
                React.createElement(
                  "div",
                  { className: "truncate" },
                  React.createElement("span", { className: "font-black" }, isLive ? "بث زوم مباشر الآن: " : "محاضرة زووم اليوم: "),
                  React.createElement("span", { className: "underline ml-1 font-bold" }, lec.title),
                  React.createElement("span", { className: "text-xs opacity-90 mr-1.5" }, "• " + (uz.parsed.formattedTime || "") + (uz.countdown ? " (" + uz.countdown.label + ")" : ""))
                )
              ),
              React.createElement(
                "div",
                { className: "flex items-center gap-1.5 shrink-0 mr-2" },
                React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { if (utils.addToCalendarPrompt) utils.addToCalendarPrompt(lec); },
                    title: "إضافة لمنبه تقويم الهاتف",
                    className: "bg-white/20 hover:bg-white/30 text-white px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all border border-white/30 hidden md:inline-flex items-center gap-1"
                  },
                  "📅 منبه التقويم"
                ),
                React.createElement(
                  "a",
                  {
                    href: lec.zoomUrl,
                    target: "_blank",
                    rel: "noopener noreferrer",
                    className: "bg-white text-rose-700 hover:text-rose-800 px-3.5 py-1.5 rounded-xl text-xs font-black shadow-md transition-all active:scale-95 flex items-center gap-1 hover:scale-102"
                  },
                  "دخول زوم الآن 🚀"
                ),
                React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { setIsTopZoomDismissed(true); },
                    className: "text-white/70 hover:text-white px-1.5 py-1 text-sm font-bold",
                    title: "إخفاء الشريط"
                  },
                  "✕"
                )
              )
            );
          } else {
            // غداً
            return React.createElement(
              "div",
              {
                className: "bg-gradient-to-r from-blue-700 via-indigo-700 to-purple-800 text-white px-3 sm:px-6 py-2 text-xs sm:text-sm font-bold flex items-center justify-between shadow-md border-b border-indigo-700/80"
              },
              React.createElement(
                "div",
                { className: "flex items-center gap-2 min-w-0 flex-1" },
                React.createElement("span", { className: "text-base shrink-0" }, "📅"),
                React.createElement(
                  "div",
                  { className: "truncate" },
                  React.createElement("span", { className: "font-black" }, "تذكير: غداً موعد محاضرة زووم «" + lec.title + "»"),
                  React.createElement("span", { className: "text-xs opacity-90 mr-2" }, "الساعة " + (uz.parsed.formattedTime || ""))
                )
              ),
              React.createElement(
                "div",
                { className: "flex items-center gap-1.5 shrink-0 mr-2" },
                React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { if (utils.addToCalendarPrompt) utils.addToCalendarPrompt(lec); },
                    title: "ضبط منبه تقويم الموبايل قبلها بيوم وقبلها بربع ساعة",
                    className: "bg-white text-indigo-900 hover:bg-indigo-50 px-3 py-1.5 rounded-xl text-xs font-black shadow-md transition-all active:scale-95 flex items-center gap-1"
                  },
                  "📅 ضبط منبه التقويم ⏰"
                ),
                React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { setIsTopZoomDismissed(true); },
                    className: "text-white/70 hover:text-white px-1.5 py-1 text-sm font-bold",
                    title: "إخفاء الشريط"
                  },
                  "✕"
                )
              )
            );
          }
        })(),

        // شريط تفعيل إشعارات المحاضرات وزووم المباشرة (مطابق لمنظومة إعداد خدام)
        (!hasNotificationPermission && currentUser && !isNotifBannerDismissed && !(isIOSDevice && !isAppInstalled)) && React.createElement(
          "div",
          {
            className: "bg-gradient-to-r from-emerald-800 via-teal-900 to-slate-900 text-white px-3 sm:px-6 py-2.5 text-xs font-bold flex items-center justify-between shadow-lg border-b border-emerald-500/40 animate-in fade-in"
          },
          React.createElement(
            "div",
            { className: "flex items-center gap-2.5 min-w-0 flex-1" },
            React.createElement("span", { className: "text-lg shrink-0 animate-bounce" }, "🔔"),
            React.createElement(
              "div",
              { className: "truncate" },
              React.createElement("span", { className: "font-black text-emerald-300" }, "تفعيل إشعارات زووم والمحاضرات: "),
              React.createElement("span", { className: "text-white/90 hidden xs:inline" }, "لتصلك التنبيهات على الموبايل حتى وإن كان التطبيق أو الشاشة مغلقة.")
            )
          ),
          React.createElement(
            "div",
            { className: "flex items-center gap-1.5 shrink-0 mr-2" },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleToggleNotification,
                className: "bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 font-black px-3.5 py-1.5 rounded-xl text-xs shadow-md transition-all active:scale-95 hover:scale-105 cursor-pointer"
              },
              "تفعيل الآن 🚀"
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() {
                  setIsNotifBannerDismissed(true);
                },
                className: "text-white/60 hover:text-white p-1 text-xs cursor-pointer",
                title: "إخفاء مؤقت"
              },
              "✕"
            )
          )
        ),

        // بانر تثبيت التطبيق إذا لم يكن مثبّتاً بعد
        (!isAppInstalled && currentUser && !isInstallBannerDismissed) && React.createElement(
          "div",
          {
            className: "bg-gradient-to-l from-indigo-900 via-slate-900 to-slate-800 text-white px-3 sm:px-6 py-2 text-xs font-bold flex items-center justify-between shadow-lg border-b border-indigo-500/40 animate-in fade-in"
          },
          React.createElement(
            "div",
            { className: "flex items-center gap-2.5 min-w-0 flex-1" },
            React.createElement("span", { className: "text-base sm:text-lg shrink-0" }, "📲"),
            React.createElement(
              "div",
              { className: "truncate" },
              React.createElement("span", { className: "font-black text-amber-300" }, isIOSDevice ? "خطوة مهمة للآيفون: " : "ثبّت تطبيق منصة المشورة: "),
              React.createElement("span", { className: "text-white/90 hidden xs:inline" }, isIOSDevice ? "ثبّت التطبيق من متصفح سفاري أولاً لتعمل الإشعارات." : "وصول سريع بلمسة واحدة وتجربة شاشة كاملة.")
            )
          ),
          React.createElement(
            "div",
            { className: "flex items-center gap-1.5 shrink-0 mr-2" },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleBannerInstallClick,
                className: "bg-amber-400 hover:bg-amber-300 text-slate-950 font-black px-3 sm:px-3.5 py-1.5 rounded-xl text-xs shadow-md transition-all active:scale-95 cursor-pointer whitespace-nowrap"
              },
              isIOSDevice ? "طريقة التثبيت 📲" : "تثبيت الآن 📲"
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() {
                  setIsInstallBannerDismissed(true);
                },
                className: "text-white/60 hover:text-white p-1 text-xs cursor-pointer",
                title: "إخفاء"
              },
              "✕"
            )
          )
        )
      ),

      React.createElement(
        "main",
        {
          className: "flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 md:px-8 pb-20 md:pb-8",
          style: { paddingTop: (topBarHeight + 16) + "px" }
        },
        hasVisitedLectures && React.createElement(
          "div",
          { className: activeTab === "lectures" ? "block" : "hidden" },
          React.createElement(window.LecturesPage, {
            currentUser: effectiveUser,
            cloudLectures: cloudLecturesPayload,
            onOpenRecycleBin: function() { setIsRecycleBinOpen(true); }
          })
        ),
        hasVisitedBooks && React.createElement(
          "div",
          { className: activeTab === "books" ? "block" : "hidden" },
          React.createElement(window.BooksPage, {
            currentUser: effectiveUser,
            cloudBooks: cloudBooksPayload,
            isRealAdmin: isRealAdmin,
            isPreviewMode: isPreviewMode,
            onTogglePreviewMode: handleTogglePreviewMode,
            onOpenRecycleBin: function() { setIsRecycleBinOpen(true); }
          })
        ),
        activeTab === "term_schedule" && window.TermSchedulePage && React.createElement(window.TermSchedulePage, {
          currentUser: effectiveUser,
          onOpenGuide: function() { handleTabChange("student_guide"); },
          onOpenLectures: function() { handleTabChange("lectures"); }
        }),
        activeTab === "student_guide" && React.createElement(window.StudentGuidePage, { currentUser: effectiveUser }),
        activeTab === "curriculum" && React.createElement(window.CurriculumPage, { currentUser: effectiveUser }),
        activeTab === "notes" && React.createElement(window.NotesPage, { currentUser: effectiveUser }),
        activeTab === "rating" && window.AppRatingWidget && React.createElement(window.AppRatingWidget, {
          isOpen: true,
          isPageMode: true,
          isReRating: !!(effectiveUser && (effectiveUser.appRatingStatus === "rated" || readRatingMeta(effectiveUser).status === "rated")),
          currentUser: effectiveUser,
          usageMinutes: ratingUsageMinutes,
          loginCount: ratingLoginCount,
          onSubmitted: handleAppRatingSubmitted
        }),
        activeTab === "users" && React.createElement(window.UsersManagementPage, {
          currentUser: effectiveUser,
          onCurrentUserUpdated: handleUpdateCurrentUser
        }),
        activeTab === "errors" && React.createElement(window.ErrorReportsAdminPage, { currentUser: effectiveUser }),
        activeTab === "settings" && React.createElement(window.SettingsPage, { currentUser: effectiveUser }),
        activeTab === "updates" && React.createElement(window.UpdatesPage, { currentUser: effectiveUser })
      )
    ),

    // المشغل العائم المصغر الذكي (سواء أثناء التشغيل المباشر أو استئناف آخر تراك محفوظ)
    (function() {
      var formatAudioTime = function(sec) {
        if (!sec || isNaN(sec) || sec <= 0) return "00:00";
        var m = Math.floor(sec / 60);
        var s = Math.floor(sec % 60);
        return (m < 10 ? "0" + m : m) + ":" + (s < 10 ? "0" + s : s);
      };

      // إذا كان هناك صوت قيد التشغيل المباشر في الذاكرة
      if (floatingAudio && activeTab !== "books") {
        return React.createElement(
          "div",
          {
            className: "fixed bottom-16 md:bottom-6 right-3 sm:right-6 left-3 sm:left-auto sm:w-[24rem] z-40 bg-slate-900/95 text-white backdrop-blur-md rounded-2xl p-2.5 sm:p-3 shadow-2xl border border-amber-500/40 flex items-center justify-between gap-3 animate-fade-in cursor-pointer select-none ring-1 ring-white/10",
            onClick: function() {
              if (lastAudioRecord && lastAudioRecord.bookId) {
                try {
                  localStorage.setItem("counsel_auto_resume_audio", JSON.stringify(lastAudioRecord));
                  localStorage.setItem("counsel_active_book_id", lastAudioRecord.bookId);
                } catch (e) {}
              }
              setActiveTab("books");
              setTimeout(function() {
                try { window.dispatchEvent(new Event("counsel_trigger_resume_audio")); } catch (e) {}
              }, 60);
            }
          },
          React.createElement(
            "div",
            { className: "flex items-center gap-2.5 min-w-0 flex-1" },
            React.createElement(
              "div",
              {
                className: "w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30 text-base " + (floatingAudio.isPlaying ? "animate-pulse" : "")
              },
              "🎧"
            ),
            React.createElement(
              "div",
              { className: "min-w-0 flex-1" },
              React.createElement("p", { className: "text-xs font-black text-amber-300 truncate" }, floatingAudio.title || "فصل صوتي"),
              React.createElement("p", { className: "text-[10px] text-slate-400 truncate" }, floatingAudio.book || "الكتاب الصوتي")
            )
          ),
          React.createElement(
            "div",
            {
              className: "flex items-center gap-1.5 shrink-0",
              onClick: function(e) { e.stopPropagation(); }
            },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() {
                  if (floatingAudio.togglePlay) floatingAudio.togglePlay();
                },
                className: "w-8 h-8 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center justify-center shadow-md transition-transform active:scale-90 text-xs",
                title: floatingAudio.isPlaying ? "إيقاف مؤقت" : "تشغيل"
              },
              floatingAudio.isPlaying ? "⏸" : "▶"
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() {
                  if (floatingAudio.stop) floatingAudio.stop();
                  setFloatingAudio(null);
                },
                className: "w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-red-400 font-bold flex items-center justify-center transition-colors text-xs",
                title: "إغلاق المشغل"
              },
              "✕"
            )
          )
        );
      }

      return null;
    })(),

    React.createElement(window.BottomNav, {
      activeTab: activeTab,
      onTabChange: setActiveTab,
      onToggleSidebar: function() { setIsSidebarOpen(function(prev) { return !prev; }); }
    }),

    React.createElement(window.AuthModal, {
      isOpen: isAuthOpen,
      onClose: function() { setIsAuthOpen(false); },
      onLoginSuccess: handleLoginSuccess
    }),

    React.createElement(window.AccountProfileModal, {
      isOpen: isAccountModalOpen,
      initialEditMode: accountModalInitialEdit,
      onClose: function() {
        setIsAccountModalOpen(false);
        setAccountModalInitialEdit(false);
      },
      currentUser: effectiveUser,
      isRealAdmin: isRealAdmin,
      isPreviewMode: isPreviewMode,
      hasNotificationPermission: hasNotificationPermission,
      onOpenAuth: function() { setIsAuthOpen(true); },
      onLogout: handleLogout,
      onToggleNotification: handleToggleNotification,
      onOpenAppRating: handleOpenManualAppRating,
      onUpdateProfile: handleUpdateCurrentUser
    }),

    React.createElement(window.ErrorReporterModal, {
      isOpen: isErrorReportOpen,
      onClose: function() { setIsErrorReportOpen(false); },
      currentUser: currentUser,
      activeTab: activeTab
    }),

    React.createElement(window.FeatureRequestModal, {
      isOpen: isFeatureRequestOpen,
      onClose: function() { setIsFeatureRequestOpen(false); },
      currentUser: currentUser
    }),

    window.AppRatingWidget && React.createElement(window.AppRatingWidget, {
      isOpen: isAppRatingOpen && activeTab !== "rating",
      isReRating: isAppRatingReRate,
      currentUser: currentUser,
      usageMinutes: ratingUsageMinutes,
      loginCount: ratingLoginCount,
      hasFloatingAudio: !!(floatingAudio && activeTab !== "books"),
      onDismiss: handleDismissAppRating,
      onSubmitted: handleAppRatingSubmitted
    }),

    React.createElement(window.RecycleBinModal, {
      isOpen: isRecycleBinOpen,
      onClose: function() { setIsRecycleBinOpen(false); },
      currentUser: currentUser
    }),

    React.createElement(window.InstallPromptModal, {
      isOpen: isInstallPromptOpen,
      onClose: function() { setIsInstallPromptOpen(false); },
      deferredPrompt: deferredPrompt,
      isAppInstalled: isAppInstalled,
      isAdmin: !!(isRealAdmin && !isPreviewMode),
      onClearDeferredPrompt: function() { setDeferredPrompt(null); },
      onInstalled: function() {
        setDeferredPrompt(null);
        setIsAppInstalled(true);
        alert("تهانينا! تم تثبيت تطبيق منصة المشورة بنجاح على جهازك.");
      }
    }),

    React.createElement(window.NotificationPromptModal, {
      isOpen: isNotifPromptOpen,
      onClose: function() { setIsNotifPromptOpen(false); },
      onDismissLater: function() {
        try {
          localStorage.setItem("counsel_notif_prompt_snooze_until", String(Date.now() + 3 * 24 * 60 * 60 * 1000));
        } catch (e) {}
        setIsNotifPromptOpen(false);
      },
      hasNotificationPermission: hasNotificationPermission,
      onActivate: handleActivateNotifications,
      onOpenInstallPrompt: function() { setIsInstallPromptOpen(true); }
    }),

    window.ActivationGuideModal && React.createElement(window.ActivationGuideModal, {
      isOpen: isActivationGuideOpen,
      onClose: function() { setIsActivationGuideOpen(false); },
      onDismissLater: function() {
        try {
          var snoozeMs = String(Date.now() + 3 * 24 * 60 * 60 * 1000);
          localStorage.setItem("counsel_activation_guide_snooze_until", snoozeMs);
          localStorage.setItem("counsel_notif_prompt_snooze_until", snoozeMs);
        } catch (e) {}
        setIsActivationGuideOpen(false);
      },
      isAppInstalled: isAppInstalled,
      hasNotificationPermission: hasNotificationPermission,
      isIOSDevice: isIOSDevice,
      onInstallClick: handleBannerInstallClick,
      onActivateNotifications: handleToggleNotification,
      isPreviewDemo: isLocalPreviewEnv && !currentUser
    }),

    (isLocalPreviewEnv && localPreviewApprovalData && window.ApprovalWhatsappModal) ? React.createElement(window.ApprovalWhatsappModal, {
      data: localPreviewApprovalData,
      isPreviewDemo: true,
      onClose: function() { setLocalPreviewApprovalData(null); }
    }) : null,

    isLocalPreviewEnv && React.createElement(
      "div",
      {
        dir: "rtl",
        className: "fixed bottom-4 left-4 z-[60] bg-slate-900/95 text-white px-3 py-2.5 rounded-2xl shadow-2xl border border-emerald-500/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 backdrop-blur-md"
      },
      React.createElement("span", { className: "text-[11px] font-extrabold text-emerald-300 px-1" }, "🧪 معاينة محلية قبل الرفع:"),
      React.createElement(
        "button",
        {
          type: "button",
          onClick: function() { setIsActivationGuideOpen(true); },
          className: "px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs transition-all cursor-pointer"
        },
        "1️⃣ نافذة الطالب (الخطوتين)"
      ),
      React.createElement(
        "button",
        {
          type: "button",
          onClick: function() {
            if (typeof window.buildApprovalWhatsappPayload === "function") {
              setLocalPreviewApprovalData(window.buildApprovalWhatsappPayload({
                fullName: "مينا سمير",
                email: "mina.student@example.com",
                phone: "01012345678",
                password: "Hope@2026"
              }));
            }
          },
          className: "px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs transition-all cursor-pointer"
        },
        "2️⃣ رسالة التفعيل والصورة (للمشرف)"
      )
    ),

    isNotificationCenterOpen ? React.createElement(window.NotificationCenterModal, {
      isOpen: isNotificationCenterOpen,
      onClose: function() {
        setIsNotificationCenterOpen(false);
        setReadNotifIds(utils.getLocal("counsel_read_notif_ids", []));
        setDismissedNotifIds(utils.getLocal("counsel_dismissed_notifs", []));
      },
      currentUser: currentUser,
      notifications: notificationsList.filter(function(n) {
        return (dismissedNotifIds || []).indexOf(n.id) === -1;
      }),
      onNotificationsDeleted: function(deletedIds) {
        var cur = utils.getLocal("counsel_dismissed_notifs", []);
        setDismissedNotifIds(cur);
        setNotificationsList(function(prev) {
          return prev.filter(function(n) { return deletedIds.indexOf(n.id) === -1; });
        });
      },
      onSelectNotification: function(notif) {
        if (notif.linkTab) setActiveTab(notif.linkTab);
        else if (notif.lectureId) setActiveTab("lectures");
        else if (notif.type === "user_registration") setActiveTab("users");
        else if (notif.type === "error_report") setActiveTab("errors");
        setReadNotifIds(utils.getLocal("counsel_read_notif_ids", []));
      }
    }) : null,

    // تنبيه الإشعار المنبثق التفاعلي داخل التطبيق (In-App Live Toast)
    activeToast && React.createElement(
      "div",
      {
        onClick: function() {
          if (activeToast.linkTab) setActiveTab(activeToast.linkTab);
          setActiveToast(null);
        },
        className: "fixed top-5 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-50 bg-slate-900/95 dark:bg-slate-800/95 text-white p-4 rounded-2xl shadow-2xl border border-slate-700 backdrop-blur-md cursor-pointer flex items-start gap-3 transition-all",
        dir: "rtl"
      },
      React.createElement("div", { className: "text-2xl shrink-0" }, "🔔"),
      React.createElement("div", { className: "flex-1 min-w-0 text-right" },
        React.createElement("h4", { className: "text-xs font-bold text-white truncate" }, activeToast.title),
        React.createElement("p", { className: "text-[11px] text-slate-300 line-clamp-2 mt-0.5" }, activeToast.body),
        React.createElement("span", { className: "text-[10px] text-emerald-400 font-bold block mt-1" }, "اضغط للمعاينة والفتح المباشر ↗")
      ),
      React.createElement("button", {
        type: "button",
        onClick: function(e) {
          e.stopPropagation();
          setActiveToast(null);
        },
        className: "text-slate-400 hover:text-white text-xs p-1"
      }, "✕")
    )
    )
  );
}

ReactDOM.render(
  React.createElement(
    window.ErrorBoundary,
    null,
    React.createElement(App, null)
  ),
  document.getElementById("root")
);
window.__reactMounted = true;

