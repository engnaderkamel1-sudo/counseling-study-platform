// شاشة إدارة طلبات المستخدمين واعتماد الدارسين وأكواد التخطي السريع (خاصة بالمشرف فقط)
window.UsersManagementPage = function(props) {
  var currentUser = props.currentUser;
  var USERS_CACHE_KEY = "counsel_admin_users_cache";
  var loadCachedUsers = function() {
    try {
      var raw = localStorage.getItem(USERS_CACHE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [];
  };
  var saveCachedUsers = function(list) {
    try {
      if (Array.isArray(list) && list.length > 0) {
        localStorage.setItem(USERS_CACHE_KEY, JSON.stringify(list));
      }
    } catch (e) {}
  };

  var initialCachedUsers = React.useMemo(loadCachedUsers, []);
  var [users, setUsers] = React.useState(initialCachedUsers);
  var [isLoading, setIsLoading] = React.useState(initialCachedUsers.length === 0);
  var activeUnsubRef = React.useRef(null);
  var retryTimerRef = React.useRef(null);
  var isMountedRef = React.useRef(true);
  var [searchQuery, setSearchQuery] = React.useState("");
  var [activeFilter, setActiveFilter] = React.useState("all"); // "pending", "approved", "suspended", "rejected", "all"

  // تمييز الحسابات المعلقة عن المرفوضة (مع تصنيف السجلات القديمة تلقائياً حسب وجود تاريخ اعتماد سابق)
  var getEffectiveStatus = function(u) {
    if (!u) return "pending";
    if (u.status === "suspended") return "suspended";
    if (u.status === "rejected") {
      return u.approvedAt ? "suspended" : "rejected";
    }
    return u.status || "pending";
  };
  var [approvalSortBy, setApprovalSortBy] = React.useState("recent"); // "recent", "oldest", "approved_recent"

  // نافذة إضافة دارس يدوياً ومعتمد فوراً
  var [showManualAddModal, setShowManualAddModal] = React.useState(false);
  var [manualFullName, setManualFullName] = React.useState("");
  var [manualEmail, setManualEmail] = React.useState("");
  var [manualPassword, setManualPassword] = React.useState("");
  var [manualStudyType, setManualStudyType] = React.useState("أكاديمي");
  var [manualStudyYear, setManualStudyYear] = React.useState("السنة الأولى");
  var [manualChurch, setManualChurch] = React.useState("");
  var [manualDiocese, setManualDiocese] = React.useState("");
  var [manualGov, setManualGov] = React.useState("القاهرة");
  var [manualPhoneCountryCode, setManualPhoneCountryCode] = React.useState("20");
  var [manualCustomCountryCode, setManualCustomCountryCode] = React.useState("");
  var [manualWhatsapp, setManualWhatsapp] = React.useState("");
  var [isSavingManual, setIsSavingManual] = React.useState(false);

  // نافذة إعادة تعيين كلمة المرور الآمنة (بدون كشف كلمة المرور القديمة)
  var [resetModalUser, setResetModalUser] = React.useState(null);
  var [resetNewPassword, setResetNewPassword] = React.useState("");
  var [isResettingPassword, setIsResettingPassword] = React.useState(false);
  var [resetSuccessData, setResetSuccessData] = React.useState(null);
  var [isSendingResetEmail, setIsSendingResetEmail] = React.useState(false);
  var [resetEmailStatus, setResetEmailStatus] = React.useState("");
  var [approvalSuccessData, setApprovalSuccessData] = React.useState(null);
  var [approvingUserId, setApprovingUserId] = React.useState(null);

  // نافذة تعديل بيانات الدارس بواسطة المشرف
  var [editModalUser, setEditModalUser] = React.useState(null);
  var [editFullName, setEditFullName] = React.useState("");
  var [editPhoneCountryCode, setEditPhoneCountryCode] = React.useState("20");
  var [editCustomCountryCode, setEditCustomCountryCode] = React.useState("");
  var [editWhatsapp, setEditWhatsapp] = React.useState("");
  var [editStudyType, setEditStudyType] = React.useState("أكاديمي");
  var [editStudyYear, setEditStudyYear] = React.useState("السنة الأولى");
  var [editChurch, setEditChurch] = React.useState("");
  var [editDiocese, setEditDiocese] = React.useState("");
  var [editGov, setEditGov] = React.useState("القاهرة");
  var [editStatus, setEditStatus] = React.useState("approved");
  var [isSavingEdit, setIsSavingEdit] = React.useState(false);
  var [editErrorMsg, setEditErrorMsg] = React.useState("");

  var utils = window.APP_UTILS || {};
  var governoratesList = utils.GOVERNORATES_LIST || [
    "القاهرة", "الجيزة", "الإسكندرية", "القليوبية", "الدقهلية",
    "الشرقية", "المنوفية", "الغربية", "كفر الشيخ", "دمياط",
    "بورسعيد", "الإسماعيلية", "السويس", "البحيرة", "بني سويف",
    "الفيوم", "المنيا", "أسيوط", "سوهاج", "قنا",
    "الأقصر", "أسوان", "البحر الأحمر", "الوادي الجديد", "مطروح",
    "شمال سيناء", "جنوب سيناء", "خارج مصر / مقيم بالخارج"
  ];
  var studyYearsList = utils.STUDY_YEARS_LIST || [
    "السنة الأولى", "السنة الثانية", "السنة الثالثة", "السنة الرابعة", "خريج / متابع عام"
  ];

  var handleOpenEditModal = function(u) {
    if (!u) return;
    var rawPhone = u.whatsapp || u.phone || "";
    var parsedPhone = (typeof utils.parseStoredPhone === "function")
      ? utils.parseStoredPhone(rawPhone, u.governorate)
      : { countryCode: "20", customCountryCode: "", phoneLocal: rawPhone };
    setEditModalUser(u);
    setEditFullName(u.fullName || "");
    setEditPhoneCountryCode(parsedPhone.countryCode !== undefined ? parsedPhone.countryCode : "20");
    setEditCustomCountryCode(parsedPhone.customCountryCode || "");
    setEditWhatsapp(parsedPhone.phoneLocal || "");
    setEditStudyType(u.studyType || "أكاديمي");
    setEditStudyYear(u.studyYear || "السنة الأولى");
    setEditChurch((u.church && u.church !== "غير محدد") ? u.church : "");
    setEditDiocese((u.diocese && u.diocese !== "غير محدد") ? u.diocese : "");
    setEditGov(u.governorate || "القاهرة");
    setEditStatus(getEffectiveStatus(u));
    setEditErrorMsg("");
  };

  var handleSaveEditUser = async function(e) {
    e.preventDefault();
    if (!editModalUser) return;
    setEditErrorMsg("");
    setIsSavingEdit(true);

    try {
      var validated;
      if (typeof utils.validateUserProfileInput === "function") {
        validated = utils.validateUserProfileInput({
          fullName: editFullName,
          whatsapp: editWhatsapp,
          phoneCountryCode: editPhoneCountryCode,
          customCountryCode: editCustomCountryCode,
          studyType: editStudyType,
          studyYear: editStudyYear,
          church: editChurch,
          diocese: editDiocese,
          governorate: editGov,
          status: editModalUser.role === "admin" ? "approved" : editStatus
        }, {
          requirePhone: false,
          requireWhatsappConfirm: false,
          requireChurchAndDiocese: false
        });
      } else {
        if (!editFullName.trim()) throw new Error("يرجى إدخال اسم الدارس.");
        validated = {
          fullName: editFullName.trim(),
          phone: editWhatsapp.trim(),
          whatsapp: editWhatsapp.trim(),
          studyType: editStudyType,
          studyYear: editStudyYear,
          church: editChurch.trim() || "غير محدد",
          diocese: editDiocese.trim() || "غير محدد",
          governorate: editGov,
          status: editModalUser.role === "admin" ? "approved" : editStatus
        };
      }

      if (editModalUser.role !== "admin" && editStatus === "approved" && !editModalUser.approvedAt) {
        validated.approvedAt = new Date().toISOString();
        validated.reviewedAt = new Date().toISOString();
      } else if (editModalUser.role !== "admin" && editStatus !== getEffectiveStatus(editModalUser)) {
        validated.reviewedAt = new Date().toISOString();
      }

      if (!window.CloudSyncService || typeof window.CloudSyncService.updateUserProfile !== "function") {
        throw new Error("خدمة المزامنة السحابية غير متاحة حالياً.");
      }

      var savedPatch = await window.CloudSyncService.updateUserProfile(editModalUser.id, validated);
      var updatedList = users.map(function(u) {
        return u.id === editModalUser.id ? Object.assign({}, u, savedPatch) : u;
      });
      setUsers(updatedList);
      saveCachedUsers(updatedList);

      if (typeof props.onCurrentUserUpdated === "function" && currentUser && editModalUser.id === currentUser.id) {
        props.onCurrentUserUpdated(savedPatch);
      }

      setEditModalUser(null);
      alert("✅ تم حفظ تعديلات بيانات الحساب بنجاح!");
    } catch (err) {
      setEditErrorMsg((err && err.message) || "حدث خطأ أثناء حفظ التعديلات.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  // دالة مساعدة لتحليل قيمة Firestore REST API
  var parseFirestoreValue = function(val) {
    if (!val) return null;
    if (val.stringValue !== undefined) return val.stringValue;
    if (val.integerValue !== undefined) return parseInt(val.integerValue, 10);
    if (val.doubleValue !== undefined) return parseFloat(val.doubleValue);
    if (val.booleanValue !== undefined) return val.booleanValue;
    if (val.nullValue !== undefined) return null;
    if (val.timestampValue !== undefined) return { seconds: Math.floor(new Date(val.timestampValue).getTime() / 1000) };
    if (val.mapValue !== undefined && val.mapValue.fields) {
      var obj = {};
      Object.keys(val.mapValue.fields).forEach(function(k) { obj[k] = parseFirestoreValue(val.mapValue.fields[k]); });
      return obj;
    }
    if (val.arrayValue !== undefined && val.arrayValue.values) {
      return val.arrayValue.values.map(parseFirestoreValue);
    }
    return null;
  };

  var parseRestUserDoc = function(doc) {
    if (!doc || !doc.fields) return null;
    var obj = {};
    Object.keys(doc.fields).forEach(function(k) { obj[k] = parseFirestoreValue(doc.fields[k]); });
    obj.id = doc.name ? doc.name.split("/").pop() : obj.id;
    return obj;
  };

  var fetchUsers = function() {
    if (!currentUser || currentUser.role !== "admin") {
      setIsLoading(false);
      return function() {};
    }

    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (typeof activeUnsubRef.current === "function") {
      try { activeUnsubRef.current(); } catch (e) {}
      activeUnsubRef.current = null;
    }

    var hasDelivered = false; // منع استبدال البيانات الحقيقية بقائمة فارغة لاحقاً
    var sortUsersList = function(list) {
      var getTs = function(v) {
        var d = window.APP_UTILS && window.APP_UTILS.parseTimestampDate ? window.APP_UTILS.parseTimestampDate(v) : null;
        return d ? d.getTime() : 0;
      };
      list.sort(function(a, b) {
        return getTs(b.createdAt) - getTs(a.createdAt);
      });
      return list;
    };

    // 1. جلب فوري عبر REST API مع إعادة محاولة تلقائية للموبايل عند تعذر الاتصال الأول
    var apiKey = (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) || "AIzaSyBgodgcRNLnPJrZMqJ_d2pdnyTvESDVeT8";
    var fetchFromRest = function(attempt) {
      var restUrl = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/users?pageSize=500&key=" + apiKey;
      fetch(restUrl, { cache: "no-store", headers: { "Cache-Control": "no-cache", "Pragma": "no-cache" } })
        .then(function(res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .then(function(data) {
          if (!isMountedRef.current) return;
          if (data && data.documents && data.documents.length > 0) {
            var list = sortUsersList(data.documents.map(parseRestUserDoc).filter(Boolean));
            hasDelivered = true;
            setUsers(list);
            saveCachedUsers(list);
          }
          setIsLoading(false);
        })
        .catch(function(err) {
          console.warn("REST users fetch notice (attempt " + attempt + "):", err && err.message);
          if (!isMountedRef.current) return;
          if (!hasDelivered && attempt < 2) {
            retryTimerRef.current = setTimeout(function() {
              if (isMountedRef.current && !hasDelivered) {
                fetchFromRest(attempt + 1);
              }
            }, 1500);
          } else {
            setIsLoading(false);
          }
        });
    };
    fetchFromRest(0);

    // 2. اشتراك حي عبر SDK فقط للتحديثات الحقيقية (إضافة / حذف / تعديل)
    if (!window.db) { return function() {}; }
    try {
      var unsub = window.db.collection("users").onSnapshot(function(snap) {
        var list = [];
        snap.forEach(function(doc) {
          list.push(Object.assign({ id: doc.id }, doc.data()));
        });
        // حماية مطلقة: لا نستبدل بيانات حقيقية بقائمة فارغة أبداً
        if (list.length === 0) return;
        sortUsersList(list);
        hasDelivered = true;
        if (retryTimerRef.current) {
          clearTimeout(retryTimerRef.current);
          retryTimerRef.current = null;
        }
        setUsers(list);
        saveCachedUsers(list);
        setIsLoading(false);
      }, function(err) {
        console.warn("Realtime users listener failed:", err);
      });
      activeUnsubRef.current = unsub;
      return unsub;
    } catch (e) {
      console.error("Error setting up users listener:", e);
      return function() {};
    }
  };

  var [mainTab, setMainTab] = React.useState("approval"); // "approval", "analytics", "tracking"
  var [analyticsSortBy, setAnalyticsSortBy] = React.useState("minutes"); // "minutes", "visits", "recent", "name"
  var [analyticsSearchQuery, setAnalyticsSearchQuery] = React.useState("");
  var [analyticsYearFilter, setAnalyticsYearFilter] = React.useState("all");
  var [analyticsTypeFilter, setAnalyticsTypeFilter] = React.useState("all");

  var formatDuration = function(minutes) {
    if (!minutes || minutes <= 0) return "أقل من دقيقة";
    var hrs = Math.floor(minutes / 60);
    var mins = minutes % 60;
    if (hrs === 0) return mins + " دقيقة";
    if (mins === 0) return hrs + " ساعة";
    return hrs + " س و " + mins + " د";
  };

  var LOGS_CACHE_KEY = "counsel_admin_login_logs_cache";
  var loadCachedLogs = function() {
    try {
      var raw = localStorage.getItem(LOGS_CACHE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return [];
  };
  var [loginLogs, setLoginLogs] = React.useState(loadCachedLogs);
  var [isLoadingLogs, setIsLoadingLogs] = React.useState(false);
  var [logSearchQuery, setLogSearchQuery] = React.useState("");
  var [logFilterType, setLogFilterType] = React.useState("students_only"); // "students_only", "all", "admin_only"
  var [isClearingLogs, setIsClearingLogs] = React.useState(false);

  // جلب سجلات الدخول والتتبع
  var fetchLoginLogs = async function() {
    if (!window.CloudSyncService || typeof window.CloudSyncService.getLoginLogs !== "function") return;
    setIsLoadingLogs(true);
    try {
      var logs = await window.CloudSyncService.getLoginLogs(200);
      if (Array.isArray(logs) && logs.length > 0) {
        setLoginLogs(logs);
        try { localStorage.setItem(LOGS_CACHE_KEY, JSON.stringify(logs)); } catch (eCache) {}
      }
    } catch (e) {
      console.warn("fetchLoginLogs error:", e);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  var handleClearLogs = async function() {
    if (!confirm("هل تريد بالتأكيد تفريغ سجلات الدخول القديمة لتوفير المساحة في السحابة؟")) return;
    setIsClearingLogs(true);
    try {
      if (window.CloudSyncService && typeof window.CloudSyncService.clearLoginLogs === "function") {
        await window.CloudSyncService.clearLoginLogs();
        setLoginLogs([]);
        try { localStorage.removeItem(LOGS_CACHE_KEY); } catch (eCache) {}
        alert("✅ تم تفريغ سجل الدخول بنجاح.");
      }
    } catch (e) {
      alert("حدث خطأ أثناء تفريغ السجل: " + (e.message || e));
    } finally {
      setIsClearingLogs(false);
    }
  };

  React.useEffect(function() {
    isMountedRef.current = true;
    var unsubscribe = fetchUsers();
    return function() {
      isMountedRef.current = false;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (typeof unsubscribe === "function") unsubscribe();
      if (typeof activeUnsubRef.current === "function") {
        try { activeUnsubRef.current(); } catch (e) {}
        activeUnsubRef.current = null;
      }
    };
  }, []);

  React.useEffect(function() {
    if (mainTab === "tracking") {
      fetchLoginLogs();
    }
  }, [mainTab]);

  var formatWhatsappNumber = function(rawPhone, governorate) {
    if (typeof utils.formatWhatsappLinkNumber === "function") {
      return utils.formatWhatsappLinkNumber(rawPhone, governorate);
    }
    if (!rawPhone) return "";
    var digits = String(rawPhone).trim().replace(/[^0-9]/g, "");
    if (!digits) return "";
    if (digits.indexOf("00") === 0) {
      digits = digits.substring(2);
    } else if (digits.indexOf("0") === 0) {
      digits = "20" + digits.substring(1);
    }
    return digits;
  };

  var buildApprovalWhatsappData = function(user) {
    if (!user) return null;
    if (typeof window.buildApprovalWhatsappPayload === "function") {
      return window.buildApprovalWhatsappPayload(user, formatWhatsappNumber);
    }
    var phone = formatWhatsappNumber(user.whatsapp || user.phone, user.governorate);
    var appUrl = window.location.origin + window.location.pathname;
    var pwdText = user.password ? user.password : "التي قمت بإنشائها أثناء التسجيل";
    var msg =
      "سلام ونعمة، أهلاً بك معنا يا " + (user.fullName || "") + "،\n" +
      "تمت الموافقة على طلب انضمامك وتفعيل حسابك بنجاح في منصة دراسة المشورة.\n\n" +
      "بيانات الدخول الخاصة بك:\n" +
      "📧 البريد الإلكتروني: " + (user.email || "") + "\n" +
      "🔑 كلمة المرور: " + pwdText + "\n\n" +
      "رابط المنصة:\n" + appUrl + "\n\n" +
      "⚠️ ضروري جداً تنفيذ الخطوات التالية بالترتيب علشان التطبيق ينزل عندك على التليفون وتوصلك التنبيهات والمحاضرات:\n" +
      "1️⃣ الخطوة الأولى: اضغط على علامة القائمة (☰ القائمة) لفتح القائمة الجانبية.\n" +
      "2️⃣ الخطوة الثانية: اضغط على «تثبيت التطبيق».\n" +
      "3️⃣ الخطوة الثالثة: بعد التثبيت، افتح التطبيق واضغط على «تفعيل الإشعارات».";
    var url = phone ? ("https://wa.me/" + phone + "?text=" + encodeURIComponent(msg)) : "";
    return {
      user: user,
      phone: phone,
      rawPhone: user.whatsapp || user.phone || "",
      passwordText: pwdText,
      message: msg,
      url: url
    };
  };

  var handleOpenResendWelcome = function(user) {
    var payload = buildApprovalWhatsappData(user);
    if (payload) {
      payload.isResend = true;
      setApprovalSuccessData(payload);
    }
  };

  var handleUpdateStatus = async function(userId, newStatus) {
    if (!window.db) return false;
    try {
      var targetUser = users.find(function(u) { return u.id === userId; });
      var updatePayload = {
        status: newStatus,
        reviewedAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      var shouldSetApprovedAt = (newStatus === "approved" && (!targetUser || !targetUser.approvedAt));
      if (shouldSetApprovedAt) {
        updatePayload.approvedAt = firebase.firestore.FieldValue.serverTimestamp();
      }

      await window.db.collection("users").doc(userId).set(updatePayload, { merge: true });

      var nowIso = new Date().toISOString();
      setUsers(function(prev) {
        return prev.map(function(u) {
          if (u.id === userId) {
            var patch = { status: newStatus, reviewedAt: nowIso };
            if (newStatus === "approved" && !u.approvedAt) {
              patch.approvedAt = nowIso;
            }
            return Object.assign({}, u, patch);
          }
          return u;
        });
      });
      return true;
    } catch (e) {
      alert("حدث خطأ أثناء تعديل حالة الحساب: " + e.message);
      return false;
    }
  };

  var handleApproveAndNotify = async function(user) {
    if (!user || !window.db) return;
    var waData = buildApprovalWhatsappData(user);
    var waWin = null;
    if (waData && waData.url) {
      try {
        waWin = window.open("", "_blank");
      } catch (e) {
        waWin = null;
      }
    }

    setApprovingUserId(user.id);
    var ok = await handleUpdateStatus(user.id, "approved");
    setApprovingUserId(null);

    if (!ok) {
      if (waWin && !waWin.closed) {
        try { waWin.close(); } catch (e) {}
      }
      return;
    }

    if (waData) {
      setApprovalSuccessData(waData);
      if (waData.url) {
        if (waWin && !waWin.closed) {
          try {
            waWin.location.href = waData.url;
          } catch (e) {
            window.open(waData.url, "_blank", "noopener,noreferrer");
          }
        } else {
          window.open(waData.url, "_blank", "noopener,noreferrer");
        }
      }
    }
  };

  var handleDeleteUser = async function(userId, userName) {
    if (!confirm("هل أنت متأكد من حذف حساب '" + userName + "' نهائياً من النظام؟")) return;
    if (!window.db) return;
    try {
      await window.db.collection("users").doc(userId).delete();
      setUsers(users.filter(function(u) { return u.id !== userId; }));
    } catch (e) {
      alert("حدث خطأ أثناء حذف الحساب: " + e.message);
    }
  };

  // توليد كلمة مرور سهلة التذكر لكبار السن والدارسين
  var generateEasyPassword = function() {
    var words = ["Study", "Hope", "Peace", "Light", "Faith", "Blessing"];
    var word = words[Math.floor(Math.random() * words.length)];
    var num = Math.floor(1000 + Math.random() * 9000);
    return word + "@" + num;
  };

  // فتح نافذة إعادة التعيين الآمنة بدون إظهار كلمة المرور القديمة إطلاقاً
  var handleOpenResetModal = function(user) {
    setResetModalUser(user);
    setResetNewPassword(generateEasyPassword());
    setResetSuccessData(null);
    setResetEmailStatus("");
  };

  // تأكيد وتطبيق كلمة المرور الجديدة في قاعدة البيانات
  var handleConfirmResetPassword = async function(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!resetModalUser || !resetNewPassword.trim()) return;
    if (resetNewPassword.trim().length < 4) {
      alert("كلمة المرور يجب ألا تقل عن 4 خانات.");
      return;
    }
    if (!window.db) return;
    setIsResettingPassword(true);
    try {
      var passToSave = resetNewPassword.trim();
      await window.db.collection("users").doc(resetModalUser.id).update({
        password: passToSave,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      setUsers(users.map(function(u) {
        if (u.id === resetModalUser.id) {
          return Object.assign({}, u, { password: passToSave });
        }
        return u;
      }));

      setResetSuccessData({
        user: resetModalUser,
        newPass: passToSave
      });
    } catch (e) {
      alert("حدث خطأ أثناء تعديل كلمة المرور: " + (e.message || e));
    } finally {
      setIsResettingPassword(false);
    }
  };

  // إرسال إشعار تجريبي مخصص لدارس محدد
  var [sendingNotifUserId, setSendingNotifUserId] = React.useState(null);
  var handleSendTestNotifToUser = async function(user) {
    if (!user) return;
    var hasPush = !!(user.pushSubscription || (user.pushSubscriptions && user.pushSubscriptions.length > 0));
    var confirmSend = confirm(hasPush
      ? ("هل تريد إرسال إشعار تجريبي فوري لموبايل الدارس '" + (user.fullName || user.email) + "'؟\n\n🔔 تنبيه: هذا الدارس مفعل للإشعارات وسيهتز هاتفه فوراً حتى وإن كانت الشاشة مقفلة.")
      : ("تنبيه: الدارس '" + (user.fullName || user.email) + "' لم يقم بتفعيل الإشعارات على هاتفه بعد (🔕 بدون إشعارات)!\n\nهل ترغب في تسجيل الإشعار له في حسابه بالمنصة ليراه فور تسجيل دخوله؟")
    );
    if (!confirmSend) return;

    setSendingNotifUserId(user.id);
    try {
      if (window.NotificationService && typeof window.NotificationService.sendDirectUserNotification === "function") {
        await window.NotificationService.sendDirectUserNotification(
          user,
          "🔔 إشعار تجريبي: مرحباً " + (user.fullName || "يا دارس"),
          "مرحباً بك في منصة دراسة المشورة! هذا إشعار تجريبي خاص بك للتأكد من وصول التنبيهات والرنين."
        );
        alert("✅ تم إرسال الإشعار التجريبي بنجاح إلى: " + (user.fullName || user.email) + "\n\nسيظهر على جهازه فور اتصاله بالمنصة دون إزعاج باقي الدارسين.");
      }
    } catch(err) {
      alert("حدث خطأ أثناء إرسال الإشعار: " + (err.message || err));
    } finally {
      setSendingNotifUserId(null);
    }
  };

  // إرسال رابط إعادة التعيين عبر البريد الإلكتروني
  var handleSendEmailReset = async function() {
    if (!resetModalUser || !resetModalUser.email) return;
    setIsSendingResetEmail(true);
    setResetEmailStatus("");
    try {
      if (window.firebase && window.firebase.auth) {
        await window.firebase.auth().sendPasswordResetEmail(resetModalUser.email.trim());
        setResetEmailStatus("✅ تم إرسال رابط إعادة التعيين بنجاح إلى إيميل الدارس: " + resetModalUser.email);
      } else {
        throw new Error("خدمة البريد غير مهيأة.");
      }
    } catch (e) {
      setResetEmailStatus("ℹ️ تنبيه: " + (e.message || "تعذر إرسال البريد التلقائي") + ". يمكنك تعيين كلمة المرور فوراً من الخيار أعلاه وإرسالها له بالواتساب.");
    } finally {
      setIsSendingResetEmail(false);
    }
  };

  // إنشاء حساب دارس معتمد يدوياً بواسطة المشرف
  var handleCreateManualUser = async function(e) {
    e.preventDefault();
    if (!window.db) return;
    setIsSavingManual(true);
    try {
      var cleanEmail = manualEmail.trim().toLowerCase();
      var cleanDocId = "user_" + cleanEmail.replace(/[^a-zA-Z0-9]/g, "_");
      var normalizedManualPhone = manualWhatsapp.trim();
      if (normalizedManualPhone && typeof utils.validateAndNormalizePhone === "function") {
        var manualPhoneRes = utils.validateAndNormalizePhone(normalizedManualPhone, manualPhoneCountryCode, manualCustomCountryCode, {
          allowEmpty: true,
          throwOnError: true
        });
        normalizedManualPhone = manualPhoneRes.normalized;
      }

      var nowIso = new Date().toISOString();
      var newUserData = {
        id: cleanDocId,
        fullName: manualFullName.trim(),
        email: cleanEmail,
        password: manualPassword.trim() || "123456",
        phone: normalizedManualPhone,
        whatsapp: normalizedManualPhone,
        studyType: manualStudyType,
        studyYear: manualStudyYear,
        church: manualChurch.trim() || "غير محدد",
        diocese: manualDiocese.trim() || "غير محدد",
        governorate: manualGov,
        role: "student",
        status: "approved", // معتمد فوراً بواسطة المشرف
        createdByAdmin: true,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        approvedAt: firebase.firestore.FieldValue.serverTimestamp(),
        reviewedAt: firebase.firestore.FieldValue.serverTimestamp()
      };

      await window.db.collection("users").doc(cleanDocId).set(newUserData, { merge: true });

      var localUserCopy = Object.assign({}, newUserData, {
        createdAt: nowIso,
        approvedAt: nowIso,
        reviewedAt: nowIso
      });
      setUsers([localUserCopy].concat(users));
      alert("تم إنشاء حساب الدارس وتفعيله بنجاح! يمكنه تسجيل الدخول فوراً بالبريد وكلمة المرور.");
      setShowManualAddModal(false);
      setManualFullName("");
      setManualEmail("");
      setManualPassword("");
      setManualPhoneCountryCode("20");
      setManualCustomCountryCode("");
      setManualWhatsapp("");
      setManualChurch("");
      setManualDiocese("");
    } catch (err) {
      alert("خطأ: " + err.message);
    } finally {
      setIsSavingManual(false);
    }
  };

  var pendingUsers = users.filter(function(u) { return getEffectiveStatus(u) === "pending"; });
  var approvedUsers = users.filter(function(u) { return getEffectiveStatus(u) === "approved" && u.role !== "admin"; });
  var adminUsers = users.filter(function(u) { return u.role === "admin"; });
  var suspendedUsers = users.filter(function(u) { return getEffectiveStatus(u) === "suspended"; });
  var rejectedUsers = users.filter(function(u) { return getEffectiveStatus(u) === "rejected"; });

  // حساب الدارسين النشطين والمتواجدين الآن (خلال آخر 7 دقائق لتوافق نبض الـ 5 دقائق)
  var onlineUsers = approvedUsers.filter(function(u) {
    var parseDate = window.APP_UTILS && window.APP_UTILS.parseTimestampDate;
    var lastActiveDate = parseDate
      ? (parseDate(u.lastActiveAt) || parseDate(u.lastActiveClient) || parseDate(u.lastLoginAt))
      : null;
    if (!lastActiveDate) return false;
    var diffMs = Date.now() - lastActiveDate.getTime();
    return diffMs <= 7 * 60 * 1000;
  });

  // فحص اشتراك المستخدم في الإشعارات الفورية على الهاتف (على الدارسين المعتمدين فقط لتطابق الأرقام)
  var isPushEnabled = function(u) {
    if (!u) return false;
    if (u.pushSubscription && ((typeof u.pushSubscription === "string" && u.pushSubscription.indexOf("endpoint") !== -1) || (typeof u.pushSubscription === "object" && u.pushSubscription.endpoint))) return true;
    if (u.pushSubscriptions && Array.isArray(u.pushSubscriptions) && u.pushSubscriptions.length > 0) return true;
    return false;
  };
  var usersWithPush = approvedUsers.filter(isPushEnabled);
  var usersWithoutPush = approvedUsers.filter(function(u) { return !isPushEnabled(u); });
  var incompletePhoneUsers = users.filter(function(u) {
    return u.role !== "admin" && typeof utils.getPhoneCompletenessStatus === "function" && !utils.getPhoneCompletenessStatus(u).isComplete;
  });

  var filteredUsers = users.filter(function(u) {
    if (activeFilter === "incomplete_phone") {
      return u.role !== "admin" && typeof utils.getPhoneCompletenessStatus === "function" && !utils.getPhoneCompletenessStatus(u).isComplete;
    }
    if (activeFilter === "notifications_on" && (u.status !== "approved" || u.role === "admin" || !isPushEnabled(u))) return false;
    if (activeFilter === "notifications_off" && (u.status !== "approved" || u.role === "admin" || isPushEnabled(u))) return false;
    if (activeFilter === "online") {
      return onlineUsers.some(function(ou) { return ou.id === u.id; });
    }
    if (activeFilter === "pending" && getEffectiveStatus(u) !== "pending") return false;
    if (activeFilter === "approved" && (getEffectiveStatus(u) !== "approved" || u.role === "admin")) return false;
    if (activeFilter === "suspended" && getEffectiveStatus(u) !== "suspended") return false;
    if (activeFilter === "rejected" && getEffectiveStatus(u) !== "rejected") return false;
    
    if (searchQuery.trim()) {
      var q = searchQuery.trim().toLowerCase();
      var matchName = (u.fullName || "").toLowerCase().indexOf(q) !== -1;
      var matchEmail = (u.email || "").toLowerCase().indexOf(q) !== -1;
      var matchPhone = ((u.whatsapp || u.phone) || "").toLowerCase().indexOf(q) !== -1;
      var matchChurch = (u.church || "").toLowerCase().indexOf(q) !== -1;
      var matchDiocese = (u.diocese || "").toLowerCase().indexOf(q) !== -1;
      var matchGov = (u.governorate || "").toLowerCase().indexOf(q) !== -1;
      return matchName || matchEmail || matchPhone || matchChurch || matchDiocese || matchGov;
    }
    return true;
  }).slice().sort(function(a, b) {
    var getMeta = window.APP_UTILS && window.APP_UTILS.getUserMembershipDates
      ? function(u) { return window.APP_UTILS.getUserMembershipDates(u); }
      : function() { return { joinTimestampMs: 0, registeredTimestampMs: 0, approvedTimestampMs: 0 }; };
    var mA = getMeta(a);
    var mB = getMeta(b);
    if (approvalSortBy === "oldest") {
      var tA = mA.joinTimestampMs || Number.MAX_SAFE_INTEGER;
      var tB = mB.joinTimestampMs || Number.MAX_SAFE_INTEGER;
      return tA - tB;
    }
    if (approvalSortBy === "approved_recent") {
      var apA = mA.approvedTimestampMs || mA.registeredTimestampMs || 0;
      var apB = mB.approvedTimestampMs || mB.registeredTimestampMs || 0;
      return apB - apA;
    }
    return (mB.registeredTimestampMs || 0) - (mA.registeredTimestampMs || 0);
  });

  if (!currentUser || currentUser.role !== "admin") {
    return React.createElement(
      "div",
      { className: "p-12 text-center text-slate-500 space-y-3" },
      React.createElement("div", { className: "text-4xl" }, "🔒"),
      React.createElement("h3", { className: "text-base font-bold text-slate-800 dark:text-white" }, "هذه الصفحة مخصصة لمشرف المنصة فقط"),
      React.createElement("p", { className: "text-xs text-slate-400" }, "ليس لديك الصلاحيات الكافية لإدارة حسابات الدارسين.")
    );
  }

  return React.createElement(
    "div",
    { className: "space-y-6 pb-12 animate-in fade-in duration-300" },

    // ترويسة الصفحة والملخص
    React.createElement(
      "div",
      { className: "bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4" },
      React.createElement(
        "div",
        null,
        React.createElement("div", { className: "flex items-center gap-2" },
          React.createElement("h2", { className: "text-lg font-bold text-slate-900 dark:text-white" }, "إدارة طلبات الانضمام واعتماد الدارسين"),
          pendingUsers.length > 0 && React.createElement("span", { className: "bg-rose-500 text-white text-[11px] font-black px-2.5 py-0.5 rounded-full animate-pulse" },
            pendingUsers.length + " بانتظارك"
          )
        ),
        React.createElement("p", { className: "text-xs text-slate-500 dark:text-slate-400 mt-1" },
          "مراجعة بيانات الدارسين وكنائسهم وأبرشياتهم أو تفعيل حسابات فورية"
        )
      ),
      React.createElement(
        "div",
        { className: "flex items-center gap-2 flex-wrap" },
        React.createElement("button", {
          onClick: function() {
            setApprovalSuccessData(buildApprovalWhatsappData({
              fullName: "دارس تجريبي",
              email: "student@example.com",
              phone: "01012345678",
              password: "Hope@2026"
            }));
          },
          title: "معاينة رسالة التفعيل والصورة الإرشادية بدون تعديل أي حساب",
          className: "text-xs px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold transition-all flex items-center gap-1.5"
        },
          React.createElement("span", null, "🖼️"),
          React.createElement("span", null, "معاينة رسالة التفعيل")
        ),
        React.createElement("button", {
          onClick: function() { setShowManualAddModal(true); },
          className: "text-xs px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white font-bold hover:bg-slate-800 transition-all flex items-center gap-1.5 shadow-xs"
        },
          React.createElement("span", null, "➕"),
          React.createElement("span", null, "إضافة دارس معتمد فوراً")
        ),
        React.createElement("button", {
          onClick: fetchUsers,
          className: "text-xs px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold transition-all"
        }, "🔄")
      )
    ),

    // التبويبات الرئيسية: إدارة الطلبات مقابل سجل التتبع والدخول
    React.createElement(
      "div",
      { className: "grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3" },
      React.createElement(
        "button",
        {
          onClick: function() { setMainTab("approval"); },
          className: "px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center sm:justify-start gap-1.5 min-w-0 " +
            (mainTab === "approval"
              ? "bg-slate-900 text-white dark:bg-emerald-600 shadow-sm"
              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800")
        },
        React.createElement("span", null, "👥"),
        React.createElement("span", null, "طلبات واعتماد الدارسين"),
        pendingUsers.length > 0 && React.createElement("span", { className: "bg-rose-500 text-white text-[10px] px-2 py-0.5 rounded-full font-black" }, pendingUsers.length)
      ),
      React.createElement(
        "button",
        {
          onClick: function() { setMainTab("analytics"); },
          className: "px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center sm:justify-start gap-1.5 min-w-0 " +
            (mainTab === "analytics"
              ? "bg-slate-900 text-white dark:bg-emerald-600 shadow-sm"
              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800")
        },
        React.createElement("span", null, "📊"),
        React.createElement("span", null, "تحليلات وإحصائيات المذاكرة"),
        approvedUsers.length > 0 && React.createElement("span", { className: "bg-indigo-500 text-white text-[10px] px-2 py-0.5 rounded-full font-bold" }, approvedUsers.length)
      ),
      React.createElement(
        "button",
        {
          onClick: function() { setMainTab("tracking"); },
          className: "px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center sm:justify-start gap-1.5 min-w-0 " +
            (mainTab === "tracking"
              ? "bg-slate-900 text-white dark:bg-emerald-600 shadow-sm"
              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800")
        },
        React.createElement("span", null, "🌍"),
        React.createElement("span", null, "سجل الدخول الجغرافي"),
        loginLogs.length > 0 && React.createElement("span", { className: "bg-emerald-500 text-white text-[10px] px-2 py-0.5 rounded-full font-bold" }, loginLogs.length)
      ),
      // زر التواجد الحي المباشر
      React.createElement(
        "button",
        {
          onClick: function() { setMainTab("approval"); setActiveFilter("online"); },
          className: "px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center sm:justify-start gap-1.5 min-w-0 " +
            (mainTab === "approval" && activeFilter === "online"
              ? "bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-400/40"
              : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100")
        },
        React.createElement("span", { className: "w-2 h-2 rounded-full bg-emerald-500 animate-ping inline-block" }),
        React.createElement("span", null, "النشطون الآن"),
        React.createElement("span", { className: "bg-emerald-700 text-white dark:bg-emerald-500 text-[10px] px-2 py-0.5 rounded-full font-black" }, onlineUsers.length)
      )
    ),

    // ==========================================
    // القسم الأول: طلبات الدارسين والاعتماد
    // ==========================================
    mainTab === "approval" && React.createElement(
      React.Fragment,
      null,

      // إحصائيات سريعة للطلبات والتواجد الحي
      React.createElement(
        "div",
        { className: "grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3" },
        // بطاقة النشطين الآن
        React.createElement(
          "button",
          {
            onClick: function() { setActiveFilter("online"); },
            className: "p-4 rounded-2xl border text-right transition-all " +
              (activeFilter === "online"
                ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-800 dark:text-emerald-200 ring-2 ring-emerald-500/30"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-300")
          },
          React.createElement("div", { className: "flex items-center justify-between" },
            React.createElement("span", { className: "text-xs text-emerald-700 dark:text-emerald-400 block font-bold" }, "النشطون الآن 🟢"),
            onlineUsers.length > 0 && React.createElement("span", { className: "w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" })
          ),
          React.createElement("span", { className: "text-2xl font-black text-emerald-600 dark:text-emerald-400 block mt-1" }, onlineUsers.length)
        ),
        React.createElement(
          "button",
          {
            onClick: function() { setActiveFilter("pending"); },
            className: "p-4 rounded-2xl border text-right transition-all " +
              (activeFilter === "pending"
                ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300 ring-2 ring-amber-500/20"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-amber-300")
          },
          React.createElement("span", { className: "text-xs text-slate-500 block font-semibold" }, "بانتظار الموافقة"),
          React.createElement("span", { className: "text-2xl font-black text-amber-600 block mt-1" }, pendingUsers.length)
        ),
        React.createElement(
          "button",
          {
            onClick: function() { setActiveFilter("approved"); },
            className: "p-4 rounded-2xl border text-right transition-all " +
              (activeFilter === "approved"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/20"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-300")
          },
          React.createElement("span", { className: "text-xs text-slate-500 block font-semibold" }, "الدارسون المعتمدون"),
          React.createElement("span", { className: "text-2xl font-black text-emerald-600 block mt-1" }, approvedUsers.length)
        ),
        React.createElement(
          "button",
          {
            onClick: function() { setActiveFilter("suspended"); },
            className: "p-4 rounded-2xl border text-right transition-all " +
              (activeFilter === "suspended"
                ? "bg-orange-500/10 border-orange-500/30 text-orange-700 dark:text-orange-300 ring-2 ring-orange-500/20"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-orange-300")
          },
          React.createElement("span", { className: "text-xs text-slate-500 block font-semibold" }, "معلق مؤقتاً ⏸"),
          React.createElement("span", { className: "text-2xl font-black text-orange-600 block mt-1" }, suspendedUsers.length)
        ),
        React.createElement(
          "button",
          {
            onClick: function() { setActiveFilter("rejected"); },
            className: "p-4 rounded-2xl border text-right transition-all " +
              (activeFilter === "rejected"
                ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300 ring-2 ring-rose-500/20"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-rose-300")
          },
          React.createElement("span", { className: "text-xs text-slate-500 block font-semibold" }, "المرفوضون ✕"),
          React.createElement("span", { className: "text-2xl font-black text-rose-600 block mt-1" }, rejectedUsers.length)
        ),
        React.createElement(
          "button",
          {
            onClick: function() { setActiveFilter(activeFilter === "notifications_on" ? "all" : "notifications_on"); },
            className: "p-4 rounded-2xl border text-right transition-all " +
              (activeFilter === "notifications_on"
                ? "bg-teal-500/15 border-teal-500/50 text-teal-800 dark:text-teal-200 ring-2 ring-teal-500/30"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-teal-300")
          },
          React.createElement("div", { className: "flex items-center justify-between" },
            React.createElement("span", { className: "text-xs text-teal-700 dark:text-teal-400 block font-bold" }, "إشعارات مفعلة 🔔"),
            React.createElement("span", { className: "text-[10px] text-teal-600 font-bold" }, "✓")
          ),
          React.createElement("span", { className: "text-2xl font-black text-teal-600 dark:text-teal-400 block mt-1" }, usersWithPush.length)
        ),
        React.createElement(
          "button",
          {
            onClick: function() { setActiveFilter(activeFilter === "notifications_off" ? "all" : "notifications_off"); },
            className: "p-4 rounded-2xl border text-right transition-all " +
              (activeFilter === "notifications_off"
                ? "bg-slate-200/60 dark:bg-slate-800 border-slate-400 text-slate-800 dark:text-slate-200 ring-2 ring-slate-400/30"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-400")
          },
          React.createElement("div", { className: "flex items-center justify-between" },
            React.createElement("span", { className: "text-xs text-slate-500 dark:text-slate-400 block font-bold" }, "بدون إشعارات 🔕"),
            React.createElement("span", { className: "text-[10px] text-slate-400 font-bold" }, "✕")
          ),
          React.createElement("span", { className: "text-2xl font-black text-slate-500 dark:text-slate-400 block mt-1" }, usersWithoutPush.length)
        )
      )
    ),

    // شريط البحث والفلترة وقائمة الدارسين (تتبع تبويب الطلبات والاعتماد)
    mainTab === "approval" && React.createElement(
      React.Fragment,
      null,
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-2xs" },
        React.createElement(
          "div",
          { className: "flex items-center gap-3 flex-1" },
          React.createElement("span", { className: "text-slate-400 text-sm" }, "🔍"),
          React.createElement("input", {
            type: "text",
            value: searchQuery,
            onChange: function(e) { setSearchQuery(e.target.value); },
            placeholder: "بحث باسم الدارس، الكنيسة، الإيبارشية، المحافظة، أو الإيميل...",
            className: "flex-1 bg-transparent border-none text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
          }),
          searchQuery && React.createElement(
            "button",
            { onClick: function() { setSearchQuery(""); }, className: "text-xs text-slate-400 hover:text-slate-600 px-2" },
            "مسح"
          )
        ),
        React.createElement(
          "div",
          { className: "flex items-center gap-1.5 flex-wrap border-t md:border-t-0 md:border-r border-slate-100 dark:border-slate-800 pt-2.5 md:pt-0 md:pr-3" },
          React.createElement("span", { className: "text-[11px] text-slate-400 font-bold ml-1" }, "ترتيب:"),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setApprovalSortBy("recent"); },
              className: "px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all " +
                (approvalSortBy === "recent" ? "bg-slate-900 text-white dark:bg-emerald-600 shadow-2xs" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200")
            },
            "🆕 الأحدث تسجيلاً"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setApprovalSortBy("approved_recent"); },
              className: "px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all " +
                (approvalSortBy === "approved_recent" ? "bg-emerald-600 text-white shadow-2xs" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200")
            },
            "✅ الأحدث موافقة"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setApprovalSortBy("oldest"); },
              className: "px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all " +
                (approvalSortBy === "oldest" ? "bg-indigo-600 text-white shadow-2xs" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200")
            },
            "📅 الأقدم التحاقاً"
          ),
          incompletePhoneUsers.length > 0 && React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setActiveFilter(activeFilter === "incomplete_phone" ? "all" : "incomplete_phone"); },
              className: "px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all " +
                (activeFilter === "incomplete_phone"
                  ? "bg-amber-600 text-white shadow-2xs ring-2 ring-amber-400/40"
                  : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 hover:bg-amber-100")
            },
            "⚠️ أرقام ناقصة (" + incompletePhoneUsers.length + ")"
          )
        )
      ),

      isLoading ? React.createElement(
        "div",
        { className: "p-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2" },
        React.createElement("span", { className: "animate-spin text-base" }, "⏳"),
        "جاري تحميل قائمة المستخدمين من السحابة..."
      ) : filteredUsers.length === 0 ? React.createElement(
        "div",
        { className: "p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-2 text-slate-400 text-xs" },
        React.createElement("div", { className: "text-3xl" }, "📭"),
        React.createElement("p", null, "لا توجد نتائج مطابقة في هذا القسم.")
      ) : React.createElement(
        "div",
        { className: "space-y-3" },
        filteredUsers.map(function(u) {
          var effectiveStatus = getEffectiveStatus(u);
          var isPending = effectiveStatus === "pending";
          var isApproved = effectiveStatus === "approved";
          var isSuspended = effectiveStatus === "suspended";
          var isRejected = effectiveStatus === "rejected";
          var membership = window.APP_UTILS && window.APP_UTILS.getUserMembershipDates
            ? window.APP_UTILS.getUserMembershipDates(u)
            : { registeredText: "", approvedText: "", tenureText: "", registeredTimestampMs: 0 };
          var waitingDays = membership.registeredTimestampMs
            ? Math.max(0, Math.floor((Date.now() - membership.registeredTimestampMs) / 86400000))
            : 0;

          return React.createElement(
            "div",
            {
              key: u.id,
              className: "bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border transition-all shadow-xs space-y-3 " +
                (isPending
                  ? "border-amber-300 dark:border-amber-500/40 bg-amber-50/20 dark:bg-amber-950/10"
                  : isApproved
                    ? "border-slate-200 dark:border-slate-800"
                    : isSuspended
                      ? "border-orange-200 dark:border-orange-900/40 bg-orange-50/20 dark:bg-orange-950/10"
                      : "border-rose-200 dark:border-rose-900/40 opacity-75")
            },
            React.createElement(
              "div",
              { className: "flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3" },
              React.createElement(
                "div",
                { className: "space-y-1" },
                React.createElement("div", { className: "flex items-center gap-2 flex-wrap" },
                  React.createElement("h4", { className: "text-sm font-bold text-slate-900 dark:text-white" }, u.fullName),
                  React.createElement("span", {
                    className: "text-[10px] font-black px-2.5 py-0.5 rounded-full " +
                      (isPending
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300 animate-pulse"
                        : isApproved
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"
                          : isSuspended
                            ? "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300"
                            : "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300")
                  }, isPending ? "⏳ بانتظار الاعتماد" : isApproved ? "✓ معتمد ونشط" : isSuspended ? "⏸ معلق مؤقتاً" : "✕ مرفوض"),
                  isPending && membership.tenureText && React.createElement(
                    "span",
                    {
                      title: membership.registeredText ? ("تاريخ التسجيل: " + membership.registeredText) : "",
                      className: "text-[10px] font-bold px-2.5 py-0.5 rounded-full border " +
                        (waitingDays >= 3
                          ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800/60"
                          : "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800/60")
                    },
                    "🕒 بانتظارك " + membership.tenureText
                  ),
                  u.studyType && React.createElement("span", { className: "text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold px-2 py-0.5 rounded-md" },
                    u.studyType === "أكاديمي" ? "🎓 أكاديمي" : "📖 ثقافي"
                  ),
                  React.createElement(
                    "span",
                    {
                      className: "inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full " +
                        (isPushEnabled(u)
                          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
                          : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700"),
                      title: isPushEnabled(u)
                        ? ("الإشعارات الفورية مفعلة على الهاتف" + (u.lastDevice ? (" • " + u.lastDevice) : ""))
                        : "الإشعارات الفورية غير مفعلة على الهاتف"
                    },
                    React.createElement("span", { className: "text-xs" }, isPushEnabled(u) ? "🔔" : "🔕"),
                    React.createElement("span", null, isPushEnabled(u) ? "إشعارات مفعلة" : "بدون إشعارات")
                  ),
                  u.studyYear && React.createElement("span", { className: "text-[10px] bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold px-2 py-0.5 rounded-md" },
                    u.studyYear
                  )
                ),
                React.createElement("div", { className: "text-xs text-slate-500 dark:text-slate-400 leading-relaxed space-y-1.5" },
                  React.createElement("p", null,
                    "كنيسة: " + (u.church || "—") +
                    " • إيبارشية: " + (u.diocese || "—") +
                    " • محافظة: " + (u.governorate || "—") +
                    " • البريد: " + (u.email || "—")
                  ),
                  (function() {
                    var rawUPhone = u.whatsapp || u.phone || "";
                    var waDigits = formatWhatsappNumber(rawUPhone, u.governorate);
                    var phoneStatus = (typeof utils.getPhoneCompletenessStatus === "function")
                      ? utils.getPhoneCompletenessStatus(u)
                      : { isComplete: Boolean(rawUPhone) };
                    return React.createElement(
                      "div",
                      { className: "flex items-center gap-2 flex-wrap pt-0.5" },
                      rawUPhone && waDigits && React.createElement(
                        "a",
                        {
                          href: "https://wa.me/" + waDigits,
                          target: "_blank",
                          rel: "noopener noreferrer",
                          title: "فتح محادثة واتساب مباشرة مع الدارس",
                          className: "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 font-bold text-xs border border-emerald-300 dark:border-emerald-800/60 transition-all shadow-2xs hover:scale-105 active:scale-95"
                        },
                        React.createElement("span", null, "💬"),
                        React.createElement("span", null, "مراسلة واتساب:"),
                        React.createElement("span", { dir: "ltr", className: "underline font-mono" }, rawUPhone)
                      ),
                      !phoneStatus.isComplete && React.createElement(
                        "button",
                        {
                          type: "button",
                          onClick: function() { handleOpenEditModal(u); },
                          title: phoneStatus.reason || "الرقم غير مكتمل",
                          className: "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 font-bold text-[11px] transition-colors cursor-pointer"
                        },
                        React.createElement("span", null, "⚠️"),
                        React.createElement("span", null, phoneStatus.isMissing ? "بدون رقم — إضافة" : "رقم ناقص — استكمال ✏️")
                      )
                    );
                  })()
                )
              ),

              React.createElement(
                "div",
                { className: "flex flex-wrap items-center justify-end sm:justify-start gap-2 w-full sm:w-auto" },
                (isPending || isRejected) && React.createElement(
                  "button",
                  {
                    onClick: function() { handleApproveAndNotify(u); },
                    disabled: approvingUserId === u.id,
                    className: "px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all active:scale-95 disabled:opacity-50 flex items-center gap-1.5"
                  },
                  React.createElement("span", null, "✓"),
                  React.createElement("span", null, approvingUserId === u.id ? "جاري الاعتماد..." : "قبول واعتماد")
                ),
                isPending && React.createElement(
                  "button",
                  {
                    onClick: function() { handleUpdateStatus(u.id, "rejected"); },
                    className: "px-3 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-bold text-xs transition-all active:scale-95"
                  },
                  "رفض"
                ),
                isApproved && React.createElement(
                  "button",
                  {
                    onClick: function() {
                      if (confirm("هل تريد تعليق حساب الدارس '" + u.fullName + "' ومنعه من الدخول؟")) {
                        handleUpdateStatus(u.id, "suspended");
                      }
                    },
                    className: "text-xs text-orange-600 hover:text-orange-700 hover:bg-orange-50 dark:hover:bg-orange-950/40 px-2.5 py-1.5 rounded-lg font-semibold transition-colors"
                  },
                  "تعليق الحساب ⏸"
                ),
                isSuspended && React.createElement(
                  "button",
                  {
                    onClick: function() { handleUpdateStatus(u.id, "approved"); },
                    className: "text-xs text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 px-2.5 py-1.5 rounded-lg font-bold transition-colors"
                  },
                  "إعادة التفعيل ✓"
                ),
                isApproved && React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { handleOpenResendWelcome(u); },
                    title: "إعادة إرسال رسالة الترحيب الأولى والصورة الإرشادية عبر واتساب",
                    className: "text-xs text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40 px-2.5 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1.5 shadow-2xs border border-emerald-200/80 dark:border-emerald-900/50 cursor-pointer"
                  },
                  React.createElement("span", null, "📩"),
                  React.createElement("span", null, "إعادة إرسال الترحيب")
                ),
                React.createElement(
                  "button",
                  {
                    onClick: function() { handleSendTestNotifToUser(u); },
                    disabled: sendingNotifUserId === u.id,
                    title: "إرسال إشعار تجريبي خاص لهذا الدارس فقط للتأكد من وصول الإشعارات له دون إزعاج باقي الدارسين",
                    className: "text-xs text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 px-2.5 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1.5 shadow-2xs border border-blue-200/60 dark:border-blue-900/40 disabled:opacity-50"
                  },
                  React.createElement("span", null, "🔔"),
                  React.createElement("span", null, sendingNotifUserId === u.id ? "جاري الإرسال..." : "إشعار تجريبي")
                ),
                React.createElement(
                  "button",
                  {
                    onClick: function() { handleOpenEditModal(u); },
                    title: "تعديل بيانات الدارس الشخصية ورقم هاتفه",
                    className: "text-xs text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/40 px-2.5 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1.5 shadow-2xs border border-indigo-200/60 dark:border-indigo-900/40"
                  },
                  React.createElement("span", null, "✏️"),
                  React.createElement("span", null, "تعديل البيانات")
                ),
                React.createElement(
                  "button",
                  {
                    onClick: function() { handleOpenResetModal(u); },
                    title: "إعادة تعيين كلمة المرور لمساعدة الدارس",
                    className: "text-xs text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 px-2.5 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1.5 shadow-2xs border border-amber-200/60 dark:border-amber-900/40"
                  },
                  React.createElement("span", null, "🔄"),
                  React.createElement("span", null, "إعادة تعيين كلمة المرور")
                ),
                React.createElement(
                  "button",
                  {
                    onClick: function() { handleDeleteUser(u.id, u.fullName); },
                    title: "حذف نهائي",
                    className: "text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  },
                  "🗑️"
                )
              )
            ),

            (function() {
              var parseDate = window.APP_UTILS && window.APP_UTILS.parseTimestampDate;
              var lastLoginDate = parseDate ? parseDate(u.lastLoginAt) : null;

              var isOnlineNow = false;
              var lastSeenStr = "لم يسجل دخول بعد";
              if (lastLoginDate && !isNaN(lastLoginDate.getTime())) {
                var diffMs = Date.now() - lastLoginDate.getTime();
                var diffMins = Math.floor(diffMs / 60000);
                var diffHours = Math.floor(diffMins / 60);
                var diffDays = Math.floor(diffHours / 24);

                // يعتبر متصلاً الآن إذا كان آخر دخول له خلال الـ 15 دقيقة الماضية
                if (diffMins < 15) {
                  isOnlineNow = true;
                  lastSeenStr = "متواجد الآن 🟢";
                } else if (diffMins < 60) {
                  lastSeenStr = "منذ " + diffMins + " دقيقة";
                } else if (diffHours < 24) {
                  lastSeenStr = "منذ " + diffHours + " ساعة";
                } else if (diffDays === 1) {
                  lastSeenStr = "أمس";
                } else if (diffDays < 7) {
                  lastSeenStr = "منذ " + diffDays + " أيام";
                } else {
                  lastSeenStr = lastLoginDate.toLocaleDateString("ar-EG");
                }
              }

              return React.createElement(
                "div",
                { className: "flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-400 pt-1.5 gap-2 border-t border-slate-50 dark:border-slate-800/50" },
                React.createElement(
                  "div",
                  { className: "flex items-center gap-2.5 flex-wrap" },
                  // شارة التواجد والنشاط
                  React.createElement(
                    "span",
                    {
                      className: "px-2 py-0.5 rounded-md font-bold flex items-center gap-1.5 " +
                        (isOnlineNow
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                          : lastLoginDate
                            ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                            : "bg-slate-50 text-slate-400 dark:bg-slate-800/40")
                    },
                    React.createElement("span", { className: "w-2 h-2 rounded-full " + (isOnlineNow ? "bg-emerald-500 animate-ping" : lastLoginDate ? "bg-slate-400" : "bg-slate-300") }),
                    "آخر نشاط: " + lastSeenStr
                  ),
                  (u.totalMinutes > 0 || u.loginCount > 0) && React.createElement(
                    "span",
                    { className: "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 px-2 py-0.5 rounded-md font-bold flex items-center gap-1" },
                    "⏱️ " + (u.totalMinutes ? formatDuration(u.totalMinutes) : "أقل من دقيقة") +
                    " (" + (u.loginCount || 1) + " دخول)"
                  ),
                  u.lastLoginCountry && React.createElement(
                    "span",
                    { className: "text-slate-600 dark:text-slate-300 font-semibold flex items-center gap-1" },
                    "📍 " + u.lastLoginCountry + (u.lastDevice ? " (" + u.lastDevice + ")" : "")
                  ),
                  !isPending && membership.tenureText && React.createElement(
                    "span",
                    {
                      className: "px-2 py-0.5 rounded-md font-bold flex items-center gap-1 " +
                        (isApproved
                          ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300")
                    },
                    isApproved ? "🗓️ في التطبيق: " + membership.tenureText : "⏳ منذ الطلب: " + membership.tenureText
                  ),
                  membership.registeredText && React.createElement(
                    "span",
                    { className: "text-slate-500 dark:text-slate-400 font-medium" },
                    "📅 التسجيل: " + membership.registeredText
                  ),
                  isApproved && membership.approvedText && React.createElement(
                    "span",
                    { className: "text-emerald-700 dark:text-emerald-400 font-semibold" },
                    "✅ الموافقة: " + membership.approvedText
                  )
                ),
                React.createElement("span", { className: "font-mono text-[10px] text-slate-400 self-end sm:self-center" },
                  "معرف: " + u.id
                )
              );
            })()
          );
        })
      )
    ),

    // ==========================================
    // القسم الثاني: تحليلات نشاط وإحصائيات المذاكرة
    // ==========================================
    mainTab === "analytics" && (function() {
      // 1. حساب الإحصائيات التراكمية
      var totalMinutesSum = approvedUsers.reduce(function(acc, u) { return acc + (u.totalMinutes || 0); }, 0);
      var totalVisitsSum = approvedUsers.reduce(function(acc, u) { return acc + (u.loginCount || (u.lastLoginAt ? 1 : 0)); }, 0);
      var activeWithTime = approvedUsers.filter(function(u) { return (u.totalMinutes || 0) > 0 || (u.loginCount || 0) > 0; });
      var avgMinutes = activeWithTime.length > 0 ? Math.round(totalMinutesSum / activeWithTime.length) : 0;

      // 2. فرز وترتيب الدارسين حسب الاختيار
      var parseTs = window.APP_UTILS && window.APP_UTILS.parseTimestampDate
        ? function(v) { return window.APP_UTILS.parseTimestampDate(v); }
        : null;
      var getMembership = window.APP_UTILS && window.APP_UTILS.getUserMembershipDates
        ? function(u) { return window.APP_UTILS.getUserMembershipDates(u); }
        : null;
      var sortedUsers = approvedUsers.slice().sort(function(a, b) {
        if (analyticsSortBy === "minutes") {
          var minA = a.totalMinutes || 0;
          var minB = b.totalMinutes || 0;
          if (minB !== minA) return minB - minA;
          return (b.loginCount || 0) - (a.loginCount || 0);
        } else if (analyticsSortBy === "visits") {
          var vA = a.loginCount || (a.lastLoginAt ? 1 : 0);
          var vB = b.loginCount || (b.lastLoginAt ? 1 : 0);
          if (vB !== vA) return vB - vA;
          return (b.totalMinutes || 0) - (a.totalMinutes || 0);
        } else if (analyticsSortBy === "recent") {
          var dA = parseTs ? (parseTs(a.lastActiveAt) || parseTs(a.lastActiveClient) || parseTs(a.lastLoginAt)) : null;
          var dB = parseTs ? (parseTs(b.lastActiveAt) || parseTs(b.lastActiveClient) || parseTs(b.lastLoginAt)) : null;
          return (dB ? dB.getTime() : 0) - (dA ? dA.getTime() : 0);
        } else if (analyticsSortBy === "oldest_joined") {
          var jA = getMembership ? (getMembership(a).joinTimestampMs || Number.MAX_SAFE_INTEGER) : 0;
          var jB = getMembership ? (getMembership(b).joinTimestampMs || Number.MAX_SAFE_INTEGER) : 0;
          return jA - jB;
        } else if (analyticsSortBy === "newest_joined") {
          var nA = getMembership ? (getMembership(a).joinTimestampMs || 0) : 0;
          var nB = getMembership ? (getMembership(b).joinTimestampMs || 0) : 0;
          return nB - nA;
        } else if (analyticsSortBy === "name") {
          return (a.fullName || "").localeCompare(b.fullName || "", "ar");
        }
        return 0;
      });

      // 3. تطبيق الفلترة (بحث)
      var displayUsers = sortedUsers.filter(function(u) {
        if (analyticsSearchQuery.trim()) {
          var q = analyticsSearchQuery.trim().toLowerCase();
          var mName = (u.fullName || "").toLowerCase().indexOf(q) !== -1;
          var mChurch = (u.church || "").toLowerCase().indexOf(q) !== -1;
          var mDiocese = (u.diocese || "").toLowerCase().indexOf(q) !== -1;
          var mGov = (u.governorate || "").toLowerCase().indexOf(q) !== -1;
          var mEmail = (u.email || "").toLowerCase().indexOf(q) !== -1;
          return mName || mChurch || mDiocese || mGov || mEmail;
        }
        return true;
      });

      var maxMinutes = Math.max.apply(Math, approvedUsers.map(function(u) { return u.totalMinutes || 0; }).concat([1]));

      // أفضل 3 دارسين للوحة الشرف
      var topThree = sortedUsers.filter(function(u) { return (u.totalMinutes || 0) > 0 || (u.loginCount || 0) > 0; }).slice(0, 3);

      return React.createElement(
        "div",
        { className: "space-y-6 animate-in fade-in duration-200" },

        // بطاقات المؤشرات العامة (KPIs)
        React.createElement(
          "div",
          { className: "grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" },
          React.createElement(
            "div",
            { className: "bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-indigo-100 dark:border-indigo-950/60 shadow-xs space-y-1 relative overflow-hidden" },
            React.createElement("div", { className: "flex items-center justify-between text-indigo-600 dark:text-indigo-400" },
              React.createElement("span", { className: "text-xs font-bold" }, "إجمالي ساعات المذاكرة"),
              React.createElement("span", { className: "text-xl" }, "⏱️")
            ),
            React.createElement("span", { className: "text-xl sm:text-2xl font-black text-slate-900 dark:text-white block mt-1" },
              totalMinutesSum >= 60 ? (Math.floor(totalMinutesSum / 60) + " س و " + (totalMinutesSum % 60) + " د") : (totalMinutesSum + " دقيقة")
            ),
            React.createElement("p", { className: "text-[11px] text-slate-400" }, "الوقت التراكمي لكافة الدارسين")
          ),
          React.createElement(
            "div",
            { className: "bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-emerald-100 dark:border-emerald-950/60 shadow-xs space-y-1 relative overflow-hidden" },
            React.createElement("div", { className: "flex items-center justify-between text-emerald-600 dark:text-emerald-400" },
              React.createElement("span", { className: "text-xs font-bold" }, "إجمالي الزيارات والجلسات"),
              React.createElement("span", { className: "text-xl" }, "🔄")
            ),
            React.createElement("span", { className: "text-xl sm:text-2xl font-black text-slate-900 dark:text-white block mt-1" },
              totalVisitsSum + " جلسة"
            ),
            React.createElement("p", { className: "text-[11px] text-slate-400" }, "جلسات دراسية مسجلة")
          ),
          React.createElement(
            "div",
            { className: "bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-emerald-200 dark:border-emerald-900/60 shadow-xs space-y-1 relative overflow-hidden" },
            React.createElement("div", { className: "flex items-center justify-between text-emerald-600 dark:text-emerald-400" },
              React.createElement("span", { className: "text-xs font-bold" }, "المتواجدون الآن 🟢"),
              onlineUsers.length > 0 && React.createElement("span", { className: "w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" })
            ),
            React.createElement("span", { className: "text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 block mt-1" },
              onlineUsers.length + " دارس"
            ),
            React.createElement("p", { className: "text-[11px] text-slate-400" }, "نشطون في هذه اللحظة")
          ),
          React.createElement(
            "div",
            { className: "bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-amber-100 dark:border-amber-950/60 shadow-xs space-y-1 relative overflow-hidden" },
            React.createElement("div", { className: "flex items-center justify-between text-amber-600 dark:text-amber-400" },
              React.createElement("span", { className: "text-xs font-bold" }, "متوسط وقت الدارس"),
              React.createElement("span", { className: "text-xl" }, "📈")
            ),
            React.createElement("span", { className: "text-xl sm:text-2xl font-black text-slate-900 dark:text-white block mt-1" },
              formatDuration(avgMinutes)
            ),
            React.createElement("p", { className: "text-[11px] text-slate-400" }, "لكل دارس نشط بالمنصة")
          )
        ),

        // بطاقة متابعة استخدام المشرف (منفصلة عن متوسطات الدارسين ولوحة الشرف)
        adminUsers.length > 0 && React.createElement(
          "div",
          { className: "bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-purple-200 dark:border-purple-900/60 shadow-xs space-y-3" },
          React.createElement(
            "div",
            { className: "flex items-center justify-between flex-wrap gap-2" },
            React.createElement(
              "div",
              { className: "flex items-center gap-2" },
              React.createElement("span", { className: "text-xl" }, "🛡️"),
              React.createElement(
                "div",
                null,
                React.createElement("h3", { className: "text-sm font-black text-slate-900 dark:text-white" }, "معدل استخدامك كمشرف"),
                React.createElement("p", { className: "text-[11px] text-slate-500 dark:text-slate-400" }, "بياناتك محفوظة وتُحدَّث تلقائياً دون التأثير على متوسطات الدارسين أو لوحة الشرف")
              )
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setMainTab("tracking"); setLogFilterType("admin_only"); },
                className: "px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60 text-xs font-bold transition-colors cursor-pointer"
              },
              "عرض سجل دخولي"
            )
          ),
          adminUsers.map(function(adm) {
            var admLastDate = parseTs
              ? (parseTs(adm.lastActiveAt) || parseTs(adm.lastActiveClient) || parseTs(adm.lastLoginAt))
              : null;
            var admIsOnline = !!(admLastDate && !isNaN(admLastDate.getTime()) && (Date.now() - admLastDate.getTime() <= 7 * 60 * 1000));
            var admLastText = "—";
            if (admLastDate && !isNaN(admLastDate.getTime())) {
              try {
                admLastText = admLastDate.toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
              } catch (eDt) {
                admLastText = admLastDate.toLocaleDateString("ar-EG");
              }
            }
            var admMembership = getMembership ? getMembership(adm) : {};
            return React.createElement(
              "div",
              { key: adm.id, className: "space-y-2.5 pt-2 border-t border-purple-100 dark:border-purple-900/40" },
              React.createElement(
                "div",
                { className: "flex items-center justify-between flex-wrap gap-2 text-xs" },
                React.createElement(
                  "div",
                  { className: "flex items-center gap-2 min-w-0" },
                  React.createElement("span", { className: "font-black text-slate-900 dark:text-white truncate" }, adm.fullName || "مشرف المنصة"),
                  React.createElement("span", { className: "text-[10px] bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 px-2 py-0.5 rounded-full font-bold" }, "مشرف"),
                  admIsOnline && React.createElement(
                    "span",
                    { className: "inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800/50" },
                    React.createElement("span", { className: "w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" }),
                    "متصل الآن"
                  )
                ),
                React.createElement("span", { className: "text-[11px] text-slate-500 dark:text-slate-400" }, "آخر نشاط: " + admLastText)
              ),
              React.createElement(
                "div",
                { className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs" },
                React.createElement(
                  "div",
                  { className: "bg-indigo-50/60 dark:bg-indigo-950/20 p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-950/40 space-y-0.5" },
                  React.createElement("span", { className: "text-[10px] text-indigo-700 dark:text-indigo-400 font-bold block" }, "إجمالي الوقت"),
                  React.createElement("span", { className: "text-sm font-black text-slate-900 dark:text-white" }, "⏱️ " + formatDuration(adm.totalMinutes))
                ),
                React.createElement(
                  "div",
                  { className: "bg-emerald-50/60 dark:bg-emerald-950/20 p-2.5 rounded-xl border border-emerald-100 dark:border-emerald-950/40 space-y-0.5" },
                  React.createElement("span", { className: "text-[10px] text-emerald-700 dark:text-emerald-400 font-bold block" }, "مرات الدخول"),
                  React.createElement("span", { className: "text-sm font-black text-slate-900 dark:text-white" }, "🔄 " + (adm.loginCount || (adm.lastLoginAt ? 1 : 0)) + " زيارة")
                ),
                React.createElement(
                  "div",
                  { className: "bg-amber-50/60 dark:bg-amber-950/20 p-2.5 rounded-xl border border-amber-100 dark:border-amber-950/40 space-y-0.5" },
                  React.createElement("span", { className: "text-[10px] text-amber-700 dark:text-amber-400 font-bold block" }, "في التطبيق"),
                  React.createElement("span", { className: "text-sm font-black text-slate-900 dark:text-white block truncate" }, "🗓️ " + (admMembership.tenureText || "—"))
                ),
                React.createElement(
                  "div",
                  { className: "bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 space-y-0.5" },
                  React.createElement("span", { className: "text-[10px] text-slate-500 dark:text-slate-400 font-bold block" }, "مدة آخر جلسة"),
                  React.createElement("span", { className: "text-sm font-bold text-slate-700 dark:text-slate-300" }, (adm.lastSessionMinutes ? (adm.lastSessionMinutes + " دقيقة") : "—"))
                ),
                React.createElement(
                  "div",
                  { className: "bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 space-y-0.5 col-span-2 sm:col-span-1" },
                  React.createElement("span", { className: "text-[10px] text-slate-500 dark:text-slate-400 font-bold block" }, "الجهاز والموقع"),
                  React.createElement("span", { className: "text-xs font-semibold text-slate-600 dark:text-slate-300 truncate block", title: adm.lastLoginCountry || "" },
                    (adm.lastDevice ? (adm.lastDevice + " • ") : "") + (adm.lastLoginCountry || "—")
                  )
                )
              )
            );
          })
        ),

        // لوحة الشرف (Top 3 Podium)
        topThree.length > 0 && React.createElement(
          "div",
          { className: "bg-gradient-to-br from-amber-500/10 via-slate-50 to-indigo-500/10 dark:from-amber-950/20 dark:via-slate-900 dark:to-indigo-950/20 p-5 rounded-3xl border border-amber-200/60 dark:border-amber-900/40 space-y-4" },
          React.createElement(
            "div",
            { className: "flex items-center justify-between flex-wrap gap-2" },
            React.createElement("div", { className: "flex items-center gap-2" },
              React.createElement("span", { className: "text-2xl" }, "🏆"),
              React.createElement("h3", { className: "text-sm font-black text-slate-900 dark:text-white" }, "لوحة الشرف: الدارسون الأكثر نشاطاً والتزاماً"),
              React.createElement("span", { className: "text-[10px] bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-full" }, "الأوائل")
            ),
            React.createElement("p", { className: "text-[11px] text-slate-500 dark:text-slate-400" }, "تكريم وتشجيع الدارسين الأكثر مكوثاً في المحاضرات والكتب")
          ),
          React.createElement(
            "div",
            { className: "grid grid-cols-1 md:grid-cols-3 gap-3" },
            topThree.map(function(u, idx) {
              var medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : "🥉";
              var medalTitle = idx === 0 ? "المركز الأول" : idx === 1 ? "المركز الثاني" : "المركز الثالث";
              var borderCls = idx === 0 ? "border-amber-400 dark:border-amber-500/60 bg-amber-50/50 dark:bg-amber-950/20" : idx === 1 ? "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" : "border-amber-700/40 dark:border-amber-800/40 bg-white dark:bg-slate-900";

              return React.createElement(
                "div",
                { key: u.id, className: "p-4 rounded-2xl border transition-all shadow-xs space-y-2 " + borderCls },
                React.createElement(
                  "div",
                  { className: "flex items-center justify-between" },
                  React.createElement("span", { className: "text-xl font-black" }, medal),
                  React.createElement("span", { className: "text-[10px] font-bold text-slate-400 uppercase tracking-wider" }, medalTitle)
                ),
                React.createElement("h4", { className: "text-sm font-bold text-slate-900 dark:text-white truncate" }, u.fullName),
                React.createElement("p", { className: "text-xs text-slate-500 dark:text-slate-400 truncate" }, (u.church || "كنيسة غير محددة") + " • " + (u.diocese || "الإيبارشية")),
                React.createElement(
                  "div",
                  { className: "pt-2 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-xs" },
                  React.createElement("span", { className: "font-black text-indigo-600 dark:text-indigo-400" }, "⏱️ " + formatDuration(u.totalMinutes)),
                  React.createElement("span", { className: "text-slate-500 font-semibold" }, "🔄 " + (u.loginCount || 1) + " زيارة")
                )
              );
            })
          )
        ),

        // شريط أدوات الفرز والبحث
        React.createElement(
          "div",
          { className: "bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3" },
          React.createElement(
            "div",
            { className: "flex items-center gap-2.5 flex-1 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2 rounded-2xl border border-slate-100 dark:border-slate-800" },
            React.createElement("span", { className: "text-slate-400 text-xs" }, "🔍"),
            React.createElement("input", {
              type: "text",
              value: analyticsSearchQuery,
              onChange: function(e) { setAnalyticsSearchQuery(e.target.value); },
              placeholder: "بحث باسم الدارس، الكنيسة، أو الإيبارشية...",
              className: "flex-1 bg-transparent border-none text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
            }),
            analyticsSearchQuery && React.createElement(
              "button",
              { onClick: function() { setAnalyticsSearchQuery(""); }, className: "text-xs text-slate-400 hover:text-slate-600" },
              "مسح"
            )
          ),
          React.createElement(
            "div",
            { className: "flex items-center gap-1.5 flex-wrap self-end md:self-center" },
            React.createElement("span", { className: "text-[11px] text-slate-400 font-bold ml-1" }, "ترتيب حسب:"),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setAnalyticsSortBy("minutes"); },
                className: "px-3 py-1.5 rounded-xl text-xs font-bold transition-all " +
                  (analyticsSortBy === "minutes" ? "bg-indigo-600 text-white shadow-2xs" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200")
              },
              "⏱️ الأكثر وقتاً"
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setAnalyticsSortBy("visits"); },
                className: "px-3 py-1.5 rounded-xl text-xs font-bold transition-all " +
                  (analyticsSortBy === "visits" ? "bg-emerald-600 text-white shadow-2xs" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200")
              },
              "🔄 الأكثر زيارة"
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setAnalyticsSortBy("recent"); },
                className: "px-3 py-1.5 rounded-xl text-xs font-bold transition-all " +
                  (analyticsSortBy === "recent" ? "bg-slate-900 text-white dark:bg-slate-700 shadow-2xs" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200")
              },
              "🟢 الأحدث نشاطاً"
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setAnalyticsSortBy("oldest_joined"); },
                className: "px-3 py-1.5 rounded-xl text-xs font-bold transition-all " +
                  (analyticsSortBy === "oldest_joined" ? "bg-amber-600 text-white shadow-2xs" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200")
              },
              "📅 الأقدم التحاقاً"
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() { setAnalyticsSortBy("newest_joined"); },
                className: "px-3 py-1.5 rounded-xl text-xs font-bold transition-all " +
                  (analyticsSortBy === "newest_joined" ? "bg-teal-600 text-white shadow-2xs" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200")
              },
              "🆕 الأحدث التحاقاً"
            )
          )
        ),

        // قائمة بطاقات الدارسين التحليلية الكاملة
        displayUsers.length === 0 ? React.createElement(
          "div",
          { className: "p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-2 text-slate-400 text-xs" },
          React.createElement("div", { className: "text-3xl" }, "📊"),
          React.createElement("p", null, "لا توجد نتائج تطابق خيارات البحث الحالية.")
        ) : React.createElement(
          "div",
          { className: "space-y-3" },
          displayUsers.map(function(u, idx) {
            var rank = idx + 1;
            var rankBadge = rank === 1 ? "🥇 #1" : rank === 2 ? "🥈 #2" : rank === 3 ? "🥉 #3" : ("#" + rank);
            var rankColor = rank === 1 ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800" : rank === 2 ? "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700" : rank === 3 ? "bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-400 border-amber-700/30" : "bg-slate-50 dark:bg-slate-800/40 text-slate-500 border-slate-200 dark:border-slate-800";

            var progressPct = maxMinutes > 0 ? Math.min(100, Math.round(((u.totalMinutes || 0) / maxMinutes) * 100)) : 0;

            var lastActiveDate = parseTs
              ? (parseTs(u.lastActiveAt) || parseTs(u.lastActiveClient) || parseTs(u.lastLoginAt))
              : null;
            var membership = getMembership
              ? getMembership(u)
              : { registeredText: "", approvedText: "", tenureText: "" };

            var statusText = "لم يسجل دخول بعد";
            var isOnlineNow = false;
            if (lastActiveDate && !isNaN(lastActiveDate.getTime())) {
              var diffMs = Date.now() - lastActiveDate.getTime();
              var diffMins = Math.floor(diffMs / 60000);
              var diffHours = Math.floor(diffMins / 60);
              var diffDays = Math.floor(diffHours / 24);

              if (diffMins < 7) {
                isOnlineNow = true;
                statusText = "متواجد الآن 🟢";
              } else if (diffMins < 60) {
                statusText = "منذ " + diffMins + " دقيقة";
              } else if (diffHours < 24) {
                statusText = "منذ " + diffHours + " ساعة";
              } else if (diffDays === 1) {
                statusText = "أمس";
              } else if (diffDays < 7) {
                statusText = "منذ " + diffDays + " أيام";
              } else {
                statusText = "منقطع (" + diffDays + " يوم)";
              }
            }

            return React.createElement(
              "div",
              {
                key: u.id,
                className: "bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all shadow-xs space-y-3"
              },
              React.createElement(
                "div",
                { className: "flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3" },
                React.createElement(
                  "div",
                  { className: "flex items-start sm:items-center gap-3" },
                  React.createElement(
                    "span",
                    { className: "px-2.5 py-1 rounded-xl text-xs font-black border shrink-0 font-mono " + rankColor },
                    rankBadge
                  ),
                  React.createElement(
                    "div",
                    { className: "space-y-1" },
                    React.createElement(
                      "div",
                      { className: "flex items-center gap-2 flex-wrap" },
                      React.createElement("h4", { className: "text-sm font-bold text-slate-900 dark:text-white" }, u.fullName),
                      u.studyType && React.createElement("span", { className: "text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold px-2 py-0.5 rounded-md" },
                        u.studyType === "أكاديمي" ? "🎓 أكاديمي" : "📖 ثقافي"
                      ),
                      React.createElement(
                    "span",
                    {
                      className: "inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full " +
                        (isPushEnabled(u)
                          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
                          : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700"),
                      title: isPushEnabled(u)
                        ? ("الإشعارات الفورية مفعلة على الهاتف" + (u.lastDevice ? (" • " + u.lastDevice) : ""))
                        : "الإشعارات الفورية غير مفعلة على الهاتف"
                    },
                    React.createElement("span", { className: "text-xs" }, isPushEnabled(u) ? "🔔" : "🔕"),
                    React.createElement("span", null, isPushEnabled(u) ? "إشعارات مفعلة" : "بدون إشعارات")
                  ),
                  u.studyYear && React.createElement("span", { className: "text-[10px] bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold px-2 py-0.5 rounded-md" },
                        u.studyYear
                      ),
                      React.createElement(
                        "span",
                        {
                          className: "text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 " +
                            (isOnlineNow
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-500")
                        },
                        isOnlineNow && React.createElement("span", { className: "w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping inline-block" }),
                        statusText
                      )
                    ),
                    React.createElement("p", { className: "text-xs text-slate-500 dark:text-slate-400" },
                      (u.church || "كنيسة غير محددة") + " • " + (u.diocese || "الإيبارشية") + " • " + (u.governorate || "المحافظة")
                    )
                  )
                ),
                React.createElement(
                  "div",
                  { className: "flex flex-wrap items-center justify-end sm:justify-start gap-2 w-full sm:w-auto" },
                  (u.whatsapp || u.phone) && React.createElement(
                    "a",
                    {
                      href: "https://wa.me/" + formatWhatsappNumber(u.whatsapp || u.phone, u.governorate) + "?text=" + encodeURIComponent("سلام ونعمة يا د/ " + (u.fullName || "") + "، حابين نشجعك في دراسة المشورة ونتطمن على خطواتك في المنهج."),
                      target: "_blank",
                      rel: "noopener noreferrer",
                      title: "إرسال رسالة تشجيع ومتابعة على الواتساب",
                      className: "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 font-bold text-xs border border-emerald-300 dark:border-emerald-800/60 transition-all shadow-2xs"
                    },
                    React.createElement("span", null, "💬"),
                    React.createElement("span", null, "تشجيع واتساب")
                  ),
                  React.createElement(
                    "button",
                    {
                      type: "button",
                      onClick: function() { handleOpenResendWelcome(u); },
                      title: "إعادة إرسال رسالة الترحيب الأولى والصورة الإرشادية عبر واتساب",
                      className: "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 dark:hover:bg-teal-900/60 text-teal-700 dark:text-teal-300 font-bold text-xs border border-teal-300 dark:border-teal-800/60 transition-all shadow-2xs cursor-pointer"
                    },
                    React.createElement("span", null, "📩"),
                    React.createElement("span", null, "رسالة الترحيب")
                  ),
                  React.createElement(
                    "button",
                    {
                      onClick: function() { handleSendTestNotifToUser(u); },
                      disabled: sendingNotifUserId === u.id,
                      title: "إرسال إشعار مباشر لهذا الدارس",
                      className: "p-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/40 text-xs transition-colors"
                    },
                    "🔔"
                  )
                )
              ),

              React.createElement(
                "div",
                { className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/60 text-xs" },
                React.createElement(
                  "div",
                  { className: "bg-indigo-50/60 dark:bg-indigo-950/20 p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-950/40 space-y-0.5" },
                  React.createElement("span", { className: "text-[10px] text-indigo-700 dark:text-indigo-400 font-bold block" }, "إجمالي المذاكرة"),
                  React.createElement("span", { className: "text-sm font-black text-slate-900 dark:text-white" }, "⏱️ " + formatDuration(u.totalMinutes))
                ),
                React.createElement(
                  "div",
                  { className: "bg-emerald-50/60 dark:bg-emerald-950/20 p-2.5 rounded-xl border border-emerald-100 dark:border-emerald-950/40 space-y-0.5" },
                  React.createElement("span", { className: "text-[10px] text-emerald-700 dark:text-emerald-400 font-bold block" }, "مرات الدخول"),
                  React.createElement("span", { className: "text-sm font-black text-slate-900 dark:text-white" }, "🔄 " + (u.loginCount || (u.lastLoginAt ? 1 : 0)) + " زيارة")
                ),
                React.createElement(
                  "div",
                  { className: "bg-amber-50/60 dark:bg-amber-950/20 p-2.5 rounded-xl border border-amber-100 dark:border-amber-950/40 space-y-0.5" },
                  React.createElement("span", { className: "text-[10px] text-amber-700 dark:text-amber-400 font-bold block" }, "في التطبيق"),
                  React.createElement("span", { className: "text-sm font-black text-slate-900 dark:text-white block truncate" }, "🗓️ " + (membership.tenureText || "—")),
                  (membership.approvedText || membership.registeredText) && React.createElement(
                    "span",
                    { className: "text-[10px] text-slate-500 dark:text-slate-400 block truncate" },
                    membership.approvedText ? ("الموافقة: " + membership.approvedText) : ("التسجيل: " + membership.registeredText)
                  )
                ),
                React.createElement(
                  "div",
                  { className: "bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 space-y-0.5" },
                  React.createElement("span", { className: "text-[10px] text-slate-500 dark:text-slate-400 font-bold block" }, "مدة آخر جلسة"),
                  React.createElement("span", { className: "text-sm font-bold text-slate-700 dark:text-slate-300" }, (u.lastSessionMinutes ? (u.lastSessionMinutes + " دقيقة") : "—"))
                ),
                React.createElement(
                  "div",
                  { className: "bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 space-y-0.5 col-span-2 sm:col-span-1" },
                  React.createElement("span", { className: "text-[10px] text-slate-500 dark:text-slate-400 font-bold block" }, "الجهاز وموقع الدخول"),
                  React.createElement("span", { className: "text-xs font-semibold text-slate-600 dark:text-slate-300 truncate block", title: u.lastLoginCountry || "" },
                    (u.lastDevice ? (u.lastDevice + " • ") : "") + (u.lastLoginCountry || "—")
                  )
                )
              ),

              React.createElement(
                "div",
                { className: "space-y-1 pt-1" },
                React.createElement(
                  "div",
                  { className: "flex justify-between text-[10px] text-slate-400 font-mono" },
                  React.createElement("span", null, "نسبة النشاط مقارنة بالمتصدر"),
                  React.createElement("span", null, progressPct + "%")
                ),
                React.createElement(
                  "div",
                  { className: "w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden" },
                  React.createElement("div", {
                    className: "h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all duration-500",
                    style: { width: Math.max(progressPct, 3) + "%" }
                  })
                )
              )
            );
          })
        )
      );
    })(),

    // ==========================================
    // القسم الثالث: سجل الدخول الجغرافي والـ IP
    // ==========================================
    mainTab === "tracking" && React.createElement(
      "div",
      { className: "space-y-4 animate-in fade-in duration-200" },

      // بطاقة شريط أدوات التتبع والتفريغ
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs" },
        React.createElement(
          "div",
          null,
          React.createElement("h3", { className: "text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2" },
            React.createElement("span", null, "🌍"),
            "سجل الدخول الجغرافي ونشاط الدارسين"
          ),
          React.createElement("p", { className: "text-[11px] text-slate-500 dark:text-slate-400 mt-0.5" },
            "يتتبع الدولة، المدينة، الـ IP، ونوع الجهاز عند تسجيل أو فتح كل دارس للمنصة."
          )
        ),
        React.createElement(
          "div",
          { className: "flex items-center gap-2 shrink-0 flex-wrap" },
          React.createElement(
            "button",
            {
              onClick: fetchLoginLogs,
              disabled: isLoadingLogs,
              className: "px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors flex items-center gap-1.5"
            },
            React.createElement("span", null, "🔄"),
            React.createElement("span", null, isLoadingLogs ? "جاري التحديث..." : "تحديث السجل")
          ),
          React.createElement(
            "button",
            {
              onClick: handleClearLogs,
              disabled: isClearingLogs || loginLogs.length === 0,
              className: "px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40 font-bold text-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
            },
            React.createElement("span", null, "🗑️"),
            React.createElement("span", null, isClearingLogs ? "جاري المسح..." : "تفريغ السجل القديم")
          )
        )
      ),

      // شريط بحث وأزرار تصفية السجل (الدارسون فقط / الكل)
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shadow-2xs" },
        React.createElement(
          "div",
          { className: "flex items-center gap-2.5 flex-1" },
          React.createElement("span", { className: "text-slate-400 text-xs" }, "🔍"),
          React.createElement("input", {
            type: "text",
            value: logSearchQuery,
            onChange: function(e) { setLogSearchQuery(e.target.value); },
            placeholder: "تصفية السجل باسم الدارس، الدولة، المدينة، أو الـ IP...",
            className: "flex-1 bg-transparent border-none text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
          }),
          logSearchQuery && React.createElement(
            "button",
            { onClick: function() { setLogSearchQuery(""); }, className: "text-xs text-slate-400 hover:text-slate-600 px-2" },
            "مسح"
          )
        ),
        // أزرار فرز المشرف مقابل الدارسين
        React.createElement(
          "div",
          { className: "flex flex-wrap items-center justify-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-stretch sm:self-center text-xs" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setLogFilterType("students_only"); },
              className: "px-3 py-1 rounded-lg font-bold transition-all " +
                (logFilterType === "students_only" ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-2xs" : "text-slate-500 hover:text-slate-800")
            },
            "👥 الدارسين فقط"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setLogFilterType("all"); },
              className: "px-3 py-1 rounded-lg font-bold transition-all " +
                (logFilterType === "all" ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs" : "text-slate-500 hover:text-slate-800")
            },
            "الكل (" + loginLogs.length + ")"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setLogFilterType("admin_only"); },
              className: "px-3 py-1 rounded-lg font-bold transition-all " +
                (logFilterType === "admin_only" ? "bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-2xs" : "text-slate-500 hover:text-slate-800")
            },
            "🛡️ المشرف"
          )
        )
      ),

      // عرض السجلات
      isLoadingLogs ? React.createElement(
        "div",
        { className: "p-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2" },
        React.createElement("span", { className: "animate-spin text-base" }, "⏳"),
        "جاري جلب سجل النشاط من السحابة..."
      ) : (function() {
        var filteredLogs = loginLogs.filter(function(log) {
          // تصفية حسب الرتبة (المشرف / الدارسين)
          var isAdminLog = log.role === "admin" || (log.email || "").toLowerCase().indexOf("eng.naderkamel") !== -1;
          if (logFilterType === "students_only" && isAdminLog) return false;
          if (logFilterType === "admin_only" && !isAdminLog) return false;

          if (!logSearchQuery.trim()) return true;
          var q = logSearchQuery.trim().toLowerCase();
          var mName = (log.fullName || "").toLowerCase().indexOf(q) !== -1;
          var mEmail = (log.email || "").toLowerCase().indexOf(q) !== -1;
          var mCountry = (log.country || "").toLowerCase().indexOf(q) !== -1;
          var mCity = (log.city || "").toLowerCase().indexOf(q) !== -1;
          var mRegion = (log.region || "").toLowerCase().indexOf(q) !== -1;
          var mIp = (log.ip || "").toLowerCase().indexOf(q) !== -1;
          return mName || mEmail || mCountry || mCity || mRegion || mIp;
        });

        if (filteredLogs.length === 0) {
          return React.createElement(
            "div",
            { className: "p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-2 text-slate-400 text-xs" },
            React.createElement("div", { className: "text-3xl" }, "🌐"),
            React.createElement("p", null, logFilterType === "students_only" ? "لا توجد سجلات دخول للدارسين بعد." : "لا توجد سجلات تطابق بحثك.")
          );
        }

        return React.createElement(
          "div",
          { className: "space-y-2.5" },
          filteredLogs.map(function(item) {
            var logDate = null;
            try {
              if (item.timestamp && typeof item.timestamp.toDate === "function") {
                logDate = item.timestamp.toDate();
              } else if (item.timestamp && item.timestamp.timestampValue) {
                logDate = new Date(item.timestamp.timestampValue);
              } else if (item.timestamp && typeof item.timestamp.seconds === "number") {
                logDate = new Date(item.timestamp.seconds * 1000);
              } else if (item.createdAtClient) {
                logDate = new Date(item.createdAtClient);
              }
            } catch (e) {}

            var toEngDigits = function(str) {
              return String(str || "").replace(/[٠-٩]/g, function(d) {
                return "0123456789"["٠١٢٣٤٥٦٧٨٩".indexOf(d)];
              });
            };

            var timeFormatted = "الآن";
            var relativeStr = "";
            var isVeryRecent = false;
            if (logDate && !isNaN(logDate.getTime())) {
              try {
                timeFormatted = toEngDigits(logDate.toLocaleString("ar-EG-u-nu-latn", {
                  year: "numeric",
                  month: "2-digit",
                  day: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                  hour12: true
                }));
              } catch (eFmt) {
                timeFormatted = toEngDigits(logDate.toLocaleString("en-GB"));
              }

              var diffMs = Date.now() - logDate.getTime();
              var diffMins = Math.max(0, Math.floor(diffMs / 60000));
              var diffHours = Math.floor(diffMins / 60);
              var diffDays = Math.floor(diffHours / 24);
              if (diffMins < 1) {
                relativeStr = "دخل الآن";
                isVeryRecent = true;
              } else if (diffMins < 60) {
                relativeStr = "منذ " + diffMins + " دقيقة";
                if (diffMins <= 5) isVeryRecent = true;
              } else if (diffHours < 24) {
                var remMins = diffMins % 60;
                relativeStr = remMins > 0
                  ? ("منذ " + diffHours + " ساعة و " + remMins + " دقيقة")
                  : ("منذ " + diffHours + " ساعة");
              } else if (diffDays === 1) {
                relativeStr = "منذ يوم واحد";
              } else if (diffDays < 30) {
                relativeStr = "منذ " + diffDays + " يوم";
              } else {
                var diffMonths = Math.floor(diffDays / 30);
                relativeStr = "منذ " + diffMonths + " شهر";
              }
            }
            var isEgypt = (item.countryCode === "EG" || (item.country || "").indexOf("Egypt") !== -1 || (item.country || "").indexOf("مصر") !== -1);

            return React.createElement(
              "div",
              {
                key: item.id,
                className: "bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs"
              },
              React.createElement(
                "div",
                { className: "space-y-1" },
                React.createElement(
                  "div",
                  { className: "flex items-center gap-2 flex-wrap" },
                  React.createElement("span", { className: "font-bold text-xs text-slate-900 dark:text-white" }, item.fullName),
                  React.createElement("span", { className: "text-[11px] text-slate-400 font-mono" }, "(" + item.email + ")"),
                  item.role === "admin" && React.createElement("span", { className: "text-[10px] bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 px-2 py-0.5 rounded-full font-bold" }, "مشرف")
                ),
                React.createElement(
                  "div",
                  { className: "flex items-center gap-2.5 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap pt-0.5" },
                  React.createElement(
                    "span",
                    { className: "font-semibold flex items-center gap-1 " + (isEgypt ? "text-slate-700 dark:text-slate-300" : "text-amber-600 dark:text-amber-400 font-bold") },
                    React.createElement("span", null, isEgypt ? "🇪🇬" : "🌍"),
                    (function() {
                      var locParts = [];
                      if (item.country && item.country !== "غير محدد") locParts.push(item.country);
                      if (item.region && item.region !== "غير محدد" && locParts.indexOf(item.region) === -1) locParts.push(item.region);
                      if (item.city && item.city !== "غير محدد" && locParts.indexOf(item.city) === -1) locParts.push(item.city);
                      return locParts.length > 0 ? locParts.join(" - ") : "مكان غير محدد";
                    })()
                  ),
                  React.createElement("span", { className: "text-slate-300 dark:text-slate-700" }, "•"),
                  React.createElement("span", { className: "font-mono text-[10px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-600 dark:text-slate-300" }, "IP: " + (item.ip || "—")),
                  React.createElement("span", { className: "text-slate-300 dark:text-slate-700" }, "•"),
                  React.createElement("span", null, item.device || "جهاز غير محدد")
                )
              ),
              React.createElement(
                "div",
                { className: "shrink-0 self-end sm:self-center flex flex-col items-end gap-1" },
                relativeStr && React.createElement(
                  "span",
                  {
                    className: "text-[11px] font-bold px-2.5 py-0.5 rounded-lg flex items-center gap-1 " +
                      (isVeryRecent
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60")
                  },
                  React.createElement("span", null, isVeryRecent ? "🟢" : "🕒"),
                  React.createElement("span", null, relativeStr)
                ),
                React.createElement(
                  "div",
                  { className: "text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1 rounded-xl font-mono", dir: "ltr" },
                  timeFormatted
                )
              )
            );
          })
        );
      })()
    ),

    // نافذة منبثقة لتعديل بيانات المستخدم بواسطة المشرف
    editModalUser && React.createElement(
      "div",
      {
        className: "fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto",
        onClick: function(e) { if (e.target === e.currentTarget && !isSavingEdit) setEditModalUser(null); }
      },
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-auto animate-in fade-in zoom-in-95" },
        React.createElement(
          "div",
          { className: "flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3" },
          React.createElement(
            "div",
            null,
            React.createElement("h3", { className: "text-base font-bold text-slate-900 dark:text-white flex items-center gap-2" },
              React.createElement("span", null, "✏️"),
              React.createElement("span", null, "تعديل بيانات الحساب")
            ),
            React.createElement("p", { dir: "ltr", className: "text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 text-right" },
              "🔒 " + (editModalUser.email || "")
            )
          ),
          React.createElement("button", {
            type: "button",
            onClick: function() { if (!isSavingEdit) setEditModalUser(null); },
            className: "text-slate-400 hover:text-slate-600 text-sm p-1"
          }, "✕")
        ),

        editErrorMsg && React.createElement(
          "div",
          { className: "p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold border border-rose-200 dark:border-rose-900/50" },
          "⚠️ " + editErrorMsg
        ),

        React.createElement(
          "form",
          { onSubmit: handleSaveEditUser, className: "space-y-3" },
          React.createElement("div", null,
            React.createElement("label", { className: "block text-xs font-bold mb-1" }, "الاسم بالكامل *"),
            React.createElement("input", {
              type: "text",
              required: true,
              value: editFullName,
              onChange: function(e) { setEditFullName(e.target.value); },
              placeholder: "اسم الدارس...",
              className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            })
          ),
          window.PhoneWhatsappInput ? React.createElement(window.PhoneWhatsappInput, {
            label: "الدولة ورقم الهاتف / الواتساب",
            required: false,
            countryCode: editPhoneCountryCode,
            customCountryCode: editCustomCountryCode,
            phoneLocal: editWhatsapp,
            onChange: function(next) {
              setEditPhoneCountryCode(next.countryCode);
              setEditCustomCountryCode(next.customCountryCode);
              setEditWhatsapp(next.phoneLocal);
            }
          }) : React.createElement("div", null,
            React.createElement("label", { className: "block text-xs font-bold mb-1" }, "رقم الهاتف / الواتساب"),
            React.createElement("input", {
              type: "tel",
              value: editWhatsapp,
              onChange: function(e) { setEditWhatsapp(e.target.value); },
              placeholder: "01xxxxxxxxx",
              dir: "ltr",
              className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-right"
            })
          ),
          React.createElement("div", { className: "grid grid-cols-2 gap-2.5" },
            React.createElement("div", null,
              React.createElement("label", { className: "block text-xs font-bold mb-1" }, "نوع الدراسة"),
              React.createElement("select", {
                value: editStudyType,
                onChange: function(e) { setEditStudyType(e.target.value); },
                className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              },
                React.createElement("option", { value: "أكاديمي" }, "أكاديمي"),
                React.createElement("option", { value: "ثقافي" }, "ثقافي")
              )
            ),
            React.createElement("div", null,
              React.createElement("label", { className: "block text-xs font-bold mb-1" }, "السنة الدراسية"),
              React.createElement("select", {
                value: editStudyYear,
                onChange: function(e) { setEditStudyYear(e.target.value); },
                className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              },
                studyYearsList.map(function(yr) {
                  return React.createElement("option", { key: yr, value: yr }, yr);
                })
              )
            )
          ),
          React.createElement("div", { className: "grid grid-cols-1 sm:grid-cols-3 gap-2" },
            React.createElement("div", null,
              React.createElement("label", { className: "block text-xs font-bold mb-1" }, "الكنيسة"),
              React.createElement("input", {
                type: "text",
                value: editChurch,
                onChange: function(e) { setEditChurch(e.target.value); },
                placeholder: "الكنيسة...",
                className: "w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              })
            ),
            React.createElement("div", null,
              React.createElement("label", { className: "block text-xs font-bold mb-1" }, "الإيبارشية"),
              React.createElement("input", {
                type: "text",
                value: editDiocese,
                onChange: function(e) { setEditDiocese(e.target.value); },
                placeholder: "الإيبارشية...",
                className: "w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              })
            ),
            React.createElement("div", null,
              React.createElement("label", { className: "block text-xs font-bold mb-1" }, "المحافظة"),
              React.createElement("select", {
                value: editGov,
                onChange: function(e) {
                  var nextGov = e.target.value;
                  setEditGov(nextGov);
                  if (nextGov === "خارج مصر / مقيم بالخارج" && editPhoneCountryCode === "20" && !editWhatsapp.trim()) {
                    setEditPhoneCountryCode("");
                  } else if (nextGov !== "خارج مصر / مقيم بالخارج" && !editPhoneCountryCode) {
                    setEditPhoneCountryCode("20");
                  }
                },
                className: "w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              }, governoratesList.map(function(g) { return React.createElement("option", { key: g, value: g }, g); }))
            )
          ),
          editModalUser.role !== "admin" && React.createElement("div", null,
            React.createElement("label", { className: "block text-xs font-bold mb-1" }, "حالة الحساب"),
            React.createElement("select", {
              value: editStatus,
              onChange: function(e) { setEditStatus(e.target.value); },
              className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            },
              React.createElement("option", { value: "approved" }, "✓ معتمد ونشط"),
              React.createElement("option", { value: "pending" }, "⏳ بانتظار الاعتماد"),
              React.createElement("option", { value: "suspended" }, "⏸ معلق مؤقتاً"),
              React.createElement("option", { value: "rejected" }, "✕ مرفوض")
            )
          ),
          React.createElement("div", { className: "grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800" },
            React.createElement("button", {
              type: "submit",
              disabled: isSavingEdit,
              className: "py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md disabled:opacity-50"
            }, isSavingEdit ? "جاري الحفظ..." : "حفظ التعديلات ✓"),
            React.createElement("button", {
              type: "button",
              disabled: isSavingEdit,
              onClick: function() { setEditModalUser(null); },
              className: "py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs"
            }, "إلغاء")
          )
        )
      )
    ),

    // نافذة منبثقة لإضافة وتفعيل دارس يدوياً
    showManualAddModal && React.createElement(
      "div",
      { className: "fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto" },
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-auto animate-in fade-in zoom-in-95" },
        React.createElement(
          "div",
          { className: "flex items-center justify-between border-b pb-3" },
          React.createElement("h3", { className: "text-base font-bold text-slate-900 dark:text-white" }, "➕ إضافة دارس معتمد فوراً"),
          React.createElement("button", { onClick: function() { setShowManualAddModal(false); }, className: "text-slate-400 hover:text-slate-600" }, "✕")
        ),

        React.createElement(
          "form",
          { onSubmit: handleCreateManualUser, className: "space-y-3" },
          React.createElement("div", null,
            React.createElement("label", { className: "block text-xs font-bold mb-1" }, "الاسم بالكامل *"),
            React.createElement("input", {
              type: "text",
              required: true,
              value: manualFullName,
              onChange: function(e) { setManualFullName(e.target.value); },
              placeholder: "اسم الدارس...",
              className: "w-full px-3 py-2 rounded-xl border bg-slate-50 dark:bg-slate-800 text-xs"
            })
          ),
          window.PhoneWhatsappInput ? React.createElement(window.PhoneWhatsappInput, {
            label: "الدولة ورقم الواتساب",
            required: false,
            countryCode: manualPhoneCountryCode,
            customCountryCode: manualCustomCountryCode,
            phoneLocal: manualWhatsapp,
            onChange: function(next) {
              setManualPhoneCountryCode(next.countryCode);
              setManualCustomCountryCode(next.customCountryCode);
              setManualWhatsapp(next.phoneLocal);
            }
          }) : React.createElement("div", null,
            React.createElement("label", { className: "block text-xs font-bold mb-1 flex items-center gap-1" },
              React.createElement("span", null, "💬"),
              React.createElement("span", null, "رقم الواتساب")
            ),
            React.createElement("input", {
              type: "tel",
              value: manualWhatsapp,
              onChange: function(e) { setManualWhatsapp(e.target.value); },
              placeholder: "01xxxxxxxxx",
              dir: "ltr",
              className: "w-full px-3 py-2 rounded-xl border bg-slate-50 dark:bg-slate-800 text-xs text-right"
            })
          ),
          React.createElement("div", { className: "grid grid-cols-2 gap-2" },
            React.createElement("div", null,
              React.createElement("label", { className: "block text-xs font-bold mb-1" }, "البريد الإلكتروني *"),
              React.createElement("input", {
                type: "email",
                required: true,
                value: manualEmail,
                onChange: function(e) { setManualEmail(e.target.value); },
                placeholder: "email@example.com",
                className: "w-full px-3 py-2 rounded-xl border bg-slate-50 dark:bg-slate-800 text-xs"
              })
            ),
            React.createElement("div", null,
              React.createElement("label", { className: "block text-xs font-bold mb-1" }, "كلمة المرور *"),
              React.createElement("input", {
                type: "text",
                required: true,
                value: manualPassword,
                onChange: function(e) { setManualPassword(e.target.value); },
                placeholder: "123456",
                className: "w-full px-3 py-2 rounded-xl border bg-slate-50 dark:bg-slate-800 text-xs"
              })
            )
          ),
          React.createElement("div", { className: "grid grid-cols-2 gap-2" },
            React.createElement("div", null,
              React.createElement("label", { className: "block text-xs font-bold mb-1" }, "نوع الدراسة"),
              React.createElement("select", {
                value: manualStudyType,
                onChange: function(e) { setManualStudyType(e.target.value); },
                className: "w-full px-3 py-2 rounded-xl border bg-slate-50 dark:bg-slate-800 text-xs"
              },
                React.createElement("option", { value: "أكاديمي" }, "أكاديمي"),
                React.createElement("option", { value: "ثقافي" }, "ثقافي")
              )
            ),
            React.createElement("div", null,
              React.createElement("label", { className: "block text-xs font-bold mb-1" }, "السنة الدراسية"),
              React.createElement("select", {
                value: manualStudyYear,
                onChange: function(e) { setManualStudyYear(e.target.value); },
                className: "w-full px-3 py-2 rounded-xl border bg-slate-50 dark:bg-slate-800 text-xs"
              },
                React.createElement("option", { value: "السنة الأولى" }, "السنة الأولى"),
                React.createElement("option", { value: "السنة الثانية" }, "السنة الثانية"),
                React.createElement("option", { value: "السنة الثالثة" }, "السنة الثالثة"),
                React.createElement("option", { value: "السنة الرابعة" }, "السنة الرابعة"),
                React.createElement("option", { value: "خريج / متابع عام" }, "خريج / متابع عام")
              )
            )
          ),
          React.createElement("div", { className: "grid grid-cols-3 gap-2" },
            React.createElement("div", null,
              React.createElement("label", { className: "block text-xs font-bold mb-1" }, "الكنيسة"),
              React.createElement("input", {
                type: "text",
                value: manualChurch,
                onChange: function(e) { setManualChurch(e.target.value); },
                placeholder: "الكنيسة...",
                className: "w-full px-2 py-1.5 rounded-xl border bg-slate-50 dark:bg-slate-800 text-xs"
              })
            ),
            React.createElement("div", null,
              React.createElement("label", { className: "block text-xs font-bold mb-1" }, "الإيبارشية"),
              React.createElement("input", {
                type: "text",
                value: manualDiocese,
                onChange: function(e) { setManualDiocese(e.target.value); },
                placeholder: "الإيبارشية...",
                className: "w-full px-2 py-1.5 rounded-xl border bg-slate-50 dark:bg-slate-800 text-xs"
              })
            ),
            React.createElement("div", null,
              React.createElement("label", { className: "block text-xs font-bold mb-1" }, "المحافظة"),
              React.createElement("select", {
                value: manualGov,
                onChange: function(e) {
                  var nextGov = e.target.value;
                  setManualGov(nextGov);
                  if (nextGov === "خارج مصر / مقيم بالخارج" && manualPhoneCountryCode === "20" && !manualWhatsapp.trim()) {
                    setManualPhoneCountryCode("");
                  } else if (nextGov !== "خارج مصر / مقيم بالخارج" && !manualPhoneCountryCode) {
                    setManualPhoneCountryCode("20");
                  }
                },
                className: "w-full px-2 py-1.5 rounded-xl border bg-slate-50 dark:bg-slate-800 text-xs"
              }, governoratesList.map(function(g) { return React.createElement("option", { key: g, value: g }, g); }))
            )
          ),
          React.createElement("button", {
            type: "submit",
            disabled: isSavingManual,
            className: "w-full py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white font-bold text-xs shadow-md mt-2"
          }, isSavingManual ? "جاري الإضافة..." : "إضافة وتفعيل الحساب فوراً ✓")
        )
      )
    ),

    // نافذة إعادة تعيين كلمة المرور الآمنة لمساعدة الدارس
    resetModalUser && React.createElement(
      "div",
      {
        className: "fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto",
        onClick: function(e) { if (e.target === e.currentTarget) setResetModalUser(null); }
      },
      React.createElement(
        "div",
        { className: "bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-auto" },

        React.createElement(
          "div",
          { className: "flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3" },
          React.createElement(
            "div",
            null,
            React.createElement("h3", { className: "text-base font-bold text-slate-900 dark:text-white flex items-center gap-2" },
              React.createElement("span", null, "🔄"),
              React.createElement("span", null, "إعادة تعيين كلمة المرور")
            ),
            React.createElement("p", { className: "text-xs text-slate-500 dark:text-slate-400 mt-0.5" },
              "الدارس: " + (resetModalUser.fullName || "") + " • " + (resetModalUser.email || "")
            )
          ),
          React.createElement("button", { onClick: function() { setResetModalUser(null); }, className: "text-slate-400 hover:text-slate-600 text-sm p-1" }, "✕")
        ),

        // تنبيه الأمان والخصوصية
        React.createElement(
          "div",
          { className: "p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 text-[11px] text-indigo-800 dark:text-indigo-300 leading-relaxed flex items-start gap-2" },
          React.createElement("span", { className: "text-base shrink-0" }, "🛡️"),
          React.createElement("div", null,
            React.createElement("strong", { className: "block font-bold mb-0.5" }, "حماية الخصوصية والأمان:"),
            React.createElement("span", null, "كلمة المرور الحالية للدارس مشفرة بالكامل ومحمية للحفاظ على خصوصيته. يمكنك فقط تعيين كلمة مرور جديدة لمساعدته.")
          )
        ),

        // في حال تم تعيين كلمة المرور بنجاح
        resetSuccessData ? React.createElement(
          "div",
          { className: "space-y-4 pt-1" },
          React.createElement(
            "div",
            { className: "p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center space-y-2" },
            React.createElement("div", { className: "text-2xl" }, "✅"),
            React.createElement("h4", { className: "text-sm font-bold text-emerald-800 dark:text-emerald-300" }, "تم تعيين كلمة المرور الجديدة بنجاح!"),
            React.createElement("div", { className: "p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 font-mono text-base font-bold text-slate-900 dark:text-white select-all inline-block px-4 shadow-xs" },
              resetSuccessData.newPass
            ),
            React.createElement("p", { className: "text-[11px] text-slate-500 dark:text-slate-400" },
              "يمكن للدارس الآن تسجيل الدخول مباشرة بهذه الكلمة."
            )
          ),

          React.createElement(
            "div",
            { className: "space-y-2" },
            (resetModalUser.whatsapp || resetModalUser.phone) && React.createElement(
              "a",
              {
                href: "https://wa.me/" + formatWhatsappNumber(resetModalUser.whatsapp || resetModalUser.phone, resetModalUser.governorate) + "?text=" + encodeURIComponent("سلام ومحبة يا أ/ " + resetModalUser.fullName + "،\n\nتم تعيين كلمة مرور جديدة لحسابك في منصة معهد المشورة:\n📧 البريد: " + resetModalUser.email + "\n🔑 كلمة المرور الجديدة: " + resetSuccessData.newPass + "\n\nرابط تسجيل الدخول:\n" + window.location.origin + window.location.pathname),
                target: "_blank",
                rel: "noopener noreferrer",
                className: "w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-all active:scale-95"
              },
              React.createElement("span", null, "💬"),
              React.createElement("span", null, "إرسال كلمة المرور للدارس عبر واتساب")
            ),
            React.createElement(
              "a",
              {
                href: "mailto:" + resetModalUser.email + "?subject=" + encodeURIComponent("كلمة المرور الجديدة لحسابك - منصة المشورة") + "&body=" + encodeURIComponent("مرحباً " + resetModalUser.fullName + "،\n\nتم تعيين كلمة مرور جديدة لحسابك:\nالبريد: " + resetModalUser.email + "\nكلمة المرور: " + resetSuccessData.newPass),
                className: "w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-2 transition-all"
              },
              React.createElement("span", null, "✉️"),
              React.createElement("span", null, "إرسال إيميل للدارس")
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: function() {
                  navigator.clipboard.writeText(resetSuccessData.newPass);
                  alert("تم نسخ كلمة المرور الجديدة إلى الحافظة! ✓");
                },
                className: "w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold"
              },
              "📋 نسخ كلمة المرور"
            )
          ),

          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() { setResetModalUser(null); },
              className: "w-full py-2 rounded-xl bg-slate-900 text-white dark:bg-emerald-600 text-xs font-bold"
            },
            "إغلاق"
          )
        ) : React.createElement(
          "form",
          { onSubmit: handleConfirmResetPassword, className: "space-y-4 pt-1" },
          React.createElement(
            "div",
            null,
            React.createElement("div", { className: "flex items-center justify-between mb-1" },
              React.createElement("label", { className: "block text-xs font-bold text-slate-700 dark:text-slate-300" }, "كلمة المرور الجديدة:"),
              React.createElement(
                "button",
                {
                  type: "button",
                  onClick: function() { setResetNewPassword(generateEasyPassword()); },
                  className: "text-[11px] text-amber-600 hover:text-amber-700 dark:text-amber-400 font-bold flex items-center gap-1 hover:underline"
                },
                React.createElement("span", null, "🎲"),
                React.createElement("span", null, "توليد كلمة سهلة")
              )
            ),
            React.createElement("input", {
              type: "text",
              required: true,
              value: resetNewPassword,
              onChange: function(e) { setResetNewPassword(e.target.value); },
              placeholder: "أدخل كلمة المرور الجديدة...",
              className: "w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white font-mono"
            }),
            React.createElement("p", { className: "text-[11px] text-slate-400 mt-1" },
              "💡 يمكنك ترك الكلمة المولدة تلقائياً أو كتابة كلمة مخصصة للدارس."
            )
          ),

          React.createElement(
            "button",
            {
              type: "submit",
              disabled: isResettingPassword,
              className: "w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all active:scale-95 disabled:opacity-50"
            },
            isResettingPassword ? "جاري الحفظ..." : "حفظ وتعيين كلمة المرور الجديدة ✓"
          ),

          React.createElement(
            "div",
            { className: "relative my-3" },
            React.createElement("div", { className: "absolute inset-0 flex items-center" },
              React.createElement("div", { className: "w-full border-t border-slate-200 dark:border-slate-800" })
            ),
            React.createElement("div", { className: "relative flex justify-center text-[10px] uppercase" },
              React.createElement("span", { className: "bg-white dark:bg-slate-900 px-2 text-slate-400 font-bold" }, "أو للدارسين القادرين على فتح الإيميل")
            )
          ),

          React.createElement(
            "button",
            {
              type: "button",
              onClick: handleSendEmailReset,
              disabled: isSendingResetEmail,
              className: "w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
            },
            React.createElement("span", null, "📧"),
            React.createElement("span", null, isSendingResetEmail ? "جاري الإرسال..." : "إرسال رابط استعادة إلى إيميل الدارس")
          ),

          resetEmailStatus && React.createElement(
            "div",
            { className: "p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed" },
            resetEmailStatus
          )
        )
      )
    ),

    // نافذة تأكيد الاعتماد وإرسال رسالة الواتساب التلقائية للدارس
    approvalSuccessData && (window.ApprovalWhatsappModal ? React.createElement(window.ApprovalWhatsappModal, {
      data: approvalSuccessData,
      onClose: function() { setApprovalSuccessData(null); }
    }) : null)
  );
};
