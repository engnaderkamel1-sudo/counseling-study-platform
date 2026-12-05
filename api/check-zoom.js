// Vercel Serverless Function: Automated Zoom Link Expiration & Reminder Dispatcher
// Checks active Zoom links, sends Web Push notifications before lectures,
// and automatically clears expired Zoom links at 9:00 PM (21:00) on lecture day.

const webpush = require('web-push');

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || 'BAtx_VsX7sQqBLrErkVgQhJXjecTxKV0ohn_ICVeQsAjuskf2dAqTKA3982-WlTVeDiPMQ9ubQaBmfnlgW07660';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || 'i9f-hoomB134FdYKUoXvVCG8phABT6VnxWHTA7tsmOE';

try {
  webpush.setVapidDetails(
    'mailto:eng.nader.reda@gmail.com',
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
} catch (vErr) {
  console.warn('VAPID initialization error:', vErr);
}

function parseEgyptDateTime(now) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const parts = formatter.formatToParts(now);
  const m = {};
  for (const p of parts) m[p.type] = p.value;

  const year = parseInt(m.year, 10);
  const month = parseInt(m.month, 10) - 1;
  const day = parseInt(m.day, 10);
  const hour = parseInt(m.hour, 10);
  const minute = parseInt(m.minute, 10);

  return {
    year,
    month,
    day,
    hour,
    minute,
    dateString: m.year + '-' + m.month + '-' + m.day,
    currentDate: new Date(year, month, day, hour, minute, 0)
  };
}

function parseLectureSchedule(dateStr, timeStr, notesStr) {
  if (!dateStr) return null;
  const cleanDate = String(dateStr).trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const p = cleanDate.split(/[-/.]/);
  let year = 0, month = 0, day = 0;
  if (p.length === 3) {
    if (p[0].length === 4) {
      year = parseInt(p[0], 10);
      month = parseInt(p[1], 10) - 1;
      day = parseInt(p[2], 10);
    } else {
      day = parseInt(p[0], 10);
      month = parseInt(p[1], 10) - 1;
      year = parseInt(p[2], 10);
      if (year < 100) year += 2000;
    }
  }

  // فحص ذكي: إذا كان نص موعد زوم يحتوي على تاريخ محدد صريح (مثل Nov 28, 2026 أو 2026-11-28) يتم اعتماده كتاريخ اللقاء
  const rawText = ((timeStr || '') + ' ' + (notesStr || '')).toLowerCase();
  const engMonths = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const mDate1 = rawText.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s*(\d{4})/);
  if (mDate1 && mDate1[1] && mDate1[2] && mDate1[3]) {
    month = engMonths[mDate1[1].slice(0, 3)];
    day = parseInt(mDate1[2], 10);
    year = parseInt(mDate1[3], 10);
  } else {
    const mDate2 = rawText.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (mDate2 && mDate2[1] && mDate2[2] && mDate2[3]) {
      year = parseInt(mDate2[1], 10);
      month = parseInt(mDate2[2], 10) - 1;
      day = parseInt(mDate2[3], 10);
    }
  }

  if (!year || isNaN(year)) return null;

  const textToScan = ((timeStr || '') + ' ' + (notesStr || '')).toLowerCase();
  let hours = 18; // افتراضياً السادسة مساءً لمحاضرات المشورة
  let mins = 0;
  let isPm = false;
  let isAm = false;

  if (/مساء|مساءً|م\b|م\.|pm/.test(textToScan)) isPm = true;
  if (/صباح|صباحا|صباحاً|ص\b|ص\.|am/.test(textToScan)) isAm = true;

  // محاولة التقاط الوقت بصيغة رقمية دقيقة تعتمد النقطتين الفاصلتين أو الكلمات الدلالية
  let rawH = null, rawM = 0, suf = '';
  const match = textToScan.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|ص|م|صباحا|صباحاً|مساء|مساءً)?/);
  if (match) {
    rawH = parseInt(match[1], 10);
    rawM = parseInt(match[2], 10);
    suf = (match[3] || '').toLowerCase();
  } else {
    const match2 = textToScan.match(/(?:الساعة|توقيت|موعد|من)\s*(\d{1,2})\s*(am|pm|ص|م|صباحا|صباحاً|مساء|مساءً)?/);
    if (match2) {
      rawH = parseInt(match2[1], 10);
      suf = (match2[2] || '').toLowerCase();
    } else {
      const match3 = textToScan.match(/\b(\d{1,2})\s*(am|pm|ص|م|صباحا|صباحاً|مساء|مساءً)\b/);
      if (match3) {
        rawH = parseInt(match3[1], 10);
        suf = (match3[2] || '').toLowerCase();
      }
    }
  }

  if (rawH !== null && rawH >= 0 && rawH <= 23) {
    hours = rawH;
    mins = rawM;
    if (/مساء|مساءً|م|pm/.test(suf)) isPm = true;
    if (/صباح|صباحا|صباحاً|ص|am/.test(suf)) isAm = true;

    if (hours < 12 && isPm) hours += 12;
    else if (hours === 12 && isAm) hours = 0;
    else if (hours < 12 && !isAm && hours >= 4 && hours <= 11) hours += 12;
  }

  const targetDate = new Date(year, month, day, hours, mins, 0);
  const cutoffDate = new Date(year, month, day, 21, 0, 0); // 9:00 PM cutoff

  const displayH = hours % 12 || 12;
  const displayAmPm = hours >= 12 ? 'مساءً' : 'صباحاً';
  const formattedTime = (displayH < 10 ? '0' + displayH : displayH) + ':' + (mins < 10 ? '0' + mins : mins) + ' ' + displayAmPm;

  return {
    year,
    month,
    day,
    hours,
    mins,
    targetDate,
    cutoffDate,
    formattedTime,
    dateString: year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0')
  };
}

async function fetchSubscribedDevices() {
  const subscriptions = [];
  try {
    const firestoreUrl = 'https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/users?pageSize=300';
    const fsRes = await fetch(firestoreUrl);
    if (!fsRes.ok) return [];

    const fsData = await fsRes.json();
    const docs = fsData.documents || [];

    for (const doc of docs) {
      const fields = doc.fields || {};
      const status = fields.status && fields.status.stringValue;
      if (status === 'rejected') continue;

      if (fields.pushSubscription && fields.pushSubscription.stringValue) {
        try {
          const parsed = JSON.parse(fields.pushSubscription.stringValue);
          if (parsed && parsed.endpoint) subscriptions.push(parsed);
        } catch (e) {}
      }

      if (fields.pushSubscriptions && fields.pushSubscriptions.arrayValue && fields.pushSubscriptions.arrayValue.values) {
        for (const item of fields.pushSubscriptions.arrayValue.values) {
          const raw = item && item.stringValue;
          if (!raw) continue;
          try {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.endpoint) subscriptions.push(parsed);
          } catch (e) {}
        }
      }
    }
  } catch (err) {
    console.warn('Error fetching subscribed devices:', err);
  }

  return Array.from(new Map(subscriptions.map(s => [s.endpoint, s])).values());
}

async function sendWebPushToAll(devices, payloadObj) {
  if (!devices || devices.length === 0) return 0;
  const payloadStr = JSON.stringify(payloadObj);
  const pushTTL = 7200; // ساعتان لتنبيهات زوم

  const results = await Promise.allSettled(
    devices.map(sub =>
      webpush.sendNotification(
        sub,
        Buffer.from(payloadStr, 'utf8'),
        {
          TTL: pushTTL,
          urgency: 'high',
          headers: { 'Urgency': 'high' }
        }
      )
    )
  );

  return results.filter(r => r.status === 'fulfilled').length;
}

async function fetchAllLectures() {
  const allDocs = [];
  let pageToken = null;
  const baseUrl = 'https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/lectures?pageSize=100';

  while (true) {
    const url = pageToken ? `${baseUrl}&pageToken=${encodeURIComponent(pageToken)}` : baseUrl;
    const res = await fetch(url);
    if (!res.ok) break;
    const data = await res.json();
    if (Array.isArray(data.documents)) {
      allDocs.push(...data.documents);
    }
    if (data.nextPageToken) {
      pageToken = data.nextPageToken;
    } else {
      break;
    }
  }
  return allDocs;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const now = new Date();
  const egyptTime = parseEgyptDateTime(now);
  const egNowDate = egyptTime.currentDate;

  const stats = {
    checkedAt: egyptTime.dateString + ' ' + egyptTime.hour + ':' + egyptTime.minute,
    totalLecturesScanned: 0,
    expiredZoomCleared: [],
    remindersDispatched: []
  };

  try {
    // 1. جلب كافة المحاضرات من فايربيز مع دعم كامل لجميع الصفحات (Pagination)
    const docs = await fetchAllLectures();
    stats.totalLecturesScanned = docs.length;

    let devicesCache = null;
    const getDevices = async () => {
      if (!devicesCache) devicesCache = await fetchSubscribedDevices();
      return devicesCache;
    };

    for (const doc of docs) {
      const docName = doc.name || '';
      const docId = docName.split('/').pop();
      const fields = doc.fields || {};

      const zoomUrl = (fields.zoomUrl && fields.zoomUrl.stringValue ? fields.zoomUrl.stringValue : '').trim();
      const dateStr = fields.date && fields.date.stringValue;
      const startTime = fields.startTime && fields.startTime.stringValue;
      const zoomTimeStr = fields.zoomTimeStr && fields.zoomTimeStr.stringValue;
      const notes = fields.notes && fields.notes.stringValue;
      const title = (fields.title && fields.title.stringValue) || 'المحاضرة';

      if (!dateStr) continue;

      const sched = parseLectureSchedule(dateStr, zoomTimeStr || startTime, notes);
      if (!sched) continue;

      // -------------------------------------------------------------
      // أ. فحص انتهاء رابط الزووم (الساعة 9:00 مساءً من يوم المحاضرة أو بعدها)
      // حماية فائقة: إذا تم تعديل أو إضافة الرابط خلال آخر 12 ساعة لا يتم مسحه نهائياً
      // -------------------------------------------------------------
      const updatedAtStr = fields.updatedAt && fields.updatedAt.timestampValue;
      const isRecentlyUpdated = updatedAtStr && (now.getTime() - new Date(updatedAtStr).getTime() < 12 * 3600 * 1000);
      const isPastCutoff = !isRecentlyUpdated && (egNowDate.getTime() >= sched.cutoffDate.getTime());
      if (zoomUrl && isPastCutoff) {
        // مسح رابط زوم وبيانات القاعة تلقائياً من فايربيز
        const patchUrl = `https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/lectures/${docId}?updateMask.fieldPaths=zoomUrl&updateMask.fieldPaths=meetingId&updateMask.fieldPaths=passcode&updateMask.fieldPaths=zoomExpiredAt`;
        await fetch(patchUrl, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              zoomUrl: { stringValue: '' },
              meetingId: { stringValue: '' },
              passcode: { stringValue: '' },
              zoomExpiredAt: { stringValue: now.toISOString() }
            }
          })
        }).catch(e => console.warn('Patch clear zoom error:', e));

        stats.expiredZoomCleared.push({ id: docId, title: title, cutoff: sched.cutoffDate });
        continue; // تم إنهاء الرابط بنجاح، لا يتم إرسال أي تذكير له
      }

      // إذا لم يكن هناك رابط زوم مفعل حالياً لا داعي للتذكير
      if (!zoomUrl) continue;

      // -------------------------------------------------------------
      // ب. فحص إرسال التنبيهات السحابية (Push Notifications)
      // -------------------------------------------------------------
      const diffMs = sched.targetDate.getTime() - egNowDate.getTime();
      const diffMinutes = Math.round(diffMs / 60000);

      const reminder1hSent = fields.zoomReminder1hSent && fields.zoomReminder1hSent.booleanValue;
      const reminderOpenSent = fields.zoomReminderOpenSent && fields.zoomReminderOpenSent.booleanValue;
      const reminder1dSent = fields.zoomReminder1dSent && fields.zoomReminder1dSent.booleanValue;

      // 1. تذكير قبل المحاضرة بساعة (بين 45 و 75 دقيقة قبل الموعد)
      if (diffMinutes >= 45 && diffMinutes <= 75 && !reminder1hSent) {
        const devices = await getDevices();
        const notifPayload = {
          title: `⏰ تذكير: محاضرة «${title}» تبدأ بعد قليل`,
          body: `الموعد: الساعة ${sched.formattedTime} عبر زووم • القاعة جاهزة، اضغط هنا للدخول المباشر!`,
          url: zoomUrl,
          zoomUrl: zoomUrl,
          tag: `zoom_rem_${docId}_1h`,
          expireAt: sched.cutoffDate.getTime()
        };

        const sentCount = await sendWebPushToAll(devices, notifPayload);

        // تحديث حالة الإرسال في فايربيز حتى لا يتكرر
        const patchSentUrl = `https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/lectures/${docId}?updateMask.fieldPaths=zoomReminder1hSent`;
        await fetch(patchSentUrl, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              zoomReminder1hSent: { booleanValue: true }
            }
          })
        }).catch(() => {});

        // إضافة الإشعار في جدول الإشعارات
        await fetch('https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/notifications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              title: { stringValue: notifPayload.title },
              body: { stringValue: notifPayload.body },
              type: { stringValue: 'zoom_reminder' },
              reminderType: { stringValue: '1hour' },
              lectureId: { stringValue: docId },
              tag: { stringValue: notifPayload.tag },
              zoomUrl: { stringValue: zoomUrl },
              target: { stringValue: 'all' },
              linkTab: { stringValue: 'lectures' },
              createdAt: { timestampValue: now.toISOString() }
            }
          })
        }).catch(() => {});

        stats.remindersDispatched.push({ id: docId, type: '1hour', sentCount });
      }

      // 2. تذكير بدء المحاضرة الفعلي (من قبل الموعد بـ 15 دقيقة حتى 10 دقائق بعد البدء)
      if (diffMinutes >= -15 && diffMinutes <= 10 && !reminderOpenSent) {
        const devices = await getDevices();
        const notifPayload = {
          title: `🚀 قاعة زووم مفتوحة الآن: «${title}»`,
          body: `بدأت المحاضرة الآن! اضغط للدخول المباشر فوراً عبر زووم.`,
          url: zoomUrl,
          zoomUrl: zoomUrl,
          tag: `zoom_rem_${docId}_opening`,
          expireAt: sched.cutoffDate.getTime()
        };

        const sentCount = await sendWebPushToAll(devices, notifPayload);

        // تحديث حالة الإرسال في فايربيز
        const patchSentUrl = `https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/lectures/${docId}?updateMask.fieldPaths=zoomReminderOpenSent`;
        await fetch(patchSentUrl, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              zoomReminderOpenSent: { booleanValue: true }
            }
          })
        }).catch(() => {});

        // إضافة الإشعار في جدول الإشعارات
        await fetch('https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/notifications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              title: { stringValue: notifPayload.title },
              body: { stringValue: notifPayload.body },
              type: { stringValue: 'zoom_reminder' },
              reminderType: { stringValue: 'opening' },
              lectureId: { stringValue: docId },
              tag: { stringValue: notifPayload.tag },
              zoomUrl: { stringValue: zoomUrl },
              target: { stringValue: 'all' },
              linkTab: { stringValue: 'lectures' },
              createdAt: { timestampValue: now.toISOString() }
            }
          })
        }).catch(() => {});

        stats.remindersDispatched.push({ id: docId, type: 'opening', sentCount });
      }

      // 3. تذكير قبل المحاضرة بيوم كامل (بين 22 إلى 26 ساعة قبل البدء)
      if (diffMinutes >= (22 * 60) && diffMinutes <= (26 * 60) && !reminder1dSent) {
        const devices = await getDevices();
        const notifPayload = {
          title: `📅 تذكير: غداً موعد محاضرة «${title}»`,
          body: `غداً بإذن ربنا موعدنا مع محاضرة «${title}» الساعة ${sched.formattedTime} عبر زووم • جهّز نفسك واستعد!`,
          url: zoomUrl,
          zoomUrl: zoomUrl,
          tag: `zoom_rem_${docId}_1d`,
          expireAt: sched.cutoffDate.getTime()
        };

        const sentCount = await sendWebPushToAll(devices, notifPayload);

        // تحديث حالة الإرسال في فايربيز
        const patchSentUrl = `https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/lectures/${docId}?updateMask.fieldPaths=zoomReminder1dSent`;
        await fetch(patchSentUrl, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              zoomReminder1dSent: { booleanValue: true }
            }
          })
        }).catch(() => {});

        // إضافة الإشعار في جدول الإشعارات
        await fetch('https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/notifications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              title: { stringValue: notifPayload.title },
              body: { stringValue: notifPayload.body },
              type: { stringValue: 'zoom_reminder' },
              reminderType: { stringValue: '1day' },
              lectureId: { stringValue: docId },
              tag: { stringValue: notifPayload.tag },
              zoomUrl: { stringValue: zoomUrl },
              target: { stringValue: 'all' },
              linkTab: { stringValue: 'lectures' },
              createdAt: { timestampValue: now.toISOString() }
            }
          })
        }).catch(() => {});

        stats.remindersDispatched.push({ id: docId, type: '1day', sentCount });
      }
    }

    if (stats.expiredZoomCleared.length > 0) {
      const syncMetaUrl = 'https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/settings/sync_meta?updateMask.fieldPaths=lecturesVersion&updateMask.fieldPaths=updatedAt';
      await fetch(syncMetaUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            lecturesVersion: { integerValue: String(Date.now()) },
            updatedAt: { stringValue: now.toISOString() }
          }
        })
      }).catch(e => console.warn('Sync meta update notice:', e));
    }

    return res.status(200).json({
      success: true,
      stats: stats
    });
  } catch (error) {
    console.error('Error in check-zoom handler:', error);
    return res.status(500).json({ error: error.message, stack: error.stack });
  }
};
