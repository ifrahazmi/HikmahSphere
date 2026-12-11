export interface FormattedNotificationTime {
  relativeLabel: string;
  exactTime: string;
  dateLabel: string;
  displayText: string;
  daysAgo: number;
  isValid: boolean;
}

export interface NotificationDateGroup<T> {
  dateKey: string;
  headerLabel: string;
  items: T[];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const getStartOfLocalDayMs = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export const getStartOfCurrentDayIso = (now: Date = new Date()): string =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();

export const isPreviousDayNotification = (
  dateString: string,
  now: Date = new Date()
): boolean => {
  const timestampMs = new Date(dateString).getTime();
  if (Number.isNaN(timestampMs)) {
    return false;
  }
  return timestampMs < getStartOfLocalDayMs(now);
};

export const getLocalDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatNotificationAgeAndTime = (
  dateString: string,
  now: Date = new Date()
): FormattedNotificationTime => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) {
    return {
      relativeLabel: 'Unknown time',
      exactTime: '',
      dateLabel: 'Unknown date',
      displayText: 'Unknown time',
      daysAgo: 0,
      isValid: false,
    };
  }

  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const calendarDaysAgo = Math.max(
    0,
    Math.round((getStartOfLocalDayMs(now) - getStartOfLocalDayMs(date)) / MS_PER_DAY)
  );

  const exactTime = date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  const dateLabel = date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  if (diffMins < 1) {
    return {
      relativeLabel: 'Just now',
      exactTime,
      dateLabel,
      displayText: `Just now · ${exactTime}`,
      daysAgo: 0,
      isValid: true,
    };
  }

  if (diffMins < 60) {
    const relativeLabel = `${diffMins} ${diffMins === 1 ? 'min' : 'mins'} ago`;
    return {
      relativeLabel,
      exactTime,
      dateLabel,
      displayText: `${relativeLabel} · ${exactTime}`,
      daysAgo: 0,
      isValid: true,
    };
  }

  if (diffHours < 24) {
    const relativeLabel = `${diffHours} ${diffHours === 1 ? 'hr' : 'hrs'} ago`;
    return {
      relativeLabel,
      exactTime,
      dateLabel,
      displayText: `${relativeLabel} · ${exactTime}`,
      daysAgo: calendarDaysAgo,
      isValid: true,
    };
  }

  const daysAgo = Math.max(1, calendarDaysAgo > 0 ? calendarDaysAgo : Math.floor(diffHours / 24));
  if (daysAgo < 7) {
    const relativeLabel = `${daysAgo} ${daysAgo === 1 ? 'day' : 'days'} ago`;
    return {
      relativeLabel,
      exactTime,
      dateLabel,
      displayText: `${relativeLabel} · ${exactTime}`,
      daysAgo,
      isValid: true,
    };
  }

  return {
    relativeLabel: dateLabel,
    exactTime,
    dateLabel,
    displayText: `${dateLabel} · ${exactTime}`,
    daysAgo,
    isValid: true,
  };
};

export const groupNotificationsByDate = <T extends { timestamp: string }>(
  items: T[],
  now: Date = new Date()
): NotificationDateGroup<T>[] => {
  const sorted = [...items].sort((a, b) => {
    const timeA = new Date(a.timestamp).getTime();
    const timeB = new Date(b.timestamp).getTime();
    if (Number.isNaN(timeA) && Number.isNaN(timeB)) return 0;
    if (Number.isNaN(timeA)) return 1;
    if (Number.isNaN(timeB)) return -1;
    return timeB - timeA;
  });

  const groupsMap = new Map<string, NotificationDateGroup<T>>();
  const todayStartMs = getStartOfLocalDayMs(now);

  for (const item of sorted) {
    const date = new Date(item.timestamp);
    if (Number.isNaN(date.getTime())) {
      const existingUnknown = groupsMap.get('unknown');
      if (existingUnknown) {
        existingUnknown.items.push(item);
      } else {
        groupsMap.set('unknown', {
          dateKey: 'unknown',
          headerLabel: 'Earlier',
          items: [item],
        });
      }
      continue;
    }

    const dateKey = getLocalDateKey(date);
    const existingGroup = groupsMap.get(dateKey);
    if (existingGroup) {
      existingGroup.items.push(item);
      continue;
    }

    const calendarDaysAgo = Math.max(
      0,
      Math.round((todayStartMs - getStartOfLocalDayMs(date)) / MS_PER_DAY)
    );
    const dateLabel = date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

    let headerLabel = dateLabel;
    if (calendarDaysAgo === 0) {
      headerLabel = `Today · ${dateLabel}`;
    } else if (calendarDaysAgo === 1) {
      headerLabel = `1 day ago · ${dateLabel}`;
    } else if (calendarDaysAgo < 7) {
      headerLabel = `${calendarDaysAgo} days ago · ${dateLabel}`;
    }

    groupsMap.set(dateKey, {
      dateKey,
      headerLabel,
      items: [item],
    });
  }

  return Array.from(groupsMap.values());
};

