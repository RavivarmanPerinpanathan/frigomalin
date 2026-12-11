export type UrgencyStatus = 'perime' | 'bientot' | 'disponible';

interface CivilDate {
  year: number;
  month: number;
  day: number;
}

const URGENCY_WINDOW_DAYS = 3;

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }

  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function parseCivilDate(value: string): CivilDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    throw new RangeError(`Date civile invalide : ${value}`);
  }

  const date = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };

  if (
    date.year < 1 ||
    date.month < 1 ||
    date.month > 12 ||
    date.day < 1 ||
    date.day > daysInMonth(date.year, date.month)
  ) {
    throw new RangeError(`Date civile invalide : ${value}`);
  }

  return date;
}

function addCalendarDays(date: CivilDate, days: number): CivilDate {
  const result = { ...date };

  for (let remaining = days; remaining > 0; remaining -= 1) {
    if (result.day < daysInMonth(result.year, result.month)) {
      result.day += 1;
    } else if (result.month < 12) {
      result.month += 1;
      result.day = 1;
    } else {
      result.year += 1;
      result.month = 1;
      result.day = 1;
    }
  }

  return result;
}

function compareCivilDates(left: CivilDate, right: CivilDate): number {
  return left.year - right.year || left.month - right.month || left.day - right.day;
}

export function getUrgencyStatus(expiresOn: string, today: string): UrgencyStatus {
  const expiryDate = parseCivilDate(expiresOn);
  const currentDate = parseCivilDate(today);

  if (compareCivilDates(expiryDate, currentDate) < 0) {
    return 'perime';
  }

  const urgencyLimit = addCalendarDays(currentDate, URGENCY_WINDOW_DAYS);
  return compareCivilDates(expiryDate, urgencyLimit) <= 0 ? 'bientot' : 'disponible';
}
