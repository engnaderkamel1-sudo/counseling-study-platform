// نافذة عرض وتعديل بيانات الحساب الحالي مع خيارات تبديل الحساب وتسجيل الخروج
window.AccountProfileModal = function(props) {
  var isOpen = props.isOpen;
  var onClose = props.onClose;
  var currentUser = props.currentUser;
  var isRealAdmin = !!props.isRealAdmin;
  var isPreviewMode = !!props.isPreviewMode;
  var hasNotificationPermission = !!props.hasNotificationPermission;
  var onOpenAuth = props.onOpenAuth;
  var onLogout = props.onLogout;
  var onToggleNotification = props.onToggleNotification;
  var onOpenAppRating = props.onOpenAppRating;
  var onUpdateProfile = props.onUpdateProfile;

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

  var [isEditing, setIsEditing] = React.useState(false);
  var [editFullName, setEditFullName] = React.useState("");
  var [phoneCountryCode, setPhoneCountryCode] = React.useState("20");
  var [customCountryCode, setCustomCountryCode] = React.useState("");
  var [editWhatsapp, setEditWhatsapp] = React.useState("");
  var [originalPhone, setOriginalPhone] = React.useState("");
  var [hasWhatsappConfirmed, setHasWhatsappConfirmed] = React.useState(false);
  var [editStudyType, setEditStudyType] = React.useState("أكاديمي");
  var [editStudyYear, setEditStudyYear] = React.useState("السنة الأولى");
  var [editChurch, setEditChurch] = React.useState("");
  var [editDiocese, setEditDiocese] = React.useState("");
  var [editGov, setEditGov] = React.useState("القاهرة");
  var [showPasswordFields, setShowPasswordFields] = React.useState(false);
  var [newPassword, setNewPassword] = React.useState("");
  var [confirmPassword, setConfirmPassword] = React.useState("");
  var [showNewPassword, setShowNewPassword] = React.useState(false);
  var [isSaving, setIsSaving] = React.useState(false);
  var [errorMsg, setErrorMsg] = React.useState("");
  var [saveSuccessMsg, setSaveSuccessMsg] = React.useState("");

  var openEditMode = function() {
    if (!currentUser) return;
    var phoneVal = currentUser.whatsapp || currentUser.phone || "";
    var parsedPhone = (typeof utils.parseStoredPhone === "function")
      ? utils.parseStoredPhone(phoneVal, currentUser.governorate)
      : { countryCode: "20", customCountryCode: "", phoneLocal: phoneVal };
    var phoneStatus = (typeof utils.getPhoneCompletenessStatus === "function")
      ? utils.getPhoneCompletenessStatus(currentUser)
      : { isComplete: Boolean(phoneVal) };

    setEditFullName(currentUser.fullName || "");
    setPhoneCountryCode(parsedPhone.countryCode !== undefined ? parsedPhone.countryCode : "20");
    setCustomCountryCode(parsedPhone.customCountryCode || "");
    setEditWhatsapp(parsedPhone.phoneLocal || "");
    setOriginalPhone(phoneVal);
    setHasWhatsappConfirmed(Boolean(phoneVal && phoneStatus.isComplete));
    setEditStudyType(currentUser.studyType || "أكاديمي");
    setEditStudyYear(currentUser.studyYear || "السنة الأولى");
    setEditChurch((currentUser.church && currentUser.church !== "غير محدد") ? currentUser.church : "");
    setEditDiocese((currentUser.diocese && currentUser.diocese !== "غير محدد") ? currentUser.diocese : "");
    setEditGov(currentUser.governorate || "القاهرة");
    setShowPasswordFields(false);
    setNewPassword("");
    setConfirmPassword("");
    setShowNewPassword(false);
    setErrorMsg("");
    setSaveSuccessMsg("");
    setIsEditing(true);
  };

  React.useEffect(function() {
    if (isOpen && currentUser && props.initialEditMode) {
      openEditMode();
    } else if (!isOpen) {
      setIsEditing(false);
      setErrorMsg("");
      setSaveSuccessMsg("");
      setShowPasswordFields(false);
      setNewPassword("");
      setConfirmPassword("");
    }
  }, [isOpen, props.initialEditMode]);

  if (!isOpen || !currentUser) return null;

  var isAdmin = !isPreviewMode && currentUser.role === "admin";
  var roleLabel = isAdmin ? "مشرف المنصة" : (isPreviewMode ? "وضع المعاينة كدارس" : "دارس معتمد");
  var roleIcon = isAdmin ? "🛡️" : (isPreviewMode ? "👁️" : "🎓");
  var currentPhone = currentUser.whatsapp || currentUser.phone || "";
  var currentPhoneStatus = (typeof utils.getPhoneCompletenessStatus === "function")
    ? utils.getPhoneCompletenessStatus(currentUser)
    : { isComplete: Boolean(currentPhone) };

  var handlePhoneComponentChange = function(next) {
    setPhoneCountryCode(next.countryCode);
    setCustomCountryCode(next.customCountryCode);
    setEditWhatsapp(next.phoneLocal);
    if (String(next.phoneLocal || "").trim() !== String(originalPhone || "").trim()) {
      setHasWhatsappConfirmed(false);
    }
  };

  var handleSaveProfile = async function(e) {
    e.preventDefault();
    setErrorMsg("");
    setSaveSuccessMsg("");
    setIsSaving(true);

    try {
      var phoneChanged = editWhatsapp.trim() !== originalPhone.trim() || !currentPhoneStatus.isComplete;
      var validated;
      if (typeof utils.validateUserProfileInput === "function") {
        validated = utils.validateUserProfileInput({
          fullName: editFullName,
          whatsapp: editWhatsapp,
          phoneCountryCode: phoneCountryCode,
          customCountryCode: customCountryCode,
          hasWhatsappConfirmed: hasWhatsappConfirmed,
          studyType: editStudyType,
          studyYear: editStudyYear,
          church: editChurch,
          diocese: editDiocese,
          governorate: editGov,
          newPassword: showPasswordFields ? newPassword : "",
          confirmPassword: showPasswordFields ? confirmPassword : ""
        }, {
          requirePhone: true,
          requireWhatsappConfirm: phoneChanged,
          requireChurchAndDiocese: !isRealAdmin
        });
      } else {
        if (!editFullName.trim()) throw new Error("يرجى إدخال الاسم بالكامل.");
        validated = {
          fullName: editFullName.trim(),
          phone: editWhatsapp.trim(),
          whatsapp: editWhatsapp.trim(),
          studyType: editStudyType,
          studyYear: editStudyYear,
          church: editChurch.trim() || "غير محدد",
          diocese: editDiocese.trim() || "غير محدد",
          governorate: editGov
        };
      }

      var targetUserId = currentUser.id || ("user_" + String(currentUser.email || "").trim().toLowerCase().replace(/[^a-zA-Z0-9]/g, "_"));
      var payload = Object.assign({}, validated);
      if (isRealAdmin) {
        payload.id = targetUserId;
        if (currentUser.email) payload.email = currentUser.email;
        payload.role = "admin";
        payload.status = "approved";
      }

      if (!window.CloudSyncService || typeof window.CloudSyncService.updateUserProfile !== "function") {
        throw new Error("خدمة المزامنة السحابية غير متاحة حالياً.");
      }

      var savedPatch = await window.CloudSyncService.updateUserProfile(targetUserId, payload);
      if (typeof onUpdateProfile === "function") {
        onUpdateProfile(savedPatch);
      }

      setIsEditing(false);
      setShowPasswordFields(false);
      setNewPassword("");
      setConfirmPassword("");
      setSaveSuccessMsg("✅ تم حفظ وتحديث بياناتك الشخصية بنجاح!");
    } catch (err) {
      setErrorMsg((err && err.message) || "حدث خطأ أثناء حفظ البيانات. يرجى المحاولة مرة أخرى.");
    } finally {
      setIsSaving(false);
    }
  };

  var renderInfoRow = function(icon, label, value, dirAttr) {
    if (!value) return null;
    return React.createElement(
      "div",
      { className: "flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 text-xs" },
      React.createElement(
        "span",
        { className: "flex items-center gap-2 text-slate-500 dark:text-slate-400 font-semibold shrink-0" },
        React.createElement("span", null, icon),
        React.createElement("span", null, label)
      ),
      React.createElement(
        "span",
        {
          dir: dirAttr || "rtl",
          className: "font-bold text-slate-900 dark:text-white truncate text-left"
        },
        value
      )
    );
  };

  return React.createElement(
    "div",
    {
      onClick: onClose,
      className: "fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in overflow-y-auto"
    },
    React.createElement(
      "div",
      {
        onClick: function(e) { e.stopPropagation(); },
        className: "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4 text-right font-cairo my-auto"
      },
      // رأس البطاقة
      React.createElement(
        "div",
        { className: "flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3.5" },
        React.createElement(
          "div",
          { className: "flex items-center gap-3 min-w-0" },
          React.createElement(
            "div",
            {
              className: "w-11 h-11 rounded-2xl flex items-center justify-center text-xl shrink-0 border " +
                (isAdmin
                  ? "bg-purple-50 dark:bg-purple-950/50 border-purple-200 dark:border-purple-800"
                  : isPreviewMode
                    ? "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800"
                    : "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800")
            },
            roleIcon
          ),
          React.createElement(
            "div",
            { className: "min-w-0" },
            React.createElement("h3", { className: "text-base font-extrabold text-slate-900 dark:text-white truncate" },
              isEditing ? "تعديل البيانات الشخصية" : (currentUser.fullName || "الحساب الحالي")
            ),
            React.createElement(
              "span",
              {
                className: "inline-block mt-0.5 text-[11px] px-2 py-0.5 rounded-full font-bold " +
                  (isAdmin
                    ? "bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300"
                    : isPreviewMode
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
                      : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300")
              },
              roleLabel
            )
          )
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: function() {
              if (isEditing) setIsEditing(false);
              else onClose();
            },
            className: "w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center text-sm font-bold shrink-0 cursor-pointer"
          },
          "✕"
        )
      ),

      saveSuccessMsg && React.createElement(
        "div",
        { className: "p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-bold border border-emerald-200 dark:border-emerald-800 text-center" },
        saveSuccessMsg
      ),

      errorMsg && React.createElement(
        "div",
        { className: "p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold border border-rose-200 dark:border-rose-900/50 flex items-center gap-2" },
        React.createElement("span", { className: "text-base shrink-0" }, "⚠️"),
        React.createElement("span", { className: "leading-relaxed" }, errorMsg)
      ),

      isEditing ? React.createElement(
        // ================= نموذج تعديل البيانات الشخصية =================
        "form",
        { onSubmit: handleSaveProfile, className: "space-y-3" },

        isPreviewMode && React.createElement(
          "div",
          { className: "p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 font-semibold text-center" },
          "👁️ أنت في وضع المعاينة — سيتم حفظ التعديلات على حسابك الأساسي."
        ),

        // البريد الإلكتروني (ثابت للعرض فقط)
        React.createElement(
          "div",
          { className: "p-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs" },
          React.createElement("span", { className: "text-slate-500 dark:text-slate-400 font-semibold shrink-0 flex items-center gap-1" },
            React.createElement("span", null, "🔒"),
            React.createElement("span", null, "البريد الإلكتروني")
          ),
          React.createElement("span", { dir: "ltr", className: "font-mono font-bold text-slate-600 dark:text-slate-300 truncate" }, currentUser.email || "—")
        ),

        // الاسم بالكامل
        React.createElement(
          "div",
          null,
          React.createElement("label", { className: "block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1" }, "الاسم بالكامل *"),
          React.createElement("input", {
            type: "text",
            required: true,
            value: editFullName,
            onChange: function(e) { setEditFullName(e.target.value); },
            placeholder: "اكتب اسمك ثلاثياً...",
            className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
          })
        ),

        // الدولة ورقم الهاتف / الواتساب
        window.PhoneWhatsappInput ? React.createElement(window.PhoneWhatsappInput, {
          label: "الدولة ورقم الهاتف / الواتساب",
          required: true,
          countryCode: phoneCountryCode,
          customCountryCode: customCountryCode,
          phoneLocal: editWhatsapp,
          onChange: handlePhoneComponentChange
        }) : React.createElement(
          "div",
          null,
          React.createElement("label", { className: "block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1" }, "رقم الهاتف / الواتساب *"),
          React.createElement("input", {
            type: "tel",
            required: true,
            value: editWhatsapp,
            onChange: function(e) { setEditWhatsapp(e.target.value); },
            dir: "ltr",
            className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-right"
          })
        ),

        // تأكيد أن الرقم عليه واتساب عند تغييره أو استكماله
        (editWhatsapp.trim() !== originalPhone.trim() || !currentPhoneStatus.isComplete) && React.createElement(
          "label",
          { className: "flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 cursor-pointer select-none" },
          React.createElement("input", {
            type: "checkbox",
            required: true,
            checked: hasWhatsappConfirmed,
            onChange: function(e) { setHasWhatsappConfirmed(e.target.checked); },
            className: "w-4 h-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 shrink-0 cursor-pointer"
          }),
          React.createElement(
            "span",
            { className: "text-[11px] font-bold text-emerald-950 dark:text-emerald-100 leading-snug" },
            "أؤكد أن رقم الهاتف المُدخل مُفعّل عليه تطبيق واتساب للتواصل *"
          )
        ),

        // نوع الدراسة والسنة الدراسية
        React.createElement(
          "div",
          { className: "grid grid-cols-1 sm:grid-cols-2 gap-2.5" },
          React.createElement(
            "div",
            null,
            React.createElement("label", { className: "block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1" }, "نوع الدراسة"),
            React.createElement(
              "div",
              { className: "grid grid-cols-2 gap-1.5" },
              React.createElement(
                "button",
                {
                  type: "button",
                  onClick: function() { setEditStudyType("أكاديمي"); },
                  className: "py-2 px-2 rounded-xl border text-[11px] font-bold transition-all " +
                    (editStudyType === "أكاديمي"
                      ? "bg-slate-900 text-white dark:bg-emerald-600 border-transparent"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700")
                },
                "🎓 أكاديمي"
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  onClick: function() { setEditStudyType("ثقافي"); },
                  className: "py-2 px-2 rounded-xl border text-[11px] font-bold transition-all " +
                    (editStudyType === "ثقافي"
                      ? "bg-slate-900 text-white dark:bg-emerald-600 border-transparent"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700")
                },
                "📖 ثقافي"
              )
            )
          ),
          React.createElement(
            "div",
            null,
            React.createElement("label", { className: "block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1" }, "السنة الدراسية"),
            React.createElement(
              "select",
              {
                value: editStudyYear,
                onChange: function(e) { setEditStudyYear(e.target.value); },
                className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              },
              studyYearsList.map(function(yr) {
                return React.createElement("option", { key: yr, value: yr }, yr);
              })
            )
          )
        ),

        // المحافظة
        React.createElement(
          "div",
          null,
          React.createElement("label", { className: "block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1" }, "المحافظة / الإقامة"),
          React.createElement(
            "select",
            {
              value: editGov,
              onChange: function(e) {
                var nextGov = e.target.value;
                setEditGov(nextGov);
                if (nextGov === "خارج مصر / مقيم بالخارج" && phoneCountryCode === "20" && !editWhatsapp.trim()) {
                  setPhoneCountryCode("");
                } else if (nextGov !== "خارج مصر / مقيم بالخارج" && !phoneCountryCode) {
                  setPhoneCountryCode("20");
                }
              },
              className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            },
            governoratesList.map(function(g) {
              return React.createElement("option", { key: g, value: g }, g);
            })
          )
        ),

        // الكنيسة والإيبارشية
        React.createElement(
          "div",
          { className: "grid grid-cols-1 sm:grid-cols-2 gap-2.5" },
          React.createElement(
            "div",
            null,
            React.createElement("label", { className: "block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1" },
              isRealAdmin ? "الكنيسة (اختياري)" : "الكنيسة *"
            ),
            React.createElement("input", {
              type: "text",
              required: !isRealAdmin,
              value: editChurch,
              onChange: function(e) { setEditChurch(e.target.value); },
              placeholder: "اسم الكنيسة...",
              className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            })
          ),
          React.createElement(
            "div",
            null,
            React.createElement("label", { className: "block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1" },
              isRealAdmin ? "الإيبارشية (اختياري)" : "الإيبارشية *"
            ),
            React.createElement("input", {
              type: "text",
              required: !isRealAdmin,
              value: editDiocese,
              onChange: function(e) { setEditDiocese(e.target.value); },
              placeholder: "اسم الإيبارشية...",
              className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            })
          )
        ),

        // تغيير كلمة المرور (اختياري)
        React.createElement(
          "div",
          { className: "pt-1 border-t border-slate-100 dark:border-slate-800 space-y-2.5" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() {
                setShowPasswordFields(!showPasswordFields);
                if (showPasswordFields) {
                  setNewPassword("");
                  setConfirmPassword("");
                }
              },
              className: "text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1.5 cursor-pointer"
            },
            React.createElement("span", null, "🔑"),
            React.createElement("span", null, showPasswordFields ? "إلغاء تغيير كلمة المرور" : "تغيير كلمة المرور (اختياري)")
          ),
          showPasswordFields && React.createElement(
            "div",
            { className: "p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5" },
            React.createElement(
              "div",
              null,
              React.createElement("label", { className: "block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1" }, "كلمة المرور الجديدة"),
              React.createElement(
                "div",
                { className: "relative" },
                React.createElement("input", {
                  type: showNewPassword ? "text" : "password",
                  value: newPassword,
                  onChange: function(e) { setNewPassword(e.target.value); },
                  placeholder: "4 خانات على الأقل...",
                  className: "w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                }),
                React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: function() { setShowNewPassword(!showNewPassword); },
                    className: "absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs p-1"
                  },
                  showNewPassword ? "👁️‍🗨️" : "👁️"
                )
              )
            ),
            React.createElement(
              "div",
              null,
              React.createElement("label", { className: "block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1" }, "تأكيد كلمة المرور الجديدة"),
              React.createElement("input", {
                type: showNewPassword ? "text" : "password",
                value: confirmPassword,
                onChange: function(e) { setConfirmPassword(e.target.value); },
                placeholder: "أعد كتابة كلمة المرور الجديدة...",
                className: "w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              })
            )
          )
        ),

        // أزرار الحفظ والإلغاء
        React.createElement(
          "div",
          { className: "grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800" },
          React.createElement(
            "button",
            {
              type: "submit",
              disabled: isSaving,
              className: "py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition active:scale-95 disabled:opacity-50 cursor-pointer"
            },
            isSaving ? "جاري الحفظ..." : "حفظ التعديلات ✓"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              disabled: isSaving,
              onClick: function() {
                setIsEditing(false);
                setErrorMsg("");
              },
              className: "py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition active:scale-95 cursor-pointer"
            },
            "إلغاء"
          )
        )
      ) : React.createElement(
        // ================= وضع عرض بيانات الحساب =================
        React.Fragment,
        null,

        !currentPhoneStatus.isComplete && React.createElement(
          "div",
          {
            onClick: openEditMode,
            className: "p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-between gap-2 cursor-pointer hover:bg-amber-100/80 transition"
          },
          React.createElement(
            "div",
            { className: "flex items-start gap-2" },
            React.createElement("span", { className: "text-base shrink-0" }, "⚠️"),
            React.createElement("span", { className: "leading-relaxed" },
              currentPhone
                ? ("رقم الهاتف المسجل حالياً غير مكتمل (" + currentPhone + "). اضغط هنا لاستكماله.")
                : "لم يتم تسجيل رقم هاتف / واتساب بعد. اضغط هنا لإضافته."
            )
          ),
          React.createElement("span", { className: "px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] shrink-0" }, "استكمال")
        ),

        (function() {
          var membership = utils.getUserMembershipDates
            ? utils.getUserMembershipDates(currentUser)
            : null;
          var joinDateVal = "";
          if (membership) {
            var dateStr = membership.approvedText || membership.registeredText;
            if (dateStr) {
              joinDateVal = dateStr + (membership.tenureText ? (" (" + membership.tenureText + ")") : "");
            } else if (membership.tenureText) {
              joinDateVal = membership.tenureText;
            }
          }
          return React.createElement(
            "div",
            { className: "space-y-2" },
            renderInfoRow("📧", "البريد الإلكتروني", currentUser.email, "ltr"),
            currentPhone
              ? renderInfoRow("💬", "رقم الهاتف / الواتساب", currentPhone, "ltr")
              : renderInfoRow("💬", "رقم الهاتف / الواتساب", "غير مسجل بعد — أضفه من التعديل"),
            joinDateVal && renderInfoRow("🗓️", isAdmin ? "تاريخ الانضمام" : "تاريخ اعتماد الحساب", joinDateVal),
            currentUser.studyType && renderInfoRow("📚", "البرنامج الدراسي", currentUser.studyType + (currentUser.studyYear ? (" • " + currentUser.studyYear) : "")),
            currentUser.church && currentUser.church !== "غير محدد" && renderInfoRow("⛪", "الكنيسة", currentUser.church),
            currentUser.diocese && currentUser.diocese !== "غير محدد" && renderInfoRow("📍", "الإيبارشية", currentUser.diocese),
            currentUser.governorate && renderInfoRow("🗺️", "المحافظة", currentUser.governorate),

            // حالة إشعارات هذا الجهاز
            React.createElement(
              "div",
              { className: "flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 text-xs" },
              React.createElement(
                "span",
                { className: "flex items-center gap-2 text-slate-500 dark:text-slate-400 font-semibold" },
                React.createElement("span", null, "🔔"),
                React.createElement("span", null, "إشعارات هذا الجهاز")
              ),
              hasNotificationPermission
                ? React.createElement("span", { className: "font-bold text-emerald-600 dark:text-emerald-400" }, "مفعّلة ✓")
                : React.createElement(
                    "button",
                    {
                      type: "button",
                      onClick: function() {
                        onClose();
                        if (onToggleNotification) onToggleNotification();
                      },
                      className: "px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer transition"
                    },
                    "تفعيل الآن"
                  )
            )
          );
        })(),

        // زر تعديل البيانات الشخصية ورقم الهاتف
        React.createElement(
          "button",
          {
            type: "button",
            onClick: openEditMode,
            className: "w-full py-2.5 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800/70 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
          },
          React.createElement("span", null, "✏️"),
          React.createElement("span", null, "تعديل بياناتي ورقم الهاتف")
        ),

        // زر تقييم المنصة وتحديث الرأي
        onOpenAppRating && React.createElement(
          "button",
          {
            type: "button",
            onClick: function() {
              onClose();
              onOpenAppRating();
            },
            className: "w-full py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
          },
          React.createElement("span", null, "⭐"),
          React.createElement("span", null, currentUser.appRatingStatus === "rated" ? "تحديث تقييمك للمنصة" : "قيّم المنصة الآن")
        ),

        // أزرار الإجراءات الواضحة
        React.createElement(
          "div",
          { className: "grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() {
                onClose();
                if (onOpenAuth) onOpenAuth();
              },
              className: "py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
            },
            React.createElement("span", null, "🔄"),
            React.createElement("span", null, "تبديل الحساب")
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function() {
                onClose();
                if (onLogout) onLogout();
              },
              className: "py-2.5 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
            },
            React.createElement("span", null, "🚪"),
            React.createElement("span", null, "تسجيل الخروج")
          )
        )
      )
    )
  );
};
