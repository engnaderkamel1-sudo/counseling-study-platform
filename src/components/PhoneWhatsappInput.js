// مكون إدخال رقم الهاتف والواتساب مع اختيار كود الدولة والتحقق الفوري من اكتمال الرقم
window.PhoneWhatsappInput = function(props) {
  var utils = window.APP_UTILS || {};
  var countries = utils.PHONE_COUNTRIES_LIST || [
    { code: "20", name: "مصر", flag: "🇪🇬", minLocal: 10, maxLocal: 10, stripLeadingZero: true, egyptMobile: true, example: "01012345678" },
    { code: "other", name: "دولة أخرى (أدخل الكود)", flag: "🌍", minLocal: 6, maxLocal: 12, stripLeadingZero: true, example: "" }
  ];

  var countryCode = props.countryCode !== undefined ? props.countryCode : "20";
  var customCountryCode = props.customCountryCode || "";
  var phoneLocal = props.phoneLocal || "";
  var required = props.required !== false;
  var label = props.label || "رقم الهاتف / الواتساب";
  var onChange = props.onChange;

  var selectedCountry = countries.find(function(c) { return c.code === countryCode; });

  var emitChange = function(nextCountry, nextCustom, nextPhone) {
    if (typeof onChange === "function") {
      onChange({
        countryCode: nextCountry,
        customCountryCode: nextCustom,
        phoneLocal: nextPhone
      });
    }
  };

  var handlePhoneInput = function(val) {
    var trimmed = String(val || "").trim();
    if ((trimmed.indexOf("+") === 0 || trimmed.indexOf("00") === 0) && trimmed.replace(/[^0-9]/g, "").length >= 5 && typeof utils.parseStoredPhone === "function") {
      var parsed = utils.parseStoredPhone(trimmed, trimmed.indexOf("+20") === 0 || trimmed.indexOf("0020") === 0 ? "القاهرة" : "خارج مصر / مقيم بالخارج");
      if (parsed && parsed.countryCode) {
        emitChange(parsed.countryCode, parsed.customCountryCode || "", parsed.phoneLocal || "");
        return;
      }
    }
    emitChange(countryCode, customCountryCode, val);
  };

  var liveStatus = null;
  if (String(phoneLocal || "").trim() && typeof utils.validateAndNormalizePhone === "function") {
    liveStatus = utils.validateAndNormalizePhone(phoneLocal, countryCode, customCountryCode, {
      allowEmpty: !required,
      throwOnError: false
    });
  }

  var placeholderText = (selectedCountry && selectedCountry.example)
    ? ("مثال: " + selectedCountry.example)
    : "أدخل رقم الهاتف بدون كود الدولة";

  return React.createElement(
    "div",
    { className: "space-y-1.5" },
    React.createElement(
      "label",
      { className: "block text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1" },
      React.createElement("span", { className: "text-emerald-600 dark:text-emerald-400" }, "💬"),
      React.createElement("span", null, label + (required ? " *" : ""))
    ),

    // اختيار الدولة + كود مخصص + خانة الرقم
    React.createElement(
      "div",
      { className: "grid grid-cols-1 sm:grid-cols-12 gap-2" },
      React.createElement(
        "div",
        { className: countryCode === "other" ? "sm:col-span-5" : "sm:col-span-5" },
        React.createElement(
          "select",
          {
            value: countryCode,
            required: required,
            onChange: function(e) { emitChange(e.target.value, e.target.value === "other" ? customCountryCode : "", phoneLocal); },
            className: "w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
          },
          !countryCode && React.createElement("option", { value: "" }, "🌍 اختر الدولة / الكود..."),
          countries.map(function(c) {
            return React.createElement(
              "option",
              { key: c.code, value: c.code },
              c.flag + " " + c.name + (c.code !== "other" ? (" (+" + c.code + ")") : "")
            );
          })
        )
      ),
      countryCode === "other" && React.createElement(
        "div",
        { className: "sm:col-span-3 relative" },
        React.createElement("input", {
          type: "tel",
          inputMode: "numeric",
          required: required,
          value: customCountryCode,
          onChange: function(e) {
            var clean = e.target.value.replace(/[^0-9]/g, "").slice(0, 4);
            emitChange(countryCode, clean, phoneLocal);
          },
          placeholder: "الكود (961)",
          dir: "ltr",
          className: "w-full pl-6 pr-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white text-center"
        }),
        React.createElement("span", { className: "absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400" }, "+")
      ),
      React.createElement(
        "div",
        { className: countryCode === "other" ? "sm:col-span-4" : "sm:col-span-7" },
        React.createElement("input", {
          type: "tel",
          inputMode: "tel",
          required: required,
          value: phoneLocal,
          onChange: function(e) { handlePhoneInput(e.target.value); },
          placeholder: placeholderText,
          dir: "ltr",
          className: "w-full px-3 py-2 rounded-xl border bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white text-right font-mono " +
            (liveStatus
              ? (liveStatus.isValid
                  ? "border-emerald-400 dark:border-emerald-600 focus:ring-2 focus:ring-emerald-500/30"
                  : "border-amber-400 dark:border-amber-600 focus:ring-2 focus:ring-amber-500/30")
              : "border-slate-300 dark:border-slate-700")
        })
      )
    ),

    // معاينة فورية لاكتمال وصحة الرقم
    liveStatus ? React.createElement(
      "div",
      {
        className: "text-[11px] px-2.5 py-1.5 rounded-lg font-semibold flex items-center justify-between gap-2 " +
          (liveStatus.isValid
            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60"
            : "bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60")
      },
      React.createElement("span", null, liveStatus.isValid ? ("✓ رقم مكتمل وصالح للواتساب") : ("⚠️ " + liveStatus.error)),
      liveStatus.isValid && liveStatus.internationalDisplay && React.createElement(
        "span",
        { dir: "ltr", className: "font-mono font-bold shrink-0" },
        liveStatus.internationalDisplay
      )
    ) : React.createElement(
      "p",
      { className: "text-[10px] text-slate-400 dark:text-slate-500" },
      countryCode === "20"
        ? "يجب إدخال 11 رقماً كاملاً (مثال: 01012345678)."
        : (countryCode
            ? "أدخل رقم الهاتف كاملاً بعد اختيار كود الدولة (حتى لو بدأ بصفر محلي سيعالجه النظام تلقائياً)."
            : "اختر دولتك أولاً ثم أدخل رقم الهاتف كاملاً.")
    )
  );
};
