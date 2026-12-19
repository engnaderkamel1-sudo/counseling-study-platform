// Vercel Serverless Function: Automated Dynamic Zoom Link Expiration & Reminder Dispatcher
// Works 24/7 for morning, afternoon, and evening lectures (Africa/Cairo timezone).
// Stages: 1 day before, 1 hour before, right before (soon: 5-35m), at opening (-15 to +4m),
// and automatically clears expired Zoom links at 9:00 PM (21:00 Cairo) on lecture day.

const webpush = require('web-push');

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || 'BAtx_VsX7sQqBLrErkVgQhJXjecTxKV0ohn_ICVeQsAjuskf2dAqTKA3982-WlTVeDiPMQ9ubQaBmfnlgW07660';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || 'i9f-hoomB134FdYKUoXvVCG8phABT6VnxWHTA7tsmOE';
const FIRESTORE_BASE = 'https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents';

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
    hourCycle: 'h23'
  });
  const parts = formatter.formatToParts(now);
  const m = {};
  for (const p of parts) m[p.type] = p.value;

  const year = parseInt(m.year, 10);
  const month = parseInt(m.month, 10) - 1;
  const day = parseInt(m.day, 10);
  let hour = parseInt(m.hour, 10);
  if (hour === 24) hour = 0;
  const minute = parseInt(m.minute, 10);

  return {
    year,
    month,
    day,
    hour,
    minute,
    dateString: `${m.year}-${m.month}-${m.day}`,
    currentDate: new Date(year, month, day, hour, minute, 0)
  };
}

function normalizeArabicDigits(str) {
  if (!str) return '';
  return String(str).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
}

function extractExplicitDateFromText(txt) {
  const s = String(txt || '').toLowerCase();
  const engMonths = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const m1 = s.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s*(\d{4})/);
  if (m1 && m1[1] && m1[2] && m1[3]) {
    return { year: parseInt(m1[3], 10), month: engMonths[m1[1].slice(0, 3)], day: parseInt(m1[2], 10) };
  }
  const m2 = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m2 && m2[1] && m2[2] && m2[3]) {
    return { year: parseInt(m2[1], 10), month: parseInt(m2[2], 10) - 1, day: parseInt(m2[3], 10) };
  }
  return null;
}

function extractTimeFromSegment(seg) {
  const textToScan = normalizeArabicDigits(String(seg || '')).trim();
  if (!textToScan) return null;

  let rawH = null, rawM = 0, suffix = '';
  const tMatch = textToScan.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|صباحاً|صباحا|مساءً|مساءا|مساء|ظهراً|ظهرا|ظهر|عصراً|عصرا|ص|م)?/i);
  if (tMatch) {
    rawH = parseInt(tMatch[1], 10);
    rawM = parseInt(tMatch[2], 10);
    suffix = (tMatch[3] || '').toLowerCase();
  } else {
    const tMatch2 = textToScan.match(/(?:الساعة|توقيت|موعد|من)\s*(\d{1,2})\s*(am|pm|صباحاً|صباحا|مساءً|مساءا|مساء|ظهراً|ظهرا|ظهر|عصراً|عصرا|ص|م)?/i);
    if (tMatch2) {
      rawH = parseInt(tMatch2[1], 10);
      suffix = (tMatch2[2] || '').toLowerCase();
    } else {
      const tMatch3 = textToScan.match(/(?:^|\s)(\d{1,2})\s*(am|pm|صباحاً|صباحا|مساءً|مساءا|مساء|ظهراً|ظهرا|ظهر|عصراً|عصرا|ص|م)(?=$|[\s.,،\-)])/i);
      if (tMatch3) {
        rawH = parseInt(tMatch3[1], 10);
        suffix = (tMatch3[2] || '').toLowerCase();
      }
    }
  }

  if (rawH === null || rawH < 0 || rawH > 23) return null;

  let segPm = /(?:مساءً|مساءا|مساء|ظهراً|ظهرا|ظهر|عصراً|عصرا|عصر|\bpm\b|(?:^|[\s\d:.])م(?=$|[\s.,،\-)]))/i.test(textToScan);
  let segAm = /(?:صباحاً|صباحا|صباح|\bam\b|(?:^|[\s\d:.])ص(?=$|[\s.,،\-)]))/i.test(textToScan);

  if (suffix) {
    if (/^(?:pm|مساءً|مساءا|مساء|ظهراً|ظهرا|ظهر|عصراً|عصرا|م)$/i.test(suffix)) {
      segPm = true;
      segAm = false;
    } else if (/^(?:am|صباحاً|صباحا|ص)$/i.test(suffix)) {
      segAm = true;
      segPm = false;
    }
  }

  let hours = rawH;
  if (hours < 12 && segPm) hours += 12;
  else if (hours === 12 && segAm) hours = 0;
  else if (hours < 12 && !segAm && !segPm && hours >= 4 && hours <= 8) hours += 12;

  return { hours, mins: rawM };
}

function parseLectureSchedule(dateStr, timeStr, notesStr) {
  if (!dateStr) return null;
  const cleanDate = normalizeArabicDigits(String(dateStr).trim());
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

  const explicitDate = extractExplicitDateFromText(timeStr) || extractExplicitDateFromText(notesStr);
  if (explicitDate) {
    year = explicitDate.year;
    month = explicitDate.month;
    day = explicitDate.day;
  }

  if (!year || isNaN(year)) return null;

  const parsedTime = extractTimeFromSegment(timeStr) || extractTimeFromSegment(notesStr);
  const hours = parsedTime ? parsedTime.hours : 18;
  const mins = parsedTime ? parsedTime.mins : 0;

  const targetDate = new Date(year, month, day, hours, mins, 0);
  const cutoffDate = new Date(year, month, day, 21, 0, 0); // 9:00 PM Cairo cutoff

  const displayH = hours % 12 || 12;
  const displayAmPm = hours >= 12 ? 'مساءً' : 'صباحاً';
  const formattedTime = `${displayH < 10 ? '0' + displayH : displayH}:${mins < 10 ? '0' + mins : mins} ${displayAmPm}`;

  return {
    year,
    month,
    day,
    hours,
    mins,
    targetDate,
    cutoffDate,
    formattedTime,
    dateString: `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  };
}

async function fetchAllCollectionDocs(collectionName, pageSize = 100, fieldPaths = []) {
  const allDocs = [];
  let pageToken = null;
  const maskQuery = Array.isArray(fieldPaths) && fieldPaths.length > 0
    ? '&' + fieldPaths.map(fp => `mask.fieldPaths=${encodeURIComponent(fp)}`).join('&')
    : '';
  const baseUrl = `${FIRESTORE_BASE}/${collectionName}?pageSize=${pageSize}${maskQuery}`;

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

async function fetchSubscribedDevices() {
  const endpointToSub = new Map();
  const userRecords = [];

  try {
    const docs = await fetchAllCollectionDocs('users', 200, ['status', 'pushSubscription', 'pushSubscriptions']);
    for (const doc of docs) {
      const fields = doc.fields || {};
      const status = fields.status && fields.status.stringValue;
      if (status === 'rejected') continue;

      const userId = (doc.name || '').split('/').pop();
      const singleRaw = fields.pushSubscription && fields.pushSubscription.stringValue ? fields.pushSubscription.stringValue : '';
      const multiValues = (fields.pushSubscriptions && fields.pushSubscriptions.arrayValue && fields.pushSubscriptions.arrayValue.values) || [];

      const userEndpoints = [];
      if (singleRaw) {
        try {
          const parsed = JSON.parse(singleRaw);
          if (parsed && parsed.endpoint) {
            endpointToSub.set(parsed.endpoint, parsed);
            userEndpoints.push(parsed.endpoint);
          }
        } catch (e) {}
      }
      for (const item of multiValues) {
        const raw = item && item.stringValue;
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.endpoint) {
            endpointToSub.set(parsed.endpoint, parsed);
            userEndpoints.push(parsed.endpoint);
          }
        } catch (e) {}
      }

      if (userEndpoints.length > 0) {
        userRecords.push({ userId, singleRaw, multiValues, endpoints: userEndpoints });
      }
    }
  } catch (err) {
    console.warn('Error fetching subscribed devices:', err);
  }

  return {
    devices: Array.from(endpointToSub.values()),
    userRecords
  };
}

async function sendWebPushToAll(devices, payloadObj) {
  if (!devices || devices.length === 0) return { sentCount: 0, failedCount: 0, deadEndpoints: [] };
  const payloadStr = JSON.stringify(payloadObj);
  const pushTTL = 7200;

  const deadEndpoints = [];
  let sentCount = 0;
  let failedCount = 0;

  await Promise.allSettled(
    devices.map(sub =>
      webpush.sendNotification(
        sub,
        Buffer.from(payloadStr, 'utf8'),
        { TTL: pushTTL, urgency: 'high' }
      ).then(() => {
        sentCount++;
      }).catch(err => {
        failedCount++;
        if (err && (err.statusCode === 410 || err.statusCode === 404) && sub && sub.endpoint) {
          deadEndpoints.push(sub.endpoint);
        }
      })
    )
  );

  return { sentCount, failedCount, deadEndpoints };
}

async function pruneDeadSubscriptions(userRecords, deadEndpoints) {
  if (!deadEndpoints || deadEndpoints.length === 0 || !userRecords || userRecords.length === 0) return 0;
  const deadSet = new Set(deadEndpoints);
  let cleanedUsers = 0;

  for (const rec of userRecords) {
    if (!rec.endpoints.some(ep => deadSet.has(ep))) continue;

    let newSingle = rec.singleRaw;
    if (newSingle) {
      try {
        const p = JSON.parse(newSingle);
        if (p && deadSet.has(p.endpoint)) newSingle = '';
      } catch (e) {}
    }

    const newMultiValues = [];
    for (const item of rec.multiValues) {
      const raw = item && item.stringValue;
      if (!raw) continue;
      try {
        const p = JSON.parse(raw);
        if (p && p.endpoint && !deadSet.has(p.endpoint)) {
          newMultiValues.push({ stringValue: raw });
        }
      } catch (e) {}
    }

    if (!newSingle && newMultiValues.length > 0) {
      newSingle = newMultiValues[newMultiValues.length - 1].stringValue;
    }

    const patchUrl = `${FIRESTORE_BASE}/users/${encodeURIComponent(rec.userId)}?updateMask.fieldPaths=pushSubscription&updateMask.fieldPaths=pushSubscriptions`;
    await fetch(patchUrl, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          pushSubscription: { stringValue: newSingle },
          pushSubscriptions: { arrayValue: { values: newMultiValues } }
        }
      })
    }).then(() => { cleanedUsers++; }).catch(() => {});
  }

  return cleanedUsers;
}

async function dispatchStageReminder({
  docId,
  title,
  zoomUrl,
  meetingId,
  passcode,
  flagField,
  reminderType,
  tagSuffix,
  notifTitle,
  notifBody,
  cutoffMs,
  nowIso,
  getSubBundle
}) {
  const bundle = await getSubBundle();
  const tagKey = `zoom_rem_${docId}_${tagSuffix}`;
  const notifPayload = {
    title: notifTitle,
    body: notifBody,
    url: zoomUrl,
    zoomUrl,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: tagKey,
    expireAt: cutoffMs
  };

  const pushResult = await sendWebPushToAll(bundle.devices, notifPayload);

  if (pushResult.deadEndpoints.length > 0) {
    await pruneDeadSubscriptions(bundle.userRecords, pushResult.deadEndpoints);
  }

  const patchSentUrl = `${FIRESTORE_BASE}/lectures/${encodeURIComponent(docId)}?updateMask.fieldPaths=${encodeURIComponent(flagField)}`;
  await fetch(patchSentUrl, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        [flagField]: { booleanValue: true }
      }
    })
  }).catch(() => {});

  await fetch(`${FIRESTORE_BASE}/notifications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        title: { stringValue: notifTitle },
        body: { stringValue: notifBody },
        type: { stringValue: 'zoom_reminder' },
        reminderType: { stringValue: reminderType },
        lectureId: { stringValue: docId },
        tag: { stringValue: tagKey },
        zoomUrl: { stringValue: zoomUrl },
        meetingId: { stringValue: meetingId || '' },
        passcode: { stringValue: passcode || '' },
        target: { stringValue: 'all' },
        linkTab: { stringValue: 'lectures' },
        createdAt: { timestampValue: nowIso }
      }
    })
  }).catch(() => {});

  return {
    id: docId,
    title,
    type: reminderType,
    sentCount: pushResult.sentCount,
    failedCount: pushResult.failedCount,
    deadCleaned: pushResult.deadEndpoints.length
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const egyptTime = parseEgyptDateTime(now);
  const egNowDate = egyptTime.currentDate;

  const stats = {
    checkedAt: `${egyptTime.dateString} ${egyptTime.hour}:${String(egyptTime.minute).padStart(2, '0')}`,
    totalLecturesScanned: 0,
    activeZoomLectures: 0,
    expiredZoomCleared: [],
    remindersDispatched: []
  };

  try {
    const docs = await fetchAllCollectionDocs('lectures', 100, [
      'title',
      'date',
      'startTime',
      'zoomTimeStr',
      'notes',
      'zoomUrl',
      'meetingId',
      'passcode',
      'updatedAt',
      'zoomReminder1dSent',
      'zoomReminder1hSent',
      'zoomReminderSoonSent',
      'zoomReminderOpenSent'
    ]);
    stats.totalLecturesScanned = docs.length;

    let subBundleCache = null;
    const getSubBundle = async () => {
      if (!subBundleCache) subBundleCache = await fetchSubscribedDevices();
      return subBundleCache;
    };

    for (const doc of docs) {
      const docId = (doc.name || '').split('/').pop();
      const fields = doc.fields || {};

      const zoomUrl = (fields.zoomUrl && fields.zoomUrl.stringValue ? fields.zoomUrl.stringValue : '').trim();
      const dateStr = fields.date && fields.date.stringValue;
      const startTime = fields.startTime && fields.startTime.stringValue;
      const zoomTimeStr = fields.zoomTimeStr && fields.zoomTimeStr.stringValue;
      const notes = fields.notes && fields.notes.stringValue;
      const meetingId = (fields.meetingId && fields.meetingId.stringValue) || '';
      const passcode = (fields.passcode && fields.passcode.stringValue) || '';
      const title = (fields.title && fields.title.stringValue) || 'المحاضرة';

      if (!dateStr) continue;

      const sched = parseLectureSchedule(dateStr, zoomTimeStr || startTime, notes);
      if (!sched) continue;

      // أ. مسح رابط الزووم تلقائياً الساعة 9:00 مساءً بتوقيت القاهرة (مع حماية 12 ساعة للروابط المحدثة حديثاً)
      const updatedAtStr = fields.updatedAt && fields.updatedAt.timestampValue;
      const isRecentlyUpdated = updatedAtStr && (now.getTime() - new Date(updatedAtStr).getTime() < 12 * 3600 * 1000);
      const isPastCutoff = !isRecentlyUpdated && (egNowDate.getTime() >= sched.cutoffDate.getTime());

      if (zoomUrl && isPastCutoff) {
        const patchUrl = `${FIRESTORE_BASE}/lectures/${encodeURIComponent(docId)}?updateMask.fieldPaths=zoomUrl&updateMask.fieldPaths=meetingId&updateMask.fieldPaths=passcode&updateMask.fieldPaths=zoomExpiredAt`;
        await fetch(patchUrl, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              zoomUrl: { stringValue: '' },
              meetingId: { stringValue: '' },
              passcode: { stringValue: '' },
              zoomExpiredAt: { stringValue: nowIso }
            }
          })
        }).catch(e => console.warn('Patch clear zoom error:', e));

        stats.expiredZoomCleared.push({ id: docId, title, cutoff: sched.cutoffDate });
        continue;
      }

      if (!zoomUrl) continue;
      stats.activeZoomLectures++;

      // ب. حساب الفارق الزمني بالدقائق بتوقيت القاهرة وإرسال المراحل المناسبة بدون فجوات
      const diffMs = sched.targetDate.getTime() - egNowDate.getTime();
      const diffMinutes = Math.round(diffMs / 60000);

      const reminder1dSent = !!(fields.zoomReminder1dSent && fields.zoomReminder1dSent.booleanValue);
      const reminder1hSent = !!(fields.zoomReminder1hSent && fields.zoomReminder1hSent.booleanValue);
      const reminderSoonSent = !!(fields.zoomReminderSoonSent && fields.zoomReminderSoonSent.booleanValue);
      const reminderOpenSent = !!(fields.zoomReminderOpenSent && fields.zoomReminderOpenSent.booleanValue);

      const commonCtx = {
        docId,
        title,
        zoomUrl,
        meetingId,
        passcode,
        cutoffMs: sched.cutoffDate.getTime(),
        nowIso,
        getSubBundle
      };

      // 1. تذكير قبل المحاضرة بيوم كامل (22 إلى 26 ساعة قبل الموعد)
      if (diffMinutes >= (22 * 60) && diffMinutes <= (26 * 60) && !reminder1dSent) {
        const res1d = await dispatchStageReminder({
          ...commonCtx,
          flagField: 'zoomReminder1dSent',
          reminderType: '1day',
          tagSuffix: '1d',
          notifTitle: `📅 تذكير: غداً موعد محاضرة «${title}»`,
          notifBody: `غداً بإذن ربنا موعدنا مع محاضرة «${title}» الساعة ${sched.formattedTime} عبر زووم • جهّز نفسك واستعد!`
        });
        stats.remindersDispatched.push(res1d);
      }

      // 2. تذكير قبل المحاضرة بساعة (40 إلى 85 دقيقة قبل الموعد)
      if (diffMinutes >= 40 && diffMinutes <= 85 && !reminder1hSent) {
        const res1h = await dispatchStageReminder({
          ...commonCtx,
          flagField: 'zoomReminder1hSent',
          reminderType: '1hour',
          tagSuffix: '1h',
          notifTitle: `⏰ تذكير: محاضرة «${title}» تبدأ خلال ساعة`,
          notifBody: `الموعد: الساعة ${sched.formattedTime} عبر زووم • جهّز نفسك، القاعة تفتح قريباً!`
        });
        stats.remindersDispatched.push(res1h);
      }

      // 3. تذكير قبل المحاضرة على طول (5 إلى 35 دقيقة قبل البدء)
      if (diffMinutes >= 5 && diffMinutes <= 35 && !reminderSoonSent) {
        const resSoon = await dispatchStageReminder({
          ...commonCtx,
          flagField: 'zoomReminderSoonSent',
          reminderType: 'soon',
          tagSuffix: 'soon',
          notifTitle: `🔔 اقترب الموعد: محاضرة «${title}» تبدأ بعد قليل`,
          notifBody: `الموعد: الساعة ${sched.formattedTime} عبر زووم • استعد الآن واضغط للدخول المباشر قبل البدء!`
        });
        stats.remindersDispatched.push(resSoon);
      }

      // 4. تذكير فتح القاعة لحظة البدء (-15 إلى 4 دقائق)
      if (diffMinutes >= -15 && diffMinutes <= 4 && !reminderOpenSent) {
        const resOpen = await dispatchStageReminder({
          ...commonCtx,
          flagField: 'zoomReminderOpenSent',
          reminderType: 'opening',
          tagSuffix: 'opening',
          notifTitle: `🚀 قاعة زووم مفتوحة الآن: «${title}»`,
          notifBody: 'بدأت المحاضرة الآن! اضغط للدخول المباشر فوراً عبر زووم.'
        });
        stats.remindersDispatched.push(resOpen);
      }
    }

    if (stats.expiredZoomCleared.length > 0) {
      const syncMetaUrl = `${FIRESTORE_BASE}/settings/sync_meta?updateMask.fieldPaths=lecturesVersion&updateMask.fieldPaths=updatedAt`;
      await fetch(syncMetaUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            lecturesVersion: { integerValue: String(Date.now()) },
            updatedAt: { stringValue: nowIso }
          }
        })
      }).catch(e => console.warn('Sync meta update notice:', e));
    }

    return res.status(200).json({
      success: true,
      stats
    });
  } catch (error) {
    console.error('Error in check-zoom handler:', error);
    return res.status(500).json({ error: error.message });
  }
};
