// خدمة المزامنة السحابية اللحظية مع فايربيز
window.CloudSyncService = {
  // ==========================================
  // منظومة مزامنة الإصدار الذكية (تخفيض القراءات 95%+)
  // ==========================================
  _syncMetaListeners: [],
  _syncMetaLastData: null,
  _syncMetaStarted: false,
  _syncMetaUnsub: null,

  // رفع رقم إصدار المحاضرات أو الكتب في مستند الإعدادات الخفيف بعد أي حفظ أو حذف
  bumpSyncVersion: function(target) {
    if (!window.db) return Promise.resolve();
    var ver = Date.now();
    var payload = { updatedAt: new Date().toISOString() };
    if (target === "lectures" || target === "both") payload.lecturesVersion = ver;
    if (target === "books" || target === "both") payload.booksVersion = ver;
    try {
      return window.db.collection("settings").doc("sync_meta").set(payload, { merge: true }).catch(function(err) {
        console.warn("bumpSyncVersion notice:", err);
      });
    } catch (e) {
      return Promise.resolve();
    }
  },

  // نشر رقم إصدار التطبيق الحالي في مستند sync_meta لإبلاغ كافة المتصفحات المفتوحة لحظياً عبر فايربيز
  publishAppVersion: function(version, buildTime) {
    if (!version) return Promise.resolve(false);
    var nowIso = new Date().toISOString();
    var verStr = String(version);
    var buildStr = String(buildTime || "");
    var sendRestPatch = function() {
      var apiKey = (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) || "";
      var patchUrl = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/settings/sync_meta?key=" +
        apiKey + "&updateMask.fieldPaths=appVersion&updateMask.fieldPaths=appBuildTime&updateMask.fieldPaths=appUpdatedAt";
      return fetch(patchUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            appVersion: { stringValue: verStr },
            appBuildTime: { stringValue: buildStr },
            appUpdatedAt: { stringValue: nowIso }
          }
        })
      }).then(function(res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return true;
      });
    };

    if (window.db) {
      try {
        return window.db.collection("settings").doc("sync_meta").set({
          appVersion: verStr,
          appBuildTime: buildStr,
          appUpdatedAt: nowIso
        }, { merge: true }).then(function() {
          return true;
        }).catch(function(err) {
          console.warn("publishAppVersion SDK notice, trying REST:", err);
          return sendRestPatch();
        });
      } catch (e) {
        return sendRestPatch().catch(function() { return false; });
      }
    }
    return sendRestPatch().catch(function(err) {
      console.warn("publishAppVersion REST notice:", err);
      return false;
    });
  },

  // حفظ رسالة "ما الجديد" داخل نفس مستند sync_meta الحالي (صفر قراءات إضافية على فايربيس وصفر استهلاك على فيرسيل)
  saveReleaseNote: function(noteObj) {
    if (!noteObj || typeof noteObj !== "object") return Promise.reject(new Error("بيانات الرسالة غير صالحة."));
    var jsonStr = JSON.stringify(noteObj);
    if (jsonStr.length > 6000) return Promise.reject(new Error("نص الرسالة طويل جداً."));
    var apiKey = (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) || "";
    var patchUrl = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/settings/sync_meta?updateMask.fieldPaths=releaseNoteJson" +
      (apiKey ? ("&key=" + apiKey) : "");
    return fetch(patchUrl, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: {
          releaseNoteJson: { stringValue: jsonStr }
        }
      })
    }).then(function(res) {
      if (!res || !res.ok) throw new Error("تعذر حفظ الرسالة في السحابة.");
      return noteObj;
    }).catch(function(err) {
      if (window.db) {
        return window.db.collection("settings").doc("sync_meta").set({
          releaseNoteJson: jsonStr
        }, { merge: true }).then(function() { return noteObj; });
      }
      throw err;
    });
  },

  // مراقب مشترك وحيد لمستند الإصدار يخدم المحاضرات والكتب وتحديثات التطبيق معاً بأقل استهلاك ممكن
  watchSyncMeta: function(callback) {
    var self = this;
    if (typeof callback !== "function") return function() {};
    self._syncMetaListeners.push(callback);
    if (self._syncMetaLastData) {
      try { callback(self._syncMetaLastData); } catch (eCb) {}
    }

    if (!self._syncMetaStarted) {
      self._syncMetaStarted = true;
      var lastSig = "";

      var deliverMeta = function(rawMeta) {
        var meta = rawMeta || {};
        var normalized = {
          lecturesVersion: Number(meta.lecturesVersion || 1),
          booksVersion: Number(meta.booksVersion || 1),
          appVersion: String(meta.appVersion || ""),
          appBuildTime: String(meta.appBuildTime || ""),
          releaseNoteJson: String(meta.releaseNoteJson || ""),
          fallback: !!meta.fallback
        };
        var sig = normalized.lecturesVersion + "|" + normalized.booksVersion + "|" + normalized.appVersion + "|" + normalized.appBuildTime + "|" + normalized.releaseNoteJson + "|" + (normalized.fallback ? "1" : "0");
        if (sig === lastSig && self._syncMetaLastData) return;
        lastSig = sig;
        self._syncMetaLastData = normalized;
        self._syncMetaListeners.slice().forEach(function(fn) {
          try { fn(normalized); } catch (eFn) {}
        });
      };

      // 1. قراءة أولية فورية عبر REST API لسرعة الاستجابة على الموبايل والوضع المتخفي
      (function fetchMetaRest() {
        var controller = (typeof AbortController !== "undefined") ? new AbortController() : null;
        var timeoutId = controller ? setTimeout(function() { controller.abort(); }, 10000) : null;
        var apiKey = (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) || "";
        var metaUrl = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/settings/sync_meta?key=" + apiKey;
        var opts = { cache: "no-store", headers: { "Cache-Control": "no-cache", "Pragma": "no-cache" } };
        if (controller) opts.signal = controller.signal;

        fetch(metaUrl, opts)
          .then(function(res) {
            if (timeoutId) clearTimeout(timeoutId);
            if (res.status === 404) return { __notFound: true };
            if (!res.ok) throw new Error("HTTP " + res.status);
            return res.json();
          })
          .then(function(doc) {
            if (doc && doc.__notFound) {
              deliverMeta({ lecturesVersion: 1, booksVersion: 1 });
              return;
            }
            var parsed = self.parseFirestoreDoc(doc);
            deliverMeta(parsed);
          })
          .catch(function() {
            if (timeoutId) clearTimeout(timeoutId);
            if (!self._syncMetaLastData) {
              deliverMeta({ lecturesVersion: -1, booksVersion: -1, fallback: true });
            }
          });
      })();

      // 2. مستمع لحظي خفيف على نفس المستند الوحيد لإيصال أي جديد فوراً للدارسين
      var setupMetaRealtime = function() {
        if (!window.db) return;
        try {
          self._syncMetaUnsub = window.db.collection("settings").doc("sync_meta").onSnapshot(function(doc) {
            if (doc && doc.exists) {
              deliverMeta(doc.data());
            } else {
              deliverMeta({ lecturesVersion: 1, booksVersion: 1 });
            }
          }, function(err) {
            console.warn("sync_meta listener notice:", err);
          });
        } catch (eRt) {}
      };

      if (window.db) {
        setupMetaRealtime();
      } else {
        var waitTimer = setInterval(function() {
          if (window.db) {
            clearInterval(waitTimer);
            setupMetaRealtime();
          }
        }, 500);
        setTimeout(function() { clearInterval(waitTimer); }, 10000);
      }
    }

    return function() {
      self._syncMetaListeners = self._syncMetaListeners.filter(function(fn) { return fn !== callback; });
    };
  },

  // الاشتراك الذكي في المحاضرات: يعتمد على ورقة الإصدار ولا يسحب المجموعة إلا عند التغيير أو انتهاء الصلاحية
  subscribeLectures: function(onUpdate) {
    var self = this;
    var hasDelivered = false;
    var lastAppliedVer = null;
    var isFetching = false;
    var CACHE_VER_KEY = "counsel_sync_ver_lectures";
    var CACHE_TIME_KEY = "counsel_sync_fetched_at_lectures";
    var MAX_CACHE_AGE_MS = 12 * 60 * 60 * 1000;

    var handleUpdate = function(list, isFinalCloudSnapshot) {
      if (!list || !Array.isArray(list) || list.length === 0) return;
      var finalList = (typeof window.mergeWithDefaultLectures === "function")
        ? window.mergeWithDefaultLectures(list, { isCloudSnapshot: isFinalCloudSnapshot !== false })
        : list;
      hasDelivered = true;
      if (typeof onUpdate === "function") {
        onUpdate(finalList);
      }
    };

    var saveSyncMetaLocal = function(ver) {
      if (!ver || ver <= 0) return;
      try {
        localStorage.setItem(CACHE_VER_KEY, String(ver));
        localStorage.setItem(CACHE_TIME_KEY, String(Date.now()));
      } catch (eStore) {}
    };

    // جلب المحاضرات من فايربيز عبر REST API مع ترقيم الصفحات (وملاذ SDK عند تعذر الشبكة)
    var fetchRestLectures = function(retryCount, targetVer) {
      if (isFetching && (retryCount || 0) === 0) return;
      isFetching = true;
      var fetchOpts = {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache", "Pragma": "no-cache" }
      };
      var apiKey = (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) || "";
      var baseUrl = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/lectures?key=" + apiKey + "&pageSize=100";

      var allDocs = [];
      var fetchPage = function(pageToken) {
        var controller = (typeof AbortController !== "undefined") ? new AbortController() : null;
        var timeoutId = controller ? setTimeout(function() { controller.abort(); }, 20000) : null;
        var pageOpts = Object.assign({}, fetchOpts);
        if (controller) pageOpts.signal = controller.signal;
        var pageUrl = pageToken ? (baseUrl + "&pageToken=" + encodeURIComponent(pageToken)) : baseUrl;

        return fetch(pageUrl, pageOpts)
          .then(function(res) {
            if (timeoutId) clearTimeout(timeoutId);
            if (!res.ok) throw new Error("HTTP " + res.status);
            return res.json();
          })
          .then(function(data) {
            if (data && Array.isArray(data.documents) && data.documents.length > 0) {
              allDocs = allDocs.concat(data.documents);
              var partialList = allDocs.map(function(d) { return self.parseFirestoreDoc(d); }).filter(function(l) { return !l.isDeleted; });
              if (partialList.length > 0) {
                handleUpdate(partialList, !data.nextPageToken);
              }
            }
            if (data && data.nextPageToken) {
              return fetchPage(data.nextPageToken);
            }
            return allDocs;
          })
          .catch(function(errPage) {
            if (timeoutId) clearTimeout(timeoutId);
            throw errPage;
          });
      };

      fetchPage(null)
        .then(function() {
          isFetching = false;
          if (targetVer && targetVer > 0) {
            lastAppliedVer = targetVer;
            saveSyncMetaLocal(targetVer);
          }
        })
        .catch(function(errRest) {
          console.warn("Direct REST lectures fetch notice:", errRest && errRest.message);
          if (!hasDelivered && (retryCount || 0) < 2) {
            setTimeout(function() { fetchRestLectures((retryCount || 0) + 1, targetVer); }, 1500);
          } else {
            isFetching = false;
            if (!hasDelivered && window.db) {
              window.db.collection("lectures").get().then(function(snapshot) {
                var list = [];
                snapshot.forEach(function(doc) {
                  var item = Object.assign({ id: doc.id }, doc.data());
                  if (!item.isDeleted) list.push(item);
                });
                handleUpdate(list);
                if (targetVer && targetVer > 0) {
                  lastAppliedVer = targetVer;
                  saveSyncMetaLocal(targetVer);
                }
              }).catch(function() {});
            }
          }
        });
    };

    var unsubMeta = self.watchSyncMeta(function(meta) {
      var serverVer = meta.lecturesVersion;
      if (!meta.fallback && lastAppliedVer === serverVer) return;

      var localVer = 0;
      var localAt = 0;
      var localList = [];
      var currentAppVer = (window.APP_CONFIG && window.APP_CONFIG.version) || "";
      var cachedAppVer = "";
      try {
        localVer = Number(localStorage.getItem(CACHE_VER_KEY) || 0);
        localAt = Number(localStorage.getItem(CACHE_TIME_KEY) || 0);
        var storageKey = (window.APP_CONFIG && window.APP_CONFIG.storageKeys && window.APP_CONFIG.storageKeys.lectures) || "counsel_lectures_data_v9";
        localList = (window.APP_UTILS && window.APP_UTILS.getLocal) ? window.APP_UTILS.getLocal(storageKey, []) : [];
        cachedAppVer = (window.APP_UTILS && window.APP_UTILS.getLocal) ? window.APP_UTILS.getLocal(storageKey + "_ver", "") : "";
      } catch (eRead) {}

      var versionMatches = !currentAppVer || cachedAppVer === currentAppVer;
      var cacheFresh = versionMatches && Array.isArray(localList) && localList.length > 0 && localVer > 0 && (Date.now() - localAt < MAX_CACHE_AGE_MS);
      if (!meta.fallback && cacheFresh && serverVer === localVer) {
        lastAppliedVer = serverVer;
        handleUpdate(localList, true);
        return;
      }

      fetchRestLectures(0, meta.fallback ? 0 : serverVer);
    });

    return function() {
      if (typeof unsubMeta === "function") unsubMeta();
    };
  },

  // جلب مستند محاضرة واحدة مباشرة من فايربيز لضمان اكتمال التفريغ والبيانات فوراً
  fetchLectureById: async function(lectureId) {
    if (!lectureId) return null;
    var self = this;
    try {
      if (window.db) {
        var snap = await window.db.collection("lectures").doc(lectureId).get();
        if (snap && snap.exists) {
          return Object.assign({ id: snap.id }, snap.data());
        }
      }
    } catch (eDb) {}
    try {
      var apiKey = (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) || "";
      var url = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/lectures/" + encodeURIComponent(lectureId) + "?key=" + apiKey;
      var resp = await fetch(url, { cache: "no-store" });
      if (resp.ok) {
        var doc = await resp.json();
        return self.parseFirestoreDoc(doc);
      }
    } catch (eRest) {}
    return null;
  },

  // كاش داخلي للجلسة لحزم المحاضرات المحمّلة من Google Drive
  _driveBundleCache: {},
  _driveReadScriptUrl: "https://script.google.com/macros/s/AKfycbxhdl_hk5vB7NLLL7zdPmVXlwvAOiZYVLsrk5T73UdJpJJM9JpU74p0DexpSch7gI4I/exec",

  _encodeUtf8Base64: function(str) {
    if (typeof TextEncoder !== "undefined") {
      var bytes = new TextEncoder().encode(str);
      var bin = "";
      var chunk = 0x8000;
      for (var i = 0; i < bytes.length; i += chunk) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      return btoa(bin);
    }
    return btoa(unescape(encodeURIComponent(str)));
  },

  _decodeUtf8Base64: function(b64) {
    var bin = atob(b64);
    if (typeof TextDecoder !== "undefined") {
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder("utf-8").decode(bytes);
    }
    return decodeURIComponent(escape(bin));
  },

  // رفع حزمة المحاضرة الكاملة (التفريغ + الملخص + الرسومات + الكويز) إلى Google Drive وتقليل استهلاك Firebase
  uploadLectureBundleToDrive: async function(lecture) {
    var cfg = window.APP_CONFIG || {};
    var utils = window.APP_UTILS || {};
    var endpoint = cfg.driveUploadEndpoint;
    if (!endpoint || typeof utils._postDriveJson !== "function" || !lecture) {
      throw new Error("Drive upload endpoint unavailable");
    }

    var docId = lecture.id || ("lec-" + Date.now());
    var sd = lecture.summaryData || null;
    if (!sd && lecture.summaryDataJson) {
      try { sd = typeof lecture.summaryDataJson === "string" ? JSON.parse(lecture.summaryDataJson) : lecture.summaryDataJson; } catch (e) {}
    }
    var vd = lecture.visualsData || null;
    if (!vd && lecture.visualsDataJson) {
      try { vd = typeof lecture.visualsDataJson === "string" ? JSON.parse(lecture.visualsDataJson) : lecture.visualsDataJson; } catch (e) {}
    }
    var tx = (lecture.transcript || lecture.transcriptText || "").trim();
    var ws = (lecture.writtenSummary || "").trim();
    var qq = Array.isArray(lecture.quizQuestions) ? lecture.quizQuestions : [];
    var nowTs = Math.floor(Date.now() / 1000);

    var bundle = {
      id: docId,
      title: lecture.title || "",
      date: lecture.date || "",
      subject: lecture.subject || "",
      speaker: lecture.speaker || "",
      transcript: tx,
      writtenSummary: ws,
      summaryData: sd,
      visualsData: vd,
      quizQuestions: qq,
      publishStatus: lecture.publishStatus || {},
      contentDriveUpdatedAt: nowTs
    };

    var jsonStr = JSON.stringify(bundle);
    var b64 = this._encodeUtf8Base64(jsonStr);
    var folderName = lecture.driveFolderName || ((lecture.orderIndex ? String(lecture.orderIndex).padStart(2, "0") + " - " : "") + (lecture.title || docId)).replace(/[\\/:*?"<>|]/g, " ").trim();
    var res = await utils._postDriveJson(endpoint, {
      fileName: "04_بيانات_المنصة_" + docId + ".json",
      mimeType: "application/json",
      base64Data: b64,
      parentFolderId: "15c7wHS9H4CymMD8egGj-8c223bKgKi-w",
      folderName: folderName,
      targetFolderId: lecture.driveFolderId || "",
      existingFileId: lecture.contentDriveFileId || "",
      moveToFolder: true
    }, 180000);

    if (!res || res.status !== "success" || (!res.fileId && !res.fileUrl)) {
      throw new Error((res && res.message) || "تعذر حفظ حزمة المحاضرة على Google Drive");
    }

    var fileId = res.fileId || (utils.extractDriveId ? utils.extractDriveId(res.fileUrl) : "");
    var fileUrl = res.fileUrl || ("https://drive.google.com/file/d/" + fileId + "/view");
    var secCount = (sd && Array.isArray(sd.sections)) ? sd.sections.length : 0;
    var chartCount = (vd && Array.isArray(vd.charts)) ? vd.charts.length : 0;

    if (fileId) {
      this._driveBundleCache[fileId] = bundle;
    }

    var targetFolderId = res.folderId || lecture.driveFolderId || "";
    var targetFolderName = res.folderName || folderName;

    // مزامنة ملفات القراءة والطباعة (رابط الفيديو، الملخص، التفريغ، الكويز) تلقائياً داخل مجلد المحاضرة
    if (targetFolderId) {
      try {
        await this._syncReadableFilesToDrive(endpoint, targetFolderId, lecture, bundle, targetFolderName);
      } catch (readableErr) {
        console.warn("Readable Drive docs sync skipped or failed cleanly:", readableErr);
      }
    }

    return {
      contentDriveFileId: fileId,
      contentDriveUrl: fileUrl,
      contentDriveUpdatedAt: nowTs,
      driveFolderId: targetFolderId,
      driveFolderName: targetFolderName,
      hasTranscript: tx.length >= 100,
      transcriptLength: tx.length,
      summarySectionsCount: secCount,
      visualsChartsCount: chartCount,
      quizCount: qq.length
    };
  },

  _escHtml: function(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  },

  _buildReadableFilesPayload: function(lecture, bundle, folderName) {
    var esc = this._escHtml;
    var title = lecture.title || folderName || "";
    var inst = lecture.instructor || lecture.speaker || "";
    var dt = lecture.date || "";
    var mediaUrl = lecture.mediaUrl || lecture.youtubeUrl || "";
    var handoutsArr = Array.isArray(lecture.handouts) ? lecture.handouts.filter(function(h) { return h && h.url && String(h.url).trim(); }) : [];
    var handoutUrl = lecture.handoutUrl || (handoutsArr[0] && handoutsArr[0].url) || "";
    var cssBase = "@page{size:A4;margin:14mm;}body{font-family:'Segoe UI',Tahoma,Arial,sans-serif;direction:rtl;text-align:right;color:#1e293b;line-height:1.75;font-size:13px;}h1{color:#1d4ed8;font-size:18px;}h2{color:#1d4ed8;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin-top:16px;font-size:15px;}table{width:100%;border-collapse:collapse;margin:8px 0;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:right;}th{background:#eff6ff;}.card{background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:10px;margin:10px 0;}blockquote{background:#fffbeb;border-right:3px solid #d97706;padding:6px 10px;margin:6px 0;}";

    var out = {};
    if (mediaUrl || handoutUrl || title) {
      var vRows = "<tr><th>عنوان المحاضرة</th><td>" + esc(title) + "</td></tr>";
      if (inst) vRows += "<tr><th>المحاضر</th><td>" + esc(inst) + "</td></tr>";
      if (dt) vRows += "<tr><th>التاريخ</th><td>" + esc(dt) + "</td></tr>";
      if (mediaUrl) vRows += "<tr><th>رابط فيديو المحاضرة</th><td><a href=\"" + esc(mediaUrl) + "\">" + esc(mediaUrl) + "</a></td></tr>";
      if (handoutUrl) vRows += "<tr><th>ملف العرض / الملازم</th><td><a href=\"" + esc(handoutUrl) + "\">" + esc(handoutUrl) + "</a></td></tr>";
      out.videoHtml = "<!DOCTYPE html><html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\"><style>" + cssBase + "</style></head><body><h1>بيانات ورابط الفيديو: " + esc(folderName) + "</h1><table>" + vRows + "</table></body></html>";
    }

    var sd = bundle && bundle.summaryData;
    var wsText = (bundle && bundle.writtenSummary ? String(bundle.writtenSummary) : "").trim();
    if (sd && Array.isArray(sd.sections) && sd.sections.length > 0) {
      var sh = ["<!DOCTYPE html><html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\"><style>" + cssBase + "</style></head><body>"];
      sh.push("<h1>الملخص التفصيلي: " + esc(folderName) + "</h1>");
      if (sd.overview) sh.push("<h2>نظرة عامة</h2><p>" + esc(sd.overview) + "</p>");
      if (Array.isArray(sd.learningObjectives) && sd.learningObjectives.length) {
        sh.push("<div class=\"card\"><h2>الأهداف التعليمية</h2><ul>");
        for (var loi = 0; loi < sd.learningObjectives.length; loi++) sh.push("<li>" + esc(sd.learningObjectives[loi]) + "</li>");
        sh.push("</ul></div>");
      }
      for (var i = 0; i < sd.sections.length; i++) {
        var sec = sd.sections[i];
        sh.push("<h2>" + (i + 1) + ". " + esc(sec.title || "") + "</h2>");
        if (sec.content && String(sec.content).trim()) {
          var cLines = String(sec.content).split(/\r?\n/);
          for (var cli = 0; cli < cLines.length; cli++) {
            if (cLines[cli].trim()) sh.push("<p>" + esc(cLines[cli].trim()) + "</p>");
          }
        }
        if (Array.isArray(sec.paragraphs)) {
          for (var pi = 0; pi < sec.paragraphs.length; pi++) sh.push("<p>" + esc(sec.paragraphs[pi]) + "</p>");
        }
        var pts = Array.isArray(sec.keyPoints) && sec.keyPoints.length ? sec.keyPoints : (Array.isArray(sec.points) ? sec.points : []);
        if (pts.length) {
          sh.push("<ul>");
          for (var pti = 0; pti < pts.length; pti++) {
            var pt = pts[pti];
            if (pt && typeof pt === "object") sh.push("<li><b>" + esc(pt.label || "") + ":</b> " + esc(pt.detail || "") + "</li>");
            else sh.push("<li>" + esc(pt) + "</li>");
          }
          sh.push("</ul>");
        }
        if (sec.quote) sh.push("<blockquote>«" + esc(sec.quote) + "»</blockquote>");
      }
      var tks = Array.isArray(sd.keyTakeaways) && sd.keyTakeaways.length ? sd.keyTakeaways : (Array.isArray(sd.takeaways) ? sd.takeaways : []);
      if (tks.length) {
        sh.push("<div class=\"card\"><h2>أبرز الخلاصات العملية</h2><ul>");
        for (var ti = 0; ti < tks.length; ti++) sh.push("<li>" + esc(tks[ti]) + "</li>");
        sh.push("</ul></div>");
      }
      if (Array.isArray(sd.glossary) && sd.glossary.length) {
        sh.push("<div class=\"card\"><h2>معجم المصطلحات</h2><ul>");
        for (var gi = 0; gi < sd.glossary.length; gi++) {
          var gl = sd.glossary[gi];
          if (gl && typeof gl === "object") sh.push("<li><b>" + esc(gl.term || "") + ":</b> " + esc(gl.definition || "") + "</li>");
        }
        sh.push("</ul></div>");
      }
      sh.push("</body></html>");
      out.summaryHtml = sh.join("");
    } else if (wsText.length > 30) {
      var wLines = wsText.split(/\r?\n/);
      var wh = ["<!DOCTYPE html><html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\"><style>" + cssBase + "</style></head><body><h1>الملخص التفصيلي: " + esc(folderName) + "</h1>"];
      for (var wli = 0; wli < wLines.length; wli++) {
        var wln = wLines[wli].trim();
        if (wln) wh.push("<p style=\"margin:5px 0;\">" + esc(wln) + "</p>");
      }
      wh.push("</body></html>");
      out.summaryHtml = wh.join("");
    }

    var tx = (bundle && bundle.transcript) || "";
    if (tx.trim().length >= 100) {
      var lines = tx.split(/\r?\n/);
      var th = ["<!DOCTYPE html><html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\"><style>" + cssBase + "</style></head><body><h1>التفريغ النصي الكامل: " + esc(folderName) + "</h1>"];
      for (var li = 0; li < lines.length; li++) {
        var ln = lines[li].trim();
        if (ln) th.push("<p style=\"margin:5px 0;\">" + esc(ln) + "</p>");
      }
      th.push("</body></html>");
      out.transcriptHtml = th.join("");
    }

    var qq = (bundle && Array.isArray(bundle.quizQuestions)) ? bundle.quizQuestions : [];
    if (qq.length > 0) {
      var qh = ["<!DOCTYPE html><html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\"><style>" + cssBase + "</style></head><body><h1>الكويز والإجابات الموثقة: " + esc(folderName) + "</h1>"];
      for (var qi = 0; qi < qq.length; qi++) {
        var q = qq[qi];
        var ans = typeof q.correctAnswerIndex === "number"
          ? q.correctAnswerIndex
          : (typeof q.correctIndex === "number" ? q.correctIndex : q.correctAnswer);
        qh.push("<div class=\"card\"><p><b>سؤال " + (qi + 1) + ": " + esc(q.question || "") + "</b></p><ol>");
        var opts = Array.isArray(q.options) ? q.options : [];
        for (var oi = 0; oi < opts.length; oi++) {
          if (oi === ans) qh.push("<li style=\"font-weight:bold;color:#047857;\">" + esc(opts[oi]) + " ✓ الإجابة الصحيحة</li>");
          else qh.push("<li>" + esc(opts[oi]) + "</li>");
        }
        qh.push("</ol>");
        if (q.explanation) qh.push("<p><b>الشرح والتعليل:</b> " + esc(q.explanation) + "</p>");
        if (q.sourceQuote) qh.push("<blockquote><b>الاقتباس الموثق:</b> «" + esc(q.sourceQuote) + "»</blockquote>");
        qh.push("</div>");
      }
      qh.push("</body></html>");
      out.quizHtml = qh.join("");
    }
    return out;
  },

  _syncReadableFilesToDrive: async function(endpoint, folderId, lecture, bundle, folderName) {
    var utils = window.APP_UTILS || {};
    if (typeof utils._postDriveJson !== "function") return null;
    var docs = this._buildReadableFilesPayload(lecture, bundle, folderName);
    if (!docs.videoHtml && !docs.summaryHtml && !docs.transcriptHtml && !docs.quizHtml) return null;
    var payload = {
      action: "syncLectureReadableFiles",
      folderId: folderId,
      archiveFolderId: "1kJlen1rBtfHrrqC6IMM0PKpwvUiUshWC"
    };
    if (docs.videoHtml) payload.videoHtmlBase64 = this._encodeUtf8Base64(docs.videoHtml);
    if (docs.summaryHtml) payload.summaryHtmlBase64 = this._encodeUtf8Base64(docs.summaryHtml);
    if (docs.transcriptHtml) payload.transcriptHtmlBase64 = this._encodeUtf8Base64(docs.transcriptHtml);
    if (docs.quizHtml) payload.quizHtmlBase64 = this._encodeUtf8Base64(docs.quizHtml);
    return await utils._postDriveJson(endpoint, payload, 180000);
  },

  // جلب حزمة المحاضرة الكاملة من Google Drive مع كاش فوري للجلسة (مباشرة عبر Apps Script أولاً لتوفير استهلاك الخادم)
  fetchLectureBundleFromDrive: async function(lectureOrFileId) {
    var utils = window.APP_UTILS || {};
    var fileId = typeof lectureOrFileId === "string"
      ? lectureOrFileId
      : ((lectureOrFileId && lectureOrFileId.contentDriveFileId) ||
         (lectureOrFileId && lectureOrFileId.contentDriveUrl && utils.extractDriveId ? utils.extractDriveId(lectureOrFileId.contentDriveUrl) : ""));
    if (!fileId) return null;
    if (this._driveBundleCache[fileId]) return this._driveBundleCache[fileId];

    // 1. البوابة الرسمية عبر Google Apps Script أولاً (تقرأ ملفات الدرايف مباشرة بدون المرور على خادم الاستضافة)
    try {
      var scriptUrl = this._driveReadScriptUrl + "?action=getFile&fileId=" + encodeURIComponent(fileId);
      var scriptRes = await fetch(scriptUrl);
      if (scriptRes.ok) {
        var scriptJson = await scriptRes.json();
        if (scriptJson && scriptJson.status === "success" && scriptJson.base64) {
          var text = this._decodeUtf8Base64(scriptJson.base64);
          var parsedBundle = JSON.parse(text);
          if (parsedBundle && (parsedBundle.id || parsedBundle.summaryData || parsedBundle.transcript || parsedBundle.quizQuestions)) {
            this._driveBundleCache[fileId] = parsedBundle;
            return parsedBundle;
          }
        }
      }
    } catch (eGas) {
      console.warn("fetchLectureBundleFromDrive GAS error, trying fallback:", eGas);
    }

    // 2. بديل احتياطي عبر وسيط المنصة فقط عند تعذر البوابة المباشرة (مع السماح بالتخزين المؤقت)
    try {
      var proxyRes = await fetch("/api/audio-proxy?id=" + encodeURIComponent(fileId));
      if (proxyRes.ok) {
        var cType = (proxyRes.headers.get("content-type") || "").toLowerCase();
        if (cType.indexOf("html") === -1) {
          var parsedProxy = await proxyRes.json();
          if (parsedProxy && (parsedProxy.id || parsedProxy.summaryData || parsedProxy.transcript)) {
            this._driveBundleCache[fileId] = parsedProxy;
            return parsedProxy;
          }
        }
      }
    } catch (eProxy) {}
    return null;
  },

  // حفظ أو تعديل محاضرة: يرفع المحتوى الثقيل أولاً على Google Drive ويُبقي في Firebase البيانات الخفيفة والروابط فقط
  saveLecture: async function(lecture, options) {
    if (!window.db || !lecture) return;
    var opts = options || {};
    var docId = lecture.id || ("lec-" + Date.now());
    var cleanData = this.sanitizeForFirestore(lecture) || {};
    cleanData.updatedAt = firebase.firestore.FieldValue.serverTimestamp();

    // درع حماية التفريغ النصي: يُمنع مسح التفريغ في السحابة بقيمة فارغة إلا بتصريح صريح allowEmptyTranscript
    if (opts.allowEmptyTranscript !== true) {
      if (!cleanData.transcript || !String(cleanData.transcript).trim()) delete cleanData.transcript;
      if (!cleanData.transcriptText || !String(cleanData.transcriptText).trim()) delete cleanData.transcriptText;
    }

    // درع حماية الدليل الدراسي والمخططات: يُمنع مسحها بقيمة فارغة إلا بتصريح صريح allowEmptySummary
    if (opts.allowEmptySummary !== true) {
      if (!cleanData.writtenSummary || !String(cleanData.writtenSummary).trim()) delete cleanData.writtenSummary;
      if (!cleanData.summaryData) delete cleanData.summaryData;
      if (!cleanData.summaryDataJson || !String(cleanData.summaryDataJson).trim()) delete cleanData.summaryDataJson;
      if (!cleanData.visualsData) delete cleanData.visualsData;
      if (!cleanData.visualsDataJson || !String(cleanData.visualsDataJson).trim()) delete cleanData.visualsDataJson;
    }

    // درع حماية الكويز: يُمنع مسح مصفوفة الأسئلة بقائمة فارغة إلا بتصريح صريح allowEmptyQuiz
    if (opts.allowEmptyQuiz !== true) {
      if (!Array.isArray(cleanData.quizQuestions) || cleanData.quizQuestions.length === 0) {
        delete cleanData.quizQuestions;
      }
    }

    // حماية رابط الفيديو من المسح العرضي
    if (opts.allowEmptyMedia !== true) {
      if (!cleanData.mediaUrl || !String(cleanData.mediaUrl).trim()) delete cleanData.mediaUrl;
    }

    var hasHeavyPayload = Boolean(
      (cleanData.transcript && String(cleanData.transcript).trim().length >= 100) ||
      (cleanData.writtenSummary && String(cleanData.writtenSummary).trim().length > 30) ||
      cleanData.summaryData ||
      (cleanData.summaryDataJson && String(cleanData.summaryDataJson).trim().length > 30) ||
      (Array.isArray(cleanData.quizQuestions) && cleanData.quizQuestions.length > 0)
    );

    var hasLinkOrContentForDrive = Boolean(
      hasHeavyPayload ||
      (cleanData.mediaUrl && String(cleanData.mediaUrl).trim()) ||
      (cleanData.handoutUrl && String(cleanData.handoutUrl).trim()) ||
      (Array.isArray(cleanData.handouts) && cleanData.handouts.length > 0) ||
      cleanData.contentDriveFileId ||
      lecture.contentDriveFileId
    );

    // الرفع التلقائي الفوري إلى Google Drive عند إضافة رابط فيديو/مرفق أو ملخص أو كويز أو تفريغ
    if (hasLinkOrContentForDrive && opts.skipDriveUpload !== true && window.APP_CONFIG && window.APP_CONFIG.driveUploadEndpoint) {
      try {
        var drivePayload = Object.assign({}, lecture);
        if (Array.isArray(window.DEFAULT_TERM1_LECTURES)) {
          var defMatch = window.DEFAULT_TERM1_LECTURES.find(function(d) { return d && d.id === docId; });
          if (defMatch) {
            if (!drivePayload.title) drivePayload.title = defMatch.title;
            if (!drivePayload.date) drivePayload.date = defMatch.date;
            if (!drivePayload.subject) drivePayload.subject = defMatch.subject;
            if (!drivePayload.speaker) drivePayload.speaker = defMatch.speaker;
            if (!drivePayload.orderIndex && defMatch.orderIndex) drivePayload.orderIndex = defMatch.orderIndex;
            if (!drivePayload.driveFolderId && defMatch.driveFolderId) drivePayload.driveFolderId = defMatch.driveFolderId;
            if (!drivePayload.driveFolderName && defMatch.driveFolderName) drivePayload.driveFolderName = defMatch.driveFolderName;
            if (!drivePayload.contentDriveFileId && defMatch.contentDriveFileId) drivePayload.contentDriveFileId = defMatch.contentDriveFileId;
            if (!drivePayload.mediaUrl && opts.allowEmptyMedia !== true && defMatch.mediaUrl) drivePayload.mediaUrl = defMatch.mediaUrl;
          }
        }
        // إذا كان للمحاضرة حزمة سابقة على درايف ولم تكن محملة كاملة في الكائن الحالي، ندمجها قبل إعادة الرفع لمنع فقدان أي ركن
        var needsDriveHydration = Boolean(
          drivePayload.contentDriveFileId && (
            (!(drivePayload.transcript && String(drivePayload.transcript).trim()) && opts.allowEmptyTranscript !== true) ||
            (!drivePayload.summaryData && !(drivePayload.writtenSummary && String(drivePayload.writtenSummary).trim()) && opts.allowEmptySummary !== true) ||
            ((!Array.isArray(drivePayload.quizQuestions) || drivePayload.quizQuestions.length === 0) && opts.allowEmptyQuiz !== true)
          )
        );
        if (needsDriveHydration) {
          try {
            var existingBundle = await this.fetchLectureBundleFromDrive(drivePayload);
            if (existingBundle && typeof existingBundle === "object") {
              if (!(drivePayload.transcript && String(drivePayload.transcript).trim()) && opts.allowEmptyTranscript !== true && existingBundle.transcript) {
                drivePayload.transcript = existingBundle.transcript;
              }
              if (!(drivePayload.writtenSummary && String(drivePayload.writtenSummary).trim()) && opts.allowEmptySummary !== true && existingBundle.writtenSummary) {
                drivePayload.writtenSummary = existingBundle.writtenSummary;
              }
              if (!drivePayload.summaryData && opts.allowEmptySummary !== true && existingBundle.summaryData) {
                drivePayload.summaryData = existingBundle.summaryData;
              }
              if (!drivePayload.visualsData && opts.allowEmptySummary !== true && existingBundle.visualsData) {
                drivePayload.visualsData = existingBundle.visualsData;
              }
              if ((!Array.isArray(drivePayload.quizQuestions) || drivePayload.quizQuestions.length === 0) && opts.allowEmptyQuiz !== true && Array.isArray(existingBundle.quizQuestions) && existingBundle.quizQuestions.length > 0) {
                drivePayload.quizQuestions = existingBundle.quizQuestions;
              }
            }
          } catch (eHydrate) {}
        }

        var driveMeta = await this.uploadLectureBundleToDrive(drivePayload);
        if (driveMeta && driveMeta.contentDriveFileId) {
          cleanData.contentDriveFileId = driveMeta.contentDriveFileId;
          cleanData.contentDriveUrl = driveMeta.contentDriveUrl;
          cleanData.contentDriveUpdatedAt = driveMeta.contentDriveUpdatedAt;
          if (driveMeta.driveFolderId) {
            cleanData.driveFolderId = driveMeta.driveFolderId;
            lecture.driveFolderId = driveMeta.driveFolderId;
          }
          if (driveMeta.driveFolderName) {
            cleanData.driveFolderName = driveMeta.driveFolderName;
            lecture.driveFolderName = driveMeta.driveFolderName;
          }
          cleanData.hasTranscript = driveMeta.hasTranscript;
          cleanData.transcriptLength = driveMeta.transcriptLength;
          cleanData.summarySectionsCount = driveMeta.summarySectionsCount;
          cleanData.visualsChartsCount = driveMeta.visualsChartsCount;
          cleanData.quizCount = driveMeta.quizCount;

          // تحديث كائن الجلسة الحي ببيانات الدرايف أيضاً
          lecture.contentDriveFileId = driveMeta.contentDriveFileId;
          lecture.contentDriveUrl = driveMeta.contentDriveUrl;
          lecture.contentDriveUpdatedAt = driveMeta.contentDriveUpdatedAt;
          lecture.hasTranscript = driveMeta.hasTranscript;
          lecture.transcriptLength = driveMeta.transcriptLength;
          lecture.summarySectionsCount = driveMeta.summarySectionsCount;
          lecture.visualsChartsCount = driveMeta.visualsChartsCount;
          lecture.quizCount = driveMeta.quizCount;

          // حذف الحقول الثقيلة من وثيقة Firebase لتقليل الاستهلاك لأدنى حد بعد تأمينها في Drive
          var del = firebase.firestore.FieldValue.delete();
          cleanData.transcript = del;
          cleanData.transcriptText = del;
          cleanData.writtenSummary = del;
          cleanData.summaryData = del;
          cleanData.summaryDataJson = del;
          cleanData.visualsData = del;
          cleanData.visualsDataJson = del;
          cleanData.quizQuestions = del;
        }
      } catch (driveErr) {
        console.warn("Drive upload failed during saveLecture, retaining Firestore backup cleanly:", driveErr);
      }
    }

    await window.db.collection("lectures").doc(docId).set(cleanData, { merge: true });
    this.bumpSyncVersion("lectures");

    // مزامنة تلقائية وخفيفة لبنك الأسئلة الموحد على Google Drive عند تعديل أسئلة أي محاضرة (صفر استهلاك على Vercel)
    var savedQuizArr = Array.isArray(lecture.quizQuestions) ? lecture.quizQuestions : [];
    if (savedQuizArr.length > 0 && typeof this.syncSingleLectureIntoQuestionBank === "function") {
      var selfSync = this;
      var lecSnap = Object.assign({}, lecture, { id: docId });
      setTimeout(function() {
        selfSync.syncSingleLectureIntoQuestionBank(lecSnap, savedQuizArr).catch(function(qbErr) {
          console.warn("Dynamic Question Bank sync skipped:", qbErr);
        });
      }, 200);
    }

    return lecture;
  },

  // حفظ موضع الاستماع فقط (ثانية التوقف) لتوفير الباندويث
  updatePlaybackPosition: function(lectureId, seconds) {
    if (!window.db || !lectureId) return Promise.resolve();
    return window.db.collection("lectures").doc(lectureId).set({
      lastPosition: seconds,
      lastPlayedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  },

  // تحويل كائنات Firestore REST إلى كائنات JavaScript عادية
  parseFirestoreValue: function(val) {
    if (!val || typeof val !== "object") return val;
    if ("stringValue" in val) return val.stringValue;
    if ("booleanValue" in val) return val.booleanValue;
    if ("integerValue" in val) return parseInt(val.integerValue, 10);
    if ("doubleValue" in val) return parseFloat(val.doubleValue);
    if ("nullValue" in val) return null;
    if ("arrayValue" in val) {
      var arr = (val.arrayValue && val.arrayValue.values) || [];
      var self = this;
      return arr.map(function(item) { return self.parseFirestoreValue(item); });
    }
    if ("mapValue" in val) {
      var res = {};
      var fields = (val.mapValue && val.mapValue.fields) || {};
      var self = this;
      Object.keys(fields).forEach(function(k) {
        res[k] = self.parseFirestoreValue(fields[k]);
      });
      return res;
    }
    return val;
  },

  parseFirestoreDoc: function(doc) {
    var fields = doc.fields || {};
    var res = {};
    var self = this;
    Object.keys(fields).forEach(function(k) {
      res[k] = self.parseFirestoreValue(fields[k]);
    });
    if (!res.id && doc.name) {
      var parts = doc.name.split("/");
      res.id = parts[parts.length - 1];
    }
    return res;
  },

  // الاشتراك الذكي في الكتب: يعتمد على ورقة الإصدار ولا يسحب المجموعة إلا عند التغيير أو انتهاء الصلاحية
  subscribeBooks: function(onUpdate) {
    var self = this;
    var hasDelivered = false;
    var lastAppliedVer = null;
    var isFetching = false;
    var CACHE_VER_KEY = "counsel_sync_ver_books";
    var CACHE_TIME_KEY = "counsel_sync_fetched_at_books";
    var MAX_CACHE_AGE_MS = 12 * 60 * 60 * 1000;

    var handleUpdate = function(list) {
      if (!list || !Array.isArray(list) || list.length === 0) return;
      hasDelivered = true;
      if (typeof onUpdate === "function") {
        onUpdate(list);
      }
    };

    var saveSyncMetaLocal = function(ver) {
      if (!ver || ver <= 0) return;
      try {
        localStorage.setItem(CACHE_VER_KEY, String(ver));
        localStorage.setItem(CACHE_TIME_KEY, String(Date.now()));
      } catch (eStore) {}
    };

    var fetchRestBooks = function(retryCount, targetVer) {
      if (isFetching && (retryCount || 0) === 0) return;
      isFetching = true;
      var controller = (typeof AbortController !== "undefined") ? new AbortController() : null;
      var timeoutId = controller ? setTimeout(function() { controller.abort(); }, 12000) : null;
      var fetchOpts = {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache", "Pragma": "no-cache" }
      };
      var apiKey = (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) || "";
      var restUrl = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/books?key=" + apiKey + "&pageSize=100";
      if (controller) fetchOpts.signal = controller.signal;

      fetch(restUrl, fetchOpts)
        .then(function(res) {
          if (timeoutId) clearTimeout(timeoutId);
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .then(function(data) {
          isFetching = false;
          if (data && data.documents && Array.isArray(data.documents)) {
            var restList = data.documents.map(function(d) { return self.parseFirestoreDoc(d); });
            restList = restList.filter(function(b) { return !b.isDeleted; });
            if (restList.length > 0) {
              handleUpdate(restList);
            }
          }
          if (targetVer && targetVer > 0) {
            lastAppliedVer = targetVer;
            saveSyncMetaLocal(targetVer);
          }
        })
        .catch(function(errRest) {
          if (timeoutId) clearTimeout(timeoutId);
          console.warn("Direct REST books fetch notice:", errRest && errRest.message);
          if (!hasDelivered && (retryCount || 0) < 2) {
            setTimeout(function() { fetchRestBooks((retryCount || 0) + 1, targetVer); }, 1500);
          } else {
            isFetching = false;
            if (!hasDelivered && window.db) {
              window.db.collection("books").get().then(function(snapshot) {
                var list = [];
                snapshot.forEach(function(doc) {
                  var item = Object.assign({ id: doc.id }, doc.data());
                  if (!item.isDeleted) list.push(item);
                });
                handleUpdate(list);
                if (targetVer && targetVer > 0) {
                  lastAppliedVer = targetVer;
                  saveSyncMetaLocal(targetVer);
                }
              }).catch(function() {});
            }
          }
        });
    };

    var unsubMeta = self.watchSyncMeta(function(meta) {
      var serverVer = meta.booksVersion;
      if (!meta.fallback && lastAppliedVer === serverVer) return;

      var localVer = 0;
      var localAt = 0;
      var localList = [];
      try {
        localVer = Number(localStorage.getItem(CACHE_VER_KEY) || 0);
        localAt = Number(localStorage.getItem(CACHE_TIME_KEY) || 0);
        var storageKey = (window.APP_CONFIG && window.APP_CONFIG.storageKeys && window.APP_CONFIG.storageKeys.books) || "counsel_books_data";
        localList = (window.APP_UTILS && window.APP_UTILS.getLocal) ? window.APP_UTILS.getLocal(storageKey, []) : [];
      } catch (eRead) {}

      var cacheFresh = Array.isArray(localList) && localList.length > 0 && localVer > 0 && (Date.now() - localAt < MAX_CACHE_AGE_MS);
      if (!meta.fallback && cacheFresh && serverVer === localVer) {
        lastAppliedVer = serverVer;
        handleUpdate(localList);
        return;
      }

      fetchRestBooks(0, meta.fallback ? 0 : serverVer);
    });

    return function() {
      if (typeof unsubMeta === "function") unsubMeta();
    };
  },

  // تنقية الكائنات من أي قيم undefined أو دوال أو نصوص Base64 مفرطة الحجم لمنع رفض فايربيز الصامت
  sanitizeForFirestore: function(obj) {
    if (obj === null || obj === undefined) return null;
    if (typeof obj !== "object") {
      // حماية الحجم: السماح بالغلاف إذا كان Base64 خفيف أو رابط، وحذف النصوص المفرطة الحجم فقط لمنع تخطي 1 ميجابايت
      if (typeof obj === "string" && obj.indexOf("data:image/") === 0 && obj.length > 200000) {
        return "";
      }
      return obj;
    }
    if (Array.isArray(obj)) {
      return obj.map(function(item) {
        return window.CloudSyncService.sanitizeForFirestore(item);
      });
    }
    var cleaned = {};
    Object.keys(obj).forEach(function(key) {
      var val = obj[key];
      if (val !== undefined && typeof val !== "function") {
        cleaned[key] = window.CloudSyncService.sanitizeForFirestore(val);
      }
    });
    return cleaned;
  },

  // حفظ أو تعديل كتاب مع تنقية سحابية آمنة وحماية المستند من تجاوز 1MB
  saveBook: function(book, options) {
    if (!window.db || !book) return Promise.resolve();
    var selfSync = this;
    var docId = book.id || ("book-" + Date.now());
    var opts = options || {};
    try {
      // حفظ الغلاف في الكاش المحلي لضمان ظهوره الفوري دائماً على الجهاز
      if (book.coverUrl && typeof book.coverUrl === "string" && book.coverUrl.trim()) {
        try {
          if (window.APP_UTILS && window.APP_UTILS.setLocal) {
            window.APP_UTILS.setLocal("counsel_cover_thumb_" + docId, book.coverUrl);
          }
        } catch (eThumb) {}
      }

      var cleanBook = this.sanitizeForFirestore(book);
      // إذا كان الغلاف كود Base64 ضخم جداً (> 200KB)، لا نرفعه لسحابة فايربيز بل نكتفي بالكاش المحلي
      if (cleanBook.coverUrl && typeof cleanBook.coverUrl === "string" && cleanBook.coverUrl.indexOf("data:") === 0 && cleanBook.coverUrl.length > 200000) {
        cleanBook.coverUrl = "";
      }
      // مزامنة حالة النشر بدقة لمنع إخفاء الكتاب عن الطلبة بالخطأ
      if (cleanBook.publishStatus === "published") {
        cleanBook.isPublished = true;
      } else if (cleanBook.publishStatus === "draft") {
        cleanBook.isPublished = false;
      }
      // عزل التوقيتات في مستندات فرعية مستقلة per-chapter لحماية مستند الكتاب من تخطي 1MB
      if (cleanBook.audioChapters && Array.isArray(cleanBook.audioChapters)) {
        var self = this;
        cleanBook.audioChapters = cleanBook.audioChapters.map(function(ch) {
          if (!ch) return ch;
          var chClean = Object.assign({}, ch);
          if (chClean.subtitles && Array.isArray(chClean.subtitles) && chClean.subtitles.length > 0) {
            chClean.hasSubtitles = true;
            chClean.subtitlesCount = chClean.subtitles.length;
            try {
              if (typeof self.saveChapterSubtitles === "function" && docId && chClean.id) {
                self.saveChapterSubtitles(docId, chClean.id, chClean.subtitles);
              }
            } catch (eSub) {}
            delete chClean.subtitles;
          }
          return chClean;
        });
      }

      // صمام أمان درع حماية الفصول (Empty-Chapters Shield):
      // يُمنع مسح أو تصفير مصفوفة الفصول في السحابة إذا كانت فارغة ما لم يكن هناك تصريح صريح allowEmptyChapters
      if ((!cleanBook.audioChapters || !Array.isArray(cleanBook.audioChapters) || cleanBook.audioChapters.length === 0) && opts.allowEmptyChapters !== true) {
        delete cleanBook.audioChapters;
      }
      return window.db.collection("books").doc(docId).set(cleanBook, { merge: true }).then(function(res) {
        selfSync.bumpSyncVersion("books");
        return res;
      }).catch(function(err) {
        console.error("Firestore saveBook error for " + docId + ":", err);
        throw err;
      });
    } catch (e) {
      console.error("Error sanitizing book for Firestore:", e);
      return Promise.reject(e);
    }
  },

  // حفظ موضع الصفحة فقط في الكتاب
  updateBookPage: function(bookId, page) {
    if (!window.db || !bookId) return Promise.resolve();
    return window.db.collection("books").doc(bookId).set({
      currentPage: page
    }, { merge: true });
  },

  // حفظ واسترجاع نصوص الصفحات المستخرجة بالذكاء الاصطناعي (Cloud Cache لتوفير الـ Quota)
  saveCachedPageText: function(bookId, pageNum, text) {
    if (!window.db || !bookId || !pageNum || !text) return Promise.resolve();
    return window.db.collection("books").doc(bookId).collection("cached_pages").doc("p_" + pageNum).set({
      page: pageNum,
      text: text,
      cachedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  },



  saveChapterSubtitles: function(bookId, chapterId, subtitles) {
    if (!bookId || !chapterId || !subtitles) return Promise.resolve();
    if (window.db) {
      return window.db.collection("books").doc(bookId).collection("cached_pages").doc("sub_" + chapterId).set({
        chapterId: chapterId,
        subtitles: subtitles,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    }
    return Promise.resolve();
  },

  getChapterSubtitles: async function(bookId, chapterId) {
    if (!bookId || !chapterId) return null;
    var self = this;
    // 1. محاولة الجلب السريع من Firebase SDK إذا كان متاحاً
    if (window.db) {
      try {
        var doc = await window.db.collection("books").doc(bookId).collection("cached_pages").doc("sub_" + chapterId).get();
        if (doc && doc.exists && doc.data() && Array.isArray(doc.data().subtitles)) {
          return doc.data().subtitles;
        }
      } catch (eDb) {
        console.warn("getChapterSubtitles SDK notice:", eDb);
      }
    }
    // 2. محاولة الجلب المباشر عبر REST API (تخطي أي قيود للشبكة أو تأخر تهيئة SDK)
    try {
      var apiKey = (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) || "";
      var url = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/books/" + bookId + "/cached_pages/sub_" + chapterId + "?key=" + apiKey;
      var resp = await fetch(url, { cache: "no-store" });
      if (resp.ok) {
        var data = await resp.json();
        if (data && data.fields && data.fields.subtitles) {
          var parsed = self.parseFirestoreValue(data.fields.subtitles);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      }
    } catch (eRest) {
      console.warn("getChapterSubtitles REST notice:", eRest);
    }
    return null;
  },

  getCachedPageText: async function(bookId, pageNum) {
    if (!window.db || !bookId || !pageNum) return null;
    try {
      var doc = await window.db.collection("books").doc(bookId).collection("cached_pages").doc("p_" + pageNum).get();
      if (doc.exists && doc.data() && doc.data().text) {
        return doc.data().text;
      }
    } catch (e) {
      console.warn("getCachedPageText error:", e);
    }
    return null;
  },

  // الاشتراك في الملاحظات الدراسية (مع فصل الملاحظات لكل مستخدم)
  subscribeNotes: function(currentUser, onUpdate) {
    if (!window.db) return function() {};
    if (typeof currentUser === "function") {
      onUpdate = currentUser;
      currentUser = null;
    }
    try {
      var query = window.db.collection("personal_notes");
      if (currentUser && (currentUser.id || currentUser.email)) {
        var userIdentifier = currentUser.id || currentUser.email;
        query = query.where("userId", "==", userIdentifier);
      }
      return query.onSnapshot(function(snapshot) {
        var list = [];
        snapshot.forEach(function(doc) {
          list.push(Object.assign({ id: doc.id }, doc.data()));
        });
        list.sort(function(a, b) {
          return String(b.date || "").localeCompare(String(a.date || ""));
        });
        onUpdate(list);
      });
    } catch (e) {
      return function() {};
    }
  },

  saveNote: function(note, currentUser) {
    if (!window.db) return Promise.resolve();
    var docId = note.id || ("note-" + Date.now());
    if (currentUser && (currentUser.id || currentUser.email) && !note.userId) {
      note.userId = currentUser.id || currentUser.email;
    }
    return window.db.collection("personal_notes").doc(docId).set(note, { merge: true });
  },

  // حذف مستند عام من أي مجموعة (Collection)
  deleteDocument: async function(collectionName, docId) {
    if (!window.db || !collectionName || !docId) return true;
    try {
      await window.db.collection(collectionName).doc(docId).delete();
      if (collectionName === "lectures" || collectionName === "books") {
        this.bumpSyncVersion(collectionName);
      }
      return true;
    } catch (e) {
      console.error("Firestore deleteDocument error:", e);
      throw e;
    }
  },

  // حذف كتاب (نهائي)
  deleteBook: async function(bookId) {
    return this.deleteDocument("books", bookId);
  },

  // ==========================================
  // منظومة سلة المحذوفات والأرشيف المؤقت (7 أيام)
  // ==========================================
  RECYCLE_RETENTION_MS: 7 * 24 * 60 * 60 * 1000, // أسبوع كامل

  // الاشتراك في سلة المحذوفات مع التنظيف التلقائي للعناصر المنتهية صلاحيتها
  subscribeRecycleBin: function(onUpdate) {
    var self = this;
    if (!window.db) return function() {};
    try {
      return window.db.collection("recycle_bin").orderBy("deletedAt", "desc").onSnapshot(function(snapshot) {
        var list = [];
        var now = Date.now();
        snapshot.forEach(function(doc) {
          var data = Object.assign({ id: doc.id }, doc.data());
          // إذا مر أكثر من 7 أيام، نحذف العنصر نهائياً وتلقائياً
          if (data.deletedAt && (now - data.deletedAt > self.RECYCLE_RETENTION_MS)) {
            self.permanentDeleteFromRecycleBin(doc.id).catch(function() {});
          } else {
            list.push(data);
          }
        });
        if (typeof onUpdate === "function") onUpdate(list);
      }, function(err) {
        console.warn("Recycle bin realtime listener notice:", err);
      });
    } catch (e) {
      return function() {};
    }
  },

  // نقل كتاب أو محاضرة أو فصل صوتي أو ملاحظة إلى سلة المحذوفات (Soft Delete)
  moveToRecycleBin: async function(item, type, user, meta) {
    if (!item) return false;
    var self = this;
    var docId = type + "_" + (item.id || Date.now());
    var itemTitle = item.title || "عنصر بدون عنوان";
    var itemAuthor = item.author || item.speaker || "";
    if (type === "chapter" && ((meta && meta.bookTitle) || item.bookTitle)) {
      itemAuthor = "كتاب: " + ((meta && meta.bookTitle) || item.bookTitle);
    }
    var recycleRecord = {
      id: docId,
      originalId: item.id,
      originalType: type, // "book" أو "lecture" أو "chapter" أو "note"
      itemData: self.sanitizeForFirestore(item),
      title: itemTitle,
      author: itemAuthor,
      bookId: (meta && meta.bookId) || item.bookId || null,
      bookTitle: (meta && meta.bookTitle) || item.bookTitle || null,
      deletedAt: Date.now(),
      deletedBy: (user && (user.fullName || user.name)) || "الأدمن"
    };

    if (window.db) {
      try {
        await window.db.collection("recycle_bin").doc(docId).set(recycleRecord);
        // حذفه من المجموعة الأصلية النشطة إذا كان كياناً مستقلاً
        var targetCollection = type === "book" ? "books" : (type === "lecture" ? "lectures" : (type === "note" ? "personal_notes" : null));
        if (targetCollection && item.id) {
          await window.db.collection(targetCollection).doc(item.id).delete();
          if (targetCollection === "lectures" || targetCollection === "books") {
            self.bumpSyncVersion(targetCollection);
          }
        }
      } catch (err) {
        console.error("moveToRecycleBin cloud error:", err);
      }
    }

    // تحديث التخزين المحلي
    try {
      var utils = window.APP_UTILS;
      if (utils) {
        var localBin = utils.getLocal("counsel_recycle_bin", []) || [];
        localBin.unshift(recycleRecord);
        utils.setLocal("counsel_recycle_bin", localBin);

        if (type === "book") {
          var allB = utils.getLocal(window.APP_CONFIG.storageKeys.books, []) || [];
          utils.setLocal(window.APP_CONFIG.storageKeys.books, allB.filter(function(b) { return b.id !== item.id; }));
          utils.removeLocal("counsel_book_data_" + item.id);
          utils.removeLocal("counsel_book_page_" + item.id);
        } else if (type === "lecture") {
          var allL = utils.getLocal(window.APP_CONFIG.storageKeys.lectures, []) || [];
          utils.setLocal(window.APP_CONFIG.storageKeys.lectures, allL.filter(function(l) { return l.id !== item.id; }));
        }
      }
    } catch (e) {}

    return true;
  },

  // استرجاع عنصر من سلة المحذوفات إلى مكانه الأصلي
  restoreFromRecycleBin: async function(recycleRecord) {
    if (!recycleRecord || !recycleRecord.itemData) return false;
    var self = this;
    var type = recycleRecord.originalType || "book";
    var item = recycleRecord.itemData;
    var utils = window.APP_UTILS;

    if (type === "book") {
      await self.saveBook(item);
    } else if (type === "lecture") {
      await self.saveLecture(item);
    } else if (type === "note") {
      await self.savePersonalNote(item.userId || (item.user && item.user.id), item);
    } else if (type === "chapter") {
      var targetBookId = recycleRecord.bookId || item.bookId;
      if (targetBookId) {
        var book = null;
        if (window.db) {
          try {
            var snap = await window.db.collection("books").doc(targetBookId).get();
            if (snap.exists) book = snap.data();
          } catch(e) {}
        }
        if (!book && utils) {
          var allB = utils.getLocal(window.APP_CONFIG.storageKeys.books, []) || [];
          book = allB.find(function(b) { return b.id === targetBookId; });
        }
        if (book) {
          var chaps = (book.audioChapters || []).slice();
          // تلافي التكرار وإعادة الفصل
          chaps = chaps.filter(function(c) { return c.id !== item.id; });
          chaps.push(item);
          chaps.sort(function(a, b) { return (a.startPage || 0) - (b.startPage || 0); });
          book.audioChapters = chaps;
          await self.saveBook(book);

          if (utils) {
            var allBooks = utils.getLocal(window.APP_CONFIG.storageKeys.books, []) || [];
            var bIdx = allBooks.findIndex(function(b) { return b.id === book.id; });
            if (bIdx >= 0) allBooks[bIdx] = book;
            else allBooks.push(book);
            utils.setLocal(window.APP_CONFIG.storageKeys.books, allBooks);
            utils.setLocal("counsel_book_data_" + book.id, book);
          }
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("counsel_book_chapter_restored", {
              detail: { bookId: targetBookId, chapter: item, book: book }
            }));
          }
        }
      }
    }

    // حذفه من سلة المحذوفات
    await self.permanentDeleteFromRecycleBin(recycleRecord.id);

    // تحديث التخزين المحلي
    try {
      if (utils) {
        if (type === "book") {
          var allB = utils.getLocal(window.APP_CONFIG.storageKeys.books, []) || [];
          if (!allB.some(function(b) { return b.id === item.id; })) {
            allB.push(item);
            utils.setLocal(window.APP_CONFIG.storageKeys.books, allB);
          }
        } else if (type === "lecture") {
          var allL = utils.getLocal(window.APP_CONFIG.storageKeys.lectures, []) || [];
          if (!allL.some(function(l) { return l.id === item.id; })) {
            allL.unshift(item);
            utils.setLocal(window.APP_CONFIG.storageKeys.lectures, allL);
          }
        }
      }
    } catch (e) {}

    return true;
  },

  // حذف نهائي لا رجعة فيه لعنصر من السلة
  permanentDeleteFromRecycleBin: async function(recycleDocId) {
    if (!recycleDocId) return true;
    if (window.db) {
      try {
        await window.db.collection("recycle_bin").doc(recycleDocId).delete();
      } catch (err) {
        console.warn("permanentDeleteFromRecycleBin error:", err);
      }
    }
    try {
      var utils = window.APP_UTILS;
      if (utils) {
        var localBin = utils.getLocal("counsel_recycle_bin", []) || [];
        utils.setLocal("counsel_recycle_bin", localBin.filter(function(i) { return i.id !== recycleDocId; }));
      }
    } catch (e) {}
    return true;
  },

  // تفريغ سلة المحذوفات بالكامل
  emptyRecycleBin: async function() {
    var self = this;
    if (window.db) {
      try {
        var snap = await window.db.collection("recycle_bin").get();
        var batch = window.db.batch();
        snap.forEach(function(doc) {
          batch.delete(doc.ref);
        });
        await batch.commit();
      } catch (e) {
        console.warn("emptyRecycleBin batch error:", e);
      }
    }
    try {
      if (window.APP_UTILS) {
        window.APP_UTILS.setLocal("counsel_recycle_bin", []);
      }
    } catch (e) {}
    return true;
  },

  _recordingLoginLocks: {},

  // تسجيل وتتبع دخول الدارس (IP والموقع الجغرافي ونوع الجهاز)
  recordLoginLog: async function(userData) {
    if (!userData || !userData.email) return;
    var userEmail = (userData.email || "user").toLowerCase().trim();
    try {
      // 1. قفل متزامن فوري في الذاكرة لمنع أي نداءين في نفس اللحظة
      if (window.CloudSyncService._recordingLoginLocks[userEmail]) {
        return;
      }
      window.CloudSyncService._recordingLoginLocks[userEmail] = true;

      // 2. فحص الجلسة في localStorage (مدة الجلسة 30 دقيقة لمنع تكرار التسجيل لنفس التصفح)
      var sessionKey = "last_log_record_" + userEmail;
      var lastRecorded = 0;
      try {
        lastRecorded = parseInt(localStorage.getItem(sessionKey) || "0", 10);
      } catch (eStorage) {}
      var now = Date.now();
      var sessionCooldown = 30 * 60 * 1000; // 30 دقيقة
      if (now - lastRecorded < sessionCooldown) {
        window.CloudSyncService._recordingLoginLocks[userEmail] = false;
        return; // مسجل بالفعل مؤخراً في نفس الجلسة
      }

      // حفظ التوقيت فوراً قبل بدء الاتصال الخارجي لحجز القفل عبر كافة التبويبات
      try {
        localStorage.setItem(sessionKey, String(now));
      } catch (eSet) {}

      // جلب بيانات الموقع الجغرافي (الدولة، المحافظة، المدينة) والـ IP بدقة وموثوقية عالية
      var geoData = { ip: "غير متوفر", country: "غير محدد", region: "", city: "غير محدد", countryCode: "" };
      try {
        // المحاولة 1: خدمة ipwho.is (سريعة جداً وترجع المحافظة والمدينة والدولة بدقة)
        var controller1 = new AbortController();
        var timeout1 = setTimeout(function() { controller1.abort(); }, 3500);
        var resp1 = await fetch("https://ipwho.is/", { signal: controller1.signal });
        clearTimeout(timeout1);
        if (resp1.ok) {
          var j1 = await resp1.json();
          if (j1.success) {
            geoData = {
              ip: j1.ip || "غير متوفر",
              country: j1.country || "غير محدد",
              region: j1.region || "",
              city: j1.city || "غير محدد",
              countryCode: (j1.country_code || "").toUpperCase()
            };
          }
        }
      } catch (e1) {
        // المحاولة 2 (احتياطية): خدمة freeipapi.com
        try {
          var controller2 = new AbortController();
          var timeout2 = setTimeout(function() { controller2.abort(); }, 3500);
          var resp2 = await fetch("https://freeipapi.com/api/json", { signal: controller2.signal });
          clearTimeout(timeout2);
          if (resp2.ok) {
            var j2 = await resp2.json();
            geoData = {
              ip: j2.ipAddress || "غير متوفر",
              country: j2.countryName || "غير محدد",
              region: j2.regionName || "",
              city: j2.cityName || "غير محدد",
              countryCode: (j2.countryCode || "").toUpperCase()
            };
          }
        } catch (e2) {
          // المحاولة 3 (احتياطية ثالثة): جلب الـ IP فقط عبر ipify
          try {
            var resp3 = await fetch("https://api.ipify.org?format=json");
            if (resp3.ok) {
              var j3 = await resp3.json();
              geoData.ip = j3.ip || geoData.ip;
            }
          } catch (e3) {}
        }
      }

      // تحديد نوع جهاز الدارس
      var ua = navigator.userAgent || "";
      var deviceType = "كمبيوتر 💻";
      if (/android/i.test(ua)) deviceType = "هاتف أندرويد 📱";
      else if (/iphone|ipad|ipod/i.test(ua)) deviceType = "آيفون / آيباد 🍏";
      else if (/mobile/i.test(ua)) deviceType = "هاتف ذكي 📱";
      else if (/macintosh|mac os x/i.test(ua)) deviceType = "ماك 💻";
      else if (/windows/i.test(ua)) deviceType = "ويندوز 💻";

      var logPayload = {
        userId: userData.id || userData.email,
        fullName: userData.fullName || "دارس غير معروف",
        email: userData.email,
        role: userData.role || "student",
        church: userData.church || "غير محدد",
        diocese: userData.diocese || "غير محدد",
        governorate: userData.governorate || "غير محدد",
        ip: geoData.ip,
        country: geoData.country,
        region: geoData.region || "",
        city: geoData.city,
        countryCode: geoData.countryCode,
        device: deviceType,
        userAgent: ua.substring(0, 150),
        timestamp: firebase.firestore.FieldValue.serverTimestamp(),
        createdAtClient: new Date().toISOString()
      };

      if (window.db) {
        await window.db.collection("login_logs").add(logPayload);

        // تحديث آخر دخول في وثيقة الدارس نفسه أيضاً كمرجع إضافي
        if (userData.id) {
          try {
            var locSummary = geoData.country;
            if (geoData.region) locSummary += " (" + geoData.region + (geoData.city && geoData.city !== geoData.region ? " - " + geoData.city : "") + ")";
            else if (geoData.city && geoData.city !== "غير محدد") locSummary += " (" + geoData.city + ")";

            await window.db.collection("users").doc(userData.id).set({
              lastLoginAt: firebase.firestore.FieldValue.serverTimestamp(),
              lastLoginCountry: locSummary,
              lastLoginIp: geoData.ip,
              lastDevice: deviceType,
              loginCount: firebase.firestore.FieldValue.increment(1),
              lastSessionMinutes: 0
            }, { merge: true });
          } catch (uErr) {}
        }
      }
    } catch (err) {
      console.warn("recordLoginLog warning:", err);
    } finally {
      window.CloudSyncService._recordingLoginLocks[userEmail] = false;
    }
  },

  // جلب سجلات الدخول (بأسلوب REST المباشر أولاً لضمان العمل السريع على الموبايل والكمبيوتر)
  getLoginLogs: async function(limitCount) {
    var self = this;
    var limitNum = limitCount || 200;
    var apiKey = (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) || "AIzaSyBgodgcRNLnPJrZMqJ_d2pdnyTvESDVeT8";

    var normalizeRestLog = function(doc) {
      var parsed = self.parseFirestoreDoc(doc);
      if (parsed && parsed.timestamp && parsed.timestamp.timestampValue) {
        parsed.timestamp = { seconds: Math.floor(new Date(parsed.timestamp.timestampValue).getTime() / 1000) };
      }
      return parsed;
    };

    var sortLogsDesc = function(list) {
      list.sort(function(a, b) {
        var tA = a.timestamp && a.timestamp.seconds ? a.timestamp.seconds : (new Date(a.createdAtClient || 0).getTime() / 1000);
        var tB = b.timestamp && b.timestamp.seconds ? b.timestamp.seconds : (new Date(b.createdAtClient || 0).getTime() / 1000);
        return tB - tA;
      });
      return list;
    };

    // 1. الجلب الفوري المرتب عبر Firestore REST runQuery
    try {
      var queryUrl = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents:runQuery?key=" + apiKey;
      var queryRes = await fetch(queryUrl, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "Cache-Control": "no-cache", "Pragma": "no-cache" },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "login_logs" }],
            orderBy: [{ field: { fieldPath: "timestamp" }, direction: "DESCENDING" }],
            limit: limitNum
          }
        })
      });
      if (queryRes.ok) {
        var rows = await queryRes.json();
        if (Array.isArray(rows)) {
          var restList = rows
            .filter(function(r) { return r && r.document; })
            .map(function(r) { return normalizeRestLog(r.document); });
          if (restList.length > 0) return restList;
        }
      }
    } catch (restErr) {
      console.warn("REST runQuery login_logs notice:", restErr && restErr.message);
    }

    // 2. بديل REST GET مباشر بدون ترتيب
    try {
      var directUrl = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/login_logs?pageSize=" + limitNum + "&key=" + apiKey;
      var directRes = await fetch(directUrl, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache", "Pragma": "no-cache" }
      });
      if (directRes.ok) {
        var directData = await directRes.json();
        if (directData && Array.isArray(directData.documents)) {
          return sortLogsDesc(directData.documents.map(normalizeRestLog));
        }
        return [];
      }
    } catch (directErr) {
      console.warn("REST direct login_logs notice:", directErr && directErr.message);
    }

    // 3. احتياط أخير عبر Firebase SDK
    if (!window.db) return [];
    try {
      var snap = await window.db.collection("login_logs")
        .orderBy("timestamp", "desc")
        .limit(limitNum)
        .get();
      var list = [];
      snap.forEach(function(doc) {
        list.push(Object.assign({ id: doc.id }, doc.data()));
      });
      return list;
    } catch (err) {
      try {
        var snapFallback = await window.db.collection("login_logs").limit(limitNum).get();
        var listFallback = [];
        snapFallback.forEach(function(doc) {
          listFallback.push(Object.assign({ id: doc.id }, doc.data()));
        });
        return sortLogsDesc(listFallback);
      } catch (err2) {
        console.warn("getLoginLogs error:", err2);
        return [];
      }
    }
  },

  // تفريغ السجل (يدوياً أو تلقائياً للحفاظ على المساحة وخفة السحابة)
  clearLoginLogs: async function() {
    if (!window.db) return true;
    try {
      var snap = await window.db.collection("login_logs").limit(300).get();
      var batch = window.db.batch();
      snap.forEach(function(doc) {
        batch.delete(doc.ref);
      });
      await batch.commit();
      return true;
    } catch (e) {
      console.warn("clearLoginLogs error:", e);
      throw e;
    }
  },

  // إرسال نبض التواجد السحابي (Heartbeat) وتحديث مدة المذاكرة بأقل استهلاك لفايربيز (كل 5 دقائق عند النشاط فقط)
  sendPresenceHeartbeat: async function(currentUser) {
    if (!currentUser || !currentUser.id || !window.db) return;
    try {
      var isAudioPlaying = false;
      try {
        if (window.__ACTIVE_PLAYING_AUDIO) isAudioPlaying = true;
        else if (document.querySelector("audio:not([paused])")) isAudioPlaying = true;
      } catch (eAud) {}
      var isTabVisible = (typeof document.visibilityState === "undefined" || document.visibilityState !== "hidden");
      if (!isTabVisible && !isAudioPlaying) {
        return;
      }

      // حماية من الإرسال المفرط المتتالي (بحد أقصى مرة كل 4.7 دقيقة)
      var key = "last_presence_beat_" + currentUser.id;
      var lastBeat = parseInt(sessionStorage.getItem(key) || "0", 10);
      var now = Date.now();
      var minIntervalMs = 280 * 1000;
      if (lastBeat > 0 && (now - lastBeat < minIntervalMs)) {
        return;
      }
      sessionStorage.setItem(key, String(now));

      var updatePayload = {
        lastActiveAt: firebase.firestore.FieldValue.serverTimestamp(),
        lastActiveClient: new Date().toISOString()
      };

      // حساب وقت المكوث والمذاكرة الفعلي وتراكم الدقائق
      if (lastBeat > 0) {
        var elapsedMs = now - lastBeat;
        if (elapsedMs >= 90 * 1000 && elapsedMs <= 12 * 60 * 1000) {
          var elapsedMins = Math.round(elapsedMs / 60000);
          if (elapsedMins > 0 && elapsedMins <= 10) {
            updatePayload.totalMinutes = firebase.firestore.FieldValue.increment(elapsedMins);
            updatePayload.lastSessionMinutes = firebase.firestore.FieldValue.increment(elapsedMins);
          }
        }
      }

      await window.db.collection("users").doc(currentUser.id).set(updatePayload, { merge: true });
    } catch(err) {
      // تجاهل هادئ لأخطاء الشبكة أثناء النبض
    }
  },

  // تحديث جزئي آمن لبيانات المستخدم عبر REST API (مع updateMask لمنع مسح بقية الحقول) واحتياط SDK
  updateUserProfile: async function(userId, updates) {
    var targetId = userId;
    if (!targetId && updates && updates.email) {
      targetId = "user_" + String(updates.email).trim().toLowerCase().replace(/[^a-zA-Z0-9]/g, "_");
    }
    if (!targetId) {
      throw new Error("تعذر تحديد معرف الحساب المطلوب تحديثه.");
    }

    var nowIso = new Date().toISOString();
    var allowedKeys = [
      "id", "email", "fullName", "phone", "whatsapp",
      "studyType", "studyYear", "church", "diocese", "governorate",
      "password", "status", "role"
    ];

    var cleanPatch = {};
    var restFields = {};
    var fieldPaths = [];

    allowedKeys.forEach(function(key) {
      if (updates && updates[key] !== undefined && updates[key] !== null) {
        var strVal = String(updates[key]);
        cleanPatch[key] = strVal;
        restFields[key] = { stringValue: strVal };
        fieldPaths.push(key);
      }
    });

    restFields.updatedAt = { timestampValue: nowIso };
    fieldPaths.push("updatedAt");
    cleanPatch.updatedAt = nowIso;

    if (updates && updates.reviewedAt) {
      restFields.reviewedAt = { timestampValue: nowIso };
      fieldPaths.push("reviewedAt");
      cleanPatch.reviewedAt = nowIso;
    }
    if (updates && updates.approvedAt) {
      restFields.approvedAt = { timestampValue: nowIso };
      fieldPaths.push("approvedAt");
      cleanPatch.approvedAt = nowIso;
    }

    var apiKey = (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) || "AIzaSyBgodgcRNLnPJrZMqJ_d2pdnyTvESDVeT8";
    var maskParams = fieldPaths.map(function(fp) {
      return "updateMask.fieldPaths=" + encodeURIComponent(fp);
    }).join("&");
    var patchUrl = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/users/" +
      encodeURIComponent(targetId) + "?" + maskParams + "&key=" + apiKey;

    var restSucceeded = false;
    try {
      var controller = (typeof AbortController !== "undefined") ? new AbortController() : null;
      var timeoutId = controller ? setTimeout(function() { controller.abort(); }, 10000) : null;
      var fetchOpts = {
        method: "PATCH",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "Cache-Control": "no-cache" },
        body: JSON.stringify({ fields: restFields })
      };
      if (controller) fetchOpts.signal = controller.signal;

      var res = await fetch(patchUrl, fetchOpts);
      if (timeoutId) clearTimeout(timeoutId);
      if (res.ok) {
        restSucceeded = true;
      } else {
        var errJson = await res.json().catch(function() { return {}; });
        console.warn("REST updateUserProfile non-ok:", res.status, errJson);
      }
    } catch (restErr) {
      console.warn("REST updateUserProfile fallback to SDK:", restErr && restErr.message);
    }

    if (!restSucceeded) {
      if (!window.db) {
        throw new Error("تعذر الاتصال بالسحابة لحفظ التعديلات. يرجى التحقق من الإنترنت والمحاولة مرة أخرى.");
      }
      var sdkPayload = Object.assign({}, cleanPatch, {
        updatedAt: (window.firebase && firebase.firestore && firebase.firestore.FieldValue)
          ? firebase.firestore.FieldValue.serverTimestamp()
          : nowIso
      });
      if (updates && updates.reviewedAt && window.firebase && firebase.firestore && firebase.firestore.FieldValue) {
        sdkPayload.reviewedAt = firebase.firestore.FieldValue.serverTimestamp();
      }
      if (updates && updates.approvedAt && window.firebase && firebase.firestore && firebase.firestore.FieldValue) {
        sdkPayload.approvedAt = firebase.firestore.FieldValue.serverTimestamp();
      }
      await Promise.race([
        window.db.collection("users").doc(targetId).set(sdkPayload, { merge: true }),
        new Promise(function(_, reject) {
          setTimeout(function() { reject(new Error("انتهت مهلة الاتصال بالسحابة. يرجى المحاولة مرة أخرى.")); }, 10000);
        })
      ]);
    }

    return Object.assign({ id: targetId }, cleanPatch);
  },

  // جلب بيانات مؤشر بنك الأسئلة المجمع الخفيفة من Firestore REST مباشرة (صفر استهلاك على Vercel)
  fetchQuestionBankMeta: async function() {
    var fsUrl = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/settings/question_bank";
    var res = await fetch(fsUrl, { headers: { "Accept": "application/json" } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error("تعذر قراءة بيانات بنك الأسئلة من السحابة.");
    var doc = await res.json();
    var f = (doc && doc.fields) || {};
    var getStr = function(k) { return (f[k] && f[k].stringValue) ? f[k].stringValue : ""; };
    var getNum = function(k) { return (f[k] && (f[k].integerValue !== undefined)) ? Number(f[k].integerValue) : 0; };
    return {
      fileId: getStr("fileId"),
      fileUrl: getStr("fileUrl"),
      folderId: getStr("folderId"),
      folderName: getStr("folderName"),
      updatedAt: getNum("updatedAt"),
      totalLectures: getNum("totalLectures"),
      totalQuestions: getNum("totalQuestions")
    };
  },

  // جلب ملف بنك الأسئلة الموحد مباشرة من Google Drive عبر Apps Script فقط (بدون المرور إطلاقاً على خادم Vercel الوسيط)
  fetchQuestionBankFromDrive: async function(fileId) {
    if (!fileId) return null;
    var scriptUrl = this._driveReadScriptUrl + "?action=getFile&fileId=" + encodeURIComponent(fileId);
    var res = await fetch(scriptUrl);
    if (!res.ok) throw new Error("تعذر الاتصال بجوجل درايف لجلب بنك الأسئلة.");
    var json = await res.json();
    if (!json || json.status !== "success" || !json.base64) {
      throw new Error("ملف بنك الأسئلة غير متاح حالياً على جوجل درايف.");
    }
    var text = this._decodeUtf8Base64(json.base64);
    var parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.lectures)) {
      throw new Error("تنسيق ملف بنك الأسئلة غير صالح.");
    }
    return parsed;
  },

  // إعادة بناء وتحديث ملف بنك الأسئلة الموحد على Google Drive للمشرف فقط (طلبان كحد أقصى بالتوازي بدون أي استهلاك لـ Vercel)
  rebuildQuestionBankOnDrive: async function(lecturesList, onProgress) {
    var utils = window.APP_UTILS || {};
    var cfg = window.APP_CONFIG || {};
    var endpoint = cfg.driveUploadEndpoint;
    if (!endpoint || typeof utils._postDriveJson !== "function") {
      throw new Error("بوابة الرفع إلى جوجل درايف غير متاحة.");
    }
    var self = this;
    var existingMeta = null;
    try { existingMeta = await this.fetchQuestionBankMeta(); } catch (e) { existingMeta = null; }

    var candidates = (Array.isArray(lecturesList) ? lecturesList : []).filter(function(l) {
      return l && l.contentDriveFileId && (Number(l.quizCount || 0) > 0 || (l.publishStatus && l.publishStatus.quiz === true));
    });
    candidates.sort(function(a, b) {
      var oa = (typeof a.orderIndex === "number") ? a.orderIndex : 999;
      var ob = (typeof b.orderIndex === "number") ? b.orderIndex : 999;
      if (oa !== ob) return oa - ob;
      return String(a.date || "").localeCompare(String(b.date || ""));
    });

    if (candidates.length === 0) {
      throw new Error("لا توجد محاضرات تحتوي على أسئلة كويز للتجميع.");
    }

    var bankLectures = [];
    var totalQuestions = 0;
    var failedCount = 0;

    // جلب حزمة كل محاضرة عبر Apps Script مباشرة (بدون fallback لـ /api/audio-proxy)
    for (var i = 0; i < candidates.length; i += 2) {
      var chunk = candidates.slice(i, i + 2);
      var chunkResults = await Promise.all(chunk.map(async function(lec) {
        try {
          var scriptUrl = self._driveReadScriptUrl + "?action=getFile&fileId=" + encodeURIComponent(lec.contentDriveFileId);
          var r = await fetch(scriptUrl);
          if (!r.ok) throw new Error("GAS HTTP " + r.status);
          var j = await r.json();
          if (!j || j.status !== "success" || !j.base64) throw new Error("GAS empty");
          var b = JSON.parse(self._decodeUtf8Base64(j.base64));
          var qq = Array.isArray(b.quizQuestions) ? b.quizQuestions : [];
          if (qq.length === 0) return null;
          var cleanQs = qq.map(function(q, idx) {
            return {
              id: q.id || (lec.id + "-q-" + (idx + 1)),
              question: q.question || "",
              options: Array.isArray(q.options) ? q.options : [],
              correctAnswerIndex: typeof q.correctAnswerIndex === "number" ? q.correctAnswerIndex : 0,
              explanation: q.explanation || "",
              sourceQuote: q.sourceQuote || "",
              timestamp: q.timestamp || "",
              hint: q.hint || ""
            };
          });
          return {
            id: lec.id,
            orderIndex: (typeof lec.orderIndex === "number") ? lec.orderIndex : 999,
            date: lec.date || "",
            title: lec.title || "",
            subject: lec.subject || "عام",
            speaker: lec.speaker || "",
            mediaUrl: lec.mediaUrl || lec.youtubeUrl || "",
            isPublished: !(lec.publishStatus && lec.publishStatus.quiz === false),
            questions: cleanQs
          };
        } catch (errOne) {
          failedCount++;
          return null;
        }
      }));
      for (var c = 0; c < chunkResults.length; c++) {
        if (chunkResults[c]) {
          bankLectures.push(chunkResults[c]);
          totalQuestions += chunkResults[c].questions.length;
        }
      }
      if (typeof onProgress === "function") {
        onProgress(Math.min(i + chunk.length, candidates.length), candidates.length, chunk[chunk.length - 1].title || "");
      }
    }

    if (bankLectures.length === 0) {
      throw new Error("تعذر جلب أي محاضرة من جوجل درايف أثناء التجميع.");
    }

    var nowTs = Math.floor(Date.now() / 1000);
    var bank = {
      version: 1,
      updatedAt: nowTs,
      totalLectures: bankLectures.length,
      totalQuestions: totalQuestions,
      lectures: bankLectures
    };
    var b64 = this._encodeUtf8Base64(JSON.stringify(bank));
    var upRes = await utils._postDriveJson(endpoint, {
      fileName: "بنك_الأسئلة_المجمع_للمحاضرات.json",
      mimeType: "application/json",
      base64Data: b64,
      parentFolderId: "15c7wHS9H4CymMD8egGj-8c223bKgKi-w",
      folderName: "00 - بنك الأسئلة المجمع",
      targetFolderId: (existingMeta && existingMeta.folderId) ? existingMeta.folderId : "",
      existingFileId: (existingMeta && existingMeta.fileId) ? existingMeta.fileId : "",
      moveToFolder: true
    }, 180000);

    var fileId = (upRes && upRes.fileId) ? upRes.fileId : (existingMeta ? existingMeta.fileId : "");
    var fileUrl = (upRes && upRes.fileUrl) ? upRes.fileUrl : ("https://drive.google.com/file/d/" + fileId + "/view");
    var folderId = (upRes && upRes.folderId) ? upRes.folderId : (existingMeta ? existingMeta.folderId : "");
    var folderName = (upRes && upRes.folderName) ? upRes.folderName : "00 - بنك الأسئلة المجمع";

    var patchFields = {
      fileId: { stringValue: fileId },
      fileUrl: { stringValue: fileUrl },
      folderId: { stringValue: folderId },
      folderName: { stringValue: folderName },
      updatedAt: { integerValue: String(nowTs) },
      updatedIso: { stringValue: new Date().toISOString() },
      totalLectures: { integerValue: String(bankLectures.length) },
      totalQuestions: { integerValue: String(totalQuestions) },
      failedLectures: { integerValue: String(failedCount) }
    };
    var mask = Object.keys(patchFields).map(function(k) { return "updateMask.fieldPaths=" + encodeURIComponent(k); }).join("&");
    var fsRes = await fetch("https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/settings/question_bank?" + mask, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: patchFields })
    });
    if (!fsRes.ok) {
      throw new Error("تم رفع الملف على جوجل درايف لكن تعذر تحديث المؤشر في السحابة.");
    }

    return {
      bank: bank,
      meta: {
        fileId: fileId,
        fileUrl: fileUrl,
        folderId: folderId,
        folderName: folderName,
        updatedAt: nowTs,
        totalLectures: bankLectures.length,
        totalQuestions: totalQuestions
      }
    };
  },

  // تحديث ديناميكي لمحاضرة واحدة فقط داخل ملف بنك الأسئلة الموحد على Google Drive فور حفظ تعديلات الكويز (صفر استهلاك على Vercel)
  syncSingleLectureIntoQuestionBank: async function(lecture, quizQuestions) {
    if (!lecture || !lecture.id || !Array.isArray(quizQuestions) || quizQuestions.length === 0) return null;
    var utils = window.APP_UTILS || {};
    var cfg = window.APP_CONFIG || {};
    var endpoint = cfg.driveUploadEndpoint;
    if (!endpoint || typeof utils._postDriveJson !== "function") return null;

    var meta = await this.fetchQuestionBankMeta();
    if (!meta || !meta.fileId) return null;

    var bank = await this.fetchQuestionBankFromDrive(meta.fileId);
    if (!bank || !Array.isArray(bank.lectures)) return null;

    var cleanQs = quizQuestions.map(function(q, idx) {
      return {
        id: q.id || (lecture.id + "-q-" + (idx + 1)),
        question: q.question || "",
        options: Array.isArray(q.options) ? q.options : [],
        correctAnswerIndex: typeof q.correctAnswerIndex === "number" ? q.correctAnswerIndex : 0,
        explanation: q.explanation || "",
        sourceQuote: q.sourceQuote || "",
        timestamp: q.timestamp || "",
        hint: q.hint || ""
      };
    });

    var updatedEntry = {
      id: lecture.id,
      orderIndex: (typeof lecture.orderIndex === "number") ? lecture.orderIndex : 999,
      date: lecture.date || "",
      title: lecture.title || "",
      subject: lecture.subject || "عام",
      speaker: lecture.speaker || "",
      mediaUrl: lecture.mediaUrl || lecture.youtubeUrl || "",
      isPublished: !(lecture.publishStatus && lecture.publishStatus.quiz === false),
      questions: cleanQs
    };

    var replaced = false;
    var nextLectures = bank.lectures.map(function(item) {
      if (item && item.id === lecture.id) {
        replaced = true;
        return updatedEntry;
      }
      return item;
    });
    if (!replaced) nextLectures.push(updatedEntry);

    nextLectures.sort(function(a, b) {
      var oa = (typeof a.orderIndex === "number") ? a.orderIndex : 999;
      var ob = (typeof b.orderIndex === "number") ? b.orderIndex : 999;
      if (oa !== ob) return oa - ob;
      return String(a.date || "").localeCompare(String(b.date || ""));
    });

    var totalQuestions = 0;
    for (var i = 0; i < nextLectures.length; i++) {
      totalQuestions += Array.isArray(nextLectures[i].questions) ? nextLectures[i].questions.length : 0;
    }

    var nowTs = Math.floor(Date.now() / 1000);
    var nextBank = {
      version: 1,
      updatedAt: nowTs,
      totalLectures: nextLectures.length,
      totalQuestions: totalQuestions,
      lectures: nextLectures
    };

    var b64 = this._encodeUtf8Base64(JSON.stringify(nextBank));
    var upRes = await utils._postDriveJson(endpoint, {
      fileName: "بنك_الأسئلة_المجمع_للمحاضرات.json",
      mimeType: "application/json",
      base64Data: b64,
      parentFolderId: "15c7wHS9H4CymMD8egGj-8c223bKgKi-w",
      folderName: meta.folderName || "00 - بنك الأسئلة المجمع",
      targetFolderId: meta.folderId || "",
      existingFileId: meta.fileId,
      moveToFolder: false
    }, 180000);

    var fileId = (upRes && upRes.fileId) ? upRes.fileId : meta.fileId;
    var patchFields = {
      fileId: { stringValue: fileId },
      updatedAt: { integerValue: String(nowTs) },
      updatedIso: { stringValue: new Date().toISOString() },
      totalLectures: { integerValue: String(nextLectures.length) },
      totalQuestions: { integerValue: String(totalQuestions) }
    };
    var mask = Object.keys(patchFields).map(function(k) { return "updateMask.fieldPaths=" + encodeURIComponent(k); }).join("&");
    await fetch("https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/settings/question_bank?" + mask, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: patchFields })
    });

    try {
      if (utils.setLocal) utils.setLocal("counsel_question_bank_cache_v1", nextBank);
      else localStorage.setItem("counsel_question_bank_cache_v1", JSON.stringify(nextBank));
    } catch (e) {}

    return nextBank;
  },

  // === مزامنة التقدم الدراسي الخفيفة بين الأجهزة (بدون مؤقت دوري، صفر استهلاك على Vercel، وصفر قراءات إضافية على Firebase) ===
  // تُخزّن داخل حقل نصي واحد مضغوط studyProgressJson في مستند المستخدم الحالي الذي يقرؤه التطبيق بالفعل عند الفتح.
  _progressState: {
    userId: "",
    data: null,
    dirty: false,
    timer: null,
    lastJson: "",
    listenersAttached: false,
    localMetaKey: "counsel_progress_sync_meta_v1"
  },

  _loadLocalProgressMeta: function() {
    var st = this._progressState;
    if (st.data && typeof st.data === "object") return st.data;
    var base = { completed: {}, audioPos: {}, lastChap: {}, bookPage: {}, lecPos: {}, lastAudio: null, lastLecture: null, updatedAt: 0 };
    try {
      var raw = localStorage.getItem(st.localMetaKey);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          base.completed = parsed.completed || {};
          base.audioPos = parsed.audioPos || {};
          base.lastChap = parsed.lastChap || {};
          base.bookPage = parsed.bookPage || {};
          base.lecPos = parsed.lecPos || {};
          base.lastAudio = parsed.lastAudio || null;
          base.lastLecture = parsed.lastLecture || null;
          base.updatedAt = Number(parsed.updatedAt || 0);
        }
      }
    } catch (e) {}
    st.data = base;
    return base;
  },

  _saveLocalProgressMeta: function() {
    var st = this._progressState;
    if (!st.data) return;
    try {
      localStorage.setItem(st.localMetaKey, JSON.stringify(st.data));
    } catch (e) {}
  },

  initProgressLifecycleListeners: function(userId) {
    var st = this._progressState;
    if (userId) st.userId = String(userId);
    if (st.listenersAttached || typeof window === "undefined") return;
    st.listenersAttached = true;
    var self = this;
    var onHide = function() {
      if (document.visibilityState === "hidden") {
        self.flushStudyProgress(true);
      }
    };
    var onPageHide = function() {
      self.flushStudyProgress(true);
    };
    try {
      document.addEventListener("visibilitychange", onHide);
      window.addEventListener("pagehide", onPageHide);
    } catch (e) {}
  },

  // دمج بيانات السحابة مع التقدم المحلي بحيث يفوز الأحدث زمنياً لكل عنصر دون مسح أي تقدم
  mergeCloudStudyProgress: function(userId, rawCloudJson) {
    if (!userId) return false;
    var st = this._progressState;
    st.userId = String(userId);
    this.initProgressLifecycleListeners(userId);

    var rawStr = typeof rawCloudJson === "string" ? rawCloudJson.trim() : "";
    if (rawStr && rawStr === st.lastJson) return false;

    var local = this._loadLocalProgressMeta();
    var cloud = null;
    if (rawStr) {
      try { cloud = JSON.parse(rawStr); } catch (e) { cloud = null; }
    }

    var changedLocal = false;
    var localNewer = false;

    var mergeMap = function(localMap, cloudMap) {
      var keys = {};
      Object.keys(localMap || {}).forEach(function(k) { keys[k] = true; });
      Object.keys(cloudMap || {}).forEach(function(k) { keys[k] = true; });
      Object.keys(keys).forEach(function(k) {
        var lv = localMap[k];
        var cv = cloudMap ? cloudMap[k] : undefined;
        var lt = lv && typeof lv === "object" ? Number(lv.t || 0) : 0;
        var ct = cv && typeof cv === "object" ? Number(cv.t || 0) : 0;
        if (cv && (!lv || ct > lt)) {
          localMap[k] = cv;
          changedLocal = true;
        } else if (lv && (!cv || lt > ct)) {
          localNewer = true;
        }
      });
    };

    if (cloud && typeof cloud === "object") {
      mergeMap(local.completed, cloud.completed || {});
      mergeMap(local.audioPos, cloud.audioPos || {});
      mergeMap(local.lastChap, cloud.lastChap || {});
      mergeMap(local.bookPage, cloud.bookPage || {});
      mergeMap(local.lecPos, cloud.lecPos || {});

      var la = local.lastAudio;
      var ca = cloud.lastAudio;
      var lat = la && typeof la === "object" ? Number(la.t || 0) : 0;
      var cat = ca && typeof ca === "object" ? Number(ca.t || 0) : 0;
      if (ca && (!la || cat > lat)) {
        local.lastAudio = ca;
        changedLocal = true;
      } else if (la && (!ca || lat > cat)) {
        localNewer = true;
      }

      var ll = local.lastLecture;
      var cl = cloud.lastLecture;
      var llt = ll && typeof ll === "object" ? Number(ll.t || 0) : 0;
      var clt = cl && typeof cl === "object" ? Number(cl.t || 0) : 0;
      if (cl && (!ll || clt > llt)) {
        local.lastLecture = cl;
        changedLocal = true;
      } else if (ll && (!cl || llt > clt)) {
        localNewer = true;
      }

      if (rawStr) st.lastJson = rawStr;
    }

    // في أول مزامنة: إذا كان لدى المستخدم بيانات محلية قديمة (قبل تفعيل المزامنة) نقرأها مرة واحدة فقط
    var utils = window.APP_UTILS || {};
    if (changedLocal) {
      this._applyMergedProgressToLocalStorage(local);
      this._saveLocalProgressMeta();
      try {
        window.dispatchEvent(new Event("counsel_progress_synced"));
      } catch (e) {}
    } else if (!cloud) {
      // استيراد خفيف للمحاضرات المكتملة المحلية الموجودة مسبقاً لرفعها أول مرة فقط
      try {
        var existingComp = utils.getLocal ? utils.getLocal("counsel_completed_lectures", []) : JSON.parse(localStorage.getItem("counsel_completed_lectures") || "[]");
        if (Array.isArray(existingComp) && existingComp.length > 0 && Object.keys(local.completed).length === 0) {
          var nowT = Math.floor(Date.now() / 1000);
          existingComp.forEach(function(id) {
            if (id) local.completed[id] = { v: 1, t: nowT };
          });
          local.updatedAt = nowT;
          this._saveLocalProgressMeta();
          st.dirty = true;
          localNewer = true;
        }
      } catch (e) {}
    }

    // إذا كان الجهاز المحلي يحمل عناصر أحدث فعلياً، نرفعها مرة واحدة فقط بدقة
    if (localNewer && !st.dirty) {
      st.dirty = true;
    }
    if (localNewer && st.dirty && !st.timer) {
      var self = this;
      st.timer = setTimeout(function() {
        st.timer = null;
        self.flushStudyProgress(false);
      }, 2500);
    }
    return changedLocal;
  },

  _applyMergedProgressToLocalStorage: function(data) {
    if (!data) return;
    var utils = window.APP_UTILS || {};
    try {
      // 1. المحاضرات المكتملة
      if (data.completed && Object.keys(data.completed).length > 0) {
        var compList = [];
        Object.keys(data.completed).forEach(function(id) {
          if (data.completed[id] && data.completed[id].v === 1) compList.push(id);
        });
        if (utils.setLocal) utils.setLocal("counsel_completed_lectures", compList);
        else localStorage.setItem("counsel_completed_lectures", JSON.stringify(compList));
      }
      // 2. مواضع الصوت (كتب وفصول)
      Object.keys(data.audioPos || {}).forEach(function(key) {
        var item = data.audioPos[key];
        if (!item) return;
        var pos = Number(item.v || 0);
        if (pos > 0) localStorage.setItem("counsel_audio_pos_" + key, String(pos));
        else localStorage.removeItem("counsel_audio_pos_" + key);
      });
      // 3. آخر فصل صوتي لكل كتاب
      Object.keys(data.lastChap || {}).forEach(function(bookId) {
        var item = data.lastChap[bookId];
        if (item && item.v) localStorage.setItem("counsel_audio_last_chap_" + bookId, String(item.v));
      });
      // 4. آخر صفحة PDF لكل كتاب
      Object.keys(data.bookPage || {}).forEach(function(bookId) {
        var item = data.bookPage[bookId];
        var pg = Number(item && item.v || 0);
        if (pg >= 1) {
          if (utils.setLocal) utils.setLocal("counsel_book_page_" + bookId, pg);
          else localStorage.setItem("counsel_book_page_" + bookId, String(pg));
        }
      });
      // 5. آخر مسار صوتي قيد التشغيل
      if (data.lastAudio && data.lastAudio.v && typeof data.lastAudio.v === "object") {
        localStorage.setItem("counsel_last_audio_track", JSON.stringify(data.lastAudio.v));
        try { window.dispatchEvent(new Event("counsel_audio_state_change")); } catch (e) {}
      }
      // 6. آخر محاضرة وتبويب ونسبة قراءة
      if (data.lastLecture && data.lastLecture.v && typeof data.lastLecture.v === "object") {
        localStorage.setItem("counsel_last_lecture_progress", JSON.stringify(data.lastLecture.v));
        try { window.dispatchEvent(new Event("counsel_lecture_progress_change")); } catch (e) {}
      }
    } catch (e) {}
  },

  // تسجيل أي تحديث تقدم محلياً مع حفظ سحابي ذكي عند الطلب/الإيقاف/التوقف (بدون مؤقت دوري)
  recordStudyProgress: function(kind, key, value, options) {
    var st = this._progressState;
    var activeUser = st.userId;
    if (!activeUser) {
      try {
        var u = window.APP_UTILS && window.APP_UTILS.getLocal ? window.APP_UTILS.getLocal("counsel_current_user", null) : null;
        if (u && u.id) {
          activeUser = String(u.id);
          st.userId = activeUser;
        }
      } catch (e) {}
    }
    if (!activeUser || !kind || !key) return;
    this.initProgressLifecycleListeners(activeUser);

    var opts = options || {};
    var data = this._loadLocalProgressMeta();
    var nowT = Math.floor(Date.now() / 1000);

    if (kind === "completed") {
      data.completed[key] = { v: value ? 1 : 0, t: nowT };
    } else if (kind === "audioPos") {
      data.audioPos[key] = { v: Math.max(0, Math.floor(Number(value) || 0)), t: nowT };
    } else if (kind === "lastChap") {
      data.lastChap[key] = { v: String(value || ""), t: nowT };
    } else if (kind === "bookPage") {
      data.bookPage[key] = { v: Math.max(1, Math.floor(Number(value) || 1)), t: nowT };
    } else if (kind === "lecPos") {
      data.lecPos[key] = { v: Math.max(0, Math.floor(Number(value) || 0)), t: nowT };
    } else if (kind === "lastAudio") {
      if (value && typeof value === "object") {
        // نسخة خفيفة جداً بدون أي نصوص ضخمة
        data.lastAudio = {
          v: {
            type: value.type || "book",
            bookId: value.bookId || "",
            bookTitle: value.bookTitle || "",
            bookCoverUrl: value.bookCoverUrl || "",
            chapterId: value.chapterId || "",
            chapterTitle: value.chapterTitle || "",
            chapterAudioUrl: value.chapterAudioUrl || "",
            position: Math.max(0, Math.floor(Number(value.position) || 0)),
            duration: Math.max(0, Math.floor(Number(value.duration) || 0)),
            updatedAt: Date.now()
          },
          t: nowT
        };
      }
    } else if (kind === "lastLecture") {
      if (value && typeof value === "object" && value.lectureId) {
        data.lastLecture = {
          v: {
            lectureId: String(value.lectureId),
            title: String(value.title || ""),
            tab: String(value.tab || "summary"),
            tabLabel: String(value.tabLabel || "الملخص"),
            pct: Math.max(0, Math.min(100, Math.round(Number(value.pct) || 0))),
            updatedAt: Date.now()
          },
          t: nowT
        };
      }
    } else {
      return;
    }

    data.updatedAt = nowT;
    this._saveLocalProgressMeta();
    st.dirty = true;

    // الجدولة الذكية: فقط عند flushNow أو debounceMs (ولا توجد أي مؤقتات دورية أثناء التشغيل)
    if (opts.flushNow || opts.debounceMs) {
      var waitMs = opts.flushNow ? 1500 : Number(opts.debounceMs || 4000);
      if (st.timer) clearTimeout(st.timer);
      var self = this;
      st.timer = setTimeout(function() {
        st.timer = null;
        self.flushStudyProgress(false);
      }, waitMs);
    }
  },

  // كتابة واحدة مضغوطة إلى users/{userId} عبر REST فقط إذا كان هناك تغيير فعلي
  flushStudyProgress: function(useKeepalive) {
    var st = this._progressState;
    if (st.timer) {
      clearTimeout(st.timer);
      st.timer = null;
    }
    if (!st.dirty || !st.userId || !st.data) return Promise.resolve(false);

    var jsonStr = "";
    try { jsonStr = JSON.stringify(st.data); } catch (e) { return Promise.resolve(false); }
    if (!jsonStr || jsonStr === st.lastJson) {
      st.dirty = false;
      return Promise.resolve(false);
    }
    // حماية حجم الحقل: ألا يتجاوز 60 كيلوبايت في أقصى الحالات
    if (jsonStr.length > 60000) return Promise.resolve(false);

    st.dirty = false;
    var prevLast = st.lastJson;
    st.lastJson = jsonStr;

    var apiKey = (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) || "";
    var patchUrl = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/users/" +
      encodeURIComponent(st.userId) + "?updateMask.fieldPaths=studyProgressJson" + (apiKey ? ("&key=" + apiKey) : "");

    return fetch(patchUrl, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: {
          studyProgressJson: { stringValue: jsonStr }
        }
      }),
      keepalive: Boolean(useKeepalive)
    }).then(function(res) {
      if (!res || !res.ok) {
        st.dirty = true;
        st.lastJson = prevLast;
        return false;
      }
      return true;
    }).catch(function() {
      st.dirty = true;
      st.lastJson = prevLast;
      return false;
    });
  }
};

window.cloudSync = window.CloudSyncService;
