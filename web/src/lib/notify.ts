import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const MATCH_CHANNEL = 'rabe3-matches';
const GOAL_CHANNEL = 'rabe3-goals';

export interface ReminderMatch {
  id: string;
  utc_date: string | null;
  status: string | null;
  home_team_name: string | null;
  away_team_name: string | null;
}

export const notificationsSupported = () => Capacitor.isNativePlatform();

export interface NotifyPrefs { kickoff: boolean; result: boolean; schedule: boolean; results: boolean }
const PREFS_KEY = 'rf-notify-prefs';
export const getNotifyPrefs = (): NotifyPrefs => {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) return { kickoff: true, result: true, schedule: true, results: true, ...JSON.parse(raw) };
  } catch { /* defaults below */ }
  return { kickoff: true, result: true, schedule: true, results: true };
};
export const setNotifyPrefs = (p: NotifyPrefs) => localStorage.setItem(PREFS_KEY, JSON.stringify(p));

function idFor(matchId: string, salt: number) {
  let h = salt;
  for (let i = 0; i < matchId.length; i += 1) h = (h * 31 + matchId.charCodeAt(i)) % 2147483000;
  return h;
}

/** Channels + permission. Safe to call on every app start. */
export async function initNotifications() {
  if (!notificationsSupported()) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') await LocalNotifications.requestPermissions();
    if (Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: MATCH_CHANNEL,
        name: 'مباريات فريقك',
        description: 'تنبيه قبل المباراة وعند نهايتها',
        importance: 4,
        visibility: 1,
      });
      await LocalNotifications.createChannel({
        id: GOAL_CHANNEL,
        name: 'الأهداف',
        description: 'تنبيه عند تسجيل هدف',
        importance: 5,
        visibility: 1,
      });
    }
  } catch {
    /* notifications are a bonus, never a blocker */
  }
}

/**
 * Re-schedule kickoff reminders for the matches currently on screen, so the
 * schedule always reflects the latest data instead of an earlier visit.
 */
export async function syncMatchReminders(matches: ReminderMatch[]) {
  if (!notificationsSupported()) return { scheduled: 0 };
  try {
    // Cancel only the kickoff reminders we scheduled earlier, so result and
    // test notifications stay queued.
    const SCHED_KEY = 'rf-sched-kickoff';
    let ours: number[] = [];
    try { ours = JSON.parse(localStorage.getItem(SCHED_KEY) ?? '[]'); } catch { ours = []; }
    if (ours.length) {
      await LocalNotifications.cancel({ notifications: ours.map((id) => ({ id })) });
      localStorage.setItem(SCHED_KEY, '[]');
    }
    const prefs = getNotifyPrefs();
    const now = Date.now();
    const notifications = [];
    for (const m of matches) {
      if (!m.utc_date) continue;
      if (m.status && !['TIMED', 'SCHEDULED'].includes(m.status)) continue;
      const kickoff = new Date(m.utc_date).getTime();
      if (!Number.isFinite(kickoff) || kickoff < now) continue;
      const title = `${m.home_team_name ?? ''} × ${m.away_team_name ?? ''}`.trim();
      const early = kickoff - 30 * 60 * 1000;
      if (prefs.kickoff && early > now + 60 * 1000) {
        notifications.push({
          id: idFor(m.id, 11),
          title: 'بعد نص ساعة',
          body: `${title} · المباراة قربت`,
          channelId: MATCH_CHANNEL,
        smallIcon: 'ic_stat_rabe3',
          schedule: { at: new Date(early), allowWhileIdle: true },
        });
      }
      if (prefs.kickoff) {
        notifications.push({
          id: idFor(m.id, 23),
          title: 'المباراة بدأت',
          body: title,
          channelId: MATCH_CHANNEL,
          smallIcon: 'ic_stat_rabe3',
          schedule: { at: new Date(kickoff), allowWhileIdle: true },
        });
      }
    }
    if (notifications.length) {
      await LocalNotifications.schedule({ notifications });
      localStorage.setItem(SCHED_KEY, JSON.stringify(notifications.map((n) => n.id)));
    }
    return { scheduled: notifications.length };
  } catch {
    return { scheduled: 0 };
  }
}

/** Notify once per finished match of a favourite team, based on the data we hold. */
export async function syncResultNotifications(matches: (ReminderMatch & { home_score?: number | null; away_score?: number | null })[], favIds: string[] = []) {
  if (!notificationsSupported()) return { sent: 0 };
  const prefs = getNotifyPrefs();
  if (!prefs.results) return { sent: 0 };
  const KEY = 'rf-notified-results';
  let seen: string[] = [];
  try { seen = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { seen = []; }
  const cutoff = Date.now() - 36 * 3600 * 1000;
  const fresh = matches.filter((m) => {
    if (m.status !== 'FINISHED') return false;
    if (!m.utc_date) return false;
    if (new Date(m.utc_date).getTime() < cutoff) return false;
    if (seen.includes(m.id)) return false;
    if (favIds.length && !favIds.some((f) => f === m.id)) return true;
    return true;
  }).slice(0, 3);
  if (!fresh.length) return { sent: 0 };
  try {
    await LocalNotifications.schedule({
      notifications: fresh.map((m) => ({
        id: idFor(m.id, 41),
        title: 'انتهت المباراة',
        body: `${m.home_team_name ?? ''} ${m.home_score ?? ''} - ${m.away_score ?? ''} ${m.away_team_name ?? ''}`.trim(),
        channelId: MATCH_CHANNEL,
        smallIcon: 'ic_stat_rabe3',
      })),
    });
    localStorage.setItem(KEY, JSON.stringify([...seen, ...fresh.map((m) => m.id)].slice(-200)));
    return { sent: fresh.length };
  } catch {
    return { sent: 0 };
  }
}

/** Fires one notification a few seconds from now, for testing on a real phone. */

export interface NotifStatus {
  supported: boolean;
  display: string;
  exact: string;
  pending: number;
  error?: string;
}

/** Everything the notifications screen needs to explain why nothing arrives. */
export async function notifStatus(): Promise<NotifStatus> {
  if (!notificationsSupported()) return { supported: false, display: 'web', exact: 'n/a', pending: 0 };
  try {
    const perm = await LocalNotifications.checkPermissions();
    let exact = 'unknown';
    if (Capacitor.getPlatform() === 'android') {
      try { exact = (await LocalNotifications.checkExactNotificationSetting()).exact_alarm; } catch { exact = 'unknown'; }
    }
    const pending = await LocalNotifications.getPending();
    return { supported: true, display: perm.display, exact, pending: pending.notifications.length };
  } catch (err) {
    return { supported: true, display: 'unknown', exact: 'unknown', pending: 0, error: String(err).slice(0, 160) };
  }
}

export async function requestNotifPermission() {
  if (!notificationsSupported()) return 'web';
  try {
    const perm = await LocalNotifications.requestPermissions();
    return perm.display;
  } catch {
    return 'unknown';
  }
}

/** Opens the Android screen for "Alarms & reminders" (exact alarm permission). */
export async function openExactAlarmSettings() {
  if (!notificationsSupported() || Capacitor.getPlatform() !== 'android') return;
  try { await LocalNotifications.changeExactNotificationSetting(); } catch { /* older Android */ }
}

/** A few seconds from now, so the phone can be locked while it arrives. */
export async function sendTestNotification(delaySeconds = 15) {
  if (!notificationsSupported()) return false;
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: 991001,
          title: 'إشعار تجريبي',
          body: 'لو وصلت الرسالة دي، الإشعارات شغالة على الموبايل.',
          channelId: MATCH_CHANNEL,
          smallIcon: 'ic_stat_rabe3',
          schedule: { at: new Date(Date.now() + delaySeconds * 1000), allowWhileIdle: true },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}
