// خدمة توليد الحزم التعليمية الشاملة بالذكاء الاصطناعي (Educational AI Engine)
// الإصدار المتسلسل الذكي: يولد كل ركن بمفرده في خطوة مستقلة لضمان أقصى سعة وعمق ومنع أي انقطاع
// مربوط بالمفتاح الموحد والمزامنة السحابية الديناميكية ليعمل فوراً على الموبايل واللابتوب

(function() {
  "use strict";

  window.EducationalAIService = {
    // 1. الحصول على المفتاح المركزي (أولوية التخزين المحلي -> السحابة -> المفتاح الافتراضي للتطبيق)
    getApiKey: async function() {
      // أولوية 1: فحص التخزين المحلي للمتصفح الحالي إن وجد (إذا خصصه المستخدم من الإعدادات)
      if (window.APP_UTILS && typeof window.APP_UTILS.getLocal === "function") {
        var localKey = window.APP_UTILS.getLocal("counsel_ai_api_key", "");
        if (localKey && localKey.trim()) return localKey.trim();
        var legacyKey = window.APP_UTILS.getLocal("apiKey", "");
        if (legacyKey && legacyKey.trim()) return legacyKey.trim();
      }

      // أولوية 2: فحص قاعدة البيانات السحابية (Firestore) من المستند المركزي للإعدادات المشتركة
      try {
        if (window.db) {
          var doc = await window.db.collection("settings").doc("ai_config").get();
          if (doc.exists && doc.data() && doc.data().apiKey && doc.data().apiKey.trim()) {
            return doc.data().apiKey.trim();
          }
        }
      } catch (err) {
        console.warn("EducationalAIService: Firestore key fetch fallback:", err);
      }

      // أولوية 3: المفتاح المركزي الافتراضي للتطبيق (مفكوك التشفير ويعمل فوراً على الموبايل واللابتوب)
      if (window.APP_CONFIG) {
        if (typeof window.APP_CONFIG.getDefaultApiKey === "function") {
          var defK = window.APP_CONFIG.getDefaultApiKey();
          if (defK && defK.trim()) return defK.trim();
        } else if (window.APP_CONFIG.defaultApiKey && window.APP_CONFIG.defaultApiKey.trim()) {
          return window.APP_CONFIG.defaultApiKey.trim();
        }
      }

      // أولوية 4: فحص خدمة جيميني القديمة كاحتياط أخير
      if (window.GeminiAIService && typeof window.GeminiAIService.getApiKey === "function") {
        try {
          var key = await window.GeminiAIService.getApiKey();
          if (key && key.trim()) return key.trim();
        } catch (e) {}
      }

      return "";
    },

    // 1.5 نظام حفظ النقاط المرحلية واستئناف التوليد من حيث توقف (Checkpoint / Resume)
    _normalizeLectureContent: function(lectureContent) {
      if (typeof lectureContent !== "string") return "";
      return lectureContent
        .replace(/محاضرة\s+أونلاين\s+عبر\s+زووم\s*\([^)]*\)\s*[-–—]?/gi, "")
        .replace(/عبر\s+زووم/gi, "")
        .replace(/\(من\s+\d+\s+إلى\s+\d+\s+(مساءً|صباحاً|ظهراً)\)/gi, "")
        .trim();
    },

    _computeContentHash: function(text) {
      var str = String(text || "");
      var h = 2166136261;
      for (var i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
      }
      return (h >>> 0).toString(16);
    },

    _getCheckpointKey: function(lectureId, lectureTitle) {
      var rawId = (lectureId || lectureTitle || "default");
      var safe = String(rawId).replace(/[^a-zA-Z0-9_\-]/g, "_");
      if (safe.replace(/_/g, "").length === 0) {
        safe = "h_" + window.EducationalAIService._computeContentHash(String(rawId));
      }
      return "counsel_pkg_ckpt_" + safe;
    },

    getPackageCheckpoint: function(lectureId, lectureContent, customInstructions, lectureTitle) {
      try {
        if (typeof localStorage === "undefined") return null;
        var key = window.EducationalAIService._getCheckpointKey(lectureId, lectureTitle);
        var raw = localStorage.getItem(key);
        if (!raw) return null;
        var data = JSON.parse(raw);
        if (!data || typeof data !== "object") return null;

        var maxAgeMs = 7 * 24 * 60 * 60 * 1000;
        if (data.updatedAt && (Date.now() - data.updatedAt) > maxAgeMs) {
          localStorage.removeItem(key);
          return null;
        }

        var normContent = window.EducationalAIService._normalizeLectureContent(lectureContent);
        var expectedHash = window.EducationalAIService._computeContentHash(normContent + "|" + String(customInstructions || "").trim());
        if (data.contentHash && data.contentHash !== expectedHash) {
          return null;
        }
        return data;
      } catch (e) {
        return null;
      }
    },

    savePackageCheckpoint: function(lectureId, lectureContent, customInstructions, patch, lectureTitle) {
      try {
        if (typeof localStorage === "undefined") return;
        var key = window.EducationalAIService._getCheckpointKey(lectureId, lectureTitle);
        var normContent = window.EducationalAIService._normalizeLectureContent(lectureContent);
        var transcriptHash = window.EducationalAIService._computeContentHash(normContent);
        var contentHash = window.EducationalAIService._computeContentHash(normContent + "|" + String(customInstructions || "").trim());
        var existing = {};
        try {
          var prevRaw = localStorage.getItem(key);
          if (prevRaw) {
            var prevObj = JSON.parse(prevRaw);
            if (prevObj && prevObj.contentHash === contentHash) existing = prevObj;
          }
        } catch (ePrev) {}

        var next = Object.assign({}, existing, patch || {}, {
          version: 1,
          transcriptHash: transcriptHash,
          contentHash: contentHash,
          updatedAt: Date.now()
        });
        localStorage.setItem(key, JSON.stringify(next));
      } catch (e) {
        console.warn("Checkpoint save skipped:", e);
      }
    },

    // قراءة حالة نقطة الاستئناف للعرض الخارجي في بطاقة المحاضرة دون اشتراط مطابقة التوجيهات الاختيارية
    peekPackageCheckpoint: function(lectureId, lectureContent, lectureTitle) {
      try {
        if (typeof localStorage === "undefined") return null;
        var key = window.EducationalAIService._getCheckpointKey(lectureId, lectureTitle);
        var raw = localStorage.getItem(key);
        if (!raw) return null;
        var data = JSON.parse(raw);
        if (!data || typeof data !== "object") return null;
        var maxAgeMs = 7 * 24 * 60 * 60 * 1000;
        if (data.updatedAt && (Date.now() - data.updatedAt) > maxAgeMs) return null;
        if (data.transcriptHash && lectureContent) {
          var normContent = window.EducationalAIService._normalizeLectureContent(lectureContent);
          var tHash = window.EducationalAIService._computeContentHash(normContent);
          if (data.transcriptHash !== tHash) return null;
        }
        return data;
      } catch (e) {
        return null;
      }
    },

    clearPackageCheckpoint: function(lectureId, lectureTitle) {
      try {
        if (typeof localStorage === "undefined") return;
        var key = window.EducationalAIService._getCheckpointKey(lectureId, lectureTitle);
        localStorage.removeItem(key);
      } catch (e) {}
    },

    // 2. محرك تنظيف وترميم JSON التلقائي فائق الصلابة والمتعدد الطبقات
    _cleanAndParseJson: function(rawText) {
      if (!rawText || typeof rawText !== "string") {
        throw new Error("لم يتم استلام أي نص من النموذج لتحليله.");
      }

      // إزالة محارف التحكم الخفية غير المطبوعة التي تكسر JSON.parse مع الإبقاء على \n و \r و \t للمعالجة
      var cleaned = rawText
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .trim();

      // المحاولة 1: إزالة وسوم markdown البرمجية إذا كانت موجودة
      cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

      // المحاولة 2: التحليل المباشر للنص الأصلي دون أي تعديل إطلاقاً (لحماية البيانات السليمة)
      try {
        return JSON.parse(cleaned);
      } catch (firstErr) {
        // المحاولة 3: استخراج كائن JSON من بين نصوص الشرح في حال وجود هوامش خارجية
        var firstBrace = cleaned.indexOf("{");
        var lastBrace = cleaned.lastIndexOf("}");
        var subJson = (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace)
          ? cleaned.substring(firstBrace, lastBrace + 1)
          : (firstBrace !== -1 ? cleaned.substring(firstBrace) : cleaned);

        try {
          return JSON.parse(subJson);
        } catch (eSub) {}

        // المحاولة 4: الماسح الشامل الذكي لمعالجة قفزات الأسطر وعلامات التنصيص الداخلية
        try {
          var s = subJson;
          var out = [];
          var inStrVal = false;
          var inKey = false;
          var isEsc = false;
          var quoteCount = 0;
          var n = s.length;

          for (var i = 0; i < n; i++) {
            var ch = s.charAt(i);

            if (isEsc) {
              out.push(ch);
              isEsc = false;
              continue;
            }

            if (ch === '\\') {
              isEsc = true;
              out.push(ch);
              continue;
            }

            if (inKey) {
              if (ch === '"') {
                var restKey = s.substring(i + 1, i + 50);
                if (/^\s*:/.test(restKey)) {
                  inKey = false;
                  out.push('"');
                } else {
                  out.push('\\"');
                }
              } else if (ch === '\n') {
                out.push('\\n');
              } else if (ch === '\r') {
                // تجاهل قفزة سطر ويندوز داخل المفتاح
              } else if (ch === '\t') {
                out.push('\\t');
              } else {
                out.push(ch);
              }
              continue;
            }

            if (inStrVal) {
              if (ch === '"') {
                var restVal = s.substring(i + 1, i + 80);
                var reachesEof = (i + 1 + restVal.length) >= n;
                var isClosingVal = (i + 1 >= n) ||
                  /^\s*(?:\}|\])/.test(restVal) ||
                  /^\s*,\s*(?:"|\{|\[|\}|\]|-?\d|true\b|false\b|null\b)/.test(restVal) ||
                  (reachesEof && /^\s*$/.test(restVal));

                if (isClosingVal) {
                  inStrVal = false;
                  out.push('"');
                } else {
                  quoteCount++;
                  out.push(quoteCount % 2 === 1 ? "«" : "»");
                }
              } else if (ch === '\n') {
                out.push('\\n');
              } else if (ch === '\r') {
                // تجاهل قفزة سطر ويندوز داخل النص
              } else if (ch === '\t') {
                out.push('\\t');
              } else {
                out.push(ch);
              }
              continue;
            }

            // خارج النصوص
            if (ch === '"') {
              var prevStr = out.join("").trim();
              var lastNonWs = prevStr.length > 0 ? prevStr.charAt(prevStr.length - 1) : "";
              if (lastNonWs === ':') {
                inStrVal = true;
                quoteCount = 0;
                out.push('"');
              } else if (lastNonWs === '[' || lastNonWs === ',') {
                var restArr = s.substring(i + 1, i + 100);
                if (/^[^"]*"\s*:/.test(restArr)) {
                  inKey = true;
                } else {
                  inStrVal = true;
                  quoteCount = 0;
                }
                out.push('"');
              } else {
                inKey = true;
                out.push('"');
              }
              continue;
            }

            out.push(ch);
          }

          var wasOpenStringAtEof = inStrVal || inKey;
          if (inStrVal) {
            out.push('"');
            inStrVal = false;
          } else if (inKey) {
            out.push('": null');
            inKey = false;
          }

          var fixed = out.join("");

          // محاولة سريعة بالنص المعالج من الماسح
          if (!wasOpenStringAtEof) {
            try {
              return JSON.parse(fixed.replace(/,\s*([\}\]])/g, "$1"));
            } catch (ePre) {}
          }

          // المحاولة 5: معالجة الفواصل الإنجليزية المفقودة بين الخصائص وعناصر المصفوفات (Missing Commas Repair)
          var repairCommas = function(str) {
            var r = str;
            // 1. فاصلة مفقودة بعد قيمة نصية يتبعها سطر بمفتاح جديد أو عنصر جديد
            r = r.replace(/("[^"\\]*(?:\\.[^"\\]*)*")\s*\n\s*(")/g, "$1,\n$2");
            // 2. فاصلة مفقودة بعد إغلاق كائن أو مصفوفة يتبعها كائن أو مفتاح جديد
            r = r.replace(/(\}|\])\s*\n\s*(\{|\[|")/g, "$1,\n$2");
            // 3. فاصلة مفقودة بعد القيم الرقمية والمنطقية
            r = r.replace(/(\btrue\b|\bfalse\b|\bnull\b|\b\d+(?:\.\d+)?)\s*\n\s*(")/g, "$1,\n$2");
            // 4. إزالة أي فواصل زائدة قبل إغلاق الأقواس
            r = r.replace(/,\s*([\}\]])/g, "$1");
            return r;
          };

          var candidate = repairCommas(fixed);
          if (!wasOpenStringAtEof) {
            try {
              return JSON.parse(candidate);
            } catch (eWithCommas) {}
          }

          // المحاولة 6: إنقاذ النص عند الانقطاع اللحظي بسقف الإخراج أو الفواصل الصعبة (بما في ذلك الانقطاع المبكر)
          var lastObjEnd = Math.max(candidate.lastIndexOf("}"), candidate.lastIndexOf("]"));
          var trimmed = lastObjEnd !== -1 ? candidate.substring(0, lastObjEnd + 1) : candidate;
          trimmed = trimmed
            .replace(/,\s*"[^"]*"\s*:\s*$/, "")
            .replace(/,\s*$/, "");

          var openBrackets = (trimmed.match(/\[/g) || []).length - (trimmed.match(/\]/g) || []).length;
          for (var b = 0; b < Math.max(0, openBrackets); b++) trimmed += "]";
          var openBraces = (trimmed.match(/\{/g) || []).length - (trimmed.match(/\}/g) || []).length;
          for (var c = 0; c < Math.max(0, openBraces); c++) trimmed += "}";
          trimmed = trimmed.replace(/,\s*([\}\]])/g, "$1");
          try {
            var rescued = JSON.parse(trimmed);
            if (rescued && typeof rescued === "object") {
              rescued._wasTruncated = true;
            }
            return rescued;
          } catch (eTrim) {}
        } catch (scannerErr) {}

        console.error("All JSON parsing tiers failed:", {
          message: firstErr.message,
          length: rawText.length,
          preview: rawText.slice(0, 600)
        });
        throw new Error("تعذر استخراج بيانات بصيغة صالحة: " + firstErr.message);
      }
    },
    // 2.5 دالة تنقية واستبعاد أي مخططات أو بطاقات إدارية وتنظيمية (زووم، أرقام الساعات، منصة البث)
    _sanitizeDiagram: function(diagram) {
      if (!diagram || typeof diagram !== "object" || !diagram.type) return null;
      try {
        var str = JSON.stringify(diagram);
        var adminKeywords = [
          "زووم", "zoom", "ساعات التدريس", "ساعات التسجيل", "مدة اللقاء", 
          "مدة المحاضرة", "مدة الفيديو", "منصة البث", "وقت الاستراحة", 
          "المحاضرة الأولى", "المحاضرة الثانية", "المحاضرة الثالثة",
          "الجزء الأول", "الجزء الثاني", "الجزء الثالث", "الجزء الرابع",
          "مؤشرات وأرقام المحاضرة", "حقائق وأرقام المحاضرة", "ملخص زمني وتفاعلي"
        ];
        for (var i = 0; i < adminKeywords.length; i++) {
          if (str.indexOf(adminKeywords[i]) !== -1) {
            return null; // استبعاد المخطط الإداري كلياً
          }
        }

        // إذا كان نوع المخطط metric_card، التحقق الصارم من أنه معادلة مشورية وليس مجرد أرقام
        if (diagram.type === "metric_card") {
          if (!Array.isArray(diagram.metrics) || diagram.metrics.length === 0) return null;
          var hasValidCounselingMetric = diagram.metrics.some(function(m) {
            var mStr = (m.label || "") + " " + (m.note || "");
            return !mStr.includes("ساعة") && !mStr.includes("دقيقة") && !mStr.includes("محاضرة") && !mStr.includes("لقاء") && !mStr.includes("زووم");
          });
          if (!hasValidCounselingMetric) return null;
        }

        return diagram;
      } catch (e) {
        return diagram;
      }
    },

    // 3. الاستدعاء المباشر للنموذج الأفضل مع تدوير تلقائي للمفاتيح الاحتياطية ودعم responseSchema وفحص الاكتمال
    callModel: async function(prompt, systemInstruction, config) {
      var keysPool = [];
      if (window.GeminiAIService && typeof window.GeminiAIService.getApiKeysPool === "function") {
        try {
          keysPool = await window.GeminiAIService.getApiKeysPool();
        } catch (ePool) {}
      }
      if (!keysPool || keysPool.length === 0) {
        var fallbackKey = await window.EducationalAIService.getApiKey();
        if (fallbackKey) keysPool = [fallbackKey];
      }
      if (!keysPool || keysPool.length === 0) {
        throw new Error("يرجى إدخال مفتاح واجهة برمجة التطبيقات في صفحة الإعدادات أو التأكد من إضافته بالمنصة.");
      }

      config = config || {};
      var genConfig = {
        temperature: (typeof config.temperature === "number") ? config.temperature : 0.4,
        maxOutputTokens: config.maxOutputTokens || 8192
      };

      if (config.responseMimeType) {
        genConfig.responseMimeType = config.responseMimeType;
      }
      if (config.responseSchema) {
        genConfig.responseSchema = config.responseSchema;
      }

      var defaultInstruction = "أنت مستشار وأكاديمي تعليمي متخصص في علوم المشورة المسيحية الأرثوذكسية. تصيغ المحتوى بلغة عربية فصحى نقية وأسلوب رصين شديد الدقة والعمق.";
      var strictFactualRule = "\n\n⚠️ قاعدة إلزامية وشرط قطعي لا تهاون فيه (Strict Factual Grounding & Zero Hallucination):\n" +
        "- مُحرّم تماماً وممنوع منعاً باتاً تحت أي ظرف أن تتوقع، أو تخمن، أو تفترض، أو تؤلف، أو تذكر أي رأي شخصي أو معلومة أو نظرية أو استنتاج خارجي من عندك غير موجود صراحة في نص وكلام المحاضر.\n" +
        "- التزم حصرياً بنسبة 100% بما قاله المحاضر في هذا التسجيل تحديداً دون زيادة أو استطراد أو تحريف أو إقحام أي مراجع أو آراء أخرى من خارج المحاضرة.\n" +
        "- الأمانة العلمية التامة لكلام المحاضر هي المرجع الأوحد والمطلق لكافة المخرجات.\n\n" +
        "📚 قاعدة دقة وتوحيد المصطلحات العلمية (Terminology Accuracy & Consistency):\n" +
        "- ممنوع استخدام النطق الصوتي العربي للكلمة الإنجليزية كاسم رئيسي للمصطلح (مثل: «السبريشن» أو «الريبريشن»)، ويجب دائماً كتابة المصطلح العربي العلمي الصحيح وبجانبه الإنجليزي عند الحاجة.\n" +
        "- عند ذكر أي مصطلح علمي/نفسي إنجليزي، تحقّق من ترجمته العربية المعتمدة أكاديمياً وبخاصة في المصطلحات المتقاربة (مثال: Repression = الكبت اللاواعي، Suppression = القمع الإرادي / الضبط والتحكم الواعي).\n" +
        "- إذا أشار المحاضر شفهياً إلى أنه قد يبدّل بين لفظين عربيين أو استخدم ترجمة عربية غير دقيقة أثناء شرح المعنى العلمي الصحيح: اعتمد المصطلح العربي العلمي الدقيق، وأضف سطراً موجزاً بعنوان «تنبيه مصطلحات» يوضح ذلك للدارس دون تغيير كلام التفريغ النصي.\n" +
        "- حافظ على توحيد نفس المصطلح العربي بنسبة 100% عبر جميع أجزاء الحزمة (الملخص، المخططات، المعجم، الشرائح، والكويز) فلا يُسمّى المفهوم الواحد باسمين متضاربين.";
      var instruction = (systemInstruction || defaultInstruction) + strictFactualRule;

      var buildBody = function(includeSchema) {
        var cfg = Object.assign({}, genConfig);
        if (!includeSchema) delete cfg.responseSchema;
        return {
          systemInstruction: {
            parts: [{ text: instruction }]
          },
          contents: [
            {
              role: "user",
              parts: [{ text: prompt }]
            }
          ],
          generationConfig: cfg
        };
      };

      var lastError = "";
      var prevSwitchReason = "";
      var hadServerPressure = false;
      var hadQuotaExhausted = false;
      var hadAnyNonDailyKey = false;
      var hadInvalidKeyOnly = true;
      var timeoutMs = (typeof config.timeoutMs === "number" && config.timeoutMs >= 15000) ? config.timeoutMs : 90000;
      var quotaCooldownMs = (typeof config.quotaCooldownMs === "number" && config.quotaCooldownMs >= 0) ? config.quotaCooldownMs : 15000;
      var userSignal = config.signal || null;
      var onModelAttempt = (typeof config.onModelAttempt === "function") ? config.onModelAttempt : null;
      var makeCancelledError = function() {
        var cancelErr = new Error("تم إيقاف عملية التوليد بناءً على طلبك.");
        cancelErr.name = "AbortError";
        cancelErr.isUserCancelled = true;
        return cancelErr;
      };
      var waitWithSignal = function(ms) {
        if (!ms || ms <= 0) return Promise.resolve();
        return new Promise(function(resolve, reject) {
          if (userSignal && userSignal.aborted) {
            reject(makeCancelledError());
            return;
          }
          var timer = setTimeout(function() {
            if (userSignal && typeof userSignal.removeEventListener === "function") {
              userSignal.removeEventListener("abort", onAbort);
            }
            resolve();
          }, ms);
          var onAbort = function() {
            clearTimeout(timer);
            reject(makeCancelledError());
          };
          if (userSignal && typeof userSignal.addEventListener === "function") {
            userSignal.addEventListener("abort", onAbort, { once: true });
          }
        });
      };

      for (var kIdx = 0; kIdx < keysPool.length; kIdx++) {
        if (userSignal && userSignal.aborted) {
          throw makeCancelledError();
        }
        var activeKey = keysPool[kIdx];
        var candidateModels = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash"];
        if (window.GeminiAIService && typeof window.GeminiAIService.getCandidateModels === "function") {
          try {
            var ranked = await window.GeminiAIService.getCandidateModels(activeKey, { mode: "json", limit: 4 });
            if (Array.isArray(ranked) && ranked.length > 0) {
              candidateModels = ranked;
            }
          } catch (discErr) {}
        }

        var attemptList = candidateModels.slice();
        var didQuotaCooldownRetry = false;
        var keyQuotaHits = 0;
        var switchToNextKey = false;

        for (var i = 0; i < attemptList.length; i++) {
          if (userSignal && userSignal.aborted) {
            throw makeCancelledError();
          }
          var modelName = attemptList[i];
          if (onModelAttempt) {
            try {
              onModelAttempt({
                modelName: modelName,
                attempt: i + 1,
                totalAttempts: attemptList.length,
                keyIndex: kIdx + 1,
                totalKeys: keysPool.length,
                prevErrorReason: prevSwitchReason
              });
            } catch (cbErr) {}
          }
          var url = "https://generativelanguage.googleapis.com/v1beta/models/" + modelName + ":generateContent?key=" + activeKey;
          var allowSchemaForAttempt = !!genConfig.responseSchema;

          for (var schemaAttempt = 0; schemaAttempt < 2; schemaAttempt++) {
            if (userSignal && userSignal.aborted) {
              throw makeCancelledError();
            }
            var controller = new AbortController();
            var timedOut = false;
            var timeoutId = setTimeout(function() {
              timedOut = true;
              controller.abort();
            }, timeoutMs);
            var onUserAbort = function() { controller.abort(); };
            if (userSignal && typeof userSignal.addEventListener === "function") {
              userSignal.addEventListener("abort", onUserAbort, { once: true });
            }

            try {
              var response = await fetch(url, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "x-goog-api-key": activeKey
                },
                body: JSON.stringify(buildBody(allowSchemaForAttempt)),
                signal: controller.signal
              });
              clearTimeout(timeoutId);
              if (userSignal && typeof userSignal.removeEventListener === "function") {
                userSignal.removeEventListener("abort", onUserAbort);
              }

              if (response.ok) {
                var data = await response.json();
                var cand = data.candidates && data.candidates[0];
                var finishReason = cand && cand.finishReason;
                var parts = (cand && cand.content && Array.isArray(cand.content.parts)) ? cand.content.parts : [];
                var text = parts
                  .filter(function(p) { return p && !p.thought && typeof p.text === "string"; })
                  .map(function(p) { return p.text; })
                  .join("");

                if (!text) {
                  hadInvalidKeyOnly = false;
                  lastError = "استجابة فارغة من النموذج (" + modelName + (finishReason ? " - " + finishReason : "") + ")";
                  prevSwitchReason = "استجابة فارغة من النموذج السابق";
                  break;
                }

                if (finishReason === "SAFETY" || finishReason === "RECITATION" || finishReason === "PROHIBITED_CONTENT" || finishReason === "BLOCKLIST" || finishReason === "SPII") {
                  hadInvalidKeyOnly = false;
                  lastError = "تم حجب الاستجابة من النموذج (" + modelName + "): " + finishReason;
                  prevSwitchReason = "تصفية محتوى من النموذج السابق";
                  break;
                }

                if (genConfig.responseMimeType === "application/json") {
                  try {
                    var parsedCheck = window.EducationalAIService._cleanAndParseJson(text);
                    if (parsedCheck && parsedCheck._wasTruncated && !config.allowTruncated) {
                      hadInvalidKeyOnly = false;
                      lastError = "انقطع رد النموذج (" + modelName + ") قبل الاكتمال (" + (finishReason || "TRUNCATED") + ")";
                      prevSwitchReason = "انقطاع رد النموذج السابق قبل الاكتمال";
                      console.warn("Truncated JSON from model, trying next:", modelName, finishReason);
                      break;
                    }
                  } catch (jsonCheckErr) {
                    hadInvalidKeyOnly = false;
                    lastError = jsonCheckErr.message;
                    prevSwitchReason = "خطأ في صيغة بيانات النموذج السابق";
                    console.warn("Invalid JSON from model, trying next:", modelName, finishReason, jsonCheckErr.message);
                    break;
                  }
                }

                return text;
              } else {
                var errJson = await response.json().catch(function() { return {}; });
                var errMsg = (errJson.error && errJson.error.message) || "";
                var reason = (errJson.error && errJson.error.details && errJson.error.details[0] && errJson.error.details[0].reason) || "";

                if (response.status === 401 || response.status === 403 || reason === "API_KEY_SERVICE_BLOCKED" || errMsg.includes("API key not valid")) {
                  lastError = "مفتاح API رقم " + (kIdx + 1) + " غير صالح أو انتهت صلاحيته.";
                  if (kIdx < keysPool.length - 1) {
                    prevSwitchReason = "المفتاح رقم " + (kIdx + 1) + " غير صالح — جاري التبديل للمفتاح التالي";
                    switchToNextKey = true;
                    break;
                  }
                  if (hadInvalidKeyOnly) {
                    throw new Error("مفتاح API غير صالح أو انتهت صلاحيته. يرجى تحديثه في صفحة الإعدادات.");
                  }
                  switchToNextKey = true;
                  break;
                }

                hadInvalidKeyOnly = false;

                if (response.status === 404 && window.GeminiAIService && typeof window.GeminiAIService.invalidateModelsCache === "function") {
                  window.GeminiAIService.invalidateModelsCache();
                  prevSwitchReason = "النموذج السابق غير متوفر حالياً (٤٠٤)";
                }

                if (response.status === 400 && allowSchemaForAttempt && /schema|response_schema/i.test(errMsg)) {
                  allowSchemaForAttempt = false;
                  continue;
                }

                lastError = errMsg || ("خطأ في النموذج: " + modelName + " (" + response.status + ")");

                var isQuota = response.status === 429 || /quota|rate.?limit|exceeded/i.test(errMsg);
                var isBusy = response.status === 503 || /high demand|overloaded|unavailable/i.test(errMsg);
                if (isQuota) {
                  hadQuotaExhausted = true;
                  keyQuotaHits++;
                  var isPerDayZero = /PerDay|limit:\s*0\b/i.test(errMsg);
                  if (!isPerDayZero) hadAnyNonDailyKey = true;

                  if (window.GeminiAIService && typeof window.GeminiAIService.markKeyCooldown === "function") {
                    window.GeminiAIService.markKeyCooldown(activeKey, 65000);
                  }

                  // إذا وُجد مفتاح احتياطي آخر، ننتقل إليه فوراً بعد محاولتين (أو فوراً عند الحصة اليومية) دون إضاعة وقت
                  if (kIdx < keysPool.length - 1 && (isPerDayZero || keyQuotaHits >= 2)) {
                    prevSwitchReason = "نفدت حصة المفتاح " + (kIdx + 1) + " — جاري التبديل للمفتاح " + (kIdx + 2);
                    switchToNextKey = true;
                    break;
                  }

                  prevSwitchReason = "انتهاء حصة الطلبات المؤقتة للمفتاح (٤٢٩)";
                  if (i < attemptList.length - 1) {
                    await waitWithSignal(Math.min(5000, quotaCooldownMs));
                  } else if (kIdx === keysPool.length - 1 && !didQuotaCooldownRetry && hadAnyNonDailyKey && quotaCooldownMs > 0) {
                    didQuotaCooldownRetry = true;
                    prevSwitchReason = "انتهاء حصة الدقيقة (٤٢٩) — تم انتظار التهدئة لتجديد الحصة";
                    await waitWithSignal(quotaCooldownMs);
                    attemptList.push(attemptList[0]);
                  }
                } else if (isBusy) {
                  hadServerPressure = true;
                  prevSwitchReason = "ضغط مؤقت على خوادم النموذج السابق (" + response.status + ")";
                  if (i < attemptList.length - 1) {
                    await waitWithSignal(3000);
                  }
                } else if (response.status !== 404) {
                  prevSwitchReason = "تعذر استجابة النموذج السابق (" + response.status + ")";
                }
                break;
              }
            } catch (netErr) {
              clearTimeout(timeoutId);
              if (userSignal && typeof userSignal.removeEventListener === "function") {
                userSignal.removeEventListener("abort", onUserAbort);
              }
              if ((userSignal && userSignal.aborted) || netErr.isUserCancelled) {
                throw makeCancelledError();
              }
              hadInvalidKeyOnly = false;
              if (netErr.name === "AbortError") {
                hadServerPressure = true;
                prevSwitchReason = timedOut
                  ? "انتهاء مهلة الانتظار للنموذج السابق (" + Math.round(timeoutMs / 1000) + " ثانية)"
                  : "انقطاع الاتصال بالنموذج السابق";
                lastError = timedOut
                  ? ("استغرق النموذج وقتاً أطول من المتوقع (تجاوز " + Math.round(timeoutMs / 1000) + " ثانية): " + modelName)
                  : ("تم قطع الاتصال مع النموذج: " + modelName);
              } else {
                if (netErr.message && netErr.message.includes("مفتاح API")) throw netErr;
                prevSwitchReason = "خطأ اتصال بالنموذج السابق";
                lastError = netErr.message;
              }
              break;
            }
          }
          if (switchToNextKey) break;
        }
      }

      if (hadQuotaExhausted) {
        throw new Error(
          !hadAnyNonDailyKey
            ? ("انتهت الحصة اليومية المسموحة لمفاتيح Gemini المجانية المتاحة (429 Quota Exceeded). يُرجى إضافة مفتاح احتياطي من حساب جوجل آخر في الإعدادات أو الانتظار لتجديد الحصة: " + lastError)
            : ("تم استنفاد حد الطلبات المؤقت في الدقيقة لمفاتيح Gemini المتاحة (429 Quota Exceeded). يُرجى الانتظار دقيقة واحدة ثم الضغط على [استكمال من حيث توقفنا]: " + lastError)
        );
      }
      if (hadServerPressure) {
        throw new Error("خوادم الذكاء الاصطناعي تشهد حالياً ذروة ضغط استثنائية لدى جوجل. يرجى الانتظار دقيقة واحدة ثم المحاولة مجدداً: " + lastError);
      }
      throw new Error(lastError || "تعذر الحصول على استجابة صالحة من نماذج الذكاء الاصطناعي المتاحة.");
    },

    // 4.1 توليد خطوة الملخص الموسع بمعمارية التوليد على مرحلتين وصمام فحص الاكتمال
    generateSummaryOnly: async function(lectureTitle, lectureContent, targetPages, customInstructions, onProgress, options) {
      options = options || {};
      var pages = parseInt(targetPages, 10) || 7;
      if (typeof lectureContent === "string") {
        lectureContent = lectureContent
          .replace(/محاضرة\s+أونلاين\s+عبر\s+زووم\s*\([^)]*\)\s*[-–—]?/gi, "")
          .replace(/عبر\s+زووم/gi, "")
          .replace(/\(من\s+\d+\s+إلى\s+\d+\s+(مساءً|صباحاً|ظهراً)\)/gi, "")
          .trim();
      }
      if (!lectureContent || lectureContent.length < 100) {
        throw new Error("لا يمكن توليد الدليل الدراسي: محتوى تفريغ المحاضرة غير متوفر أو غير كافٍ لضمان الأمانة العلمية.");
      }

      var isLongLecture = lectureContent.length > 18000;

      // للمحاضرات الطويلة (> 18000 حرف ~ أكثر من 25 دقيقة): نطبق معمارية التوليد المتسلسل على مرحلتين لمنع سقف الرموز
      if (isLongLecture) {
        if (typeof onProgress === "function") {
          onProgress("المرحلة 1/3: استخراج خريطة المحاور والتغطية الشاملة لكافة دقائق المحاضرة...", { stepKey: "outline", percent: 25 });
        }

        var outlinePrompt = "أنت كبير معماريي ومصممي المعرفة الأكاديمية في معهد المشورة المسيحية الأرثوذكسية.\n" +
          "المطلوب: تحليل النص المرجعي للمحاضرة بدقة متناهية من بدايته وحتى نهايته، واستخراج خريطة المحاور والهدف العام.\n" +
          "عنوان المحاضرة: '" + lectureTitle + "'\n\n" +
          "المحتوى المرجعي الكامل للمحاضرة:\n" + lectureContent + "\n\n" +
          "الشروط الصارمة:\n" +
          "1. قم بمسح المحاضرة بالكامل واستخراج من 5 إلى 8 محاور رئيسية تغطي 100% من وقت وتسجيل المحاضرة دون إغفال أي قسم.\n" +
          "2. أمانة علمية مطلقة 100% مستندة لكلام المحاضر فقط.\n" +
          "3. حظر تام للمعلومات الإدارية والتنظيمية (زووم، أوقات الاستراحة، مدة الفيديو).\n\n" +
          "أخرج حصراً كائن JSON نقي وفق الهيكل التالي:\n" +
          JSON.stringify({
            overview: "ملخص تنفيذي وسياق عام للمحاضرة يوضح الإطار العام والهدف من اللقاء وأهميته للدارس والمشير",
            learningObjectives: ["هدف تعليمي 1", "هدف تعليمي 2", "هدف تعليمي 3", "هدف تعليمي 4"],
            topics: [
              {
                id: "topic_1",
                order: 1,
                title: "عنوان المحور الرئيسي",
                focusPoints: "إيجاز مكثف في نقطتين عما تناوله المحاضر في هذا الجزء"
              }
            ],
            keyTakeaways: ["خلاصة عملية وتطبيقية للمشير في الخدمة والحياة 1", "خلاصة عملية وتطبيقية 2"],
            glossary: [
              {
                term: "المصطلح أو المفهوم المشوري",
                definition: "تعريفه وشرحه كما ورد في سياق المحاضرة"
              }
            ],
            reflectionQuestions: ["سؤال تأملي عميق للتقييم الذاتي والنمو الشخصي للمشير", "سؤال نقاشي لدراسة الحالات والتطبيق العملي"]
          }, null, 2);

        var outlineSchema = {
          type: "OBJECT",
          properties: {
            overview: { type: "STRING" },
            learningObjectives: { type: "ARRAY", items: { type: "STRING" } },
            topics: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  id: { type: "STRING" },
                  order: { type: "INTEGER" },
                  title: { type: "STRING" },
                  focusPoints: { type: "STRING" }
                },
                required: ["id", "order", "title", "focusPoints"]
              }
            },
            keyTakeaways: { type: "ARRAY", items: { type: "STRING" } },
            glossary: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  term: { type: "STRING" },
                  definition: { type: "STRING" }
                },
                required: ["term", "definition"]
              }
            },
            reflectionQuestions: { type: "ARRAY", items: { type: "STRING" } }
          },
          required: ["overview", "learningObjectives", "topics", "keyTakeaways", "glossary", "reflectionQuestions"]
        };

        var ckpt = options.checkpoint || null;
        var saveCkpt = (typeof options.onCheckpointUpdate === "function") ? options.onCheckpointUpdate : null;
        var outline = null;

        if (ckpt && ckpt.outline && Array.isArray(ckpt.outline.topics) && ckpt.outline.topics.length >= 3) {
          outline = ckpt.outline;
          if (typeof onProgress === "function") {
            onProgress("تم استرجاع خريطة المحاور المحفوظة مسبقاً، جاري المتابعة...", { stepKey: "outline", percent: 28, resumed: true });
          }
        } else {
          var outlineRaw = await window.EducationalAIService.callModel(
            outlinePrompt,
            "أنت مصمم مناهج تعليمية ومستشار في دراسات المشورة المسيحية. قم بالرد الحصري بهيكل JSON النقي المطلوب دون أي كود إضافي.",
            {
              maxOutputTokens: 8192,
              temperature: 0.25,
              responseMimeType: "application/json",
              responseSchema: outlineSchema,
              signal: options.signal,
              onModelAttempt: options.onModelAttempt
            }
          );

          outline = window.EducationalAIService._cleanAndParseJson(outlineRaw);
          if (!Array.isArray(outline.topics) || outline.topics.length < 3) {
            throw new Error("تعذر استخراج خريطة محاور كافية لتغطية المحاضرة بالكامل؛ يرجى المحاولة مرة ثانية.");
          }
          if (saveCkpt) saveCkpt({ outline: outline, isLongLecture: true });
        }

        var topics = outline.topics;
        var mid = Math.ceil(topics.length / 2);
        var part1Topics = topics.slice(0, mid);
        var part2Topics = topics.slice(mid);

        var generateSectionsBatch = async function(batchTopics) {
          var batchPrompt = "أنت كبير معماريي ومصممي المعرفة الأكاديمية والبصرية في معهد المشورة المسيحية الأرثوذكسية.\n" +
            "المطلوب: صياغة المتن الأكاديمي التفصيلي، وركائز التطبيق، والمخطط البصري المركز للمحاور التالية حصراً لمادة: '" + lectureTitle + "':\n" +
            JSON.stringify(batchTopics, null, 2) + "\n\n" +
            "المحتوى المرجعي الكامل للمحاضرة للاستناد إليه:\n" + lectureContent + "\n\n" +
            "الشروط الأكاديمية الصارمة:\n" +
            "1. لكل محور من المحاور المذكورة أعلاه (" + batchTopics.length + " محاور)، صغ قسماً في 'sections' يحتوي على:\n" +
            "   - 'title': عنوان المحور المطابق للفهرس.\n" +
            "   - 'content': شرح تفصيلي موسع ومترابط (من 4 إلى 7 أسطر غنية) لجوهر الفكرة والأمثلة التي ذكرها المحاضر.\n" +
            "   - 'keyPoints': 3 إلى 4 نقاط جوهرية توضح التطبيق والمثال الأصلي والمحذور الإرشادي.\n" +
            "   - 'visualDiagram': مخطط بصري منضبط وفق أحد الأنماط (comparison, process, dual_system, cycle, pillars, pyramid).\n" +
            "2. قاعدة الأمانة العلمية: استند حصراً بنسبة 100% لكلام المحاضر دون أي افتراضات أو هلاوس خارجية.\n" +
            "3. سلامة البيانات: استبدل أي علامات تنصيص داخلية بالأقواس العربية « ».\n\n" +
            "يجب الرد الحصري بهيكل JSON نقي:\n" +
            JSON.stringify({
              sections: [
                {
                  title: batchTopics[0].title,
                  content: "شرح تفصيلي موسع ومترابط يغطي كافة النقاط والأمثلة والشروحات التي ذكرها المحاضر في هذا الجزء",
                  keyPoints: ["نقطة جوهرية 1", "نقطة جوهرية 2", "نقطة جوهرية 3"],
                  visualDiagram: {
                    id: "sec_vis_" + (batchTopics[0].id || "1"),
                    type: "pillars",
                    title: "عنوان المخطط البصري",
                    subtitle: "الهدف من المخطط",
                    badge: "المحور الأكاديمي",
                    pillars: [
                      { title: "الركن الأول", description: "شرح الركن", directive: "التوجيه المشوري", warning: "المحذور الإرشادي" }
                    ]
                  }
                }
              ]
            }, null, 2);

          var rawRes = await window.EducationalAIService.callModel(
            batchPrompt,
            "أنت مصمم مناهج تعليمية ومستشار في دراسات المشورة المسيحية. قم بالرد الحصري بهيكل JSON النقي المطلوب دون أي كود إضافي.",
            {
              maxOutputTokens: 8192,
              temperature: 0.25,
              responseMimeType: "application/json",
              signal: options.signal,
              onModelAttempt: options.onModelAttempt
            }
          );
          var parsedBatch = window.EducationalAIService._cleanAndParseJson(rawRes);
          return (parsedBatch && Array.isArray(parsedBatch.sections)) ? parsedBatch.sections : [];
        };

        var sectionsPart1 = null;
        if (ckpt && Array.isArray(ckpt.sectionsPart1) && ckpt.sectionsPart1.length > 0) {
          sectionsPart1 = ckpt.sectionsPart1;
          if (typeof onProgress === "function") {
            onProgress("تم استرجاع النصف الأول المحفوظ مسبقاً، جاري الانتقال للنصف الثاني...", { stepKey: "summary_p1", percent: 55, resumed: true });
          }
        } else {
          if (typeof onProgress === "function") {
            onProgress("المرحلة 2/3: صياغة المتن والمخططات البصرية للنصف الأول من المحاور...", { stepKey: "summary_p1", percent: 45 });
          }
          sectionsPart1 = await generateSectionsBatch(part1Topics);
          if (saveCkpt && Array.isArray(sectionsPart1) && sectionsPart1.length > 0) {
            saveCkpt({ sectionsPart1: sectionsPart1 });
          }
        }

        var sectionsPart2 = null;
        if (ckpt && Array.isArray(ckpt.sectionsPart2) && ckpt.sectionsPart2.length > 0) {
          sectionsPart2 = ckpt.sectionsPart2;
          if (typeof onProgress === "function") {
            onProgress("تم استرجاع النصف الثاني المحفوظ مسبقاً، جاري التجميع والحفظ...", { stepKey: "summary_p2", percent: 70, resumed: true });
          }
        } else {
          if (typeof onProgress === "function") {
            onProgress("المرحلة 3/3: صياغة المتن والمخططات البصرية للنصف الثاني وخاتمة المحاضرة...", { stepKey: "summary_p2", percent: 65 });
          }
          sectionsPart2 = await generateSectionsBatch(part2Topics);
          if (saveCkpt && Array.isArray(sectionsPart2) && sectionsPart2.length > 0) {
            saveCkpt({ sectionsPart2: sectionsPart2 });
          }
        }

        var combinedSections = sectionsPart1.concat(sectionsPart2);

        // صمام الأمان الفاحص للاكتمال والتغطية
        if (combinedSections.length < Math.min(4, topics.length - 1)) {
          throw new Error("حدث انقطاع جزئي أثناء توليد الأقسام (" + combinedSections.length + " من أصل " + topics.length + " محاور)؛ تم إيقاف الحفظ لحماية الأمانة العلمية. يرجى إعادة المحاولة.");
        }

        combinedSections.forEach(function(sec) {
          if (sec.visualDiagram) {
            sec.visualDiagram = window.EducationalAIService._sanitizeDiagram(sec.visualDiagram);
          }
        });

        return {
          overview: outline.overview || ("دليل دراسي شامل لمادة " + lectureTitle),
          learningObjectives: outline.learningObjectives || [],
          sections: combinedSections,
          keyTakeaways: outline.keyTakeaways || [],
          glossary: outline.glossary || [],
          reflectionQuestions: outline.reflectionQuestions || [],
          isPublished: false,
          targetPages: pages
        };
      }

      // للمحاضرات الأقصر من 18000 حرف: خطوة واحدة مع صمام التحقق
      var prompt = "أنت كبير معماريي ومصممي المعرفة الأكاديمية والبصرية في معهد المشورة المسيحية الأرثوذكسية.\n" +
        "المطلوب: صياغة دليل دراسي مصور فائق الجودة والعمق بأسلوب Google NotebookLM المعمق لمحاضرة: '" + lectureTitle + "'.\n\n" +
        "المحتوى المرجعي الكامل للمحاضرة:\n" + lectureContent + "\n\n" +
        "الشروط الأكاديمية الصارمة:\n" +
        "1. قاعدة الأمانة العلمية الإلزامية (100% من كلام المحاضر فقط).\n" +
        "2. حظر قطعي مطلق للبيانات الإدارية والتنظيمية (زووم، مدة الفيديو، وقت الاستراحة).\n" +
        "3. الدمج البصري الإلزامي: لكل محور تفصيلي في 'sections'، صمم مخططاً بصرياً متكاملاً في 'visualDiagram'.\n" +
        (customInstructions ? ("4. توجيهات إضافية خاصة: " + customInstructions + "\n") : "") +
        "\nيجب الرد الحصري بهيكل JSON نقي:\n" +
        JSON.stringify({
          overview: "ملخص تنفيذي وسياق عام للمحاضرة يوضح الإطار العام والهدف من اللقاء وأهميته للدارس والمشير",
          learningObjectives: ["هدف تعليمي أساسي 1", "هدف تعليمي أساسي 2", "هدف تعليمي أساسي 3", "هدف تعليمي أساسي 4"],
          sections: [
            {
              title: "عنوان المحور التفصيلي",
              content: "شرح تفصيلي موسع ومترابط يغطي كافة النقاط والأمثلة والشروحات التي ذكرها المحاضر في هذا الجزء من التسجيل",
              keyPoints: ["نقطة جوهرية 1", "نقطة جوهرية 2", "نقطة جوهرية 3"],
              visualDiagram: {
                id: "sec_visual_1",
                type: "comparison",
                title: "عنوان المخطط البصري المركز الخاص بهذا المحور",
                subtitle: "شرح موجز للهدف من المخطط",
                badge: "المحور الأكاديمي",
                left: { title: "المسار الأول", icon: "✝️", items: [{ aspect: "المنظور", value: "القيمة" }] },
                right: { title: "المسار الثاني", icon: "🧠", items: [{ aspect: "المنظور", value: "القيمة" }] }
              }
            }
          ],
          keyTakeaways: ["خلاصة عملية وتطبيقية للمشير في الخدمة والحياة 1", "خلاصة عملية وتطبيقية للمشير في الخدمة والحياة 2"],
          glossary: [
            {
              term: "المصطلح أو المفهوم المشوري",
              definition: "تعريفه وشرحه كما ورد في سياق المحاضرة"
            }
          ],
          reflectionQuestions: ["سؤال تأملي عميق للتقييم الذاتي والنمو الشخصي للمشير", "سؤال نقاشي لدراسة الحالات والتطبيق العملي"]
        }, null, 2);

      if (typeof onProgress === "function") {
        onProgress("جاري صياغة الدليل الدراسي المصور والمخططات البصرية...", { stepKey: "summary_full", percent: 40 });
      }

      var raw = await window.EducationalAIService.callModel(
        prompt,
        "أنت مصمم مناهج تعليمية ومستشار في دراسات المشورة المسيحية. قم بالرد الحصري بهيكل JSON النقي المطلوب دون أي كود إضافي.",
        {
          maxOutputTokens: 8192,
          temperature: 0.3,
          responseMimeType: "application/json",
          signal: options.signal,
          onModelAttempt: options.onModelAttempt
        }
      );

      var parsed = window.EducationalAIService._cleanAndParseJson(raw);
      if (parsed._wasTruncated) {
        throw new Error("حدث انقطاع في سقف المخرجات أثناء التوليد؛ تم إيقاف الحفظ لضمان سلامة الدليل واكتماله.");
      }
      if (parsed && Array.isArray(parsed.sections)) {
        parsed.sections.forEach(function(sec) {
          if (sec.visualDiagram) {
            sec.visualDiagram = window.EducationalAIService._sanitizeDiagram(sec.visualDiagram);
          }
        });
      }
      parsed.isPublished = false;
      parsed.targetPages = pages;
      return parsed;
    },

    // 4.2 توليد خطوة شرائح العرض التقديمي بشكل مستقل
    generateSlidesOnly: async function(lectureTitle, lectureContent, slidesCount, customInstructions) {
      var count = parseInt(slidesCount, 10) || 15;
      var prompt = "المطلوب: تصميم وتوليد بالضبط " + count + " شريحة عرض تقديمي مرقمة ومتسلسلة منطقياً لمحاضرة: '" + lectureTitle + "'.\n" +
        "محتوى المحاضرة المرجعي:\n" + lectureContent + "\n\n" +
        "الشروط:\n" +
        "- يجب توليد بالضبط " + count + " شريحة دون زيادة أو نقصان.\n" +
        "- كل شريحة تحتوي على عنوان رئيسي مكثف، و3 إلى 5 نقاط توضيحية واضحة، وأيقونة تعبيرية مناسبة، وإضاءة للمحاضر (presenterNotes).\n" +
        (customInstructions ? ("- ملاحظات إضافية: " + customInstructions + "\n") : "") +
        "\nيجب الرد الحصري بهيكل JSON نقي:\n" +
        JSON.stringify({
          items: [
            {
              slideNumber: 1,
              title: "عنوان الشريحة",
              icon: "🎯",
              bullets: ["نقطة توضيحية أولى", "نقطة توضيحية ثانية", "نقطة توضيحية ثالثة"],
              presenterNotes: "إضاءة للمحاضر عند الشرح"
            }
          ]
        }, null, 2);

      var slidesSchema = {
        type: "OBJECT",
        properties: {
          items: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                slideNumber: { type: "INTEGER" },
                title: { type: "STRING" },
                icon: { type: "STRING" },
                bullets: { type: "ARRAY", items: { type: "STRING" } },
                presenterNotes: { type: "STRING" }
              },
              required: ["slideNumber", "title", "icon", "bullets", "presenterNotes"]
            }
          }
        },
        required: ["items"]
      };

      var raw = await window.EducationalAIService.callModel(
        prompt,
        "أنت خبير في إعداد وتصميم شرائح العروض التقديمية الأكاديمية. أخرج حصراً كائن JSON النقي المطلوب.",
        { maxOutputTokens: 8192, temperature: 0.3, responseMimeType: "application/json", responseSchema: slidesSchema }
      );

      var parsed = window.EducationalAIService._cleanAndParseJson(raw);
      var items = Array.isArray(parsed.items) ? parsed.items : (Array.isArray(parsed) ? parsed : []);
      return { items: items, isPublished: false, targetCount: count };
    },

    // 4.3 توليد خطوة الخريطة الذهنية الشجرية بشكل مستقل
    generateMindMapOnly: async function(lectureTitle, lectureContent, customInstructions) {
      var prompt = "المطلوب: بناء خريطة ذهنية شجرية شاملة ومترابطة لمحاضرة المشورة: '" + lectureTitle + "'.\n" +
        "محتوى المحاضرة:\n" + lectureContent + "\n\n" +
        "الشروط:\n" +
        "- هيكل شجري يبدأ من عقدة مركزية (root) تتفرع إلى 4 إلى 6 محاور رئيسية، وكل محور يتفرع إلى 2 إلى 4 مفاهيم فرعية دقيقة.\n" +
        (customInstructions ? ("- ملاحظات خاصة: " + customInstructions + "\n") : "") +
        "\nيجب الرد الحصري بهيكل JSON نقي:\n" +
        JSON.stringify({
          root: {
            id: "root",
            title: "المحور الرئيسي للمحاضرة",
            icon: "🧠",
            children: [
              {
                id: "b-1",
                title: "المفهوم الأساسي الأول",
                icon: "📌",
                children: [
                  { id: "sub-1-1", title: "تفريعة فرعية تطبيقية" }
                ]
              }
            ]
          }
        }, null, 2);

      var raw = await window.EducationalAIService.callModel(
        prompt,
        "أنت مهندس خرائط ذهنية ومعمارية معلومات دراسية. أخرج حصراً كائن JSON النقي المطلوب.",
        { maxOutputTokens: 8192, temperature: 0.3, responseMimeType: "application/json" }
      );

      var parsed = window.EducationalAIService._cleanAndParseJson(raw);
      var root = parsed.root || parsed;
      return { root: root, isPublished: false };
    },

    // 4.4 توليد خطوة أسئلة الكويز التفاعلي بشكل مستقل مع القطعة المرجعية وزر المساعدة
    _generateQuizSingleBatch: async function(lectureTitle, lectureContent, customInstructions, batchSections, startIdNum, options) {
      options = options || {};
      startIdNum = startIdNum || 1;
      batchSections = Array.isArray(batchSections) ? batchSections : [];
      var targetCount = batchSections.length * 2;

      var planItems = [];
      var qCounter = startIdNum;
      batchSections.forEach(function(s, idx) {
        var secTitle = s.title || ("النقطة " + (idx + 1));
        planItems.push(
          "📌 النقطة المعتمدة رقم (" + (idx + 1) + "): «" + secTitle + "»\n" +
          "   • السؤال (" + qCounter + "): [مفاهيمي/لغوي/تأصيلي] يختبر الفهم الدقيق للمفهوم والمصطلحات المشروحة في هذه النقطة.\n" +
          "   • السؤال (" + (qCounter + 1) + "): [تطبيقي/إكلينيكي/مشوري] يختبر التطبيق العملي وكيف يوظف المشير هذه النقطة داخل غرفة المشورة."
        );
        qCounter += 2;
      });
      var planText = planItems.join("\n\n");

      var prompt = "المطلوب: إعداد وتوليد بنك أسئلة كويز تفاعلي استيعابي وتطبيقي يغطي نقاط الدليل الدراسي المعتمدة لمحاضرة المشورة: '" + lectureTitle + "'.\n\n" +
        "القاعدة الذهبية الصارمة (سؤالان اثنان لكل نقطة معتمدة حصراً دون أي زيادة أو نقصان):\n" +
        "يجب صياغة السؤالين المحددين لكل نقطة من النقاط التالية بالتمام والكمال (" + targetCount + " أسئلة):\n\n" +
        planText + "\n\n" +
        "محتوى المحاضرة المرجعي الكامل:\n" + lectureContent + "\n\n" +
        "الشروط والمعايير الأكاديمية الصارمة:\n" +
        "1. الالتزام بسؤالين لكل نقطة معتمدة: صغ بالضبط الـ " + targetCount + " أسئلة المحددة في خطة النقاط أعلاه. يُحظر نهائياً الاكتفاء بسؤال واحد لأي نقطة أو تجاوز سؤالين.\n" +
        "2. شرط الاقتباس المرجعي الدقيق والموجز (sourceQuote & timestamp): لكل سؤال يُصاغ، استخرج واقتبس العبارة أو الجملة الجوهرية الصريحة من كلام المحاضر في سطر واحد مركز ومختصر (جملة واحدة فقط دون أي فواصل أسطر Enter حقيقية) في حقل 'sourceQuote'، مع تحديد التوقيت الزمني الدقيق بالدقيقة والثانية من الفيديو (مثل: '14:25' أو '01:05:30') في حقل 'timestamp'. إذا كانت الفكرة غير مشروحة بنص وتوقيت صريح، يُحظر صياغة سؤال عنها نهائياً.\n" +
        "3. حظر أسئلة المجاملات والشكليات البحتة: يُمنع منعاً باتاً صياغة أي سؤال عن التحيات الشكلية، الترحيب الودي العابر، الواجبات، أو الترتيبات التنظيمية. يجب أن يختبر كل سؤال فكرة أو مفهوماً أو تمييزاً أو مهارة مشورية حقيقية شرحها المحاضر.\n" +
        "4. معايير صارمة لجودة الاختيارات والتوازن الاختباري:\n" +
        "   - 4 خيارات حصرية ومنطقية وذكية: يجب أن تكون الاختيارات الثلاثة الخاطئة (المشتتات) معقولة وأكاديمية ومبنية على خلط حقيقي بين مفاهيم متقاربة داخل المحاضرة أو أخطاء فهم شائعة، بحيث لا يمكن استبعادها بدون قراءة السؤال وفهم المحاضرة.\n" +
        "   - تقارب الأطوال والنبرة: يجب أن تكون الخيارات الأربعة متقاربة جداً في عدد الكلمات ومستوى التفصيل والبنية النحوية. يُحظر أن تكون الإجابة الصحيحة أطول بشكل ملحوظ من البدائل الخاطئة (يُفضّل ألا تكون الإجابة الصحيحة هي الأطول إلا في ربع الأسئلة تقريباً).\n" +
        "   - منع الكلمات القاطعة الفاضحة: يُحظر حشو البدائل الخاطئة بكلمات مطلقة تكشف خطأها فوراً مثل: (إطلاقاً، أبداً، تماماً، مطلقاً، دائماً، فقط، حصراً، كلياً، لا علاقة، ملغى، تجاهل، إهمال، غير مهم).\n" +
        "   - توزيع متوازن لموضع الإجابة الصحيحة: نوّع رقم الإجابة الصحيحة (correctAnswerIndex) بالتساوي بين 0 و 1 و 2 و 3 دون تركزها في 0 أو 1.\n" +
        "   - أضف تلميحاً توجيهياً (hint) يوجه ذهن الدارس، وتفسيراً تعليمياً رصيناً (explanation).\n" +
        "5. شرط قطعي لسلامة صيغة JSON: يُحظر استخدام علامات التنصيص الإنجليزية نهائياً داخل نصوص الاقتباسات أو الشرح لتجنب تلف بنية البيانات، واستبدلها دائماً بالأقواس العربية « » عند الاقتباس الداخلي.\n" +
        (customInstructions ? ("6. توجيهات إضافية خاصة: " + customInstructions + "\n") : "") +
        "\nيجب الرد الحصري بهيكل JSON نقي مطابق للنموذج التالي:\n" +
        JSON.stringify({
          questions: [
            {
              id: "q-" + startIdNum,
              question: "نص السؤال الدقيق المركز على صلب فكرة النقطة المعتمدة؟",
              options: ["الخيار الأول", "الخيار الثاني", "الخيار الثالث", "الخيار الرابع"],
              correctAnswerIndex: 2,
              sourceQuote: "الفقرة النصية المقتبسة نصاً من كلام المحاضر التي تشرح وتثبت صحة هذه الإجابة وموضعها",
              timestamp: "14:25",
              hint: "تلميح توجيهي مشوري يساعد الدارس في توجيه تفكيره للسياق المطلوب دون كشف الإجابة مباشرة",
              explanation: "تفسير وشرح تعليمي مختصر يوضح سبب صحة هذا الخيار."
            }
          ]
        }, null, 2);

      var quizSchema = {
        type: "OBJECT",
        properties: {
          questions: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                id: { type: "STRING" },
                question: { type: "STRING" },
                options: { type: "ARRAY", items: { type: "STRING" } },
                correctAnswerIndex: { type: "INTEGER" },
                sourceQuote: { type: "STRING" },
                timestamp: { type: "STRING" },
                hint: { type: "STRING" },
                explanation: { type: "STRING" }
              },
              required: ["id", "question", "options", "correctAnswerIndex", "sourceQuote", "timestamp", "hint", "explanation"]
            }
          }
        },
        required: ["questions"]
      };

      var raw = await window.EducationalAIService.callModel(
        prompt,
        "أنت واضع اختبارات وأستاذ قياس وتقويم في علوم المشورة المسيحية. أخرج حصراً كائن JSON النقي المطلوب ملتزماً بسؤالين لكل نقطة معتمدة بالتمام.",
        {
          maxOutputTokens: 8192,
          temperature: 0.3,
          responseMimeType: "application/json",
          responseSchema: quizSchema,
          signal: options.signal,
          onModelAttempt: options.onModelAttempt
        }
      );

      var parsed = window.EducationalAIService._cleanAndParseJson(raw);
      return Array.isArray(parsed.questions) ? parsed.questions : (Array.isArray(parsed) ? parsed : []);
    },

    generateQuizOnly: async function(lectureTitle, lectureContent, quizCount, customInstructions, sectionsReference, options) {
      options = options || {};
      if (typeof lectureContent === "string") {
        lectureContent = lectureContent
          .replace(/محاضرة\s+أونلاين\s+عبر\s+زووم\s*\([^)]*\)\s*[-–—]?/gi, "")
          .replace(/عبر\s+زووم/gi, "")
          .replace(/\(من\s+\d+\s+إلى\s+\d+\s+(مساءً|صباحاً|ظهراً)\)/gi, "")
          .trim();
      }
      if (!lectureContent || lectureContent.length < 100) {
        throw new Error("لا يمكن توليد أسئلة الكويز: محتوى تفريغ المحاضرة غير متوفر أو غير كافٍ لضمان الأمانة العلمية.");
      }

      var secList = Array.isArray(sectionsReference) ? sectionsReference : [];

      // القاعدة العضوية الذهبية: سؤالان لكل نقطة معتمدة في الدليل الدراسي
      if (secList.length > 0) {
        var targetTotal = secList.length * 2;

        // إذا كان عدد النقاط أكبر من 4 (تتطلب أكثر من 8 أسئلة)،
        // نقسم التوليد إلى دفعتين متتاليتين مع تقليص حجم التفريغ المرسل لكل دفعة (~40% توفير للرموز)
        if (secList.length > 4) {
          var mid = Math.ceil(secList.length / 2);
          var batch1Sections = secList.slice(0, mid);
          var batch2Sections = secList.slice(mid);
          var ckpt = options.checkpoint || null;
          var saveCkpt = (typeof options.onCheckpointUpdate === "function") ? options.onCheckpointUpdate : null;
          var onQuizProgress = (typeof options.onProgress === "function") ? options.onProgress : null;

          var batch1Transcript = lectureContent;
          var batch2Transcript = lectureContent;
          if (lectureContent.length > 16000) {
            var halfChar = Math.floor(lectureContent.length / 2);
            var overlapChars = Math.min(5000, Math.floor(lectureContent.length * 0.12));
            batch1Transcript = lectureContent.substring(0, Math.min(lectureContent.length, halfChar + overlapChars));
            batch2Transcript = lectureContent.substring(Math.max(0, halfChar - overlapChars));
          }

          var batch1Questions = null;
          if (ckpt && Array.isArray(ckpt.quizBatch1) && ckpt.quizBatch1.length > 0) {
            batch1Questions = ckpt.quizBatch1;
            if (onQuizProgress) {
              onQuizProgress("تم استرجاع الدفعة 1/2 من أسئلة الكويز المحفوظة، جاري الانتقال للدفعة 2/2...", { stepKey: "quiz", percent: 88, resumed: true });
            }
          } else {
            if (onQuizProgress) {
              onQuizProgress("جاري صياغة الدفعة 1/2 من أسئلة الكويز التفاعلي (" + (batch1Sections.length * 2) + " أسئلة)...", { stepKey: "quiz", percent: 82 });
            }
            batch1Questions = await window.EducationalAIService._generateQuizSingleBatch(lectureTitle, batch1Transcript, customInstructions, batch1Sections, 1, options);
            if (saveCkpt && Array.isArray(batch1Questions) && batch1Questions.length > 0) {
              saveCkpt({ quizBatch1: batch1Questions });
            }
            // استراحة قصيرة بين الدفعتين لتجنب ضغط الطلبات المتزامنة على جوجل
            if (options.signal && options.signal.aborted) {
              var cancelErr = new Error("تم إيقاف عملية التوليد بناءً على طلبك.");
              cancelErr.name = "AbortError";
              cancelErr.isUserCancelled = true;
              throw cancelErr;
            }
            await new Promise(function(resolve) { setTimeout(resolve, 1500); });
          }

          if (options.signal && options.signal.aborted) {
            var cancelErr2 = new Error("تم إيقاف عملية التوليد بناءً على طلبك.");
            cancelErr2.name = "AbortError";
            cancelErr2.isUserCancelled = true;
            throw cancelErr2;
          }

          if (onQuizProgress) {
            onQuizProgress("جاري صياغة الدفعة 2/2 من أسئلة الكويز التفاعلي (" + (batch2Sections.length * 2) + " أسئلة)...", { stepKey: "quiz", percent: 90 });
          }
          var batch2Questions = await window.EducationalAIService._generateQuizSingleBatch(lectureTitle, batch2Transcript, customInstructions, batch2Sections, (batch1Sections.length * 2) + 1, options);

          var merged = (batch1Questions || []).concat(batch2Questions || []);
          merged.forEach(function(q, i) {
            q.id = "q-" + (i + 1);
          });
          if (typeof window.EducationalAIService._balanceQuizAnswerIndices === "function") {
            window.EducationalAIService._balanceQuizAnswerIndices(merged);
          }
          return { questions: merged, isPublished: false, targetCount: targetTotal };
        }

        var singleQuestions = await window.EducationalAIService._generateQuizSingleBatch(
          lectureTitle,
          lectureContent,
          customInstructions,
          secList,
          1,
          options
        );
        singleQuestions.forEach(function(q, i) {
          q.id = "q-" + (i + 1);
        });
        if (typeof window.EducationalAIService._balanceQuizAnswerIndices === "function") {
          window.EducationalAIService._balanceQuizAnswerIndices(singleQuestions);
        }
        return { questions: singleQuestions, isPublished: false, targetCount: targetTotal };
      }

      // في حال عدم توفر نقاط معتمدة في الدليل الدراسي
      var fallbackCount = parseInt(quizCount, 10) || 8;
      var prompt = "المطلوب: إعداد وتوليد بنك أسئلة كويز تفاعلي استيعابي وتطبيقي يغطي محاضرة المشورة: '" + lectureTitle + "'.\n" +
        "محتوى المحاضرة المرجعي الكامل:\n" + lectureContent + "\n\n" +
        "صغ بالضبط " + fallbackCount + " سؤالاً يغطي المحاضرة بالتساوي مع الاقتباس والتوقيت والتلميح والتفسير بصيغة JSON.\n" +
        "شروط صارمة لجودة الاختيارات: 4 بدائل منطقية متقاربة جداً في الطول والنبرة دون كلمات قاطعة فاضحة في المشتتات (مثل: إطلاقاً، أبداً، تماماً، فقط، حصراً، لا علاقة، تجاهل، إهمال)، ولا تجعل الإجابة الصحيحة هي الأطول في معظم الأسئلة، مع توزيع متوازن لموضع الإجابة الصحيحة بين 0 و 1 و 2 و 3.";
      var rawFallback = await window.EducationalAIService.callModel(
        prompt,
        "أنت واضع اختبارات وأستاذ قياس وتقويم في علوم المشورة المسيحية. أخرج حصراً كائن JSON النقي المطلوب.",
        {
          maxOutputTokens: 8192,
          temperature: 0.3,
          responseMimeType: "application/json",
          signal: options.signal,
          onModelAttempt: options.onModelAttempt
        }
      );
      var parsedFallback = window.EducationalAIService._cleanAndParseJson(rawFallback);
      var fallbackQs = Array.isArray(parsedFallback.questions) ? parsedFallback.questions : (Array.isArray(parsedFallback) ? parsedFallback : []);
      fallbackQs.forEach(function(q, i) { q.id = "q-" + (i + 1); });
      if (typeof window.EducationalAIService._balanceQuizAnswerIndices === "function") {
        window.EducationalAIService._balanceQuizAnswerIndices(fallbackQs);
      }
      return { questions: fallbackQs, isPublished: false, targetCount: fallbackCount };
    },

    // موازنة آلية لمواضع الإجابة الصحيحة (25% لكل خيار 0..3 بدون تكرار متتالي) لمنع انحياز الاختيارات
    _balanceQuizAnswerIndices: function(questions) {
      if (!Array.isArray(questions) || questions.length === 0) return questions;
      var valid = [];
      for (var i = 0; i < questions.length; i++) {
        var q = questions[i];
        if (q && Array.isArray(q.options) && q.options.length === 4 && typeof q.correctAnswerIndex === "number" && q.correctAnswerIndex >= 0 && q.correctAnswerIndex < 4) {
          valid.push(q);
        }
      }
      if (valid.length === 0) return questions;
      var targets = [];
      for (var k = 0; k < valid.length; k++) targets.push(k % 4);
      // خلط Fisher-Yates
      for (var m = targets.length - 1; m > 0; m--) {
        var r = Math.floor(Math.random() * (m + 1));
        var tmp = targets[m];
        targets[m] = targets[r];
        targets[r] = tmp;
      }
      // منع التكرار المتتالي قدر الإمكان
      for (var p = 1; p < targets.length; p++) {
        if (targets[p] === targets[p - 1]) {
          for (var s = p + 1; s < targets.length; s++) {
            if (targets[s] !== targets[p - 1]) {
              var sw = targets[p];
              targets[p] = targets[s];
              targets[s] = sw;
              break;
            }
          }
        }
      }
      for (var n = 0; n < valid.length; n++) {
        var item = valid[n];
        var oldIdx = item.correctAnswerIndex;
        var newIdx = targets[n];
        if (oldIdx !== newIdx) {
          var copy = item.options.slice();
          var tVal = copy[oldIdx];
          copy[oldIdx] = copy[newIdx];
          copy[newIdx] = tVal;
          item.options = copy;
          item.correctAnswerIndex = newIdx;
        }
      }
      return questions;
    },

    // 4.4 توليد المخططات والرسوم البيانية البصرية التفاعلية بأسلوب NotebookLM المعمق
    generateVisualsOnly: async function(lectureTitle, lectureContent, customInstructions) {
      if (typeof lectureContent === "string") {
        lectureContent = lectureContent
          .replace(/محاضرة\s+أونلاين\s+عبر\s+زووم\s*\([^)]*\)\s*[-–—]?/gi, "")
          .replace(/عبر\s+زووم/gi, "")
          .replace(/\(من\s+\d+\s+إلى\s+\d+\s+(مساءً|صباحاً|ظهراً)\)/gi, "")
          .trim();
      }
      if (!lectureContent || lectureContent.length < 100) {
        throw new Error("لا يمكن استخراج المخططات البصرية: محتوى تفريغ المحاضرة غير متوفر أو غير كافٍ لضمان الأمانة العلمية.");
      }
      var prompt = "أنت كبير معماريي ومصممي المعرفة البصرية (Chief Visual Knowledge Architect) في معهد المشورة المسيحية الأرثوذكسية.\n" +
        "المهمة: تحليل النص المرجعي للمحاضرة بدقة متناهية وبناء منظومة بصرية تعليمية شاملة ومترابطة تحاكي أعلى معايير Google NotebookLM لتغطية كافة أبعاد المحاضرة بصرياً ومفاهيمياً.\n\n" +
        "عنوان المحاضرة: " + (lectureTitle || "") + "\n\n" +
        "المحتوى المرجعي الكامل للمحاضرة:\n" + (lectureContent || "") + "\n\n" +
        (customInstructions ? ("توجيهات إضافية خاصة: " + customInstructions + "\n\n") : "") +
        "═══════════════════════════════════════════════════════════\n" +
        "الشروط والمعايير الأكاديمية الصارمة (قواعد حاسمة):\n" +
        "1. التوليد البصري الذكي المتناسب مع المحتوى: فكّر كمعماري معرفة مشورية خبير؛ نوع وكثف المخططات (من 3 إلى 6 مخططات) متى كانت المحاضرة غنية بالمفاهيم النفسية والديناميكيات السلوكية، ولا تفتعل رسومات شكلية إذا كانت المحاضرة مجرد سرد نظري.\n" +
        "2. حظر قطعي مطلق للبيانات الإدارية أو الشكلية: يُمنع منعاً باتاً ذكر أو رسم أي بيانات شكلية (مثل تطبيق زووم، مدة الفيديو، عدد ساعات التسجيل والتدريس، رقم المحاضرة، تاريخ اللقاء، وقت الاستراحة، منصة البث، جودة الصوت، أرقام الأجزاء). كل المخططات والبطاقات يجب أن تتمحور 100% حول صلب المادة العلمية التخصصية.\n" +
        "3. قاعدة الأمانة العلمية الإلزامية (مُحرّم التوقع أو إبداء أي رأي خاص نهائياً): يُمنع منعاً باتاً وحاسماً أن تتوقع أو تخمن أو تؤلف أي فكرة أو تذكر أي رأي خاص غير موجود صراحة بنص المحاضرة. كل رسم ومقارنة ومرحلة يجب أن تكون مستخرجة حصرياً وأميناً بنسبة 100% من كلام المحاضر في هذا التسجيل فقط.\n" +
        "4. التركيز الحصري على المعرفة المشورية التخصصية: كل عنصر أو مقارنة أو خطوة يجب أن تكون فكرة نفسية أو لاهوتية أو مهارة مشورية حقيقية وردت في كلام المحاضر.\n" +
        "5. منع الأرقام والنسب الوهمية: لا تضع أي نسب مئوية أو أرقام إلا إذا كانت قاعدة علمية أو مشورية حقيقية ذكرها المحاضر في سياق الشرح.\n\n" +
        "الأنماط البصرية المتاحة التي يمكنك التوليد منها وتكييفها بمرونة:\n" +
        "• dual_system: نظام ثنائي متقابل ومتكامل (مثل: تشريح نصفي المخ، الفص الأيمن مقابل الأيسر، الجهاز السمبثاوي مقابل الباراسمبثاوي، العقل العاطفي مقابل المنطقي، الجسد مقابل الروح).\n" +
        "  الحقول: id, type='dual_system', title, subtitle, badge, leftWing: { title, icon, color, traits: ['خاصية 1', 'خاصية 2'], counselingRole }, rightWing: { title, icon, color, traits: ['خاصية 1', 'خاصية 2'], counselingRole }, integration\n\n" +
        "• cycle: حلقة أو دورة مغلقة أو مثلث علاقات ديناميكي متكرر (مثل: دورة الصدمة النفسية، حلقة الإدمان، مثلث العلاقات المشوري: الضحية والجلاد والمنقذ، دائرة التغيير والتعافي).\n" +
        "  الحقول: id, type='cycle', title, subtitle, badge, stages: [{ step: 1, title, desc, icon }], breakthrough\n\n" +
        "• comparison: مصفوفة مقارنة بصرية عميقة بين مفهومين أو مسارين متقابلين (مثل: الرؤية الكتابية للجسد مقابل النظرة العالمية، أو المشورة مقابل الاعتراف، أو النضج مقابل التصلب).\n" +
        "  الحقول: id, type='comparison', title, subtitle, badge, left: { title, icon, items: [{ aspect, value }] }, right: { title, icon, items: [{ aspect, value }] }\n\n" +
        "• process: مسار تسلسلي أو مراحل تدفق منطقي لديناميكية نفسية أو خطوات جلسة أو رحلة علاجية.\n" +
        "  الحقول: id, type='process', title, subtitle, badge, steps: [{ step: 1, title, desc, icon, outcome }]\n\n" +
        "• pillars: شبكة بطاقات الأركان والأبعاد التشريحية للموضوع (تفكيك المفهوم إلى 3 أو 4 أبعاد رئيسية ومحاور مفصلة).\n" +
        "  الحقول: id, type='pillars', title, subtitle, badge, pillars: [{ title, icon, desc, keyInsights: ['نقطة 1', 'نقطة 2'] }]\n\n" +
        "• pyramid: هرم مفاهيمي متدرج هندسياً [قاعدة إلزامية: المستوى 1 دائماً يمثل القاعدة العريضة التأسيسية في الأسفل كالاحتياجات الفسيولوجية، والمستوى الأخير يمثل قمة الهرم الضيقة في الأعلى كالاتصال بالله أو النضج مع وضع isPeak: true حصراً على القمة. شرط التناسق البصري: عنوان كل مستوى 'title' يجب أن يكون عبارة عربية نقية وموجزة جداً من كلمتين إلى 4 كلمات كحد أقصى دون أي أقواس أو ترجمات إنجليزية، وتوضع الشروحات والمصطلحات بالكامل داخل حقل 'desc'].\n" +
        "  الحقول: id, type='pyramid', title, subtitle, badge, levels: [{ level: 1, title, color, desc, isPeak: true/false }]\n\n" +
        "• metric_card: بطاقة معادلة أو قاعدة مشورية عددية [تحذير قطعي: يُمنع منعاً باتاً استخدامها لأي بيانات إدارية كعدد ساعات المحاضرة أو مدة زووم أو ترتيب الأجزاء. تُستخدم حصراً وفقط إذا ذكر المحاضر قاعدة عددية أو نسبة سريرية واضحة كقاعدة 1 إلى 9. إذا لم توجد قاعدة مشورية رقمية صريحة، لا تولد هذا النمط إطلاقاً].\n" +
        "  الحقول: id, type='metric_card', title, subtitle, badge, metrics: [{ num, label, note, color }], takeaway\n\n" +
        "• pie: مخطط دائري لنسب وتوزيعات حقيقية صريحة وردت في المحاضرة.\n" +
        "  الحقول: id, type='pie', title, subtitle, badge, slices: [{ label, percentage, color, desc }]\n\n" +
        "المطلوب إخراج كائن JSON نقي 100% يحتوي على مصفوفة 'charts' تضم المخططات المستخرجة بجودة أكاديمية تليق بـ NotebookLM.";

      var raw = await window.EducationalAIService.callModel(
        prompt,
        "أنت مصمم معماريات معرفية وبصرية تعليمية بأسلوب Google NotebookLM. أخرج كائن JSON النقي فقط بدون أي نصوص خارجية.",
        { maxOutputTokens: 8192, temperature: 0.25, responseMimeType: "application/json" }
      );
      var parsed = window.EducationalAIService._cleanAndParseJson(raw);
      if (parsed && Array.isArray(parsed.charts)) {
        parsed.charts = parsed.charts.map(function(c) {
          return window.EducationalAIService._sanitizeDiagram(c);
        }).filter(Boolean);
      }
      return parsed;
    },

    // 4.5 المحرك المتسلسل الكامل (Sequential Step-by-Step Chained Generation)
    generateCompletePackage: async function(lectureTitle, lectureContent, options, onProgress) {
      options = options || {};
      if (typeof lectureContent === "string") {
        lectureContent = lectureContent
          .replace(/محاضرة\s+أونلاين\s+عبر\s+زووم\s*\([^)]*\)\s*[-–—]?/gi, "")
          .replace(/عبر\s+زووم/gi, "")
          .replace(/\(من\s+\d+\s+إلى\s+\d+\s+(مساءً|صباحاً|ظهراً)\)/gi, "")
          .trim();
      }
      if (!lectureContent || lectureContent.length < 100) {
        throw new Error("لا يمكن توليد الحزمة التعليمية: محتوى تفريغ المحاضرة غير متوفر أو غير كافٍ لضمان الأمانة العلمية.");
      }

      var summaryPages = parseInt(options.summaryPages, 10) || 5;
      var quizCount = parseInt(options.quizCount, 10) || 10;
      var customInstructions = (options.customInstructions || "").trim();
      var selected = options.selectedComponents || { summary: true, visuals: true, quiz: true };
      var isLongLecture = lectureContent.length > 18000;
      var lectureId = options.lectureId || lectureTitle;
      var resumeFromCheckpoint = options.resumeFromCheckpoint !== false;

      if (!resumeFromCheckpoint) {
        window.EducationalAIService.clearPackageCheckpoint(lectureId, lectureTitle);
      }
      var activeCkpt = resumeFromCheckpoint
        ? window.EducationalAIService.getPackageCheckpoint(lectureId, lectureContent, customInstructions, lectureTitle)
        : null;

      var callOpts = {
        signal: options.signal || null,
        onModelAttempt: options.onModelAttempt || null,
        checkpoint: activeCkpt,
        onCheckpointUpdate: function(patch) {
          window.EducationalAIService.savePackageCheckpoint(lectureId, lectureContent, customInstructions, patch, lectureTitle);
        }
      };

      var output = {};
      if (onProgress) {
        onProgress(10, "جاري فحص تفريغ المحاضرة وتجهيز خطة التوليد...", { stepKey: "prepare", isLongLecture: isLongLecture });
      }

      // الخطوة 1: الدليل الدراسي المصور (الملخص الموسع مع المخططات البصرية المدمجة سياقياً)
      if (selected.summary !== false) {
        var canReuseSummary = resumeFromCheckpoint &&
          options.existingSummary &&
          Array.isArray(options.existingSummary.sections) &&
          options.existingSummary.sections.length > 0 &&
          ((activeCkpt && activeCkpt.summaryDone) || options.skipSummaryIfExists);

        if (canReuseSummary) {
          output.summary = options.existingSummary;
          if (onProgress) {
            onProgress(75, "تم اعتماد الدليل الدراسي المحفوظ مسبقاً، جاري الانتقال مباشرة للكويز...", { stepKey: "save_summary", isLongLecture: isLongLecture, resumed: true });
          }
        } else {
          if (onProgress) {
            onProgress(18, "بدء إعداد الدليل الدراسي المصور والمخططات البصرية...", { stepKey: isLongLecture ? "outline" : "summary_full", isLongLecture: isLongLecture });
          }
          try {
            output.summary = await window.EducationalAIService.generateSummaryOnly(
              lectureTitle,
              lectureContent,
              summaryPages,
              customInstructions,
              function(subMsg, subMeta) {
                if (!onProgress) return;
                var pct = (subMeta && typeof subMeta.percent === "number") ? subMeta.percent : 35;
                var stepKey = (subMeta && subMeta.stepKey) ? subMeta.stepKey : "summary_full";
                onProgress(pct, subMsg, { stepKey: stepKey, isLongLecture: isLongLecture });
              },
              callOpts
            );
            // استخراج مصفوفة المخططات المدمجة لضمان التوافق مع أي عوارض سابقة
            if (output.summary && Array.isArray(output.summary.sections)) {
              var extractedCharts = [];
              output.summary.sections.forEach(function(sec) {
                if (sec.visualDiagram && sec.visualDiagram.type) {
                  extractedCharts.push(sec.visualDiagram);
                }
              });
              if (extractedCharts.length > 0) {
                output.visuals = { charts: extractedCharts };
              }
            }

            // حفظ فوري للركن الأول بمجرد اكتماله لضمان عدم ضياع المجهود
            if (typeof options.onStepSuccess === "function") {
              if (onProgress) {
                onProgress(72, "جاري حفظ الدليل الدراسي والمخططات البصرية سحابياً...", { stepKey: "save_summary", isLongLecture: isLongLecture });
              }
              try {
                await options.onStepSuccess("summary", {
                  summary: output.summary,
                  visuals: output.visuals
                });
              } catch (stepSaveErr) {
                console.warn("Auto-save for summary step encountered warning:", stepSaveErr);
              }
            }
            window.EducationalAIService.savePackageCheckpoint(lectureId, lectureContent, customInstructions, { summaryDone: true }, lectureTitle);
          } catch (sumErr) {
            if (sumErr && sumErr.isUserCancelled) throw sumErr;
            console.error("Summary step error:", sumErr);
            throw new Error("فشل إعداد الدليل الدراسي: " + sumErr.message);
          }
        }
      }

      // الخطوة 2: الكويز التفاعلي العضوي (سؤالان متكاملان لكل محور رئيسي تم استخراجه)
      if (selected.quiz !== false) {
        var secList = (output.summary && Array.isArray(output.summary.sections)) ? output.summary.sections : [];
        var organicQuizCount = secList.length > 0 ? (secList.length * 2) : (parseInt(options.quizCount, 10) || 8);
        if (onProgress) {
          onProgress(82, "جاري صياغة أسئلة الكويز التفاعلي عضوياً (سؤالان لكل محور: " + organicQuizCount + " أسئلة)...", { stepKey: "quiz", isLongLecture: isLongLecture });
        }
        try {
          var quizCallOpts = Object.assign({}, callOpts, {
            onProgress: function(qMsg, qMeta) {
              if (!onProgress) return;
              var qPct = (qMeta && typeof qMeta.percent === "number") ? qMeta.percent : 85;
              onProgress(qPct, qMsg, { stepKey: "quiz", isLongLecture: isLongLecture });
            }
          });
          output.quiz = await window.EducationalAIService.generateQuizOnly(
            lectureTitle,
            lectureContent,
            organicQuizCount,
            customInstructions,
            secList,
            quizCallOpts
          );

          if (typeof options.onStepSuccess === "function") {
            if (onProgress) {
              onProgress(94, "جاري حفظ أسئلة الكويز التفاعلي سحابياً...", { stepKey: "save_quiz", isLongLecture: isLongLecture });
            }
            try {
              await options.onStepSuccess("quiz", { quiz: output.quiz });
            } catch (stepQuizSaveErr) {
              console.warn("Auto-save for quiz step encountered warning:", stepQuizSaveErr);
            }
          }
        } catch (quizErr) {
          if (quizErr && quizErr.isUserCancelled) throw quizErr;
          console.error("Quiz step error:", quizErr);
          // عزل الخطأ وتسجيله دون إيقاف الحزمة حتى تظل الأركان السابقة محفوظة بنجاح
          output.quizError = quizErr.message;
        }
      }

      if (!output.quizError) {
        window.EducationalAIService.clearPackageCheckpoint(lectureId, lectureTitle);
        if (onProgress) {
          onProgress(100, "تم استكمال الحزمة التعليمية الشاملة بنجاح 100%!", { stepKey: "done", isLongLecture: isLongLecture });
        }
      } else {
        if (onProgress) {
          onProgress(75, "تم حفظ الدليل الدراسي، وتعذر استخراج الكويز مؤقتاً.", { stepKey: "quiz_failed", isLongLecture: isLongLecture, quizError: output.quizError });
        }
      }
      return output;
    },

    // 5. تعديل ركن محدد بناءً على تعليمات المستخدم المباشرة
    refineComponent: async function(componentType, currentData, lectureTitle, lectureContent, userInstruction) {
      var prompt = "المطلوب: إعادة صياغة وتعديل ركن '" + componentType + "' في محاضرة: '" + (lectureTitle || "") + "'.\n" +
        "محتوى المحاضرة المرجعي:\n" + (lectureContent || "") + "\n\n" +
        "البيانات الحالية للركن:\n" + JSON.stringify(currentData || {}, null, 2) + "\n\n" +
        "توجيهات التعديل المطلوبة من المسؤول:\n" + (userInstruction || "تحسين الصياغة وزيادة العمق والوضوح") + "\n\n" +
        "المطلوب إخراج الكائن المعدل بصيغة JSON نقي حصرياً لهذا الركن فقط، مع الحفاظ على هيكله الأصلي.";

      var raw = await window.EducationalAIService.callModel(
        prompt,
        "أنت مساعد أكاديمي لتحديث وتنقيح وتعديل المحتوى التعليمي. أخرج حصراً كائن JSON النقي المعدل.",
        { maxOutputTokens: 8192, temperature: 0.3, responseMimeType: "application/json" }
      );

      var refined = window.EducationalAIService._cleanAndParseJson(raw);
      refined.isPublished = false;
      return refined;
    }
  };
})();
