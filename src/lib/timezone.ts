import { logger } from "@/lib/logger.js";

export const DEFAULT_TIMEZONE = "UTC";

export type TimezoneRegion =
  | "EUROPE"
  | "ASIA"
  | "AFRICA_MIDDLE_EAST"
  | "AMERICA"
  | "OCEANIA";

export type TimezoneOption = {
  label: string;
  timezone: string;
};

export const TIMEZONE_OPTIONS_BY_REGION: Record<TimezoneRegion, TimezoneOption[]> = {
  EUROPE: [
    { label: "Київ", timezone: "Europe/Kyiv" },
    { label: "Прага", timezone: "Europe/Prague" },
    { label: "Варшава", timezone: "Europe/Warsaw" },
    { label: "Берлін", timezone: "Europe/Berlin" },
    { label: "Лондон", timezone: "Europe/London" },
    { label: "Париж", timezone: "Europe/Paris" },
  ],
  ASIA: [
    { label: "Бангкок", timezone: "Asia/Bangkok" },
    { label: "Балі", timezone: "Asia/Makassar" },
    { label: "Джакарта", timezone: "Asia/Jakarta" },
    { label: "Дубай", timezone: "Asia/Dubai" },
    { label: "Делі", timezone: "Asia/Kolkata" },
    { label: "Сінгапур", timezone: "Asia/Singapore" },
  ],
  AFRICA_MIDDLE_EAST: [
    { label: "Каїр", timezone: "Africa/Cairo" },
    { label: "Йоганнесбург", timezone: "Africa/Johannesburg" },
    { label: "Найробі", timezone: "Africa/Nairobi" },
    { label: "Ер-Ріяд", timezone: "Asia/Riyadh" },
    { label: "Тель-Авів", timezone: "Asia/Jerusalem" },
    { label: "Стамбул", timezone: "Europe/Istanbul" },
  ],
  AMERICA: [
    { label: "Нью-Йорк", timezone: "America/New_York" },
    { label: "Чикаго", timezone: "America/Chicago" },
    { label: "Денвер", timezone: "America/Denver" },
    { label: "Лос-Анджелес", timezone: "America/Los_Angeles" },
    { label: "Сан-Паулу", timezone: "America/Sao_Paulo" },
    { label: "Мехіко", timezone: "America/Mexico_City" },
  ],
  OCEANIA: [
    { label: "Сідней", timezone: "Australia/Sydney" },
    { label: "Мельбурн", timezone: "Australia/Melbourne" },
    { label: "Перт", timezone: "Australia/Perth" },
    { label: "Окленд", timezone: "Pacific/Auckland" },
    { label: "Фіджі", timezone: "Pacific/Fiji" },
    { label: "Гуам", timezone: "Pacific/Guam" },
  ],
};

type UserTimezoneProfile = {
  timezone: string | null;
} | null;

type LocalDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

type UtcRange = {
  startDate: Date;
  endDate: Date;
};

export const isValidTimezone = (timezone: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date());
    return true;
  } catch {
    return false;
  }
};

export const getUserTimezone = (profile: UserTimezoneProfile): string => {
  if (!profile?.timezone) {
    return DEFAULT_TIMEZONE;
  }

  if (isValidTimezone(profile.timezone)) {
    return profile.timezone;
  }

  logger.error("Invalid user timezone", {
    event: "timezone.invalid",
    timezone: profile.timezone,
  });

  return DEFAULT_TIMEZONE;
};

const getLocalDateParts = (date: Date, timezone: string): LocalDateParts => {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  );

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
};

const getTimezoneOffsetMs = (timezone: string, date: Date): number => {
  const parts = getLocalDateParts(date, timezone);
  const localAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );

  return localAsUtc - date.getTime();
};

const getUtcFromLocalTime = (
  timezone: string,
  year: number,
  month: number,
  day: number,
  hour: number,
): Date => {
  const localAsUtc = Date.UTC(year, month - 1, day, hour, 0, 0, 0);
  const firstGuess = new Date(localAsUtc);
  const firstOffset = getTimezoneOffsetMs(timezone, firstGuess);
  const secondGuess = new Date(localAsUtc - firstOffset);
  const secondOffset = getTimezoneOffsetMs(timezone, secondGuess);

  return new Date(localAsUtc - secondOffset);
};

const addLocalDays = (
  { year, month, day }: Pick<LocalDateParts, "year" | "month" | "day">,
  days: number,
): Pick<LocalDateParts, "year" | "month" | "day"> => {
  const date = new Date(Date.UTC(year, month - 1, day + days, 0, 0, 0, 0));

  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
};

const getDayRangeUtc = (timezone: string, daysFromToday: number): UtcRange => {
  const today = getLocalDateParts(new Date(), timezone);
  const start = addLocalDays(today, daysFromToday);
  const end = addLocalDays(start, 1);

  return {
    startDate: getUtcFromLocalTime(timezone, start.year, start.month, start.day, 0),
    endDate: getUtcFromLocalTime(timezone, end.year, end.month, end.day, 0),
  };
};

export const getTodayRangeUtc = (timezone: string): UtcRange => {
  return getDayRangeUtc(timezone, 0);
};

export const getYesterdayRangeUtc = (timezone: string): UtcRange => {
  return getDayRangeUtc(timezone, -1);
};

export const getLast7DaysRangeUtc = (timezone: string): UtcRange => {
  const today = getLocalDateParts(new Date(), timezone);
  const tomorrow = addLocalDays(today, 1);
  const start = addLocalDays(tomorrow, -7);

  return {
    startDate: getUtcFromLocalTime(timezone, start.year, start.month, start.day, 0),
    endDate: getUtcFromLocalTime(
      timezone,
      tomorrow.year,
      tomorrow.month,
      tomorrow.day,
      0,
    ),
  };
};

export const getUserLocalNow = (timezone: string, date = new Date()): Date => {
  const parts = getLocalDateParts(date, timezone);

  return new Date(
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    ),
  );
};

export const getYesterdayMiddayUtc = (timezone: string): Date => {
  const today = getLocalDateParts(new Date(), timezone);
  const yesterday = addLocalDays(today, -1);

  return getUtcFromLocalTime(
    timezone,
    yesterday.year,
    yesterday.month,
    yesterday.day,
    12,
  );
};

export const formatTimezoneLabel = (timezone: string | null | undefined): string => {
  if (!timezone) {
    return "Не вказано.";
  }

  for (const options of Object.values(TIMEZONE_OPTIONS_BY_REGION)) {
    const option = options.find((timezoneOption) => timezoneOption.timezone === timezone);

    if (option) {
      return `${option.label} (${timezone})`;
    }
  }

  return timezone;
};
