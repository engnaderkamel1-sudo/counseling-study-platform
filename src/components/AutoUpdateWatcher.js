// مكون مراقبة التحديثات التلقائية وفحص الإصدارات الجديدة
(function() {
  // تسجيل توقيت فتح التطبيق لأول مرة لحساب مهلة الـ 8 ثوانٍ
  if (!window.__appLoadTime) {
    window.__appLoadTime = Date.now();
  }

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

        // تفريغ ذاكرة الكاش بالكامل للمتصفح
        if (window.caches && caches.keys) {
          caches.keys().then(function(keys) {
            return Promise.all(
              keys.map(function(k) { return caches.delete(k); })
            );
          }).catch(function(e) {
            console.warn("[AutoUpdate] Cache clear error:", e);
          }).finally(function() {
            proceedRedirect();
          });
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

    // 3. التحقق من توفر تحديث عند الخادم
    var checkForUpdate = function() {
      if (updateAvailable || isUpdating) return;

      var current = getLocalFingerprint();
      var checkUrl = '/?_updateCheck=' + Date.now();

      fetch(checkUrl, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache'
        }
      })
      .then(function(res) {
        if (!res.ok) throw new Error("Network response not ok");
        return res.text();
      })
      .then(function(htmlText) {
        if (!htmlText) return;

        var hasUpdate = false;

        if (current.type === "assets") {
          var jsMatch = htmlText.match(/<script[^>]+src=["']([^"']*assets\/[^"']+)["']/i);
          var cssMatch = htmlText.match(/<link[^>]+href=["']([^"']*assets\/[^"']+)["']/i);
          var remoteJs = jsMatch ? jsMatch[1] : "";
          var remoteCss = cssMatch ? cssMatch[1] : "";
          var remoteSrc = (remoteJs + "|" + remoteCss).trim();

          if (remoteSrc && remoteSrc.indexOf("assets/") !== -1 && remoteSrc !== current.val) {
            hasUpdate = true;
          }
        } else {
          var verMatch = htmlText.match(/version:\s*["']([^"']+)["']/);
          var remoteVer = verMatch ? verMatch[1] : "";
          var buildTimeMatch = htmlText.match(/buildTime:\s*["']([^"']+)["']/);
          var remoteBuildTime = buildTimeMatch ? buildTimeMatch[1] : "";
          var remoteVal = (remoteVer + "|" + remoteBuildTime).trim();

          if (remoteVal && remoteVal !== "|" && remoteVal !== current.val) {
            hasUpdate = true;
          }
        }

        // فحص مكمل لملف الإصدار
        if (!hasUpdate) {
          fetch('/version.json?_t=' + Date.now(), {
            cache: 'no-store',
            headers: { 'Cache-Control': 'no-cache' }
          })
          .then(function(vRes) {
            if (vRes.ok) return vRes.json();
            return null;
          })
          .then(function(vData) {
            if (vData && vData.version) {
              var currentVer = window.APP_CONFIG && window.APP_CONFIG.version ? window.APP_CONFIG.version : "";
              if (currentVer && vData.version !== currentVer) {
                handleUpdateFound();
              }
            }
          })
          .catch(function() {});
        } else {
          handleUpdateFound();
        }
      })
      .catch(function(err) {
        console.debug("[AutoUpdate] Check skipped:", err);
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

      // جـ. جدولة فحوصات الخادم
      // 1) فحص فوري بعد 500 مللي ثانية
      var t1 = setTimeout(function() {
        checkForUpdate();
      }, 500);

      // 2) فحص متابعة بعد 30 ثانية
      var t2 = setTimeout(function() {
        checkForUpdate();
      }, 30000);

      // 3) فحص دوري كل 30 ثانية
      var interval = setInterval(function() {
        checkForUpdate();
      }, 30000);

      // 4) فحص فوري عند عودة المستخدم للتطبيق
      var handleVisibilityChange = function() {
        if (document.visibilityState === 'visible') {
          checkForUpdate();
        }
      };
      var handleFocus = function() {
        checkForUpdate();
      };

      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('focus', handleFocus);

      return function() {
        clearTimeout(t1);
        clearTimeout(t2);
        clearInterval(interval);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('focus', handleFocus);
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

    return h(
      React.Fragment,
      null,
      renderUpdatedToast(),
      renderUpdateCard()
    );
  };
})();
