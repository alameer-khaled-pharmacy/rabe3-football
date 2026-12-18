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
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) {
      await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    }
    const now = Date.now();
    const notifications = [];
    for (const m of matches) {
      if (!m.utc_date) continue;
      if (m.status && !['TIMED', 'SCHEDULED'].includes(m.status)) continue;
      const kickoff = new Date(m.utc_date).getTime();
      if (!Number.isFinite(kickoff) || kickoff < now) continue;
      const title = `${m.home_team_name ?? ''} × ${m.away_team_name ?? ''}`.trim();
      const early = kickoff - 30 * 60 * 1000;
      if (early > now + 60 * 1000) {
        notifications.push({
          id: idFor(m.id, 11),
          title: 'بعد نص ساعة',
          body: `${title} · المباراة قربت`,
          channelId: MATCH_CHANNEL,
        smallIcon: 'ic_stat_rabe3',
          schedule: { at: new Date(early), allowWhileIdle: true },
        });
      }
      notifications.push({
        id: idFor(m.id, 23),
        title: 'المباراة بدأت',
        body: title,
        channelId: MATCH_CHANNEL,
        smallIcon: 'ic_stat_rabe3',
        schedule: { at: new Date(kickoff), allowWhileIdle: true },
      });
    }
    if (notifications.length) await LocalNotifications.schedule({ notifications });
    return { scheduled: notifications.length };
  } catch {
    return { scheduled: 0 };
  }
}

/** Fires one notification a few seconds from now, for testing on a real phone. */
export async function sendTestNotification() {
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
          schedule: { at: new Date(Date.now() + 8000), allowWhileIdle: true },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}
