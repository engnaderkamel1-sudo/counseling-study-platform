// دوال مساعدة عامة للتعامل مع التخزين المحلي، روابط جوجل درايف، وتنسيق الوقت
window.APP_UTILS = window.utils = {
  // استخراج المعرف المباشر من رابط جوجل درايف
  extractDriveId: function(url) {
    if (!url) return "";
    var str = String(url).trim();
    var match = str.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (match && match[1]) return match[1];
    match = str.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (match && match[1]) return match[1];
    // إذا كان الرابط رابط ويب كامل وليس درايف (مثل Hugging Face, Firebase, أو رابط MP3 خارجي)، ليس درايف
    if (str.indexOf("http://") === 0 || str.indexOf("https://") === 0 || str.indexOf("blob:") === 0 || str.indexOf("data:") === 0) {
      return "";
    }
    // إذا كان معرف خام (Drive ID) بدون بروتوكول
    if (str.length >= 15 && str.length <= 60 && !/\s/.test(str)) {
      return str;
    }
    return "";
  },

  // تحويل رابط جوجل درايف إلى رابط تشغيل وتضمين مباشر
  getDrivePreviewUrl: function(driveIdOrUrl) {
    var id = window.APP_UTILS.extractDriveId(driveIdOrUrl);
    if (!id) return "";
    return "https://drive.google.com/file/d/" + id + "/preview";
  },

  // تحويل رابط جوجل درايف إلى رابط صورة مباشر وسريع لعرض الأغلفة (يدعم lh3 المباشر و thumbnail)
  getDriveImageUrl: function(driveIdOrUrl) {
    if (!driveIdOrUrl) return "";
    var str = String(driveIdOrUrl).trim();
    if (!str || str.startsWith("data:") || str.startsWith("blob:")) return str;
    var id = window.APP_UTILS.extractDriveId(str);
    if (id && id.length >= 15 && !id.startsWith("http")) {
      return "https://lh3.googleusercontent.com/d/" + id;
    }
    return str;
  },

  // تنسيق الثواني إلى دقائق وثوانٍ
  formatDuration: function(seconds) {
    if (!seconds || isNaN(seconds)) return "00:00";
    var m = Math.floor(seconds / 60);
    var s = Math.floor(seconds % 60);
    return (m < 10 ? "0" + m : m) + ":" + (s < 10 ? "0" + s : s);
  },

  // تنسيق المدة الزمنية بنص عربي واضح ومريح للموبايل
  formatArabicDuration: function(seconds) {
    if (!seconds || isNaN(seconds) || seconds <= 0) return "0 ثانية";
    var totalSec = Math.round(seconds);
    var hours = Math.floor(totalSec / 3600);
    var mins = Math.floor((totalSec % 3600) / 60);
    var secs = totalSec % 60;
    if (hours > 0) {
      if (mins > 0) return hours + " ساعة و " + mins + " دقيقة";
      return hours + " ساعة";
    }
    if (mins > 0) {
      if (secs > 0) return mins + " دقيقة و " + secs + " ثانية";
      return mins + " دقيقة";
    }
    return secs + " ثانية";
  },

  // حفظ واسترجاع من التخزين المحلي
  getLocal: function(key, defaultValue) {
    try {
      var item = localStorage.getItem(key);
      return item ? JSON.parse(item) : defaultValue;
    } catch (e) {
      return defaultValue;
    }
  },

  setLocal: function(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  },

  removeLocal: function(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {}
  },

  // استرجاع آخر تراك صوتي مسجل أو اكتشافه بذكاء من سجل الاستماع السابق
  resolveLastAudioRecord: function() {
    try {
      var raw = localStorage.getItem("counsel_last_audio_track");
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.bookId) return parsed;
      }
    } catch (e) {}

    // فحص ذكي للذاكرة السابقة إذا كان المستخدم قد استمع لكتاب قبل التحديث
    try {
      var booksRaw = localStorage.getItem("counsel_books_data") || localStorage.getItem("counsel_books");
      var booksList = booksRaw ? JSON.parse(booksRaw) : [];
      if (!Array.isArray(booksList) || booksList.length === 0) return null;

      var activeBookId = localStorage.getItem("counsel_active_book_id");
      var candidateBook = null;

      if (activeBookId) {
        candidateBook = booksList.find(function(b) { return b && b.id === activeBookId; });
      }

      // إذا لم يكن الكتاب النشط يحتوي على فصول صوتية، نبحث عن أول كتاب به فصول واستماع
      if (!candidateBook || !candidateBook.audioChapters || candidateBook.audioChapters.length === 0) {
        for (var i = 0; i < booksList.length; i++) {
          var b = booksList[i];
          if (!b || !b.id) continue;
          var lastChap = localStorage.getItem("counsel_audio_last_chap_" + b.id);
          if (lastChap) {
            candidateBook = b;
            break;
          }
        }
      }

      // إذا ما زال غير موجود، نأخذ أول كتاب به فصول صوتية أو نصوص جاهزة
      if (!candidateBook) {
        candidateBook = booksList.find(function(b) {
          return b && b.audioChapters && b.audioChapters.some(function(c) { return c && ((c.audioUrl && c.audioUrl.trim()) || (c.text && c.text.trim())); });
        });
      }

      if (candidateBook) {
        var chaps = candidateBook.audioChapters || [];
        var audioChaps = chaps.filter(function(c) { return c && ((c.audioUrl && c.audioUrl.trim()) || (c.text && c.text.trim())); });
        if (audioChaps.length > 0) {
          var lastChId = localStorage.getItem("counsel_audio_last_chap_" + candidateBook.id);
          var targetChap = audioChaps.find(function(c) { return c.id === lastChId; }) || audioChaps[0];
          var posStr = localStorage.getItem("counsel_audio_pos_" + candidateBook.id + "_" + targetChap.id);
          var pos = (posStr && !isNaN(parseFloat(posStr))) ? parseFloat(posStr) : 0;
          return {
            type: "chapter",
            bookId: candidateBook.id,
            bookTitle: candidateBook.title || "مرجع دراسي",
            bookCoverUrl: candidateBook.coverUrl || "",
            chapterId: targetChap.id,
            chapterTitle: targetChap.title || "فصل صوتي",
            chapterAudioUrl: targetChap.audioUrl || "",
            chapterText: targetChap.text || "",
            position: pos,
            duration: targetChap.audioDuration || 0,
            updatedAt: Date.now()
          };
        }
      }
    } catch (err) {}
    return null;
  },

  // تخزين الملفات الكبيرة (PDFs) بدون إنترنت عبر IndexedDB
  openOfflineDb: function() {
    return new Promise(function(resolve, reject) {
      if (!("indexedDB" in window)) {
        reject(new Error("IndexedDB غير مدعوم"));
        return;
      }
      var req = indexedDB.open("counsel_offline_storage", 3);
      req.onupgradeneeded = function(e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains("books_pdf")) {
          db.createObjectStore("books_pdf", { keyPath: "bookId" });
        }
        if (!db.objectStoreNames.contains("pages_cache")) {
          db.createObjectStore("pages_cache", { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains("lectures_audio")) {
          db.createObjectStore("lectures_audio", { keyPath: "lecId" });
        }
      };
      req.onsuccess = function(e) { resolve(e.target.result); };
      req.onerror = function(e) { reject(e.target.error); };
    });
  },

  saveOfflinePdf: async function(bookId, blobData) {
    try {
      var db = await window.APP_UTILS.openOfflineDb();
      return new Promise(function(resolve, reject) {
        var tx = db.transaction("books_pdf", "readwrite");
        var store = tx.objectStore("books_pdf");
        var req = store.put({ bookId: bookId, data: blobData, savedAt: Date.now() });
        req.onsuccess = function() { resolve(true); };
        req.onerror = function(e) { reject(e.target.error); };
      });
    } catch (e) {
      console.warn("Offline save failed:", e);
      return false;
    }
  },

  getOfflinePdf: async function(bookId) {
    try {
      var db = await window.APP_UTILS.openOfflineDb();
      return new Promise(function(resolve, reject) {
        var tx = db.transaction("books_pdf", "readonly");
        var store = tx.objectStore("books_pdf");
        var req = store.get(bookId);
        req.onsuccess = function(e) {
          if (e.target.result && e.target.result.data) {
            resolve(e.target.result.data);
          } else {
            resolve(null);
          }
        };
        req.onerror = function() { resolve(null); };
      });
    } catch (e) {
      return null;
    }
  },

  removeOfflinePdf: async function(bookId) {
    try {
      var db = await window.APP_UTILS.openOfflineDb();
      return new Promise(function(resolve, reject) {
        var tx = db.transaction("books_pdf", "readwrite");
        var store = tx.objectStore("books_pdf");
        var req = store.delete(bookId);
        req.onsuccess = function() { resolve(true); };
        req.onerror = function() { resolve(false); };
      });
    } catch (e) {
      return false;
    }
  },

  // حفظ واسترجاع الصوت في الذاكرة للتشغيل بدون إنترنت (Offline Mode)
  saveOfflineAudio: async function(lecId, blobData) {
    try {
      var db = await window.APP_UTILS.openOfflineDb();
      return new Promise(function(resolve, reject) {
        var tx = db.transaction("lectures_audio", "readwrite");
        var store = tx.objectStore("lectures_audio");
        var req = store.put({ lecId: lecId, data: blobData, savedAt: Date.now() });
        req.onsuccess = function() { resolve(true); };
        req.onerror = function(e) { reject(e.target.error); };
      });
    } catch (e) {
      console.warn("saveOfflineAudio error:", e);
      return false;
    }
  },

  getOfflineAudio: async function(lecId) {
    try {
      var db = await window.APP_UTILS.openOfflineDb();
      return new Promise(function(resolve, reject) {
        var tx = db.transaction("lectures_audio", "readonly");
        var store = tx.objectStore("lectures_audio");
        var req = store.get(lecId);
        req.onsuccess = function(e) {
          if (e.target.result && e.target.result.data) {
            resolve(e.target.result.data);
          } else {
            resolve(null);
          }
        };
        req.onerror = function() { resolve(null); };
      });
    } catch (e) {
      return null;
    }
  },

  removeOfflineAudio: async function(lecId) {
    try {
      var db = await window.APP_UTILS.openOfflineDb();
      return new Promise(function(resolve, reject) {
        var tx = db.transaction("lectures_audio", "readwrite");
        var store = tx.objectStore("lectures_audio");
        var req = store.delete(lecId);
        req.onsuccess = function() { resolve(true); };
        req.onerror = function() { resolve(false); };
      });
    } catch (e) {
      return false;
    }
  },

  // التحقق مما إذا كان الفصل مكتملاً استخراجه بالكامل
  isChapterComplete: function(c, nextChap) {
    if (!c || !c.text || c.text.trim().length < 30) return false;
    if (c.isComplete) return true;
    var sP = Number(c.startPage) || 1;
    var eP = Number(c.endPage) || 0;
    if (!eP && nextChap && nextChap.startPage) {
      eP = Math.max(sP, Number(nextChap.startPage) - 1);
    }
    if (!eP) eP = sP;
    var lastP = Number(c.lastExtractedPage);
    // السماح بنقص صفحة واحدة في النهاية إذا كان الفصل يحتوي على نص كبير (نظراً لأن الصفحة الأخيرة غالباً ما تكون بيضاء أو بها فاصل)
    if (lastP && eP && lastP < (eP - 1)) return false;
    if (eP > sP) {
      if (lastP && lastP >= (eP - 1)) return true;
      var totalPages = eP - sP + 1;
      if (c.text.trim().length < Math.min(1000, totalPages * 50)) return false;
    }
    return true;
  },

  // كاش النصوص المستخرجة لكل صفحة لتوفير الـ Quota وتسريع الاستئناف الفوري
  getCachedPageText: function(bookId, pageNum) {
    if (!bookId || !pageNum) return null;
    try {
      var key = "counsel_ocr_p_" + bookId + "_" + pageNum;
      var cached = localStorage.getItem(key);
      if (cached && cached.trim()) return cached;
    } catch (e) {}
    return null;
  },

  setCachedPageText: function(bookId, pageNum, text) {
    if (!bookId || !pageNum || !text) return;
    var key = "counsel_ocr_p_" + bookId + "_" + pageNum;

    // 1. حفظ في المستودع الموسع IndexedDB غير المحدود بـ 5MB
    if ("indexedDB" in window && window.APP_UTILS.openOfflineDb) {
      window.APP_UTILS.openOfflineDb().then(function(db) {
        if (db && db.objectStoreNames.contains("pages_cache")) {
          var tx = db.transaction("pages_cache", "readwrite");
          tx.objectStore("pages_cache").put({ key: key, text: text, time: Date.now() });
        }
      }).catch(function() {});
    }

    // 2. حفظ احتياطي سريع في localStorage مع حماية من انهيار الحصة QuotaExceeded
    try {
      localStorage.setItem(key, text);
    } catch (eQuota) {
      try {
        var toRemove = [];
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && k.indexOf("counsel_ocr_p_") === 0) toRemove.push(k);
        }
        toRemove.slice(0, 15).forEach(function(k) { localStorage.removeItem(k); });
        localStorage.setItem(key, text);
      } catch (eFinal) {}
    }
  },

  // تدقيق وفحص سلامة الكتاب وفصوله إلزامياً قبل النشر للدارسين (Quality Gate)
  auditBookQuality: function(book) {
    if (!book) return { isPublishable: false, score: 0, issues: ["الكتاب غير محدد"], chaptersAudit: [] };
    var chaps = book.audioChapters || [];
    if (chaps.length === 0) {
      return { isPublishable: false, score: 0, issues: ["لا توجد فصول مضافة في هذا الكتاب"], chaptersAudit: [] };
    }

    var totalChapters = chaps.length;
    var completedCount = 0;
    var audioReadyCount = 0;
    var readyCount = 0;
    var publishedCount = 0;
    var overrideCount = 0;
    var chaptersAudit = [];
    var globalIssues = [];
    var totalPagesInBook = 0;
    var totalExtractedPages = 0;
    var bookIsPublished = !!(book.publishStatus === "published" || book.isPublished === true);

    for (var i = 0; i < chaps.length; i++) {
      var c = chaps[i];
      var sP = Number(c.startPage) || 1;
      var eP = Number(c.endPage) || sP;
      var totalPages = Math.max(1, eP - sP + 1);
      totalPagesInBook += totalPages;

      var lastP = Number(c.lastExtractedPage) || (c.isComplete ? eP : 0);
      var textLen = (c.text || "").trim().length;
      var hasAudio = !!(c.audioUrl && c.audioUrl.trim());
      if (hasAudio) audioReadyCount++;

      var pagesDone = 0;
      if (c.isComplete || lastP >= eP) {
        pagesDone = totalPages;
      } else if (lastP >= sP) {
        pagesDone = Math.min(totalPages, lastP - sP + 1);
      }
      totalExtractedPages += pagesDone;

      var isDenseEnough = textLen >= (totalPages * 400);
      var isComplete = (pagesDone >= totalPages) && (textLen > 100);
      if (isComplete) completedCount++;

      var adminOverride = !!c.adminOverride;
      if (adminOverride) overrideCount++;

      var isReady = (isComplete && hasAudio) || adminOverride;
      if (isReady) readyCount++;

      var isChapPublished = (c.isPublished === true) || (bookIsPublished && c.isPublished !== false);
      if (isChapPublished) publishedCount++;

      var chapIssues = [];
      if (!adminOverride) {
        if (pagesDone === 0) {
          chapIssues.push("لم يتم استخراج نصوص هذا الفصل نهائياً");
        } else if (pagesDone < totalPages) {
          chapIssues.push("مستخرج جزئياً فقط (" + pagesDone + " من " + totalPages + " صفحة - متبقي " + (totalPages - pagesDone) + " صفحة)");
        } else if (!isDenseEnough && totalPages > 1) {
          chapIssues.push("حجم النص قليل جداً مقارنة بعدد صفحات الفصل (" + textLen + " حرف لـ " + totalPages + " صفحة)");
        }

        if (!hasAudio) {
          chapIssues.push("لا يوجد تسجيل صوتي (MP3) لهذا الفصل بعد");
        }
      }

      chaptersAudit.push({
        id: c.id,
        index: i + 1,
        title: c.title,
        startPage: sP,
        endPage: eP,
        totalPages: totalPages,
        pagesDone: pagesDone,
        percent: Math.round((pagesDone / totalPages) * 100),
        textLen: textLen,
        hasAudio: hasAudio,
        audioDuration: c.audioDuration || 0,
        isComplete: isComplete,
        adminOverride: adminOverride,
        isReady: isReady,
        isPublished: isChapPublished,
        issues: chapIssues
      });
    }

    if (completedCount < totalChapters) {
      globalIssues.push("يوجد " + (totalChapters - completedCount) + " فصول غير مكتملة النص.");
    }
    if (audioReadyCount < totalChapters) {
      globalIssues.push("يوجد " + (totalChapters - audioReadyCount) + " فصول ينقصها التسجيل الصوتي.");
    }

    var isPublishable = (readyCount === totalChapters) && (totalChapters > 0);
    var isPartiallyPublishable = (readyCount > 0);
    var overallPercent = Math.round((totalExtractedPages / Math.max(1, totalPagesInBook)) * 100);

    return {
      isPublishable: isPublishable,
      isPartiallyPublishable: isPartiallyPublishable,
      totalChapters: totalChapters,
      completedCount: completedCount,
      audioReadyCount: audioReadyCount,
      readyCount: readyCount,
      publishedCount: publishedCount,
      overrideCount: overrideCount,
      totalPagesInBook: totalPagesInBook,
      totalExtractedPages: totalExtractedPages,
      overallPercent: overallPercent,
      globalIssues: globalIssues,
      chaptersAudit: chaptersAudit
    };
  },

  // قراءة Blob أو شريحة ملف وتحويلها إلى Base64
  _readBlobAsBase64: function(blob) {
    return new Promise(function(resolve, reject) {
      var reader = new FileReader();
      reader.onload = function() {
        var result = reader.result;
        var base64 = typeof result === "string" && result.indexOf(",") !== -1 ? result.split(",")[1] : result;
        resolve(base64);
      };
      reader.onerror = function(err) {
        reject(err || new Error("تعذر قراءة بيانات الملف من الجهاز"));
      };
      reader.readAsDataURL(blob);
    });
  },

  // إرسال طلب JSON بسيط (CORS-Simple بدون OPTIONS preflight) لخادم Google Apps Script مع مهلة
  _postDriveJson: async function(endpoint, payloadObj, timeoutMs) {
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timerId = controller
      ? setTimeout(function() { controller.abort(); }, timeoutMs || 180000)
      : null;
    try {
      var res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payloadObj),
        signal: controller ? controller.signal : undefined
      });
      if (!res.ok) {
        throw new Error("Server returned status " + res.status);
      }
      var data;
      try {
        data = await res.json();
      } catch (parseErr) {
        throw new Error("استجابة غير صالحة من خادم الرفع.");
      }
      if (data && data.status === "error") {
        throw new Error(data.message || "تعذر حفظ الملف على Google Drive");
      }
      return data;
    } catch (err) {
      if (err && err.name === "AbortError") {
        throw new Error("انتهت مهلة الاتصال بخادم الرفع بسبب بطء الشبكة.");
      }
      throw err;
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  },

  // رفع الملفات الكبيرة (> 20 MB) مجزأةً بأجزاء 2 MiB متوافقة مع جلسة Google Drive Resumable
  _uploadChunkedToDrive: async function(endpoint, file, onProgress, customFileName) {
    var self = this;
    var fileName = customFileName || file.name;
    var mimeType = file.type || "application/pdf";
    var totalSize = file.size;
    var totalFileSizeMB = (totalSize / (1024 * 1024)).toFixed(1);
    var CHUNK_SIZE = 2 * 1024 * 1024; // 2 MiB = مضاعف دقيق لـ 256 KiB وسريع ومستقر عبر CORS
    var totalChunks = Math.ceil(totalSize / CHUNK_SIZE);

    if (onProgress) {
      onProgress({
        percent: 5,
        loadedMB: "0.0",
        totalMB: totalFileSizeMB,
        stage: "init",
        message: "⏳ جاري تهيئة جلسة الرفع المجزأ للملف (" + totalFileSizeMB + " MB)..."
      });
    }

    var initRes;
    try {
      initRes = await self._postDriveJson(endpoint, {
        action: "initResumable",
        fileName: fileName,
        mimeType: mimeType,
        totalSize: totalSize
      }, 60000);
    } catch (initErr) {
      throw new Error(
        "تعذر بدء الرفع المجزأ للملفات الكبيرة. تأكد من تحديث كود Google Apps Script ونشر إصدار جديد (New Version). التفاصيل: " +
        (initErr && initErr.message ? initErr.message : String(initErr))
      );
    }

    if (!initRes || initRes.status !== "success" || !initRes.uploadUrl) {
      throw new Error(
        "خادم Google Apps Script الحالي لا يدعم الرفع المجزأ بعد. يرجى تحديث السكربت ونشر إصدار جديد (New Version)."
      );
    }

    var uploadUrl = initRes.uploadUrl;
    var finalData = null;

    for (var chunkIdx = 0; chunkIdx < totalChunks; chunkIdx++) {
      var start = chunkIdx * CHUNK_SIZE;
      var end = Math.min(totalSize, start + CHUNK_SIZE) - 1;
      var chunkSlice = file.slice(start, end + 1);
      var chunkBase64 = await self._readBlobAsBase64(chunkSlice);

      if (onProgress) {
        var startPct = Math.min(95, Math.max(6, Math.round(5 + ((start / totalSize) * 90))));
        onProgress({
          percent: startPct,
          loadedMB: (start / (1024 * 1024)).toFixed(1),
          totalMB: totalFileSizeMB,
          stage: "uploading",
          message: "🚀 جاري رفع الجزء (" + (chunkIdx + 1) + " من " + totalChunks + ") - " + startPct + "%"
        });
      }

      var chunkDone = false;
      var lastChunkErr = null;

      for (var attempt = 1; attempt <= 3 && !chunkDone; attempt++) {
        try {
          var chunkRes = await self._postDriveJson(endpoint, {
            action: "uploadChunk",
            uploadUrl: uploadUrl,
            mimeType: mimeType,
            start: start,
            end: end,
            totalSize: totalSize,
            base64Data: chunkBase64
          }, 180000);

          chunkDone = true;
          if (onProgress) {
            var doneBytes = end + 1;
            var donePct = Math.min(97, Math.max(7, Math.round(5 + ((doneBytes / totalSize) * 92))));
            onProgress({
              percent: donePct,
              loadedMB: (doneBytes / (1024 * 1024)).toFixed(1),
              totalMB: totalFileSizeMB,
              stage: "uploading",
              message: "🚀 تم رفع الجزء (" + (chunkIdx + 1) + " من " + totalChunks + ") - " + donePct + "%"
            });
          }
          if (chunkIdx === totalChunks - 1) {
            finalData = chunkRes;
          }
        } catch (errChunk) {
          lastChunkErr = errChunk;
          if (attempt < 3) {
            await new Promise(function(r) { setTimeout(r, 1500); });
          }
        }
      }

      if (!chunkDone) {
        throw lastChunkErr || new Error("فشل رفع الجزء رقم " + (chunkIdx + 1));
      }
    }

    if (onProgress) {
      onProgress({
        percent: 100,
        loadedMB: totalFileSizeMB,
        totalMB: totalFileSizeMB,
        stage: "done",
        message: "🎉 اكتمل الرفع المجزأ والحفظ بنجاح!"
      });
    }

    return finalData;
  },

  // دالة رفع الملفات إلى درايف مع حساب دقيق لنسبة التحميل المئوية وشريط التقدم
  uploadToDriveWithProgress: function(endpoint, file, onProgress, customFileName) {
    var self = this;
    if (!file) return Promise.reject(new Error("No file provided"));

    // الملفات الأكبر من 20 MB تُرفع مجزأةً لتجاوز حد 50 MB في Google Apps Script
    var CHUNK_THRESHOLD_BYTES = 20 * 1024 * 1024;
    if (file.size > CHUNK_THRESHOLD_BYTES) {
      return self._uploadChunkedToDrive(endpoint, file, onProgress, customFileName);
    }

    return new Promise(function(resolve, reject) {
      var fileName = customFileName || file.name;
      var totalFileSizeMB = (file.size / (1024 * 1024)).toFixed(1);

      if (onProgress) {
        onProgress({
          percent: 5,
          loadedMB: "0.0",
          totalMB: totalFileSizeMB,
          stage: "reading",
          message: "⏳ جاري قراءة وتجهيز الملف (" + totalFileSizeMB + " MB)..."
        });
      }

      var reader = new FileReader();
      reader.onprogress = function(e) {
        if (e.lengthComputable && onProgress) {
          var rPct = Math.min(15, Math.max(5, Math.round((e.loaded / e.total) * 15)));
          onProgress({
            percent: rPct,
            loadedMB: (e.loaded / (1024 * 1024)).toFixed(1),
            totalMB: totalFileSizeMB,
            stage: "reading",
            message: "⏳ جاري قراءة الملف وتجهيزه: " + Math.round((e.loaded / e.total) * 100) + "%"
          });
        }
      };

      reader.onerror = function(err) {
        reject(err);
      };

      reader.onload = function() {
        var result = reader.result;
        var base64 = typeof result === "string" && result.indexOf(",") !== -1 ? result.split(",")[1] : result;

        if (onProgress) {
          onProgress({
            percent: 30,
            loadedMB: (totalFileSizeMB * 0.3).toFixed(1),
            totalMB: totalFileSizeMB,
            stage: "uploading",
            message: "🚀 جاري الرفع السحابي إلى Google Drive..."
          });
        }

        self._postDriveJson(endpoint, {
          fileName: fileName,
          mimeType: file.type || "application/pdf",
          base64Data: base64
        }, 240000).then(function(data) {
          if (onProgress) {
            onProgress({
              percent: 100,
              loadedMB: totalFileSizeMB,
              totalMB: totalFileSizeMB,
              stage: "done",
              message: "🎉 اكتمل الرفع والحفظ بنجاح!"
            });
          }
          resolve(data);
        }).catch(reject);
      };

      reader.readAsDataURL(file);
    });
  },

  // رفع ملف صوتي من رابط URL مؤقت إلى Google Drive تلقائياً لحفظه دائماً وملكاً للمستخدم
  // رفع ملف صوتي من رابط URL مؤقت إلى Google Drive تلقائياً لحفظه دائماً وملكاً للمستخدم
  uploadAudioUrlToDrive: async function(audioUrl, customFileName, onStatus) {
    if (!audioUrl || typeof audioUrl !== "string") return audioUrl;
    if (audioUrl.indexOf("drive.google.com") !== -1 || audioUrl.indexOf("lh3.googleusercontent.com") !== -1 || audioUrl.indexOf("docs.google.com") !== -1) {
      return audioUrl;
    }
    try {
      if (typeof onStatus === "function") {
        onStatus("جاري نقل وحفظ الصوت تلقائياً إلى Google Drive الخاص بك...");
      }

      var resp = null;
      if (audioUrl.indexOf("blob:") === 0 || audioUrl.indexOf("data:") === 0) {
        resp = await fetch(audioUrl);
      } else {
        // جلب الملف الصوتي عبر بروكسي السيرفر لتخطي قيود CORS للمتصفحات والموبايل وفحص الحزم
        var b64Param = "";
        try {
          b64Param = (typeof btoa === "function") ? btoa(audioUrl) : "";
        } catch (eB) {}
        var proxyUrl = b64Param ? ("/api/download-audio?b64=" + encodeURIComponent(b64Param)) : ("/api/download-audio?url=" + encodeURIComponent(audioUrl));
        try {
          resp = await fetch(proxyUrl);
        } catch (eProxy) {
          console.warn("Proxy download attempt error, falling back to direct fetch:", eProxy);
        }

        if (!resp || !resp.ok) {
          resp = await fetch(audioUrl);
        }
      }

      if (!resp.ok) {
        throw new Error("تعذر تحميل الملف الصوتي من السيرفر المصدر (" + resp.status + ")");
      }

      var blob = await resp.blob();
      var rawName = customFileName || ("audio_" + Date.now());
      var isWav = (blob.type && blob.type.indexOf("wav") !== -1) || (audioUrl && audioUrl.indexOf(".wav") !== -1);
      var ext = isWav ? ".wav" : ".mp3";
      var mimeType = isWav ? "audio/wav" : "audio/mpeg";
      var cleanFileName = rawName.replace(new RegExp("[\\\\/:*?\"<>|]", "g"), "_") + ext;
      var audioFile = new File([blob], cleanFileName, { type: mimeType });

      var endpoint = window.APP_CONFIG && window.APP_CONFIG.driveUploadEndpoint;
      if (!endpoint) {
        throw new Error("رابط رفع جوجل درايف غير معرف في إعدادات التطبيق.");
      }

      var resData = await window.APP_UTILS.uploadToDriveWithProgress(endpoint, audioFile, null, cleanFileName);
      if (resData && (resData.fileUrl || resData.fileId)) {
        var finalDriveUrl = resData.fileUrl || ("https://drive.google.com/file/d/" + resData.fileId + "/view");
        console.log("Successfully auto-uploaded audio to Google Drive permanently:", finalDriveUrl);
        return finalDriveUrl;
      } else {
        throw new Error("لم يتم استلام رابط تأكيد الحفظ من Google Drive.");
      }
    } catch (err) {
      console.error("Critical: Failed to upload audio to Google Drive:", err);
      // حظر قاطع لحفظ أي روابط مؤقتة لتجنب موتها بعد ساعات
      throw new Error("فشل تأمين الملف الصوتي بشكل دائم على Google Drive: " + (err.message || err));
    }
  },

  // ضغط وتصغير صور الأغلفة تلقائياً لمنع أي تضخم أو بطء في قاعدة البيانات
  compressImageFile: function(file, maxWidth, maxHeight, quality) {
    maxWidth = maxWidth || 450;
    maxHeight = maxHeight || 650;
    quality = quality || 0.75;

    return new Promise(function(resolve, reject) {
      if (!file || !file.type || file.type.indexOf("image/") === -1) {
        resolve(null);
        return;
      }

      var reader = new FileReader();
      reader.onload = function(e) {
        var img = new Image();
        img.onload = function() {
          var width = img.width;
          var height = img.height;

          if (width > height) {
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          var canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          var ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);

          // تصدير كـ JPEG خفيف ومضغوط جداً بحجم مثالي لا يتجاوز 25-30 كيلوبايت
          var compressedDataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve(compressedDataUrl);
        };
        img.onerror = function() {
          resolve(e.target.result);
        };
        img.src = e.target.result;
      };
      reader.onerror = function(err) {
        reject(err);
      };
      reader.readAsDataURL(file);
    });
  },

  // استخراج وتفكيك بيانات دعوة زوم الذكية من نص رسالة الواتساب
  parseZoomInvitation: function(rawText) {
    if (!rawText || typeof rawText !== "string") {
      return { zoomUrl: "", meetingId: "", passcode: "", topic: "", timeStr: "" };
    }
    var text = rawText.trim();

    // 1. استخراج رابط زوم (الرابط الأساسي Join Zoom Meeting)
    var zoomUrl = "";
    var urlMatch = text.match(/https?:\/\/[a-zA-Z0-9_\.-]*zoom\.us\/j\/[^\s\<\>"\']+/i);
    if (urlMatch && urlMatch[0]) {
      zoomUrl = urlMatch[0].trim();
      // تنظيف أي نقطة أو فاصلة في نهاية الرابط بالخطأ ما لم تكن جزءاً من رمز pwd
      if (zoomUrl.endsWith(".") && !zoomUrl.includes("pwd=")) {
        zoomUrl = zoomUrl.slice(0, -1);
      }
    }

    // 2. استخراج Meeting ID
    var meetingId = "";
    var idMatch = text.match(/Meeting\s*ID[:\s]*([0-9\s]{9,15})/i) ||
                  text.match(/معرف\s*(الاجتماع|اللقاء)[:\s]*([0-9\s]{9,15})/i) ||
                  text.match(/\/j\/([0-9]{9,12})/i);
    if (idMatch) {
      meetingId = (idMatch[1] || idMatch[2] || "").trim();
    }

    // 3. استخراج Passcode
    var passcode = "";
    var passMatch = text.match(/Passcode[:\s]*([a-zA-Z0-9]+)/i) ||
                    text.match(/كلمة\s*(المرور|السر)[:\s]*([a-zA-Z0-9]+)/i) ||
                    text.match(/رمز\s*(المرور|الدخول)[:\s]*([a-zA-Z0-9]+)/i);
    if (passMatch) {
      passcode = (passMatch[1] || "").trim();
    }

    // 4. استخراج Topic (الموضوع)
    var topic = "";
    var topicMatch = text.match(/Topic[:\s]*([^\r\n]+)/i) ||
                     text.match(/الموضوع[:\s]*([^\r\n]+)/i);
    if (topicMatch && topicMatch[1]) {
      topic = topicMatch[1].trim();
    }

    // 5. استخراج التوقيت المكتوب إن وُجد
    var timeStr = "";
    var timeMatch = text.match(/(?:Time|الموعد|التوقيت|الساعة|الوقت|تاريخ|موعد)[:\s]*([^\r\n]+)/i);
    if (timeMatch && timeMatch[1]) {
      timeStr = timeMatch[1].trim();
    }

    return {
      zoomUrl: zoomUrl,
      meetingId: meetingId,
      passcode: passcode,
      topic: topic,
      timeStr: timeStr
    };
  },

  // تحويل الأرقام العربية والمشرقية (٠-٩) إلى أرقام قياسية (0-9)
  normalizeArabicDigits: function(str) {
    if (!str) return "";
    return String(str).replace(/[٠-٩]/g, function(d) {
      return "٠١٢٣٤٥٦٧٨٩".indexOf(d);
    });
  },

  // الحصول على التوقيت الحالي في مصر (توقيت القاهرة الدقيق بصرف النظر عن توقيت جهاز المستخدم)
  getCairoNowDate: function() {
    var now = new Date();
    try {
      var fmt = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Cairo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
      });
      var parts = fmt.formatToParts(now);
      var m = {};
      for (var i = 0; i < parts.length; i++) {
        m[parts[i].type] = parts[i].value;
      }
      var y = parseInt(m.year, 10);
      var mo = parseInt(m.month, 10) - 1;
      var d = parseInt(m.day, 10);
      var h = parseInt(m.hour, 10);
      if (h === 24) h = 0;
      var mi = parseInt(m.minute, 10);
      var s = parseInt(m.second, 10);
      if (!isNaN(y) && !isNaN(mo) && !isNaN(d) && !isNaN(h)) {
        return new Date(y, mo, d, h, mi, s);
      }
    } catch (eTz) {}
    return now;
  },

  // استخراج الساعة والدقيقة من نص وقت (مثل 5:45 PM أو 11:45 صباحاً أو من 6 إلى 9 مساءً)
  extractClockTime: function(seg) {
    var textToScan = window.APP_UTILS.normalizeArabicDigits(String(seg || "")).trim();
    if (!textToScan) return null;

    var rawH = null, rawM = 0, suffix = "";
    var tMatch = textToScan.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|صباحاً|صباحا|مساءً|مساءا|مساء|ظهراً|ظهرا|ظهر|عصراً|عصرا|ص|م)?/i);
    if (tMatch) {
      rawH = parseInt(tMatch[1], 10);
      rawM = parseInt(tMatch[2], 10);
      suffix = (tMatch[3] || "").toLowerCase();
    } else {
      var tMatch2 = textToScan.match(/(?:الساعة|توقيت|موعد|من)\s*(\d{1,2})\s*(am|pm|صباحاً|صباحا|مساءً|مساءا|مساء|ظهراً|ظهرا|ظهر|عصراً|عصرا|ص|م)?/i);
      if (tMatch2) {
        rawH = parseInt(tMatch2[1], 10);
        suffix = (tMatch2[2] || "").toLowerCase();
      } else {
        var tMatch3 = textToScan.match(/(?:^|\s)(\d{1,2})\s*(am|pm|صباحاً|صباحا|مساءً|مساءا|مساء|ظهراً|ظهرا|ظهر|عصراً|عصرا|ص|م)(?=$|[\s.,،\-)])/i);
        if (tMatch3) {
          rawH = parseInt(tMatch3[1], 10);
          suffix = (tMatch3[2] || "").toLowerCase();
        }
      }
    }

    if (rawH === null || rawH < 0 || rawH > 23) return null;

    var segPm = /(?:مساءً|مساءا|مساء|ظهراً|ظهرا|ظهر|عصراً|عصرا|عصر|\bpm\b|(?:^|[\s\d:.])م(?=$|[\s.,،\-)]))/i.test(textToScan);
    var segAm = /(?:صباحاً|صباحا|صباح|\bam\b|(?:^|[\s\d:.])ص(?=$|[\s.,،\-)]))/i.test(textToScan);

    if (suffix) {
      if (/^(?:pm|مساءً|مساءا|مساء|ظهراً|ظهرا|ظهر|عصراً|عصرا|م)$/i.test(suffix)) {
        segPm = true;
        segAm = false;
      } else if (/^(?:am|صباحاً|صباحا|ص)$/i.test(suffix)) {
        segAm = true;
        segPm = false;
      }
    }

    var h = rawH;
    if (h < 12 && segPm) h += 12;
    else if (h === 12 && segAm) h = 0;
    else if (h < 12 && !segAm && !segPm && h >= 4 && h <= 8) h += 12;

    return { hours: h, mins: rawM };
  },

  // تحليل معلومات عرض اليوم والساعة والتمييز اللوني لبطاقة المحاضرة في الجدول
  getLectureScheduleInfo: function(lecture, seq) {
    var lec = lecture || {};
    var isExam = !!((seq && seq.isExam) || lec.isExam || lec.itemType === "exam" ||
      (lec.title && String(lec.title).indexOf("امتحان") !== -1) ||
      (lec.subject && String(lec.subject).indexOf("امتحان") !== -1));

    var arDays = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
    var dayIndex = -1;
    var dayName = "";
    var dayKey = "other";

    if (lec.date) {
      var normDate = window.APP_UTILS.normalizeArabicDigits(String(lec.date).trim());
      var p = normDate.split(/[-/]/);
      if (p.length === 3) {
        var y = parseInt(p[0], 10), m = parseInt(p[1], 10) - 1, d = parseInt(p[2], 10);
        if (p[0].length !== 4 && p[2].length === 4) {
          d = parseInt(p[0], 10);
          y = parseInt(p[2], 10);
        }
        var dtObj = new Date(y, m, d, 12, 0, 0);
        if (!isNaN(dtObj.getTime())) {
          dayIndex = dtObj.getDay();
          dayName = arDays[dayIndex] || "";
          if (dayIndex === 5) dayKey = "friday";
          else if (dayIndex === 6) dayKey = "saturday";
        }
      }
    }

    if (isExam) {
      return {
        isExam: true,
        dayIndex: dayIndex,
        dayName: dayName,
        dayKey: dayKey,
        hasExplicitTime: false,
        timePeriod: "none",
        timeLabel: ""
      };
    }

    var explicitTime = window.APP_UTILS.extractClockTime(lec.zoomTimeStr || lec.startTime) ||
      window.APP_UTILS.extractClockTime(lec.notes);

    if (!explicitTime) {
      return {
        isExam: false,
        dayIndex: dayIndex,
        dayName: dayName,
        dayKey: dayKey,
        hasExplicitTime: false,
        timePeriod: "unscheduled",
        timeLabel: "الساعة لم تُحدد بعد"
      };
    }

    var h = explicitTime.hours;
    var mins = explicitTime.mins;
    var dispH = h % 12 || 12;
    var periodWord = h === 12 ? "ظهراً" : (h >= 12 ? "مساءً" : "صباحاً");
    var timeLabel = (dispH < 10 ? "0" + dispH : dispH) + ":" + (mins < 10 ? "0" + mins : mins) + " " + periodWord;
    var timePeriod = h < 15 ? "morning" : "evening";

    return {
      isExam: false,
      dayIndex: dayIndex,
      dayName: dayName,
      dayKey: dayKey,
      hasExplicitTime: true,
      hours: h,
      mins: mins,
      timePeriod: timePeriod,
      timeLabel: timeLabel
    };
  },

  // استخراج وتحديد التوقيت الدقيق للمحاضرة وتاريخها بدقة تدعم العربية والتوقيت الصباحي والمسائي
  parseLectureDateTime: function(dateStr, timeStr, notesStr) {
    if (!dateStr) return null;
    var normDate = window.APP_UTILS.normalizeArabicDigits(String(dateStr).trim());
    var p = normDate.split(/[-/]/);
    var year = 0, month = 0, day = 0;
    if (p.length === 3) {
      if (p[0].length === 4) {
        year = parseInt(p[0], 10);
        month = parseInt(p[1], 10) - 1;
        day = parseInt(p[2], 10);
      } else if (p[2].length === 4) {
        day = parseInt(p[0], 10);
        month = parseInt(p[1], 10) - 1;
        year = parseInt(p[2], 10);
      }
    }

    // فحص ذكي: الأولوية لتاريخ نص موعد زووم الصريح، ثم الملاحظات
    var engMonths = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
    var extractExplicitDate = function(txt) {
      var s = String(txt || "").toLowerCase();
      var m1 = s.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s*(\d{4})/);
      if (m1 && m1[1] && m1[2] && m1[3]) {
        return { year: parseInt(m1[3], 10), month: engMonths[m1[1].slice(0, 3)], day: parseInt(m1[2], 10) };
      }
      var m2 = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
      if (m2 && m2[1] && m2[2] && m2[3]) {
        return { year: parseInt(m2[1], 10), month: parseInt(m2[2], 10) - 1, day: parseInt(m2[3], 10) };
      }
      return null;
    };
    var explicitDate = extractExplicitDate(timeStr) || extractExplicitDate(notesStr);
    if (explicitDate) {
      year = explicitDate.year;
      month = explicitDate.month;
      day = explicitDate.day;
    }
    if (!year || isNaN(year)) return null;

    // تحليل الوقت من حقل الوقت أولاً بشكل مستقل عن الملاحظات لمنع تداخل الأوقات
    var parsedTime = window.APP_UTILS.extractClockTime(timeStr) || window.APP_UTILS.extractClockTime(notesStr);
    var hours = parsedTime ? parsedTime.hours : 18;
    var mins = parsedTime ? parsedTime.mins : 0;

    var targetDate = new Date(year, month, day, hours, mins, 0);
    var timeStr24 = (hours < 10 ? "0" + hours : hours) + ":" + (mins < 10 ? "0" + mins : mins);
    var displayH = hours % 12 || 12;
    var displayAmPm = hours >= 12 ? "مساءً" : "صباحاً";
    var formattedTime = (displayH < 10 ? "0" + displayH : displayH) + ":" + (mins < 10 ? "0" + mins : mins) + " " + displayAmPm;

    return {
      targetDate: targetDate,
      year: year,
      month: month,
      day: day,
      hours: hours,
      mins: mins,
      timeStr: timeStr24,
      formattedTime: formattedTime,
      isValid: !isNaN(targetDate.getTime())
    };
  },

  // فحص هل انتهت صلاحية رابط زوم (الساعة 9:00 مساءً بتوقيت القاهرة من يوم المحاضرة أو بعدها)
  isZoomExpired: function(dateStr, timeStr, notesStr) {
    if (!dateStr) return false;
    var parsed = window.APP_UTILS.parseLectureDateTime(dateStr, timeStr, notesStr);
    var now = window.APP_UTILS.getCairoNowDate();
    if (parsed && parsed.isValid) {
      // موعد انتهاء الرابط الإلزامي: الساعة 9:00 مساءً (21:00) من تاريخ المحاضرة بتوقيت القاهرة
      var cutoff = new Date(parsed.year, parsed.month, parsed.day, 21, 0, 0);
      return now.getTime() >= cutoff.getTime();
    }
    // معالجة احتياطية لأي تنسيق تاريخ
    try {
      var norm = window.APP_UTILS.normalizeArabicDigits ? window.APP_UTILS.normalizeArabicDigits(String(dateStr).trim()) : String(dateStr).trim();
      var parts = norm.split(/[-/.]/);
      if (parts.length === 3) {
        var d = parseInt(parts[0], 10), m = parseInt(parts[1], 10) - 1, y = parseInt(parts[2], 10);
        if (parts[0].length === 4) { y = parseInt(parts[0], 10); m = parseInt(parts[1], 10) - 1; d = parseInt(parts[2], 10); }
        if (y < 100) y += 2000;
        var exp = new Date(y, m, d, 21, 0, 0);
        return now.getTime() >= exp.getTime();
      }
    } catch (e) {}
    return false;
  },

  // حساب العد التنازلي التفاعلي المتبقي للمحاضرة أو لقاء الزوم بتوقيت القاهرة
  getCountdownInfo: function(dateStr, timeStr, notesStr) {
    if (!dateStr) return null;
    var now = window.APP_UTILS.getCairoNowDate();
    var parsed = window.APP_UTILS.parseLectureDateTime(dateStr, timeStr, notesStr);
    if (!parsed || !parsed.isValid) return null;

    var targetDate = parsed.targetDate;
    var diffMs = targetDate.getTime() - now.getTime();

    // انتهاء صلاحية رابط الزوم الإلزامي: عند الساعة 9:00 مساءً من يوم المحاضرة
    if (window.APP_UTILS.isZoomExpired(dateStr, timeStr, notesStr)) {
      return {
        status: "past",
        label: "انتهت المحاضرة",
        shortBadge: "انتهت",
        diffMs: diffMs,
        formattedTime: parsed.formattedTime,
        isExpired: true
      };
    }

    // اللقاء جاري الآن (من قبل الموعد بـ 15 دقيقة حتى بعد الموعد بـ 180 دقيقة)
    if (diffMs <= (15 * 60 * 1000) && diffMs >= (-180 * 60 * 1000)) {
      return {
        status: "live",
        label: "🔴 جارية الآن عبر زوم",
        shortBadge: "🔴 جارية الآن",
        diffMs: diffMs,
        formattedTime: parsed.formattedTime
      };
    }

    // اللقاء انتهى
    if (diffMs < (-180 * 60 * 1000)) {
      return {
        status: "past",
        label: "انتهت المحاضرة",
        shortBadge: "انتهت",
        diffMs: diffMs,
        formattedTime: parsed.formattedTime
      };
    }

    // اللقاء قادم: حساب الأيام والساعات والدقائق
    var totalSecs = Math.floor(diffMs / 1000);
    var days = Math.floor(totalSecs / 86400);
    var hours = Math.floor((totalSecs % 86400) / 3600);
    var mins = Math.floor((totalSecs % 3600) / 60);

    var fullLabel = "متبقي ";
    var shortBadge = "⏳ بعد ";

    if (days > 0) {
      fullLabel += days + (days === 1 ? " يوم و " : " أيام و ") + hours + " ساعة";
      shortBadge += days + (days === 1 ? " يوم" : " أيام");
    } else if (hours > 0) {
      fullLabel += hours + " ساعة و " + mins + " دقيقة";
      shortBadge += hours + " س و " + mins + " د";
    } else {
      fullLabel += mins + " دقيقة";
      shortBadge += mins + " دقيقة";
    }

    return {
      status: "upcoming",
      label: fullLabel,
      shortBadge: shortBadge,
      days: days,
      hours: hours,
      mins: mins,
      diffMs: diffMs,
      formattedTime: parsed.formattedTime
    };
  },

  // إنشاء رابط تقويم Google Calendar مع تنبيهات تلقائية
  getGoogleCalendarUrl: function(lecture) {
    if (!lecture) return "";
    var parsed = window.APP_UTILS.parseLectureDateTime(lecture.date, lecture.zoomTimeStr || lecture.startTime, lecture.notes);
    if (!parsed || !parsed.isValid) return "";

    var start = parsed.targetDate;
    var end = new Date(start.getTime() + (2.5 * 60 * 60 * 1000)); // مدة المحاضرة ساعتان ونصف

    function toIsoUtc(d) {
      return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    }

    var title = encodeURIComponent("محاضرة: " + (lecture.title || "معهد المشورة") + (lecture.speaker ? " - " + lecture.speaker : ""));
    var details = encodeURIComponent(
      "محاضرة معهد المشورة عبر تطبيق زوم.\n" +
      (lecture.zoomUrl ? "رابط زوم المباشر: " + lecture.zoomUrl + "\n" : "") +
      (lecture.meetingId ? "Meeting ID: " + lecture.meetingId + "\n" : "") +
      (lecture.passcode ? "Passcode: " + lecture.passcode + "\n" : "") +
      (lecture.notes ? "\nملاحظات: " + lecture.notes + "\n" : "") +
      "\nتمت الإضافة عبر تطبيق الرفيق الذكي لدارسي معهد المشورة"
    );
    var location = encodeURIComponent(lecture.zoomUrl || "Zoom Meeting");
    var dates = toIsoUtc(start) + "/" + toIsoUtc(end);

    return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + title + "&dates=" + dates + "&details=" + details + "&location=" + location;
  },

  // تنزيل ملف التقويم iCalendar (.ics) لضبط منبهات الموبايل القياسية (تنبيه قبلها بيوم وقبلها بـ 15 دقيقة)
  downloadCalendarIcs: function(lecture) {
    if (!lecture) return;
    var parsed = window.APP_UTILS.parseLectureDateTime(lecture.date, lecture.zoomTimeStr || lecture.startTime, lecture.notes);
    if (!parsed || !parsed.isValid) {
      alert("تعذر تحديد موعد المحاضرة بدقة لإضافتها للتقويم.");
      return;
    }

    var start = parsed.targetDate;
    var end = new Date(start.getTime() + (2.5 * 60 * 60 * 1000));

    function toIsoUtc(d) {
      return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    }

    var startUtc = toIsoUtc(start);
    var endUtc = toIsoUtc(end);
    var stampUtc = toIsoUtc(new Date());

    var summary = (lecture.title || "محاضرة المشورة") + (lecture.speaker ? " - " + lecture.speaker : "");
    var desc = "محاضرة معهد المشورة عبر زووم\\n" +
      (lecture.zoomUrl ? "الرابط: " + lecture.zoomUrl + "\\n" : "") +
      (lecture.meetingId ? "Meeting ID: " + lecture.meetingId + "\\n" : "") +
      (lecture.passcode ? "Passcode: " + lecture.passcode + "\\n" : "");

    var icsLines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Counseling Platform//AR",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      "UID:counsel-" + (lecture.id || Date.now()) + "@counseling-platform.org",
      "DTSTAMP:" + stampUtc,
      "DTSTART:" + startUtc,
      "DTEND:" + endUtc,
      "SUMMARY:" + summary,
      "DESCRIPTION:" + desc,
      "LOCATION:" + (lecture.zoomUrl || "Zoom Meeting"),
      // منبه الموبايل الأول: قبل المحاضرة بيوم كامل (24 ساعة)
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:تذكير: غداً موعد محاضرة " + summary + " عبر زووم",
      "TRIGGER:-P1D",
      "END:VALARM",
      // منبه الموبايل الثاني: قبل المحاضرة بساعة (60 دقيقة)
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:تذكير: بعد ساعة تبدأ محاضرة " + summary + " عبر زووم",
      "TRIGGER:-PT1H",
      "END:VALARM",
      // منبه الموبايل الثالث: قبل المحاضرة بـ 15 دقيقة للدخول السريع
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:تذكير عاجل: تبدأ قاعة زوم الآن لمحاضرة " + summary,
      "TRIGGER:-PT15M",
      "END:VALARM",
      // منبه الموبايل الرابع: عند موعد بدء المحاضرة بالدقيقة
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:بدأت محاضرة " + summary + " الآن عبر زووم - اضغط للدخول",
      "TRIGGER:PT0S",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR"
    ];

    var icsContent = icsLines.join("\r\n");
    var blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "zoom_lecture_" + (lecture.date || "session") + ".ics";
    document.body.appendChild(a);
    a.click();
    setTimeout(function() {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 2000);
  },

  // إظهار خيارات إضافة المحاضرة للتقويم (Google Calendar أو تقويم الموبايل الافتراضي)
  addToCalendarPrompt: function(lecture) {
    if (!lecture) return;
    var gUrl = window.APP_UTILS.getGoogleCalendarUrl(lecture);
    var choice = window.confirm(
      "📅 هل ترغب في فتح تقويم Google Calendar لضبط المنبه؟\n\n" +
      "• اضغط (موافق / OK) لفتح Google Calendar مباشرة على هاتفك أو حاسوبك.\n" +
      "• اضغط (إلغاء / Cancel) لتنزيل ملف التقويم (.ics) ليفتح مباشرة في تطبيق التقويم الافتراضي في الموبايل (Apple Calendar / Samsung) مع منبه قبلها بيوم وقبلها بـ 15 دقيقة."
    );
    if (choice && gUrl) {
      window.open(gUrl, "_blank");
    } else {
      window.APP_UTILS.downloadCalendarIcs(lecture);
    }
  },

  // تحويل أي صيغة تاريخ (Firestore Timestamp أو REST أو ISO أو رقم) إلى كائن Date صالح
  parseTimestampDate: function(val) {
    if (!val) return null;
    if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
    if (typeof val.toDate === "function") {
      try {
        var dFn = val.toDate();
        return (dFn instanceof Date && !isNaN(dFn.getTime())) ? dFn : null;
      } catch (e) {
        return null;
      }
    }
    if (typeof val === "object") {
      if (typeof val.seconds === "number") return new Date(val.seconds * 1000);
      if (typeof val._seconds === "number") return new Date(val._seconds * 1000);
      if (val.timestampValue) {
        var dTv = new Date(val.timestampValue);
        return isNaN(dTv.getTime()) ? null : dTv;
      }
      return null;
    }
    if (typeof val === "number" || typeof val === "string") {
      var dRaw = new Date(val);
      return isNaN(dRaw.getTime()) ? null : dRaw;
    }
    return null;
  },

  // تنسيق التاريخ بالعربية بشكل واضح ومقروء
  formatArabicDate: function(val) {
    var d = window.APP_UTILS.parseTimestampDate(val);
    if (!d) return "";
    try {
      return d.toLocaleDateString("ar-EG", { year: "numeric", month: "short", day: "numeric" });
    } catch (e) {
      return d.toLocaleDateString("ar-EG");
    }
  },

  // حساب المدة المنقضية منذ تاريخ معين بصيغة عربية دقيقة
  formatArabicTenure: function(val) {
    var d = window.APP_UTILS.parseTimestampDate(val);
    if (!d) return "";
    var now = new Date();
    if (now.getTime() <= d.getTime()) return "منذ اليوم";

    var years = now.getFullYear() - d.getFullYear();
    var months = now.getMonth() - d.getMonth();
    var days = now.getDate() - d.getDate();

    if (days < 0) {
      months -= 1;
      var prevMonthDays = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
      days += prevMonthDays;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }

    var formatUnit = function(count, singular, dual, plural, accusative) {
      if (count === 1) return singular;
      if (count === 2) return dual;
      if (count <= 10) return count + " " + plural;
      return count + " " + accusative;
    };

    var parts = [];
    if (years > 0) {
      parts.push(formatUnit(years, "سنة", "سنتين", "سنوات", "سنة"));
      if (months > 0) parts.push(formatUnit(months, "شهر", "شهرين", "أشهر", "شهراً"));
      return "منذ " + parts.join(" و ");
    }
    if (months > 0) {
      parts.push(formatUnit(months, "شهر", "شهرين", "أشهر", "شهراً"));
      if (days > 0) parts.push(formatUnit(days, "يوم", "يومين", "أيام", "يوماً"));
      return "منذ " + parts.join(" و ");
    }
    if (days === 0) return "منذ اليوم";
    return "منذ " + formatUnit(days, "يوم واحد", "يومين", "أيام", "يوماً");
  },

  // استخراج تواريخ التسجيل والموافقة ومدة البقاء في المنصة لأي مستخدم
  getUserMembershipDates: function(user) {
    if (!user) {
      return {
        registeredDate: null,
        approvedDate: null,
        effectiveJoinDate: null,
        hasExplicitApprovedAt: false,
        registeredText: "",
        approvedText: "",
        tenureText: "",
        joinTimestampMs: 0,
        registeredTimestampMs: 0,
        approvedTimestampMs: 0
      };
    }

    var registeredDate = window.APP_UTILS.parseTimestampDate(user.createdAt);
    var explicitApproved = window.APP_UTILS.parseTimestampDate(user.approvedAt);
    var reviewedDate = (user.status === "approved") ? window.APP_UTILS.parseTimestampDate(user.reviewedAt) : null;
    var approvedDate = explicitApproved || reviewedDate || ((user.status === "approved") ? registeredDate : null);
    var effectiveJoinDate = approvedDate || registeredDate;

    return {
      registeredDate: registeredDate,
      approvedDate: approvedDate,
      effectiveJoinDate: effectiveJoinDate,
      hasExplicitApprovedAt: Boolean(explicitApproved || reviewedDate),
      registeredText: window.APP_UTILS.formatArabicDate(registeredDate),
      approvedText: window.APP_UTILS.formatArabicDate(approvedDate),
      tenureText: window.APP_UTILS.formatArabicTenure(effectiveJoinDate),
      joinTimestampMs: effectiveJoinDate ? effectiveJoinDate.getTime() : 0,
      registeredTimestampMs: registeredDate ? registeredDate.getTime() : 0,
      approvedTimestampMs: approvedDate ? approvedDate.getTime() : 0
    };
  },

  GOVERNORATES_LIST: [
    "القاهرة", "الجيزة", "الإسكندرية", "القليوبية", "الدقهلية",
    "الشرقية", "المنوفية", "الغربية", "كفر الشيخ", "دمياط",
    "بورسعيد", "الإسماعيلية", "السويس", "البحيرة", "بني سويف",
    "الفيوم", "المنيا", "أسيوط", "سوهاج", "قنا",
    "الأقصر", "أسوان", "البحر الأحمر", "الوادي الجديد", "مطروح",
    "شمال سيناء", "جنوب سيناء", "خارج مصر / مقيم بالخارج"
  ],

  STUDY_TYPES_LIST: ["أكاديمي", "ثقافي"],

  STUDY_YEARS_LIST: [
    "السنة الأولى",
    "السنة الثانية",
    "السنة الثالثة",
    "السنة الرابعة",
    "خريج / متابع عام"
  ],

  PHONE_COUNTRIES_LIST: [
    { code: "20", name: "مصر", flag: "🇪🇬", minLocal: 10, maxLocal: 10, stripLeadingZero: true, egyptMobile: true, example: "01012345678" },
    { code: "966", name: "السعودية", flag: "🇸🇦", minLocal: 9, maxLocal: 9, stripLeadingZero: true, example: "0551234567" },
    { code: "971", name: "الإمارات", flag: "🇦🇪", minLocal: 9, maxLocal: 9, stripLeadingZero: true, example: "0501234567" },
    { code: "965", name: "الكويت", flag: "🇰🇼", minLocal: 8, maxLocal: 8, stripLeadingZero: false, example: "50123456" },
    { code: "974", name: "قطر", flag: "🇶🇦", minLocal: 8, maxLocal: 8, stripLeadingZero: false, example: "50123456" },
    { code: "973", name: "البحرين", flag: "🇧🇭", minLocal: 8, maxLocal: 8, stripLeadingZero: false, example: "36123456" },
    { code: "968", name: "عُمان", flag: "🇴🇲", minLocal: 8, maxLocal: 8, stripLeadingZero: false, example: "91234567" },
    { code: "962", name: "الأردن", flag: "🇯🇴", minLocal: 9, maxLocal: 9, stripLeadingZero: true, example: "0791234567" },
    { code: "961", name: "لبنان", flag: "🇱🇧", minLocal: 7, maxLocal: 8, stripLeadingZero: true, example: "71123456" },
    { code: "964", name: "العراق", flag: "🇮🇶", minLocal: 10, maxLocal: 10, stripLeadingZero: true, example: "07701234567" },
    { code: "249", name: "السودان", flag: "🇸🇩", minLocal: 9, maxLocal: 9, stripLeadingZero: true, example: "0912345678" },
    { code: "1", name: "أمريكا / كندا", flag: "🇺🇸", minLocal: 10, maxLocal: 10, stripLeadingZero: false, example: "5551234567" },
    { code: "44", name: "بريطانيا", flag: "🇬🇧", minLocal: 10, maxLocal: 10, stripLeadingZero: true, example: "07700900123" },
    { code: "61", name: "أستراليا", flag: "🇦🇺", minLocal: 9, maxLocal: 9, stripLeadingZero: true, example: "0412345678" },
    { code: "49", name: "ألمانيا", flag: "🇩🇪", minLocal: 10, maxLocal: 11, stripLeadingZero: true, example: "01512345678" },
    { code: "33", name: "فرنسا", flag: "🇫🇷", minLocal: 9, maxLocal: 9, stripLeadingZero: true, example: "0612345678" },
    { code: "39", name: "إيطاليا", flag: "🇮🇹", minLocal: 9, maxLocal: 10, stripLeadingZero: false, example: "3123456789" },
    { code: "other", name: "دولة أخرى (أدخل الكود)", flag: "🌍", minLocal: 6, maxLocal: 12, stripLeadingZero: true, example: "" }
  ],

  // تحليل رقم محفوظ سابقاً لاستخراج الدولة والرقم المحلي
  parseStoredPhone: function(rawPhone, governorate) {
    var countries = window.APP_UTILS.PHONE_COUNTRIES_LIST || [];
    var isAbroad = (governorate === "خارج مصر / مقيم بالخارج");
    var raw = String(rawPhone || "").trim();
    if (!raw) {
      return {
        countryCode: isAbroad ? "" : "20",
        customCountryCode: "",
        phoneLocal: ""
      };
    }

    var hasIntlPrefix = (raw.indexOf("+") === 0 || raw.indexOf("00") === 0);
    var digits = raw.replace(/[^0-9]/g, "");
    if (raw.indexOf("00") === 0) {
      digits = digits.substring(2);
    }

    // ترتيب الأكواد من الأطول للأقصر لمنع التداخل
    var known = countries
      .filter(function(c) { return c.code && c.code !== "other"; })
      .slice()
      .sort(function(a, b) { return b.code.length - a.code.length; });

    if (hasIntlPrefix) {
      for (var i = 0; i < known.length; i++) {
        var c = known[i];
        if (digits.indexOf(c.code) === 0) {
          var rest = digits.substring(c.code.length);
          return {
            countryCode: c.code,
            customCountryCode: "",
            phoneLocal: c.code === "20" ? ("0" + rest.replace(/^0+/, "")) : rest
          };
        }
      }
      // دولة غير موجودة في القائمة السريعة: استخراج أول 1-3 أرقام إذا أمكن
      if (digits.length >= 10) {
        return {
          countryCode: "other",
          customCountryCode: digits.substring(0, 3),
          phoneLocal: digits.substring(3)
        };
      }
    }

    // رقم مصري بصيغة محلية 01xxxxxxxxx أو بدون صفر 1xxxxxxxxx أو 201xxxxxxxxx
    if (/^01[0125]\d{8}$/.test(digits)) {
      return { countryCode: "20", customCountryCode: "", phoneLocal: digits };
    }
    if (/^201[0125]\d{8}$/.test(digits)) {
      return { countryCode: "20", customCountryCode: "", phoneLocal: "0" + digits.substring(2) };
    }
    if (!isAbroad && /^1[0125]\d{8}$/.test(digits)) {
      return { countryCode: "20", customCountryCode: "", phoneLocal: "0" + digits };
    }

    // محاولة التعرف على كود دولة دولي مكتوب مباشرة بدون + (مثل 966551234567)
    if (digits.length >= 10 && digits.indexOf("0") !== 0) {
      for (var j = 0; j < known.length; j++) {
        var kc = known[j];
        if (digits.indexOf(kc.code) === 0) {
          var kRest = digits.substring(kc.code.length);
          if (kRest.length >= kc.minLocal && kRest.length <= kc.maxLocal + 1) {
            return {
              countryCode: kc.code,
              customCountryCode: "",
              phoneLocal: kc.code === "20" ? ("0" + kRest.replace(/^0+/, "")) : kRest
            };
          }
        }
      }
    }

    return {
      countryCode: isAbroad ? "" : "20",
      customCountryCode: "",
      phoneLocal: raw
    };
  },

  // التحقق الصارم من اكتمال وصحة رقم الهاتف وتوحيده حسب الدولة
  validateAndNormalizePhone: function(rawPhone, countryCode, customCountryCode, options) {
    var opts = options || {};
    var throwOnError = opts.throwOnError !== false;
    var countries = window.APP_UTILS.PHONE_COUNTRIES_LIST || [];

    var fail = function(msg, extra) {
      if (throwOnError) throw new Error(msg);
      return Object.assign({ isValid: false, isComplete: false, error: msg }, extra || {});
    };

    var rawStr = String(rawPhone || "").trim();
    var hadIntlPrefix = (rawStr.indexOf("+") === 0 || rawStr.indexOf("00") === 0);
    var digits = rawStr.replace(/[^0-9]/g, "");
    if (!digits) {
      if (opts.allowEmpty) {
        return { isValid: true, isComplete: false, normalized: "", waDigits: "", internationalDisplay: "", digitsCount: 0 };
      }
      return fail("يرجى إدخال رقم الهاتف / الواتساب.");
    }

    var selCode = String(countryCode || "").trim();
    if (!selCode) {
      return fail("يرجى اختيار الدولة وكود الاتصال الدولي أولاً.");
    }

    var effectiveCode = selCode;
    var countryObj = null;
    if (selCode === "other") {
      effectiveCode = String(customCountryCode || "").replace(/[^0-9]/g, "").replace(/^0+/, "");
      if (!effectiveCode || effectiveCode.length > 4) {
        return fail("يرجى إدخال كود الدولة الدولي بشكل صحيح (من رقم إلى 4 أرقام، مثل 966 أو 44).");
      }
      countryObj = countries.find(function(c) { return c.code === "other"; });
    } else {
      countryObj = countries.find(function(c) { return c.code === selCode; }) || {
        code: selCode, name: "الدولة المختارة", minLocal: 7, maxLocal: 12, stripLeadingZero: true
      };
    }

    // معالجة الرقم لو قام المستخدم بلصقه كاملاً مع + أو 00 وكود الدولة
    var localPart = digits;
    if (rawStr.indexOf("00") === 0) {
      localPart = digits.substring(2);
    }
    if ((hadIntlPrefix || (localPart.indexOf(effectiveCode) === 0 && localPart.length > effectiveCode.length + 6)) &&
        localPart.indexOf(effectiveCode) === 0) {
      localPart = localPart.substring(effectiveCode.length);
    }

    if (effectiveCode === "20") {
      var noZeroEg = localPart.replace(/^0+/, "");
      var typedLen = localPart.indexOf("0") === 0 ? localPart.length : (noZeroEg.length + 1);
      if (noZeroEg.length < 10) {
        return fail(
          "رقم الهاتف المصري غير مكتمل (أدخلت " + localPart.length + " أرقام، والمطلوب 11 رقماً كاملاً يبدأ بـ 010 أو 011 أو 012 أو 015).",
          { digitsCount: localPart.length, requiredCount: 11 }
        );
      }
      if (noZeroEg.length > 10) {
        return fail(
          "رقم الهاتف المصري أطول من الصيغة الصحيحة (يجب أن يكون 11 رقماً فقط).",
          { digitsCount: typedLen, requiredCount: 11 }
        );
      }
      if (!/^1[0125]\d{8}$/.test(noZeroEg)) {
        return fail("رقم المحمول المصري غير صحيح؛ يجب أن يبدأ بـ 010 أو 011 أو 012 أو 015.");
      }
      if (/^1[0125](\d)\1{7}$/.test(noZeroEg)) {
        return fail("يرجى إدخال رقم هاتف حقيقي وصحيح (تجنب الأرقام المكررة).");
      }
      return {
        isValid: true,
        isComplete: true,
        countryCode: "20",
        normalized: "0" + noZeroEg,
        waDigits: "20" + noZeroEg,
        internationalDisplay: "+20 " + noZeroEg,
        digitsCount: 11
      };
    }

    // الدول الأخرى خارج مصر
    var cleanLocal = countryObj && countryObj.stripLeadingZero ? localPart.replace(/^0+/, "") : localPart;
    var minL = (countryObj && countryObj.minLocal) || 6;
    var maxL = (countryObj && countryObj.maxLocal) || 12;

    if (cleanLocal.length < minL) {
      return fail(
        "رقم الهاتف غير مكتمل بالنسبة لدولة " + ((countryObj && countryObj.name) || "") +
          " (المطلوب " + (minL === maxL ? (minL + " أرقام") : ("من " + minL + " إلى " + maxL + " رقماً")) + " بعد كود الدولة).",
        { digitsCount: cleanLocal.length, requiredCount: minL }
      );
    }
    if (cleanLocal.length > maxL) {
      return fail(
        "رقم الهاتف أطول من الصيغة الصحيحة لدولة " + ((countryObj && countryObj.name) || "") +
          " (الحد الأقصى " + maxL + " رقماً بعد كود الدولة).",
        { digitsCount: cleanLocal.length, requiredCount: maxL }
      );
    }

    var totalIntlLen = effectiveCode.length + cleanLocal.length;
    if (totalIntlLen < 10 || totalIntlLen > 15) {
      return fail("الطول الإجمالي للرقم الدولي غير مكتمل أو غير صالح (يجب أن يتراوح بين 10 و15 رقماً مع كود الدولة).");
    }

    if (/^(\d)\1{6,}$/.test(cleanLocal)) {
      return fail("يرجى إدخال رقم هاتف حقيقي وصحيح.");
    }

    return {
      isValid: true,
      isComplete: true,
      countryCode: effectiveCode,
      normalized: "+" + effectiveCode + cleanLocal,
      waDigits: effectiveCode + cleanLocal,
      internationalDisplay: "+" + effectiveCode + " " + cleanLocal,
      digitsCount: cleanLocal.length
    };
  },

  // فحص اكتمال رقم الهاتف لأي مستخدم (للتنبيهات في الواجهة ولوحة المشرف)
  getPhoneCompletenessStatus: function(userOrPhone) {
    var isObj = (userOrPhone && typeof userOrPhone === "object");
    var rawPhone = isObj ? (userOrPhone.whatsapp || userOrPhone.phone || "") : String(userOrPhone || "");
    var gov = isObj ? (userOrPhone.governorate || "") : "";
    if (!String(rawPhone || "").trim()) {
      return { isComplete: false, isMissing: true, reason: "لا يوجد رقم هاتف مسجل" };
    }
    var parsed = window.APP_UTILS.parseStoredPhone(rawPhone, gov);
    var res = window.APP_UTILS.validateAndNormalizePhone(
      parsed.phoneLocal,
      parsed.countryCode,
      parsed.customCountryCode,
      { throwOnError: false }
    );
    if (!res.isValid) {
      return {
        isComplete: false,
        isMissing: false,
        reason: res.error || "الرقم غير مكتمل",
        rawPhone: rawPhone
      };
    }
    return {
      isComplete: true,
      isMissing: false,
      normalized: res.normalized,
      waDigits: res.waDigits,
      internationalDisplay: res.internationalDisplay
    };
  },

  // تحويل أي رقم (مصري أو دولي) إلى صيغة واتساب الدولية الصحيحة لروابط wa.me
  formatWhatsappLinkNumber: function(rawPhone, governorate) {
    if (!rawPhone) return "";
    var raw = String(rawPhone).trim();
    var digits = raw.replace(/[^0-9]/g, "");
    if (!digits) return "";
    if (raw.indexOf("+") === 0) {
      return digits;
    }
    if (digits.indexOf("00") === 0) {
      return digits.substring(2);
    }
    if (/^01[0125]\d{8}$/.test(digits)) {
      return "20" + digits.substring(1);
    }
    if (/^1[0125]\d{8}$/.test(digits) && governorate !== "خارج مصر / مقيم بالخارج") {
      return "20" + digits;
    }
    if (digits.indexOf("0") === 0 && governorate !== "خارج مصر / مقيم بالخارج") {
      return "20" + digits.substring(1);
    }
    return digits;
  },

  // التحقق من صحة بيانات الحساب الشخصية قبل الحفظ وتوحيد صيغتها
  validateUserProfileInput: function(input, options) {
    var opts = options || {};
    var cleanFullName = String((input && input.fullName) || "").trim();
    var rawPhoneInput = String((input && (input.whatsapp !== undefined ? input.whatsapp : input.phone)) || "").trim();
    var cleanChurch = String((input && input.church) || "").trim();
    var cleanDiocese = String((input && input.diocese) || "").trim();
    var cleanGov = String((input && input.governorate) || "").trim();
    var cleanStudyType = String((input && input.studyType) || "").trim() || "أكاديمي";
    var cleanStudyYear = String((input && input.studyYear) || "").trim() || "السنة الأولى";

    if (!cleanFullName) {
      throw new Error("يرجى إدخال الاسم بالكامل.");
    }

    var countryCode = input && input.phoneCountryCode !== undefined ? input.phoneCountryCode : null;
    var customCode = input && input.customCountryCode !== undefined ? input.customCountryCode : "";
    if (countryCode === null) {
      var parsedPhone = window.APP_UTILS.parseStoredPhone(rawPhoneInput, cleanGov);
      countryCode = parsedPhone.countryCode;
      customCode = parsedPhone.customCountryCode;
      rawPhoneInput = parsedPhone.phoneLocal;
    }

    var phoneResult = window.APP_UTILS.validateAndNormalizePhone(
      rawPhoneInput,
      countryCode,
      customCode,
      { allowEmpty: (opts.requirePhone === false), throwOnError: true }
    );

    if (opts.requirePhone !== false && opts.requireWhatsappConfirm && !input.hasWhatsappConfirmed) {
      throw new Error("يرجى التأشير على مربع التأكيد بأن رقم الهاتف مُفعّل عليه تطبيق واتساب.");
    }

    if (opts.requireChurchAndDiocese !== false) {
      if (!cleanChurch) throw new Error("يرجى إدخال اسم الكنيسة.");
      if (!cleanDiocese) throw new Error("يرجى إدخال اسم الإيبارشية.");
      if (!cleanGov) throw new Error("يرجى اختيار المحافظة.");
    }

    var result = {
      fullName: cleanFullName,
      phone: phoneResult.normalized || "",
      whatsapp: phoneResult.normalized || "",
      studyType: cleanStudyType,
      studyYear: cleanStudyYear,
      church: cleanChurch || "غير محدد",
      diocese: cleanDiocese || "غير محدد",
      governorate: cleanGov || "القاهرة"
    };

    if (input && input.newPassword && String(input.newPassword).trim()) {
      var cleanPass = String(input.newPassword).trim();
      if (cleanPass.length < 4) {
        throw new Error("كلمة المرور الجديدة يجب ألا تقل عن 4 خانات.");
      }
      if (input.confirmPassword !== undefined && cleanPass !== String(input.confirmPassword).trim()) {
        throw new Error("كلمتا المرور غير متطابقتين. يرجى التأكد والمحاولة مرة أخرى.");
      }
      result.password = cleanPass;
    }

    if (input && input.status) {
      result.status = String(input.status).trim();
    }

    return result;
  }
};


// منظومة تدقيق المطابقة والتغطية الأكاديمية للمشرف (Admin Quality & Coverage Audit Engine)
window.LectureAuditHelper = {
  // 1. تدقيق ومطابقة الدليل الدراسي (الملخص والمخططات)
  auditSummary: function(lecture, summaryData) {
    if (!lecture) return null;
    var transcript = lecture.transcriptText || lecture.transcript || "";
    var transcriptLen = transcript ? transcript.length : 0;
    
    var summary = summaryData || (function() {
      if (lecture.summaryDataJson) {
        try { return JSON.parse(lecture.summaryDataJson); } catch(e) {}
      }
      return lecture.summaryData || null;
    })();

    if (!summary || !Array.isArray(summary.sections) || summary.sections.length === 0) {
      return {
        percentage: 0,
        status: "missing",
        statusText: "لا يوجد ملخص معتمد بعد",
        color: "text-rose-500",
        badgeBg: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-800",
        secCount: 0,
        expectedSections: 0,
        diagramsCount: 0,
        transcriptChars: transcriptLen,
        sections: []
      };
    }

    var sections = summary.sections;
    var secCount = sections.length;

    // 1. معيار كثافة وعمق الشرح الأكاديمي (40 نقطة):
    // يقيس المجموع الإجمالي لمتن المحاور مجتمعة ونسبته لحجم المحاضرة،
    // مع خلو البنية من المحاور الصورية الفارغة دون إلزام كل محور بطول موحد.
    var totalContentLen = sections.reduce(function(acc, s) {
      return acc + ((s.content && typeof s.content === "string") ? s.content.trim().length : 0);
    }, 0);

    var targetTotalLen = 4000;
    if (transcriptLen > 50000) targetTotalLen = 8000;
    else if (transcriptLen > 25000) targetTotalLen = 6000;
    else if (transcriptLen > 10000) targetTotalLen = 4000;
    else targetTotalLen = 2500;

    var depthRatio = Math.min(1, totalContentLen / targetTotalLen);
    var depthScore = Math.round(depthRatio * 30);

    var emptySectionsCount = 0;
    sections.forEach(function(s) {
      var len = (s.content && typeof s.content === "string") ? s.content.trim().length : 0;
      if (len < 80) emptySectionsCount++;
    });
    var structureIntegrityScore = Math.max(0, 10 - (emptySectionsCount * 5));
    var volumeScore = Math.min(40, depthScore + structureIntegrityScore);

    // 2. معيار المخططات والرسوم البصرية التخصصية (25 نقطة كاملة دون تخفيض):
    // - 15 نقطة لتغطية المحاور بالرسوم (تتحقق إذا غطت الرسوم 70% فأكثر من المحاور، أو بلغت 5 مخططات فأكثر لمحاضرة دسمة)
    // - 10 نقاط لجودة وعمق هيكل المخطط ذاته وخلوه من الرسوم الصورية الفارغة
    var diagramsCount = 0;
    var richDiagramsCount = 0;
    sections.forEach(function(s) {
      if (s.visualDiagram && s.visualDiagram.type) {
        diagramsCount++;
        var diag = s.visualDiagram;
        var isRich = false;
        if (diag.type === "comparison" && diag.left && diag.right) isRich = true;
        else if (diag.type === "dual_system" && diag.leftWing && diag.rightWing) isRich = true;
        else if (diag.type === "cycle" && Array.isArray(diag.stages) && diag.stages.length >= 2) isRich = true;
        else if (diag.type === "process" && Array.isArray(diag.steps) && diag.steps.length >= 2) isRich = true;
        else if (diag.type === "pillars" && Array.isArray(diag.pillars) && diag.pillars.length >= 2) isRich = true;
        else if (diag.title && (diag.description || diag.subtitle)) isRich = true;
        if (isRich) richDiagramsCount++;
      }
    });

    var diagCoverageRatio = secCount > 0 ? (diagramsCount / secCount) : 0;
    var diagCoverageScore = 0;
    if (diagramsCount >= 5 || diagCoverageRatio >= 0.70) {
      diagCoverageScore = 15;
    } else {
      diagCoverageScore = Math.round((diagramsCount / Math.max(1, Math.ceil(secCount * 0.75))) * 15);
    }
    diagCoverageScore = Math.min(15, diagCoverageScore);

    var diagQualityScore = diagramsCount > 0 ? Math.round((richDiagramsCount / diagramsCount) * 10) : 0;
    var diagramScore = Math.min(25, diagCoverageScore + diagQualityScore);

    // 3. معيار الأركان الأكاديمية الأربعة (20 نقطة - 5 نقاط لكل ركن):
    var hasOverview = (summary.overview && summary.overview.trim().length > 40) ? 5 : 0;
    var hasObjectives = (Array.isArray(summary.learningObjectives) && summary.learningObjectives.length >= 2) ? 5 : 0;
    var hasGlossary = (Array.isArray(summary.glossary) && summary.glossary.length >= 2) ? 5 : 0;
    var hasTakeaways = (Array.isArray(summary.keyTakeaways) && summary.keyTakeaways.length >= 2) ? 5 : 0;
    var structScore = hasOverview + hasObjectives + hasGlossary + hasTakeaways;

    // 4. معيار النقاء من الشوائب الإدارية والتنظيمية (15 نقطة):
    var adminKeywords = ["زووم", "zoom", "ساعات التسجيل", "مدة المحاضرة", "وقت الاستراحة", "منصة البث"];
    var summaryStr = JSON.stringify(summary);
    var adminViolations = 0;
    adminKeywords.forEach(function(kw) {
      if (summaryStr.indexOf(kw) !== -1) adminViolations++;
    });
    var sanityScore = Math.max(0, 15 - (adminViolations * 5));

    var totalPercentage = Math.min(100, volumeScore + diagramScore + structScore + sanityScore);

    var statusText = "تغطية ممتازة ومطابقة تامة";
    var color = "text-emerald-600 dark:text-emerald-400";
    var badgeBg = "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800";

    if (totalPercentage < 70) {
      statusText = "تغطية منخفضة (بتر محتمل يحتاج استكمالاً)";
      color = "text-rose-600 dark:text-rose-400";
      badgeBg = "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-800";
    } else if (totalPercentage < 88) {
      statusText = "تغطية متوسطة ومقبولة";
      color = "text-amber-600 dark:text-amber-400";
      badgeBg = "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800";
    }

    return {
      percentage: totalPercentage,
      statusText: statusText,
      color: color,
      badgeBg: badgeBg,
      volumeScore: volumeScore,
      diagramScore: diagramScore,
      structScore: structScore,
      sanityScore: sanityScore,
      secCount: secCount,
      totalContentLen: totalContentLen,
      targetTotalLen: targetTotalLen,
      diagramsCount: diagramsCount,
      richDiagramsCount: richDiagramsCount,
      transcriptChars: transcriptLen,
      hasOverview: Boolean(hasOverview),
      hasObjectives: Boolean(hasObjectives),
      hasGlossary: Boolean(hasGlossary),
      hasTakeaways: Boolean(hasTakeaways),
      adminViolations: adminViolations,
      sections: sections.map(function(s, idx) {
        return {
          order: idx + 1,
          title: s.title || ("المحور " + (idx + 1)),
          hasDiagram: Boolean(s.visualDiagram && s.visualDiagram.type),
          diagramType: s.visualDiagram ? s.visualDiagram.type : null,
          contentLength: s.content ? s.content.length : 0
        };
      })
    };
  },

  // 2. تدقيق ومطابقة الكويز التفاعلي
  auditQuiz: function(lecture, quizQuestions) {
    if (!lecture) return null;
    var transcript = lecture.transcriptText || lecture.transcript || "";
    var transcriptLen = transcript ? transcript.length : 0;
    
    var questions = (Array.isArray(quizQuestions) && quizQuestions.length > 0)
      ? quizQuestions
      : (Array.isArray(lecture.quizQuestions) ? lecture.quizQuestions : []);

    var summary = (function() {
      if (lecture.summaryDataJson) {
        try { return JSON.parse(lecture.summaryDataJson); } catch(e) {}
      }
      return lecture.summaryData || null;
    })();
    var secCount = (summary && Array.isArray(summary.sections)) ? summary.sections.length : 0;

    if (!questions || questions.length === 0) {
      return {
        percentage: 0,
        status: "missing",
        statusText: "لا توجد أسئلة كويز مضافة بعد",
        color: "text-rose-500",
        badgeBg: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-800",
        qCount: 0,
        expectedQuestions: 0,
        questions: []
      };
    }

    var qCount = questions.length;
    var expectedQuestions = secCount > 0 ? (secCount * 2) : 10;

    var volumeScore = Math.min(35, Math.round((qCount / expectedQuestions) * 35));

    var hasQuotes = 0;
    questions.forEach(function(q) {
      if (q.sourceQuote && q.sourceQuote.trim().length > 15) hasQuotes++;
    });
    var quoteScore = Math.round((hasQuotes / qCount) * 25);

    var hasTimestamps = 0;
    questions.forEach(function(q) {
      if (q.timestamp && q.timestamp.indexOf(":") !== -1) hasTimestamps++;
    });
    var timeScore = Math.round((hasTimestamps / qCount) * 15);

    var hasInsights = 0;
    questions.forEach(function(q) {
      if ((q.hint && q.hint.trim().length > 5) || (q.explanation && q.explanation.trim().length > 5)) hasInsights++;
    });
    var insightScore = Math.round((hasInsights / qCount) * 15);

    var validOptions = 0;
    questions.forEach(function(q) {
      if (Array.isArray(q.options) && q.options.length === 4 && typeof q.correctAnswerIndex === "number" && q.correctAnswerIndex >= 0 && q.correctAnswerIndex <= 3) {
        validOptions++;
      }
    });
    var optionsScore = Math.round((validOptions / qCount) * 10);

    var totalPercentage = Math.min(100, volumeScore + quoteScore + timeScore + insightScore + optionsScore);

    var statusText = "كويز متكامل وشامل";
    var color = "text-emerald-600 dark:text-emerald-400";
    var badgeBg = "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800";

    if (totalPercentage < 70) {
      statusText = "كويز يحتاج استكمالاً وتوثيقاً";
      color = "text-rose-600 dark:text-rose-400";
      badgeBg = "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-800";
    } else if (totalPercentage < 88) {
      statusText = "كويز جيد ومقبول";
      color = "text-amber-600 dark:text-amber-400";
      badgeBg = "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800";
    }

    return {
      percentage: totalPercentage,
      statusText: statusText,
      color: color,
      badgeBg: badgeBg,
      volumeScore: volumeScore,
      quoteScore: quoteScore,
      timeScore: timeScore,
      insightScore: insightScore,
      optionsScore: optionsScore,
      qCount: qCount,
      expectedQuestions: expectedQuestions,
      hasQuotesCount: hasQuotes,
      hasTimestampsCount: hasTimestamps,
      hasInsightsCount: hasInsights,
      validOptionsCount: validOptions,
      questions: questions.map(function(q, idx) {
        return {
          order: idx + 1,
          question: q.question,
          timestamp: q.timestamp || "غير محدد",
          hasQuote: Boolean(q.sourceQuote && q.sourceQuote.length > 15),
          hasHint: Boolean(q.hint),
          hasExplanation: Boolean(q.explanation)
        };
      })
    };
  },

  // مخازن عامل الخدمة المحفوظة عبر التحديثات لمنع إعادة تنزيل البيانات والصور الثابتة
  PRESERVED_SW_CACHES: ["counseling-data-v1", "counseling-static-v1", "counsel-zoom-cache"],

  // مسح مخازن واجهة التطبيق المؤقتة فقط مع الحفاظ على مخازن البيانات والصور وتذكيرات الزوم
  clearUiCachesOnly: function() {
    if (typeof window === "undefined" || !("caches" in window) || !caches.keys) {
      return Promise.resolve();
    }
    var preserved = this.PRESERVED_SW_CACHES;
    return caches.keys().then(function(keys) {
      return Promise.all(
        keys
          .filter(function(k) { return preserved.indexOf(k) === -1; })
          .map(function(k) { return caches.delete(k); })
      );
    }).catch(function() {});
  }
};
