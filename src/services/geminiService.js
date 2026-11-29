// خدمة استدعاء الذكاء الاصطناعي للتلخيص والبودكاست والمساعد الدراسي
window.GeminiAIService = {
  // مفتاح تخزين السحابة
  storageKey: "counsel_ai_api_key",

  // استخراج المفتاح من فايربيز أولاً أو التخزين المحلي الآمن
  getApiKey: async function() {
    if (window.APP_UTILS) {
      var local = window.APP_UTILS.getLocal(window.GeminiAIService.storageKey, "");
      if (local && local.trim()) return local.trim();
    }
    try {
      if (window.db) {
        var doc = await window.db.collection("settings").doc("ai_config").get();
        if (doc.exists && doc.data() && doc.data().apiKey && doc.data().apiKey.trim()) {
          return doc.data().apiKey.trim();
        }
      }
    } catch (e) {}
    if (window.APP_CONFIG) {
      if (typeof window.APP_CONFIG.getDefaultApiKey === "function") {
        var defK2 = window.APP_CONFIG.getDefaultApiKey();
        if (defK2 && defK2.trim()) return defK2.trim();
      } else if (window.APP_CONFIG.defaultApiKey && window.APP_CONFIG.defaultApiKey.trim()) {
        return window.APP_CONFIG.defaultApiKey.trim();
      }
    }
    return "";
  },

  // حفظ المفتاح في السحابة ومحلياً
  saveApiKey: async function(key) {
    var cleanedKey = (key || "").trim();
    // 1. الحفظ المحلي الفوري والمضمون 100%
    if (window.APP_UTILS) {
      window.APP_UTILS.setLocal(window.GeminiAIService.storageKey, cleanedKey);
    }
    // 2. محاولة الحفظ السحابي في Firestore إن أمكن بدون تعطيل الحفظ المحلي
    try {
      if (window.db) {
        await window.db.collection("settings").doc("ai_config").set({
          apiKey: cleanedKey,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
      }
    } catch (e) {
      console.warn("Firestore settings save skipped/restricted, saved locally:", e);
    }
  },

  _cachedModels: null,
  _cachedModelsMeta: {},
  _cachedModelsAt: 0,
  _cachedPreferredModel: undefined,

  // مسح الذاكرة المؤقتة للنماذج عند حذف نموذج أو انتهاء صلاحيته من الخادم
  invalidateModelsCache: function() {
    window.GeminiAIService._cachedModels = null;
    window.GeminiAIService._cachedModelsMeta = {};
    window.GeminiAIService._cachedModelsAt = 0;
  },

  // قراءة النموذج المفضل الاختياري من الإعدادات المحلية أو السحابية إن وجد
  _getPreferredModelOverride: async function() {
    if (window.GeminiAIService._cachedPreferredModel !== undefined) {
      return window.GeminiAIService._cachedPreferredModel;
    }
    var preferred = "";
    try {
      if (window.APP_UTILS && typeof window.APP_UTILS.getLocal === "function") {
        var localPref = window.APP_UTILS.getLocal("counsel_ai_preferred_model", "");
        if (localPref && localPref.trim()) preferred = localPref.trim();
      }
      if (!preferred && window.db) {
        var doc = await window.db.collection("settings").doc("ai_config").get();
        if (doc.exists && doc.data() && doc.data().preferredModel && String(doc.data().preferredModel).trim()) {
          preferred = String(doc.data().preferredModel).trim();
        }
      }
    } catch (e) {}
    window.GeminiAIService._cachedPreferredModel = preferred;
    return preferred;
  },

  // معادلة الترتيب الديناميكي الذكي لأفضل وأسرع النماذج المتاحة دون تثبيت أرقام إصدارات
  _scoreModel: function(name, meta, mode) {
    var lower = (name || "").toLowerCase();
    if (!lower || lower.indexOf("gemini") === -1) return -9999;

    var excluded = [
      "tts", "image", "audio", "live", "thinking", "embedding",
      "veo", "imagen", "lyria", "aqa", "robotics", "computer-use", "deep-research", "bisheng"
    ];
    for (var i = 0; i < excluded.length; i++) {
      if (lower.indexOf(excluded[i]) !== -1) return -9999;
    }

    if (lower === "gemini-flash-latest") return 540;
    if (lower === "gemini-flash-lite-latest") return 430;
    if (lower === "gemini-pro-latest") return (mode === "vision" || mode === "json") ? 290 : 310;

    var verMatch = lower.match(/gemini-(\d+)(?:\.(\d+))?/);
    var major = verMatch ? parseInt(verMatch[1], 10) : 0;
    var minor = (verMatch && verMatch[2]) ? parseInt(verMatch[2], 10) : 0;
    var score = (major * 100) + (minor * 10);

    if (major > 0 && major < 2) score -= 300;

    if (lower.indexOf("flash") !== -1) {
      score += (lower.indexOf("lite") !== -1) ? 160 : 200;
    } else if (lower.indexOf("pro") !== -1) {
      score += (mode === "vision" || mode === "json") ? 30 : 50;
    } else {
      score += 10;
    }

    if (lower.indexOf("preview") !== -1 || lower.indexOf("exp") !== -1 || lower.indexOf("beta") !== -1) {
      score -= 60;
    }
    if (/-\d{3,4}$/.test(lower) || /-\d{2}-\d{2}/.test(lower)) {
      score -= 15;
    }

    if (mode === "json" && meta && meta.outputTokenLimit && meta.outputTokenLimit < 4096) {
      score -= 200;
    }

    return score;
  },

  // جلب النماذج المدعومة تلقائياً ومباشرة من حساب المستخدم (Auto Model Discovery)
  fetchSupportedModels: async function(key, forceRefresh) {
    var now = Date.now();
    var cacheFresh = (now - (window.GeminiAIService._cachedModelsAt || 0)) < (10 * 60 * 1000);
    if (!forceRefresh && cacheFresh && window.GeminiAIService._cachedModels && window.GeminiAIService._cachedModels.length > 0) {
      return window.GeminiAIService._cachedModels;
    }
    try {
      var listResp = await fetch("https://generativelanguage.googleapis.com/v1beta/models?key=" + key);
      if (listResp.ok) {
        var listData = await listResp.json();
        if (listData.models && Array.isArray(listData.models)) {
          var metaMap = {};
          var models = listData.models
            .filter(function(m) {
              return m.supportedGenerationMethods && m.supportedGenerationMethods.includes("generateContent");
            })
            .map(function(m) {
              var cleanName = m.name.replace(/^models\//, "");
              metaMap[cleanName] = {
                inputTokenLimit: m.inputTokenLimit || 0,
                outputTokenLimit: m.outputTokenLimit || 0
              };
              return cleanName;
            })
            .filter(function(name) {
              return window.GeminiAIService._scoreModel(name, metaMap[name], "text") > -500;
            });

          if (models.length > 0) {
            models.sort(function(a, b) {
              return window.GeminiAIService._scoreModel(b, metaMap[b], "text") -
                     window.GeminiAIService._scoreModel(a, metaMap[a], "text");
            });
            window.GeminiAIService._cachedModels = models;
            window.GeminiAIService._cachedModelsMeta = metaMap;
            window.GeminiAIService._cachedModelsAt = now;
            return models;
          }
        }
      }
    } catch (e) {
      console.warn("fetchSupportedModels error:", e);
    }
    return [];
  },

  // الحصول على قائمة مرتبة من أفضل النماذج المناسبة لطبيعة المهمة (نص / JSON / رؤية)
  getCandidateModels: async function(key, options) {
    options = options || {};
    var mode = options.mode || "text";
    var limit = options.limit || 4;
    var discovered = await window.GeminiAIService.fetchSupportedModels(key, !!options.forceRefresh);
    var metaMap = window.GeminiAIService._cachedModelsMeta || {};

    var ranked = (discovered || []).slice().filter(function(name) {
      return window.GeminiAIService._scoreModel(name, metaMap[name], mode) > -500;
    });
    ranked.sort(function(a, b) {
      return window.GeminiAIService._scoreModel(b, metaMap[b], mode) -
             window.GeminiAIService._scoreModel(a, metaMap[a], mode);
    });

    var preferred = await window.GeminiAIService._getPreferredModelOverride();
    var rollingFallbacks = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash"];
    var combined = [];
    if (preferred) combined.push(preferred);
    combined = combined.concat(ranked);
    if (ranked.length === 0) {
      combined = combined.concat(rollingFallbacks);
    } else {
      rollingFallbacks.forEach(function(rf) {
        if (combined.indexOf(rf) === -1 && discovered.indexOf(rf) !== -1) {
          combined.push(rf);
        }
      });
    }

    var unique = [];
    combined.forEach(function(m) {
      if (m && unique.indexOf(m) === -1) unique.push(m);
    });
    return unique.slice(0, limit);
  },

  // دالة الاستدعاء المباشر لنماذج جيميني مع الاكتشاف التلقائي الكامل (Auto)
  callGemini: async function(prompt, systemInstruction) {
    var key = await window.GeminiAIService.getApiKey();
    if (!key) {
      throw new Error("يرجى إدخال مفتاح واجهة برمجة التطبيقات في صفحة الإعدادات لحفظه سحابياً.");
    }

    var defaultInstruction = "أنت مساعد دراسي متخصص في دراسة ومناهج المشورة الإنسانية والنفسية. لغتك عربية نقية وواضحة، تقدم تحليلات عميقة وشروحات دقيقة تخدم الدارس وتساعده على الاستيعاب.";
    var instruction = systemInstruction || defaultInstruction;

    var body = {
      systemInstruction: {
        parts: [{ text: instruction }]
      },
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }]
        }
      ],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 2048
      }
    };

    // اكتشاف وترتيب أفضل النماذج المتاحة من حساب المستخدم تلقائياً
    var candidateModels = await window.GeminiAIService.getCandidateModels(key, { mode: "text", limit: 4 });

    var lastErrorMessage = "";

    for (var m = 0; m < candidateModels.length; m++) {
      var modelName = candidateModels[m];
      var url = "https://generativelanguage.googleapis.com/v1beta/models/" + modelName + ":generateContent?key=" + key;

      try {
        var response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key
          },
          body: JSON.stringify(body)
        });

        if (response.ok) {
          var data = await response.json();
          if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts[0]) {
            return data.candidates[0].content.parts[0].text;
          }
        } else {
          if (response.status === 404) {
            window.GeminiAIService.invalidateModelsCache();
          }
          var errData = await response.json().catch(function() { return {}; });
          var msg = (errData.error && errData.error.message) || "";
          var reason = (errData.error && errData.error.details && errData.error.details[0] && errData.error.details[0].reason) || "";
          if (response.status === 401 || response.status === 403 || reason === "API_KEY_SERVICE_BLOCKED" || msg.includes("API key not valid") || msg.includes("credentials")) {
            throw new Error("مفتاح الـ API غير مفعّل لخدمة Gemini في حساب جوجل (السبب: " + (reason || "غير مصرح") + "). يرجى إنشاء مفتاح مجاني جديد من Google AI Studio (aistudio.google.com).");
          }
          lastErrorMessage = msg || ("فشل الاستدعاء للنموذج " + modelName);
        }
      } catch (networkErr) {
        if (networkErr.message && networkErr.message.includes("مفتاح الـ API")) throw networkErr;
        lastErrorMessage = networkErr.message;
      }
    }

    throw new Error(lastErrorMessage || "تعذر العثور على نموذج متوافق مع هذا المفتاح");
  },

  // توليد حوار البودكاست التفاعلي بين شخصين
  generatePodcastDialogue: async function(lectureTitle, notesOrContent) {
    var prompt = "قم بإنشاء سيناريو حواري بودكاست تفاعلي ممتع بين شخصين (المحاور الأول: فادي، والمحاورة الثانية: سارة) لمناقشة وشرح موضوع: '" + lectureTitle + "'.\n" +
      "المحتوى والنقاط الأساسية:\n" + (notesOrContent || "أسس الفهم الإنساني والمشورة") + "\n\n" +
      "المطلوب: أخرج الحوار في شكل متبادل بين فادي وسارة بلغة عربية سلسلة وهادئة مناسبة للاستماع المباشر في أي وقت بأسلوب بودكاست طبيعي وإنساني بدون أي مقدمات نمطية أو روبوتية، يطرح فادي التساؤلات الواقعية وتجيب سارة بشرح أعمق وتطبيقات عملية ملموسة.";
    
    return await window.GeminiAIService.callGemini(prompt);
  },

  // توليد كبسولة مراجعة الامتحان
  generateExamSummary: async function(title, content) {
    var prompt = "استخرج كبسولة مراجعة سريعة ومركزة ليلة الامتحان للموضوع التالي: '" + title + "'.\n" +
      "المحتوى:\n" + (content || "") + "\n\n" +
      "المطلوب:\n" +
      "1. المفاهيم والتعريفات الجوهرية.\n" +
      "2. الفروق الدقيقة والمصطلحات الأساسية.\n" +
      "3. أسئلة متوقعة وأجوبتها النموذجية المختصرة.";
    
    return await window.GeminiAIService.callGemini(prompt);
  },

  // استخراج النص من صورة (لتحليل الـ PDF)
  extractTextFromImage: async function(base64Image) {
    var key = await window.GeminiAIService.getApiKey();
    if (!key) {
      throw new Error("يرجى إدخال مفتاح واجهة برمجة التطبيقات في الإعدادات لتفعيل القارئ الذكي.");
    }
    
    // إزالة البادئة إذا وجدت (data:image/jpeg;base64,)
    var cleanBase64 = base64Image;
    if (cleanBase64.indexOf("base64,") !== -1) {
      cleanBase64 = cleanBase64.split("base64,")[1];
    }
    
    var body = {
      contents: [
        {
          role: "user",
          parts: [
            { text: "قم باستخراج جميع النصوص العربية من هذه الصورة بدقة شديدة كما هي مكتوبة تماماً. احرص تماماً على كتابة الكلمات العربية متصلة وبشكل سليم ككلمات كاملة بدون أي مسافات بين حروف الكلمة الواحدة (بحيث تكون كلمات وجمل طبيعية صالحة للقراءة الصوتية وليست حروفاً متباعدة). قم بإرجاع النص المكتوب فقط بدون أي مقدمات أو تعليقات خارجية." },
            {
              inlineData: {
                mimeType: "image/jpeg",
                data: cleanBase64
              }
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1, // نحتاج لدقة الاستخراج وليس الإبداع
        maxOutputTokens: 2048
      }
    };
    
    // اكتشاف وترتيب أفضل نماذج الرؤية المتاحة تلقائياً
    var candidateModels = await window.GeminiAIService.getCandidateModels(key, { mode: "vision", limit: 4 });
    
    var lastError = "";
    for (var i = 0; i < candidateModels.length; i++) {
      var modelName = candidateModels[i];
      var url = "https://generativelanguage.googleapis.com/v1beta/models/" + modelName + ":generateContent?key=" + key;
      try {
        var response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key
          },
          body: JSON.stringify(body)
        });
        
        if (response.ok) {
          var data = await response.json();
          if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts[0]) {
            return data.candidates[0].content.parts[0].text.trim();
          }
        } else {
          if (response.status === 404) {
            window.GeminiAIService.invalidateModelsCache();
          }
          var errData = await response.json().catch(function() { return {}; });
          var msg = (errData.error && errData.error.message) || "";
          var reason = (errData.error && errData.error.details && errData.error.details[0] && errData.error.details[0].reason) || "";
          if (response.status === 401 || response.status === 403 || reason === "API_KEY_SERVICE_BLOCKED" || msg.includes("API key not valid") || msg.includes("credentials")) {
            throw new Error("مفتاح الـ API غير مفعّل لخدمة Gemini في حساب جوجل (السبب: " + (reason || "غير مصرح") + "). يرجى إنشاء مفتاح مجاني جديد من Google AI Studio (aistudio.google.com).");
          }
          lastError = msg || ("خطأ في نموذج " + modelName);
        }
      } catch (e) {
        if (e.message && e.message.includes("مفتاح الـ API")) throw e;
        lastError = e.message;
      }
    }
    
    throw new Error(lastError || "فشل قراءة الصورة بجميع نماذج الذكاء الاصطناعي");
  }
};
