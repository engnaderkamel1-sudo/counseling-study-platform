// مكون مراقبة التحديثات التلقائية وفحص الإصدارات الجديدة
(function() {
  // تسجيل توقيت فتح التطبيق لأول مرة لحساب مهلة الـ 8 ثوانٍ
  if (!window.__appLoadTime) {
    window.__appLoadTime = Date.now();
  }

  // قائمة ملخصات التحديثات المكتوبة خصيصاً للدارسين بلغة بسيطة (لا تعرض رسائل الحفظ التقنية مطلقاً)
  window.APP_RELEASE_NOTES = [
    {
      id: "2026-12-27-qb-sync-v4",
      date: "27 ديسمبر 2026",
      title: "ما الجديد في تطبيق رفيق المشورة",
      items: [
        "إضافة تبويب «المنهج» داخل كل محاضرة لتصفح صفحات الدرس من الكتاب بجوار الفيديو والملخص والكويز مباشرة، مع إمكانية الفتح في نافذة جديدة أو التبديل لباقي أجزاء المنهج.",
        "إضافة زر «أنهيت المحاضرة» في أعلى نافذة المحاضرة لتسجيل الإنجاز بسرعة دون الحاجة للخروج للجدول.",
        "إضافة اقتراح «تعليم كمكتملة» فور الانتهاء من الكويز ليتم تحديث نسبة إنجازك تلقائياً بضغطة واحدة.",
        "إضافة بنك الأسئلة المجمع مع إمكانية الطباعة أو الحفظ بصيغة PDF (ملف أسئلة محلولة بإجاباتها، أو اختبار للتدريب الذاتي بدون إجابات مع نموذج في النهاية).",
        "تحسين أسئلة الكويزات في كل محاضرة لتصبح الاختيارات منطقية ومتوازنة وموزعة بالتساوي.",
        "تفعيل حفظ ومزامنة تقدمك تلقائياً بين الموبايل والكمبيوتر (المحاضرات المكتملة، وموضع استئناف الصوت، وآخر صفحة قراءة).",
        "إضافة شريط «استئناف المحاضرة» في الأعلى للرجوع مباشرة إلى آخر تبويب ونقطة قراءة توقفت عندها.",
        "إتاحة محاضرة «المشاعر والأفكار» كاملة مع الفيديو والتفريغ والملخص والمخططات والكويز.",
        "إضافة زر «ما الجديد في التطبيق» داخل القائمة الجانبية لقراءة آخر التحديثات في أي وقت."
      ]
    }
  ];

  window.AutoUpdateWatcher = function(props) {
    var showSplash = !!(props && props.showSplash);
    var onUpdateAvailable = props && props.onUpdateAvailable;
    var [updateAvailable, setUpdateAvailable] = React.useState(false);
    var [showUpdatedToast, setShowUpdatedToast] = React.useState(function() {
      return !!window.__pendingUpdatedToast;
    });
    var [isUpdating, setIsUpdating] = React.useState(false);

    // مفاتيح الذاكرة المحلية
    var KEY_LAST_ASSET = "app_last_asset_src";
    var KEY_JUST_UPDATED = "app_just_updated_at";
    var KEY_AUTO_GUARD = "app_auto_reload_guard_at";
    var KEY_SEEN_RELEASE = "counsel_last_seen_release_id";

    var isAdminUser = function() {
      try {
        var raw = localStorage.getItem("counsel_current_user");
        var u = raw ? JSON.parse(raw) : null;
        return !!(u && u.role === "admin");
      } catch (e) { return false; }
    };

    // حالة محرر رسالة ما الجديد للمشرف فقط
    var [isEditingNote, setIsEditingNote] = React.useState(false);
    var [editTitle, setEditTitle] = React.useState("");
    var [editDate, setEditDate] = React.useState("");
    var [editItemsText, setEditItemsText] = React.useState("");
    var [editRepublish, setEditRepublish] = React.useState(false);
    var [editSaving, setEditSaving] = React.useState(false);
    var [editMsg, setEditMsg] = React.useState("");

    // كشف التحديثات التي لم يشاهدها المستخدم بعد (بصفر استهلاك على فيرسيل وفايربيس)
    var [unseenReleases, setUnseenReleases] = React.useState(function() {
      try {
        var list = Array.isArray(window.APP_RELEASE_NOTES) ? window.APP_RELEASE_NOTES : [];
        if (list.length === 0) return [];
        var seenId = localStorage.getItem(KEY_SEEN_RELEASE) || "";
        if (!seenId) return [list[0]];
        var out = [];
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === seenId) break;
          out.push(list[i]);
          if (out.length >= 3) break;
        }
        return out;
      } catch (e) {
        return [];
      }
    });

    var openNoteEditor = function(sourceNote) {
      var fallback = (window.__LATEST_RELEASE_NOTE) ||
        (Array.isArray(unseenReleases) && unseenReleases[0]) ||
        (Array.isArray(window.APP_RELEASE_NOTES) && window.APP_RELEASE_NOTES[0]) ||
        { title: "ما الجديد في تطبيق رفيق المشورة", date: "", items: [] };
      var target = sourceNote || fallback;
      setEditTitle(target.title || "ما الجديد في تطبيق رفيق المشورة");
      setEditDate(target.date || new Date().toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" }));
      setEditItemsText((Array.isArray(target.items) ? target.items : []).join("\n"));
      setEditRepublish(false);
      setEditMsg("");
      setIsEditingNote(true);
    };

    var handleSaveReleaseNote = function() {
      if (!window.CloudSyncService || typeof window.CloudSyncService.saveReleaseNote !== "function") {
        setEditMsg("خدمة الحفظ غير متاحة حالياً.");
        return;
      }
      var lines = String(editItemsText || "").split(/\r?\n/).map(function(s) { return s.trim(); }).filter(Boolean);
      if (lines.length === 0) {
        setEditMsg("يرجى كتابة بند واحد على الأقل.");
        return;
      }
      var currentNote = window.__LATEST_RELEASE_NOTE || (Array.isArray(window.APP_RELEASE_NOTES) && window.APP_RELEASE_NOTES[0]) || {};
      var nextId = editRepublish ? ("note-" + Date.now()) : (currentNote.id || ("note-" + Date.now()));
      var nextNote = {
        id: nextId,
        date: (editDate || "").trim(),
        title: (editTitle || "ما الجديد في تطبيق رفيق المشورة").trim(),
        items: lines,
        enabled: true
      };
      setEditSaving(true);
      setEditMsg("");
      window.CloudSyncService.saveReleaseNote(nextNote).then(function() {
        window.__LATEST_RELEASE_NOTE = nextNote;
        setUnseenReleases([nextNote]);
        setIsEditingNote(false);
        setEditSaving(false);
      }).catch(function(err) {
        setEditMsg((err && err.message) ? err.message : "تعذر حفظ الرسالة.");
        setEditSaving(false);
      });
    };

    var dismissWhatsNew = function() {
      try {
        var active = (Array.isArray(unseenReleases) && unseenReleases[0]) || window.__LATEST_RELEASE_NOTE || (Array.isArray(window.APP_RELEASE_NOTES) && window.APP_RELEASE_NOTES[0]);
        if (active && active.id) {
          localStorage.setItem(KEY_SEEN_RELEASE, active.id);
        }
      } catch (e) {}
      window.__pendingUpdatedToast = false;
      setShowUpdatedToast(false);
      setUnseenReleases([]);
      setIsEditingNote(false);
    };

    // 1. تحديد بصمة النسخة الحالية عند التشغيل
    var getLocalFingerprint = function() {
      try {
        var scriptEl = document.querySelector('script[src*="assets/"]');
        var linkEl = document.querySelector('link[rel="stylesheet"][href*="assets/"]');
        var jsSrc = scriptEl ? scriptEl.getAttribute("src") : "";
        var cssSrc = linkEl ? linkEl.getAttribute("href") : "";
        var initialSrc = (jsSrc + "|" + cssSrc).trim();

        // في حال توفر مسار الأصول مثل تطبيقات فيت وويب باك
        if (initialSrc.indexOf("assets/") !== -1) {
          return { type: "assets", val: initialSrc };
        }

        // في حال كان التطبيق مجمعاً كملف واحد عبر سكريبت البناء
        if (window.APP_CONFIG && window.APP_CONFIG.version) {
          return { type: "version", val: window.APP_CONFIG.version + "|" + (window.APP_CONFIG.buildTime || "") };
        }

        var metaVer = document.querySelector('meta[name="app-version"]');
        if (metaVer && metaVer.content) {
          return { type: "meta", val: metaVer.content };
        }
      } catch (e) {
        console.warn("[AutoUpdate] Error reading local fingerprint:", e);
      }
      return { type: "default", val: "v1" };
    };

    // 2. تطبيق التحديث الفعلي
    var applyUpdate = function(isAuto) {
      if (isUpdating) return;
      setIsUpdating(true);
      try {
        var now = Date.now().toString();
        localStorage.setItem(KEY_JUST_UPDATED, now);
        if (isAuto) {
          localStorage.setItem(KEY_AUTO_GUARD, now);
        }

        // إشعار مشغل الخدمة بتجاوز الانتظار
        if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: 'SKIP_WAITING' });
        }

        // تفريغ ذاكرة الكاش لواجهة التطبيق مع الإبقاء على كاش البيانات والصور الثابتة
        if (window.APP_UTILS && typeof window.APP_UTILS.clearUiCachesOnly === "function") {
          window.APP_UTILS.clearUiCachesOnly().then(proceedRedirect, proceedRedirect);
        } else if (window.caches && caches.keys) {
          caches.keys().then(function(keys) {
            return Promise.all(
              keys
                .filter(function(k) { return k !== 'counseling-data-v1' && k !== 'counseling-static-v1' && k !== 'counsel-zoom-cache'; })
                .map(function(k) { return caches.delete(k); })
            );
          }).catch(function(e) {
            console.warn("[AutoUpdate] Cache clear error:", e);
          }).then(proceedRedirect, proceedRedirect);
        } else {
          proceedRedirect();
        }
      } catch (e) {
        console.warn("[AutoUpdate] Apply update error:", e);
        proceedRedirect();
      }

      function proceedRedirect() {
        try {
          var targetUrl = new URL(window.location.href);
          targetUrl.searchParams.set('_v', Date.now().toString());
          targetUrl.searchParams.delete('_updateCheck');
          window.location.href = targetUrl.toString();
        } catch (err) {
          window.location.reload();
        }
      }
    };

    // 3. استخراج الطابع الزمني للإصدار للمقارنة الدقيقة (أحدث فقط)
    var parseVersionTs = function(verStr, buildStr) {
      if (verStr) {
        var m = String(verStr).match(/\.(\d{9,})$/);
        if (m && m[1]) return parseInt(m[1], 10) || 0;
      }
      if (buildStr) {
        var s = String(buildStr).trim();
        if (s && s.indexOf("Z") === -1 && s.indexOf("+") === -1) s += "Z";
        var ms = Date.parse(s);
        if (!isNaN(ms) && ms > 0) return Math.floor(ms / 1000);
      }
      return 0;
    };

    var checkInFlightRef = React.useRef(false);

    // فحص وحيد خفيف عند فتح التطبيق فقط (90 بايت، بدون أي مؤقت دوري أو فحص عند التبديل)
    var checkOnceOnOpen = function() {
      if (updateAvailable || isUpdating || checkInFlightRef.current) return;
      checkInFlightRef.current = true;

      fetch('./version.json?_t=' + Date.now(), {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache'
        }
      })
      .then(function(vRes) {
        if (!vRes.ok) throw new Error("Network response not ok");
        return vRes.json();
      })
      .then(function(vData) {
        if (!vData) return;
        var currentVer = (window.APP_CONFIG && window.APP_CONFIG.version) ? String(window.APP_CONFIG.version) : "";
        var currentBuild = (window.APP_CONFIG && window.APP_CONFIG.buildTime) ? String(window.APP_CONFIG.buildTime) : "";
        var localTs = parseVersionTs(currentVer, currentBuild);
        var remoteTs = parseVersionTs(vData.version, vData.buildTime);

        if (remoteTs > localTs && localTs > 0) {
          handleUpdateFound();
        }
      })
      .catch(function(err) {
        console.debug("[AutoUpdate] Check skipped:", err);
      })
      .finally(function() {
        checkInFlightRef.current = false;
      });
    };

    // معالجة اكتشاف التحديث والتفريق بين أول 8 ثوانٍ والعمل المتقدم
    var handleUpdateFound = function() {
      var timeSinceLoad = Date.now() - (window.__appLoadTime || Date.now());
      var isEarly = timeSinceLoad < 8000;

      var lastGuard = parseInt(localStorage.getItem(KEY_AUTO_GUARD) || '0', 10);
      var canAutoReload = (Date.now() - lastGuard) > 60000;

        if (isEarly && canAutoReload) {
        console.log("[AutoUpdate] Early update detected. Applying auto-reload...");
        applyUpdate(true);
      } else {
        console.log("[AutoUpdate] Mid-session update detected. Showing banner...");
        setUpdateAvailable(true);
        if (typeof onUpdateAvailable === "function") {
          onUpdateAvailable(true);
        }
      }
    };

    // إتاحة دالة تطبيق التحديث عالمياً ليستخدمها زر التحديث في الترويسة والشريط العلوي
    React.useEffect(function() {
      window.applyAppUpdateNow = function() { applyUpdate(false); };
      return function() {
        if (window.applyAppUpdateNow) {
          try { delete window.applyAppUpdateNow; } catch (e) { window.applyAppUpdateNow = null; }
        }
      };
    }, []);

    // 4. التأثير الأولي عند تحميل المكون (يعمل مرة واحدة فقط ولا يعاد تشغيله مع إغلاق التنبيه)
    React.useEffect(function() {
      // أ. فحص رسالة التأكيد بعد إعادة التحميل السابقة
      try {
        var justUpdated = localStorage.getItem(KEY_JUST_UPDATED);
        if (justUpdated) {
          var updatedTime = parseInt(justUpdated, 10);
          if (Date.now() - updatedTime < 60000) {
            localStorage.removeItem(KEY_JUST_UPDATED);
            window.__pendingUpdatedToast = true;
            setShowUpdatedToast(true);
          } else {
            localStorage.removeItem(KEY_JUST_UPDATED);
          }
        }

        // تنظيف عنوان المتصفح من معاملات كسر الكاش
        var url = new URL(window.location.href);
        if (url.searchParams.has('_v') || url.searchParams.has('_updateCheck')) {
          url.searchParams.delete('_v');
          url.searchParams.delete('_updateCheck');
          try {
            window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
          } catch (e) {}
        }
      } catch (e) {
        console.warn("[AutoUpdate] Init check error:", e);
      }

      // ب. فحص بصمة النسخة الحالية ومقارنتها بالذاكرة المحلية
      try {
        var cur = getLocalFingerprint();
        var lastAsset = localStorage.getItem(KEY_LAST_ASSET);
        if (cur && cur.val) {
          if (lastAsset && lastAsset !== cur.val) {
            window.__pendingUpdatedToast = true;
            setShowUpdatedToast(true);
          }
          localStorage.setItem(KEY_LAST_ASSET, cur.val);
        }
      } catch (e) {}

      // جـ. الاستماع اللحظي لتحديثات التطبيق عبر وثيقة sync_meta في فايربيز (صفر طلبات دورية للخادم)
      var hasPublishedSelf = false;
      var unsubSyncMeta = null;
      if (window.CloudSyncService && typeof window.CloudSyncService.watchSyncMeta === 'function') {
        unsubSyncMeta = window.CloudSyncService.watchSyncMeta(function(meta) {
          if (!meta || meta.fallback) return;

          // قراءة رسالة "ما الجديد" المعدّلة من المشرف من نفس مستند sync_meta (صفر قراءات إضافية على فايربيس وصفر استهلاك على فيرسيل)
          if (meta.releaseNoteJson && typeof meta.releaseNoteJson === "string") {
            try {
              var remoteNote = JSON.parse(meta.releaseNoteJson);
              if (remoteNote && typeof remoteNote === "object" && Array.isArray(remoteNote.items) && remoteNote.id) {
                window.__LATEST_RELEASE_NOTE = remoteNote;
                if (remoteNote.enabled === false) {
                  setUnseenReleases([]);
                } else {
                  var seenIdNow = localStorage.getItem(KEY_SEEN_RELEASE) || "";
                  if (remoteNote.id !== seenIdNow) {
                    setUnseenReleases([remoteNote]);
                  } else {
                    setUnseenReleases([]);
                  }
                }
              }
            } catch (rnErr) {}
          }

          var currentVer = (window.APP_CONFIG && window.APP_CONFIG.version) ? String(window.APP_CONFIG.version) : "";
          var currentBuild = (window.APP_CONFIG && window.APP_CONFIG.buildTime) ? String(window.APP_CONFIG.buildTime) : "";
          var localTs = parseVersionTs(currentVer, currentBuild);
          var remoteTs = parseVersionTs(meta.appVersion, meta.appBuildTime);

          if (remoteTs > localTs && localTs > 0) {
            handleUpdateFound();
          } else if (!hasPublishedSelf && localTs > remoteTs && localTs > 0) {
            // إذا كان المشرف نفسه فتح نسخة أحدث، يعتمدها تلقائياً في فايربيز لإبلاغ كافة الطلاب المفتوح عندهم التطبيق
            try {
              var rawUser = localStorage.getItem('counsel_current_user');
              var uObj = rawUser ? JSON.parse(rawUser) : null;
              if (uObj && uObj.role === 'admin' && typeof window.CloudSyncService.publishAppVersion === 'function') {
                hasPublishedSelf = true;
                window.CloudSyncService.publishAppVersion(currentVer, currentBuild);
              }
            } catch (eAdmin) {}
          }
        });
      }

      var onOpenEditor = function() {
        if (isAdminUser()) openNoteEditor(window.__LATEST_RELEASE_NOTE);
      };
      var onOpenWhatsNew = function() {
        var note = window.__LATEST_RELEASE_NOTE || (Array.isArray(window.APP_RELEASE_NOTES) && window.APP_RELEASE_NOTES[0]);
        if (note) {
          setIsEditingNote(false);
          setUnseenReleases([note]);
        }
      };
      window.addEventListener("counsel_open_release_note_editor", onOpenEditor);
      window.addEventListener("counsel_open_whats_new", onOpenWhatsNew);

      // فحص وحيد خفيف عند فتح التطبيق فقط (بدون مؤقت دوري أو استهلاك في الخلفية)
      var t1 = setTimeout(function() {
        checkOnceOnOpen();
      }, 2500);

      return function() {
        clearTimeout(t1);
        window.removeEventListener("counsel_open_release_note_editor", onOpenEditor);
        window.removeEventListener("counsel_open_whats_new", onOpenWhatsNew);
        if (typeof unsubSyncMeta === 'function') unsubSyncMeta();
      };
    }, []);

    // إخفاء رسالة «تم تحديث التطبيق» بعد 5 ثوانٍ فقط من انتهاء شاشة البداية حتى يراها المستخدم بوضوح
    React.useEffect(function() {
      if (!showUpdatedToast || showSplash) return;
      var toastTimer = setTimeout(function() {
        window.__pendingUpdatedToast = false;
        setShowUpdatedToast(false);
      }, 5000);
      return function() {
        clearTimeout(toastTimer);
      };
    }, [showUpdatedToast, showSplash]);

    // عرض واجهة المستخدم
    var h = React.createElement;

    // 1. شريط التأكيد العلوي الأنيق بعد التحديث (يظهر بعد انتهاء شاشة البداية)
    var renderUpdatedToast = function() {
      if (!showUpdatedToast || showSplash) return null;
      return h(
        "div",
        {
          className: "fixed top-3 inset-x-3 sm:inset-x-auto sm:right-6 sm:max-w-md z-[99999] pointer-events-auto transition-all transform animate-fade-in duration-300",
          role: "alert",
          dir: "rtl"
        },
        h(
          "div",
          {
            className: "flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-600/95 dark:bg-emerald-700/95 text-white shadow-xl backdrop-blur-md border border-emerald-400/30 text-sm font-medium font-cairo"
          },
          h(
            "div",
            { className: "flex items-center gap-2.5 min-w-0" },
            h("span", { className: "text-lg shrink-0" }, "✨"),
            h("span", { className: "truncate font-semibold" }, "تم تحديث التطبيق لأحدث نسخة")
          ),
          h(
            "button",
            {
              type: "button",
              onClick: function() {
                window.__pendingUpdatedToast = false;
                setShowUpdatedToast(false);
              },
              className: "shrink-0 p-1 rounded-lg text-emerald-100 hover:text-white hover:bg-emerald-500/30 transition-colors text-xs font-bold",
              title: "إغلاق"
            },
            "✕"
          )
        )
      );
    };

    // 2. بطاقة تنبيه التحديث العائمة أسفل الشاشة
    var renderUpdateCard = function() {
      if (!updateAvailable) return null;
      return h(
        "div",
        {
          className: "fixed bottom-4 inset-x-3 sm:inset-x-auto sm:right-6 sm:w-96 z-[99999] pointer-events-auto transition-all transform animate-bounce-in",
          role: "dialog",
          dir: "rtl"
        },
        h(
          "div",
          {
            className: "bg-slate-900/95 dark:bg-slate-900/95 text-white border border-slate-700 shadow-2xl rounded-2xl p-4 backdrop-blur-lg flex flex-col gap-3 font-cairo"
          },
          h(
            "div",
            { className: "flex items-start justify-between gap-3" },
            h(
              "div",
              { className: "flex items-center gap-2.5" },
              h(
                "div",
                { className: "w-9 h-9 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-lg shrink-0" },
                "🚀"
              ),
              h(
                "div",
                null,
                h("h4", { className: "font-bold text-sm text-slate-100" }, "تحديث جديد متوفر"),
                h("p", { className: "text-xs text-slate-400 mt-0.5 leading-relaxed" }, "تتوفر نسخة جديدة ومحسنة جاهزة للتثبيت فوراً.")
              )
            ),
            h(
              "button",
              {
                type: "button",
                onClick: function() { setUpdateAvailable(false); },
                className: "text-slate-400 hover:text-slate-200 text-xs p-1 rounded-md transition-colors",
                title: "إغلاق"
              },
              "✕"
            )
          ),
          h(
            "div",
            { className: "flex items-center justify-end gap-2 pt-1 border-t border-slate-800" },
            h(
              "button",
              {
                type: "button",
                onClick: function() { setUpdateAvailable(false); },
                className: "px-3 py-1.5 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              },
              "لاحقاً"
            ),
            h(
              "button",
              {
                type: "button",
                disabled: isUpdating,
                onClick: function() { applyUpdate(false); },
                className: "px-4 py-1.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 active:scale-95 text-white transition-all shadow-md shadow-blue-600/30 flex items-center gap-1.5"
              },
              isUpdating ? "جارِ التحديث..." : "تحديث الآن ⚡"
            )
          )
        )
      );
    };

    var renderWhatsNewModal = function() {
      var showNormal = !showSplash && Array.isArray(unseenReleases) && unseenReleases.length > 0;
      if (!isEditingNote && !showNormal) return null;
      var canAdminEdit = isAdminUser();
      return h(
        "div",
        {
          className: "fixed inset-0 z-[99998] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4",
          dir: "rtl",
          role: "dialog",
          "aria-modal": "true"
        },
        h(
          "div",
          {
            className: "w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden font-cairo max-h-[85vh] flex flex-col"
          },
          // ترويسة لطيفة
          h(
            "div",
            { className: "px-5 py-4 bg-gradient-to-l from-emerald-600 to-teal-700 text-white flex items-center justify-between gap-3 shrink-0" },
            h(
              "div",
              { className: "flex items-center gap-2.5" },
              h("span", { className: "text-xl" }, isEditingNote ? "✏️" : "✨"),
              h(
                "div",
                null,
                h("h3", { className: "text-sm sm:text-base font-black leading-tight" }, isEditingNote ? "تعديل رسالة ما الجديد" : ((unseenReleases[0] && unseenReleases[0].title) || "تم تحديث تطبيق رفيق المشورة")),
                h("p", { className: "text-[11px] text-emerald-100 mt-0.5" }, isEditingNote ? "تظهر للدارسين فور الحفظ بدون إعادة بناء التطبيق" : ((unseenReleases[0] && unseenReleases[0].date) || "أحدث المميزات والتحسينات"))
              )
            ),
            h(
              "div",
              { className: "flex items-center gap-1.5" },
              canAdminEdit && !isEditingNote && h(
                "button",
                {
                  type: "button",
                  onClick: function() { openNoteEditor(unseenReleases[0]); },
                  className: "px-2.5 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold transition-colors",
                  title: "تعديل الرسالة"
                },
                "✏️ تعديل"
              ),
              h(
                "button",
                {
                  type: "button",
                  onClick: function() {
                    if (isEditingNote && !showNormal) { setIsEditingNote(false); }
                    else if (isEditingNote) { setIsEditingNote(false); }
                    else { dismissWhatsNew(); }
                  },
                  className: "w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-sm transition-colors",
                  title: "إغلاق"
                },
                "✕"
              )
            )
          ),
          // محتوى المحرر للمشرف أو قائمة البنود للدارسين
          isEditingNote
            ? h(
              "div",
              { className: "p-5 space-y-3 overflow-y-auto flex-1 text-xs sm:text-sm" },
              h(
                "div",
                { className: "space-y-1" },
                h("label", { className: "block font-bold text-slate-700 dark:text-slate-200 text-xs" }, "عنوان الرسالة"),
                h("input", {
                  type: "text",
                  value: editTitle,
                  onChange: function(e) { setEditTitle(e.target.value); },
                  className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                })
              ),
              h(
                "div",
                { className: "space-y-1" },
                h("label", { className: "block font-bold text-slate-700 dark:text-slate-200 text-xs" }, "التاريخ الظاهر"),
                h("input", {
                  type: "text",
                  value: editDate,
                  onChange: function(e) { setEditDate(e.target.value); },
                  className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                })
              ),
              h(
                "div",
                { className: "space-y-1" },
                h("label", { className: "block font-bold text-slate-700 dark:text-slate-200 text-xs" }, "البنود (بند واحد في كل سطر)"),
                h("textarea", {
                  rows: 6,
                  value: editItemsText,
                  onChange: function(e) { setEditItemsText(e.target.value); },
                  placeholder: "اكتب كل تعديل في سطر منفصل...",
                  className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500 leading-relaxed"
                })
              ),
              h(
                "label",
                { className: "flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer pt-1" },
                h("input", {
                  type: "checkbox",
                  checked: editRepublish,
                  onChange: function(e) { setEditRepublish(e.target.checked); },
                  className: "accent-emerald-600"
                }),
                "إظهار الرسالة مجدداً لجميع الدارسين (حتى من أغلقها سابقاً)"
              ),
              editMsg && h("p", { className: "text-xs font-bold text-rose-600 dark:text-rose-400" }, editMsg)
            )
            : h(
              "div",
              { className: "p-5 space-y-4 overflow-y-auto flex-1" },
              unseenReleases.map(function(rel, rIdx) {
                return h(
                  "div",
                  { key: rel.id || rIdx, className: "space-y-2.5" },
                  unseenReleases.length > 1 && h(
                    "div",
                    { className: "text-[11px] font-black text-emerald-700 dark:text-emerald-400" },
                    (rel.title || "تحديث") + (rel.date ? (" — " + rel.date) : "")
                  ),
                  h(
                    "ol",
                    { className: "space-y-2.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100 font-semibold leading-relaxed" },
                    (rel.items || []).map(function(txt, i) {
                      return h(
                        "li",
                        { key: i, className: "flex items-start gap-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-3" },
                        h(
                          "span",
                          { className: "w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5" },
                          String(i + 1)
                        ),
                        h("span", { className: "flex-1" }, txt)
                      );
                    })
                  )
                );
              })
            ),
          // أزرار أسفل النافذة
          h(
            "div",
            { className: "px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0" },
            isEditingNote
              ? h(
                React.Fragment,
                null,
                h(
                  "button",
                  {
                    type: "button",
                    onClick: function() { setIsEditingNote(false); },
                    className: "px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                  },
                  "إلغاء"
                ),
                h(
                  "button",
                  {
                    type: "button",
                    disabled: editSaving,
                    onClick: handleSaveReleaseNote,
                    className: "px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-black shadow-md shadow-emerald-600/20 transition-all"
                  },
                  editSaving ? "جاري الحفظ..." : "حفظ ونشر"
                )
              )
              : h(
                "button",
                {
                  type: "button",
                  onClick: dismissWhatsNew,
                  className: "w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-sm font-black shadow-md shadow-emerald-600/20 transition-all"
                },
                "حسناً، فهمت"
              )
          )
        )
      );
    };

    var hasWhatsNew = isEditingNote || (!showSplash && Array.isArray(unseenReleases) && unseenReleases.length > 0);
    return h(
      React.Fragment,
      null,
      !hasWhatsNew && renderUpdatedToast(),
      renderWhatsNewModal(),
      renderUpdateCard()
    );
  };
})();
