import { getZmanimJson, JewishCalendar, HebrewDateFormatter, Parsha } from 'kosher-zmanim';
import minyanTimesData from '$lib/minyan-times.json';
import { getKiddushLevanaInfo } from '$lib/yomtov-utils';

type MinyanTimesJson = {
  times: {
    [date: string]: {
      fridayMincha: string;
      shabbatMincha: string;
      shabbatMaariv: string;
      shabbatShacharis?: string;
    };
  };
};

const minyanTimesDataTyped = minyanTimesData as MinyanTimesJson;

// Function to get minyan times from JSON data
function getMinyanTimes(fridayDate: Date): {
  fridayMincha: string | null;
  shabbatMincha: string | null;
  shabbatMaariv: string | null;
  shabbatShacharis: string | null;
} {
  // Use local date components to avoid timezone issues with toISOString()
  const year = fridayDate.getFullYear();
  const month = String(fridayDate.getMonth() + 1).padStart(2, '0');
  const day = String(fridayDate.getDate()).padStart(2, '0');
  const fridayKey = `${year}-${month}-${day}`;
  const times = minyanTimesDataTyped.times[fridayKey];
  if (!times) {
    console.warn(`No minyan times found for ${fridayKey}`);
    return { fridayMincha: null, shabbatMincha: null, shabbatMaariv: null, shabbatShacharis: null };
  }
  return {
    fridayMincha: times.fridayMincha || null,
    shabbatMincha: times.shabbatMincha || null,
    shabbatMaariv: times.shabbatMaariv || null,
    shabbatShacharis: times.shabbatShacharis || null,
  };
}

// Diaspora: starts at Maariv on Dec 4, or Dec 5 before a Gregorian leap year.
function isVeseinTalUmatar(
  date: Date,
  jewishCal: JewishCalendar,
  service: 'mincha' | 'maariv' | 'shacharit'
): boolean {
  const hebMonth = jewishCal.getJewishMonth();
  const hebDay = jewishCal.getJewishDayOfMonth();
  if (hebMonth === 1) return hebDay < 15; // Nisan, until Pesach
  if (hebMonth >= 10 && hebMonth <= 14) return true; // Teves through Adar
  if (hebMonth === 9 && date.getMonth() === 11) {
    const nextYear = date.getFullYear() + 1;
    const nextYearIsLeap = nextYear % 4 === 0 && (nextYear % 100 !== 0 || nextYear % 400 === 0);
    const startDay = nextYearIsLeap ? 5 : 4;
    return date.getDate() > startDay || (date.getDate() === startDay && service === 'maariv');
  }
  return false;
}

// Function to get liturgical notices for a specific date and service
function getLiturgicalNotices(date: Date, service: 'mincha' | 'maariv' | 'shacharit'): { additions: string[], omissions: string[] } {
  const jewishCal = new JewishCalendar(date);
  const additionsSet = new Set<string>();
  const omissions: string[] = [];

  // For Maariv, we need to check the next Jewish day (since Maariv starts the next day)
  let calToCheck = jewishCal;
  if (service === 'maariv') {
    const nextDay = new Date(date);
    nextDay.setDate(date.getDate() + 1);
    calToCheck = new JewishCalendar(nextDay);
  }

  // --- Aseret Yemei Teshuva insertions (3–9 Tishrei) ---
  // 3–9 Tishrei: highlight Hamelech Hakadosh, mention other insertions
  const tishrei = 7;
  const day = calToCheck.getJewishDayOfMonth();
  const month = calToCheck.getJewishMonth();
  if (month === tishrei && day >= 3 && day <= 9) {
    additionsSet.add('המלך הקדוש (and other עי׳׳ת insertions)');
  }

  // Check for Rosh Chodesh
  if (calToCheck.isRoshChodesh()) {
    additionsSet.add('יעלה ויבא');
  }

  // Check for Yom Tov
  if (calToCheck.isYomTovAssurBemelacha()) {
    additionsSet.add('יעלה ויבא');
  }

  // Check for Chanukah
  if (calToCheck.isChanukah()) {
    additionsSet.add('על הניסים');
  }

  if (isVeseinTalUmatar(date, calToCheck, service)) {
    additionsSet.add('ותן טל ומטר לברכה');
  }

  // Check for L'david season (1 Elul through Hoshanah Rabbah - 21 Tishrei)
  // For Nusach Ashkenaz, L'david is said at Maariv, not Mincha
  if (service === 'maariv') {
    const jewishMonth = calToCheck.getJewishMonth();
    const jewishDay = calToCheck.getJewishDayOfMonth();

    // Elul is month 6, Tishrei is month 7
    if (jewishMonth === 6 || // All of Elul
      (jewishMonth === 7 && jewishDay <= 21)) { // Tishrei through Hoshanah Rabbah (21st)
      additionsSet.add('לדוד');
    }
  }


  // Check for fast days (if it's a weekday)
  const dayOfWeek = date.getDay();
  if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Not Shabbat
    // Add logic for fast days if needed
  }

  return { additions: Array.from(additionsSet), omissions };
}

// Function to check if it's a special day when Tachanun (and thus Tzidkatcha) is omitted
function isSpecialDay(date: Date): { isSpecial: boolean; reason?: string } {
  const jewishCal = new JewishCalendar(date);

  // Check for Rosh Chodesh
  if (jewishCal.isRoshChodesh()) {
    return { isSpecial: true, reason: 'Rosh Chodesh' };
  }

  // Check for Erev Rosh Chodesh (day before Rosh Chodesh)
  const tomorrow = new Date(date);
  tomorrow.setDate(date.getDate() + 1);
  const tomorrowJewishCal = new JewishCalendar(tomorrow);
  if (tomorrowJewishCal.isRoshChodesh()) {
    return { isSpecial: true, reason: 'Erev Rosh Chodesh' };
  }

  // Check for major holidays (when Tachanun is omitted)
  if (jewishCal.isYomTov()) {
    return { isSpecial: true, reason: 'Yom Tov' };
  }

  // Check for Chanukah
  if (jewishCal.isChanukah()) {
    return { isSpecial: true, reason: 'Chanukah' };
  }

  // Check for month of Nissan
  if (jewishCal.getJewishMonth() === 1) {
    return { isSpecial: true, reason: 'Month of Nissan' };
  }

  // Check for Lag B'Omer (18 Iyar)
  if (jewishCal.getJewishMonth() === 2 && jewishCal.getJewishDayOfMonth() === 18) {
    return { isSpecial: true, reason: 'Lag B\'Omer' };
  }

  // Check for 15 Av (Tu B'Av)
  if (jewishCal.getJewishMonth() === 5 && jewishCal.getJewishDayOfMonth() === 15) {
    return { isSpecial: true, reason: 'Tu B\'Av' };
  }

  return { isSpecial: false };
}

// Function to check if there's a Yom Tov in the upcoming week (excluding next Shabbat)
function hasYomTovInUpcomingWeekExcludingNextShabbat(shabbatDate: Date): boolean {
  // Check each day from Sunday to Friday of the upcoming week (not including next Shabbat)
  for (let i = 1; i <= 6; i++) {
    const dayToCheck = new Date(shabbatDate);
    dayToCheck.setDate(shabbatDate.getDate() + i);
    // Only check up to Friday
    if (dayToCheck.getDay() === 6) break;
    const jewishCal = new JewishCalendar(dayToCheck);
    if (jewishCal.isAssurBemelacha()) {
      return true;
    }
  }
  return false;
}

// Function to get the holiday name if it's a Yom Tov
function getHolidayName(date: Date): string | null {
  const jewishCal = new JewishCalendar(date);

  if (!jewishCal.isYomTov()) return null;

  const jewishMonth = jewishCal.getJewishMonth();
  const jewishDay = jewishCal.getJewishDayOfMonth();

  // Rosh Hashana
  if (jewishMonth === 7 && (jewishDay === 1 || jewishDay === 2)) {
    return 'ראש השנה';
  }

  // Yom Kippur
  if (jewishMonth === 7 && jewishDay === 10) {
    return 'יום כפור';
  }

  // Sukkot
  if (jewishMonth === 7 && jewishDay >= 15 && jewishDay <= 21) {
    if (jewishDay === 15) return 'סוכות - יום ראשון';
    if (jewishDay === 21) return 'הושענא רבה';
    return 'חול המועד סוכות';
  }

  // Shemini Atzeret / Simchat Torah
  if (jewishMonth === 7 && jewishDay === 22) {
    return 'שמיני עצרת';
  }
  if (jewishMonth === 7 && jewishDay === 23) {
    return 'שמחת תורה';
  }

  // Pesach
  if (jewishMonth === 1 && jewishDay >= 15 && jewishDay <= 22) {
    if (jewishDay === 15) return 'פסח - ליל הסדר';
    if (jewishDay === 16) return 'פסח - יום ראשון';
    if (jewishDay >= 17 && jewishDay <= 20) return 'חול המועד פסח';
    if (jewishDay === 21) return 'שביעי של פסח';
    if (jewishDay === 22) return 'אחרון של פסח';
  }

  // Shavuot
  if (jewishMonth === 3 && jewishDay === 6) {
    return 'שבועות - יום ראשון';
  }
  if (jewishMonth === 3 && jewishDay === 7) {
    return 'שבועות - יום שני';
  }

  if (jewishCal.isChanukah()) {
    return 'חנוכה';
  }

  return 'יום טוב';
}




// Sefirat HaOmer: compute the omer count for Friday night and Motzei Shabbat
function getSefiraInfo(fridayDate: Date, shabbatDate: Date): {
  fridayNight: { day: number; hebrewText: string; nusach: string } | null;
  motzeiShabbat: { day: number; hebrewText: string; nusach: string } | null;
} | null {
  const fmt = new HebrewDateFormatter();
  fmt.setHebrewFormat(true);

  // Friday night = start of Shabbat's Jewish day
  const shabbatCal = new JewishCalendar(shabbatDate);
  const fridayNightCount = shabbatCal.getDayOfOmer();

  // Saturday night = start of Sunday's Jewish day
  const sunday = new Date(shabbatDate);
  sunday.setDate(shabbatDate.getDate() + 1);
  const sundayCal = new JewishCalendar(sunday);
  const motzeiShabbatCount = sundayCal.getDayOfOmer();

  if (fridayNightCount < 1 && motzeiShabbatCount < 1) return null;

  function buildOmerEntry(cal: JewishCalendar, dayNum: number) {
    if (dayNum < 1) return null;
    return {
      day: dayNum,
      hebrewText: fmt.formatOmer(cal),
      nusach: formatOmerNusach(dayNum),
    };
  }

  return {
    fridayNight: buildOmerEntry(shabbatCal, fridayNightCount),
    motzeiShabbat: buildOmerEntry(sundayCal, motzeiShabbatCount),
  };
}

// Generate the full Hebrew nusach text for counting the Omer
function formatOmerNusach(day: number): string {
  if (day < 1 || day > 49) return '';

  const ones = ['', 'אחד', 'שני', 'שלשה', 'ארבעה', 'חמשה', 'ששה', 'שבעה', 'שמונה', 'תשעה'];
  const teens = ['עשרה', 'אחד עשר', 'שנים עשר', 'שלשה עשר', 'ארבעה עשר', 'חמשה עשר', 'ששה עשר', 'שבעה עשר', 'שמונה עשר', 'תשעה עשר'];
  const tensNames = ['', '', 'עשרים', 'שלשים', 'ארבעים'];

  let daysText: string;
  if (day === 1) {
    daysText = 'יום אחד';
  } else if (day <= 9) {
    daysText = `${ones[day]} ימים`;
  } else if (day <= 19) {
    daysText = `${teens[day - 10]} יום`;
  } else {
    const t = Math.floor(day / 10);
    const u = day % 10;
    if (u === 0) {
      daysText = `${tensNames[t]} יום`;
    } else {
      daysText = `${ones[u]} ו${tensNames[t]} יום`;
    }
  }

  // Weeks breakdown (only when day >= 7)
  let weeksText = '';
  const weeks = Math.floor(day / 7);
  const rem = day % 7;
  if (weeks > 0) {
    const weekNames = ['', 'שבוע אחד', 'שני שבועות', 'שלשה שבועות', 'ארבעה שבועות', 'חמשה שבועות', 'ששה שבועות', 'שבעה שבועות'];
    const remNames = ['', 'ויום אחד', 'ושני ימים', 'ושלשה ימים', 'וארבעה ימים', 'וחמשה ימים', 'וששה ימים'];
    weeksText = ` שהם ${weekNames[weeks]}`;
    if (rem > 0) {
      weeksText += ` ${remNames[rem]}`;
    }
  }

  return `היום ${daysText}${weeksText} לעומר`;
}

function getZmanim(date: Date) {
  // Fair Lawn, NJ coordinates and timezone
  const options = {
    date,
    locationName: 'Fair Lawn, NJ',
    latitude: 40.940866,
    longitude: -74.126082,
    timeZoneId: 'America/New_York',
  };
  const zmanim = getZmanimJson(options);

  // // Debug: log zmanim keys to understand the output structure
  // console.log('Zmanim keys:', Object.keys(zmanim));
  // console.log('BasicZmanim structure:', zmanim.BasicZmanim);
  // console.log('All BasicZmanim keys:', zmanim.BasicZmanim ? Object.keys(zmanim.BasicZmanim) : 'BasicZmanim is undefined');

  // Jewish calendar for parsha, Hebrew date, Rosh Chodesh
  const jewishCal = new JewishCalendar(date);

  // Parse shkia from zmanim output - access BasicZmanim.Sunset
  let shkia;
  const basicZmanim = zmanim.BasicZmanim as any;
  if (basicZmanim && basicZmanim.Sunset) {
    shkia = new Date(basicZmanim.Sunset);
  } else if (basicZmanim && basicZmanim.sunset) {
    shkia = new Date(basicZmanim.sunset);
  } else {
    // Fallback: calculate sunset manually using basic formula
    const sunsetTime = new Date(date);
    sunsetTime.setHours(19, 30, 0, 0); // Default approximate sunset time
    shkia = sunsetTime;
  }

  // Build Hebrew date string
  const day = jewishCal.getJewishDayOfMonth();
  // JewishCalendar does not have getJewishMonthName, so use getJewishMonth and map to name
  const jewishMonthNames = [
    '', // No month 0
    'ניסן', 'אייר', 'סיון', 'תמוז', 'אב', 'אלול',
    'תשרי', 'חשון', 'כסלו', 'טבת', 'שבט', 'אדר', 'אדר ב\'', 'אדר א\''
  ];
  const monthNum = jewishCal.getJewishMonth();
  const month = jewishMonthNames[monthNum];
  const year = jewishCal.getJewishYear();

  // Convert day to Hebrew numerals
  const hebrewNumerals = ['', 'א\'', 'ב\'', 'ג\'', 'ד\'', 'ה\'', 'ו\'', 'ז\'', 'ח\'', 'ט\'', 'י\'',
    'י"א', 'י"ב', 'י"ג', 'י"ד', 'ט"ו', 'ט"ז', 'י"ז', 'י"ח', 'י"ט', 'כ\'',
    'כ"א', 'כ"ב', 'כ"ג', 'כ"ד', 'כ"ה', 'כ"ו', 'כ"ז', 'כ"ח', 'כ"ט', 'ל\''];
  const hebrewDay = hebrewNumerals[day] || day.toString();

  const hebrewDate = `${hebrewDay} ${month} ${year}`;

  return {
    shkia,
    hebrewDate,
    isRoshChodesh: jewishCal.isRoshChodesh(),
    mevorchimInfo: getMevorchimInfo(jewishCal),
  };
}

// Upcoming Rosh Chodesh (the first RC falling within the 7 days after this Shabbat).
// Returns null unless this Shabbat is Shabbat Mevorchim: the last Shabbat before a
// new month, excluding the Shabbat before Rosh Hashana and a Shabbat that is itself RC.
function getMevorchimInfo(jewishCal: JewishCalendar): { month: string; days: string[] } | null {
  if (jewishCal.getDayOfWeek() !== 7 || jewishCal.isRoshChodesh()) return null;
  const shabbatDate = jewishCal.getDate().toJSDate();
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Shabbat'];
  for (let i = 1; i <= 7; i++) {
    const d = new Date(shabbatDate);
    d.setDate(d.getDate() + i);
    const cal = new JewishCalendar(d);
    if (!cal.isRoshChodesh()) continue;
    const dates = [d];
    if (cal.getJewishDayOfMonth() === 30) {
      const next = new Date(d);
      next.setDate(next.getDate() + 1);
      dates.push(next);
    }
    const lastCal = new JewishCalendar(dates[dates.length - 1]);
    if (lastCal.getJewishMonth() === 7) return null;
    const fmt = new HebrewDateFormatter();
    fmt.setHebrewFormat(true);
    return {
      month: fmt.formatMonth(lastCal),
      days: dates.map((x) => dayNames[x.getDay()])
    };
  }
  return null;
}

export async function load({ url }) {
  // Get the week offset from URL parameter (default to 0 for current week)
  // Handle prerendering case where searchParams might not be available
  let weekOffset = 0;
  try {
    weekOffset = parseInt(url.searchParams?.get('week') || '0', 10);
  } catch {
    // If searchParams is not available (e.g., during prerendering), use default
    weekOffset = 0;
  }

  // Get Friday and Shabbat dates for the specified week
  const today = new Date();
  const friday = new Date(today);
  friday.setDate(today.getDate() + ((5 - today.getDay() + 7) % 7) + (weekOffset * 7));
  const shabbat = new Date(friday);
  shabbat.setDate(friday.getDate() + 1);

  // Get the weekly parsha from Saturday
  const shabbatJewishCal = new JewishCalendar(shabbat);
  const parshaNames = [
    'אין', 'בראשית', 'נח', 'לך לך', 'וירא', 'חיי שרה', 'תולדות', 'ויצא', 'וישלח', 'וישב', 'מקץ', 'ויגש', 'ויחי',
    'שמות', 'וארא', 'בא', 'בשלח', 'יתרו', 'משפטים', 'תרומה', 'תצוה', 'כי תשא', 'ויקהל', 'פקודי', 'ויקרא', 'צו', 'שמני',
    'תזריע', 'מצרע', 'אחרי מות', 'קדושים', 'אמור', 'בהר', 'בחקתי', 'במדבר', 'נשא', 'בהעלתך', 'שלח', 'קרח', 'חקת',
    'בלק', 'פנחס', 'מטות', 'מסעי', 'דברים', 'ואתחנן', 'עקב', 'ראה', 'שפטים', 'כי תצא', 'כי תבוא', 'נצבים', 'וילך', 'האזינו', 'וזאת הברכה',
    'ויקהל-פקודי', 'תזריע-מצרע', 'אחרי מות-קדושים', 'בהר-בחקתי', 'חקת-בלק', 'מטות-מסעי', 'נצבים-וילך'
  ];
  const parshaNum = shabbatJewishCal.getParsha();

  let weeklyParsha = parshaNum >= 0 && parshaNum < parshaNames.length ? parshaNames[parshaNum] : 'לא ידוע';

  let specialParsha: Parsha | string | null = shabbatJewishCal.getSpecialShabbos();

  if (specialParsha === Parsha.NONE) {
    specialParsha = null;
  } else {
    // Map the special Parsha enum to a Hebrew name
    // @ts-expect-error
    const specialParshaNames: Record<Parsha, string> = {
      [Parsha.ZACHOR]: 'זכור',
      [Parsha.PARA]: 'פרה',
      [Parsha.HACHODESH]: 'החדש',
      [Parsha.SHKALIM]: 'שקלים',
      [Parsha.HAGADOL]: 'הגדול',
      [Parsha.SHUVA]: 'שובה',
      [Parsha.SHIRA]: 'שירה',
      [Parsha.NACHAMU]: 'נחמו',
    };
    specialParsha = specialParshaNames[specialParsha] || null;

  }


  // Calculate next week's parsha for Mincha reading
  const nextShabbat = new Date(shabbat);
  nextShabbat.setDate(shabbat.getDate() + 7);
  const nextShabbatJewishCal = new JewishCalendar(nextShabbat);
  const nextParshaNum = nextShabbatJewishCal.getParsha();
  console.info("🔥 ~ load ~ nextParshaNum:", nextParshaNum)
  // If next Shabbat has no regular parsha (e.g., Shabbat Chol Hamoed Pesach),
  // look ahead to find the next Shabbat that has a regular weekly parsha.
  let resolvedParshaNum = nextParshaNum;
  let futureShabbat = new Date(nextShabbat);
  while (resolvedParshaNum === 0) {
    futureShabbat.setDate(futureShabbat.getDate() + 7);
    resolvedParshaNum = new JewishCalendar(futureShabbat).getParsha();
  }
  let nextWeekParsha = resolvedParshaNum >= 0 && resolvedParshaNum < parshaNames.length ? parshaNames[resolvedParshaNum] : 'לא ידוע';

  // Special cases for V'zos Habracha at Mincha
  // On Shabbat Haazinu (parsha 53) and Shabbat Chol Hamoed Sukkot, we read V'zos Habracha
  if (parshaNum === 53 || // Shabbat Haazinu
    (shabbatJewishCal.getJewishMonth() === 7 &&
      shabbatJewishCal.getJewishDayOfMonth() >= 15 &&
      shabbatJewishCal.getJewishDayOfMonth() <= 21 &&
      shabbat.getDay() === 6)) { // Shabbat during Sukkot (15-21 Tishrei)
    nextWeekParsha = 'וזאת הברכה';
  }

  // Check if it's a holiday and modify the parsha display
  const holidayName = getHolidayName(shabbat);
  if (holidayName) {
    // If there's no parsha (parshaNum < 0), it's unknown, or it's "אין" (none), show just the holiday
    if (parshaNum < 0 || weeklyParsha === 'לא ידוע' || weeklyParsha === 'אין') {
      weeklyParsha = holidayName;
    } else {
      weeklyParsha = `פרשת ${weeklyParsha} - ${holidayName}`;
    }
  } else {
    // Add "פרשת" prefix for regular parsha
    weeklyParsha = `פרשת ${weeklyParsha}`;
  }

  const fridayZmanim = getZmanim(friday);
  const shabbatZmanim = getZmanim(shabbat);

  // Add English dates
  const englishDateOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  };
  const fridayEnglishDate = friday.toLocaleDateString('en-US', englishDateOptions);
  const shabbatEnglishDate = shabbat.toLocaleDateString('en-US', englishDateOptions);

  // Get liturgical notices
  const fridayMinchaNotices = getLiturgicalNotices(friday, 'mincha');
  const fridayMaarivNotices = getLiturgicalNotices(friday, 'maariv');
  const shabbatMinchaNotices = getLiturgicalNotices(shabbat, 'mincha');
  const shabbatMaarivNotices = getLiturgicalNotices(shabbat, 'maariv');
  

  // Check for Yom Tov in upcoming week (excluding next Shabbat) and add Veyhi Noam notice if needed
  if (hasYomTovInUpcomingWeekExcludingNextShabbat(shabbat)) {
    shabbatMaarivNotices.omissions.push('ויהי נועם (Yom Tov this week)');
  }

  // Check Tzidkatcha only for Shabbat Mincha service (not Friday)
  const shabbatTzidkatchaStatus = isSpecialDay(shabbat);

  // Get minyan times from JSON

  const { fridayMincha, shabbatMincha, shabbatMaariv, shabbatShacharis } = getMinyanTimes(friday);

  // Alert logic: if any minyan time is missing, set a flag and message
  let minyanAlert: { show: boolean; messages: string[] } = { show: false, messages: [] };
  if (!fridayMincha) minyanAlert.messages.push('No Friday Mincha minyan this week.');
  if (!shabbatMincha) minyanAlert.messages.push('No Shabbat Mincha minyan this week.');
  if (!shabbatMaariv) minyanAlert.messages.push('No Shabbat Maariv minyan this week.');
  if (minyanAlert.messages.length > 0) minyanAlert.show = true;

  // Check if Kiddush Levana can be said on Motzei Shabbat
  const kiddushLevanaInfo = getKiddushLevanaInfo(shabbat, shabbatMaariv, fridayMincha);

  // El Maleh Rachamim is omitted on special days (same as Tzidkatcha generally)
  // We'll check if next Shabbat has a special day that would cause omission
  function getElMalehRachamimInfo(shabbatDate: Date) {
    // Check if this Shabbat itself has a special day first
    const thisSpecialDay = isSpecialDay(shabbatDate);
    if (thisSpecialDay.isSpecial) {
      return {
        shouldSay: false,
        reason: thisSpecialDay.reason
      };
    }

    // Now check next Shabbat
    let isLastShabbosBeforeOmission = false;
    let nextShabbatWithElMaleh = new Date(shabbatDate);
    let elMalehReasonSet = new Set<string>();
    nextShabbatWithElMaleh.setDate(shabbatDate.getDate() + 7);


    while (isSpecialDay(nextShabbatWithElMaleh).isSpecial) {
      console.log(`Next Shabbat on ${nextShabbatWithElMaleh.toDateString()} is special (${isSpecialDay(nextShabbatWithElMaleh).reason}), checking following week.`);
      isLastShabbosBeforeOmission = true;
      // @ts-ignore The reason is guaranteed to be defined if isSpecial is true
      elMalehReasonSet.add(isSpecialDay(nextShabbatWithElMaleh).reason);
      nextShabbatWithElMaleh.setDate(nextShabbatWithElMaleh.getDate() + 7);
    }

    const reasons = Array.from(elMalehReasonSet).join(', ');

    const weeksAway = Math.round((nextShabbatWithElMaleh.getTime() - shabbatDate.getTime()) / (7 * 24 * 60 * 60 * 1000));
    const nextParshaNum = new JewishCalendar(nextShabbatWithElMaleh).getParsha();
    const nextParsha = nextParshaNum >= 0 && nextParshaNum < parshaNames.length ? parshaNames[nextParshaNum] : 'לא ידוע';

    return {
      shouldSay: true,
      isLastShabbosBeforeOmission: isLastShabbosBeforeOmission,
      reason: reasons,
      weeksAway,
      nextParsha,
      nextAllowedDateString: nextShabbatWithElMaleh.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
    };
  }

  const elMalehRachamimInfo = getElMalehRachamimInfo(shabbat);

  // Sefirat HaOmer info
  const sefiraInfo = getSefiraInfo(friday, shabbat);

  // General announcements by Friday or Shabbat date (YYYY-MM-DD)
  // Add entries as needed. Example:
  // {
  //   '2025-12-12': ["Special event this Friday!"],
  //   '2025-12-13': ["Shabbat guest speaker!"]
  // }
  const announcementsByDate: Record<string, string[]> = {
    '2025-12-12': [
      "Everyone is invited to a special shiur and Seudat Shlishit with Rabbi Mandelstam in the Lefkowitzes' apartment between Mincha and Maariv.",
    ],
    '2026-01-16': [
      "There will be Shalosh Seudos with Rabbi Markowitz between Mincha and Maariv at 16 Hastings court",
    ],
    '2026-01-23': [
      'Mazel Tov to the Schabes family on the birth of a baby girl this past week!'
    ],
    '2026-02-06': [
      'Mazel Tov to Commons alums Zev & Becca Newman and Jacob & Gavriella Kelin on the births baby boys! Double Shalom Zachar 8PM at the Balkin home, 8-09 Manor Ave. Walking group leaving from the corner of Hastings at 7:45pm.',

      "Mazal tov to Ariel and Racheli Schabes on Orly Batya! May they be zoche to raise her l’Torah, l’chuappah, u’l’maasim tovim",
      "Mazal tov to Jay and Heather Berman on the upcoming upsherin of their son, Asher!"

    ],
    '2026-02-20': [
      "We're sorry to announce the passing of Shaindy Lefkowitz, the mother of Rafi Lefkowitz. Shiva will be Motzei Shabbat in Teaneck and Sunday morning in Brooklyn",
      "Tzeischem l'shalom to the Goldsteins as they move to a house! Dessert at 2 Hastings Ct at 4pm to say goodbye and wish them well in their new home.",
    ],
    '2026-02-27': [
      "There will be Seudat shlishit with Rabbi Mandelstam this shabbos between Mincha and Maariv at the Lefkowitzes' apartment. Everyone is welcome!"
    ],
    '2026-03-06': [
      "Mazel Tov to Yael and Yoni Friedman on the birth of a baby girl! May they be zoche to raise her l’Torah, l’chuappah, u’l’maasim tovim!"
    ],
    '2026-06-26': [
'Women\'s schmooze with Rabbi Markowitz and Sara at 6:45 PM at the Lefkowitz home',
      'There will be a Seudat Shlishit with Rabbi Markowitz between Mincha and Maariv.'
    ],
    '2026-07-11': [
      "This Shabbos is the Friedmans' last Shabbos in the Commons. Tzeischem l'shalom to Yoni, Yael, and family as they make their move to Cleveland — we will miss you and wish you all the best!"
    ],
    '2026-07-18': [
      "This Shabbos is Rafe & Elisheva's last Shabbos in the Commons. They are abandoning us and heading down to...Florida <i>shudders</i>. We wish them all the best in their vacation home until they return!"
    ],
    '2026-07-31': [
      "Mazel Tov to Chaya Bracha and Eli Markowitz on the birth of a baby girl! Mazel Tov as well to their family who is visiting!"
    ],
    '2026-09-04': [
      'Mazel Tov to Ari Spivack on his marriage to Tamar Rosenfeld!'
    ],
    '2026-09-18' : [
      'Mazel Tov to Heather and Jay Berman on the Bar Mitzvah of their son Jakey this shabbos.',
      'Mazel Tov to Tova and Ben Kohane on the birth of a baby boy! Everyone is invited to a Shalom Zachar at their home at 8:30 PM. Address is 12-64 Orchard Street'
    ],
    '2026-11-13': [
      "We bid a fond farewell to Rabbi and Shira Zell, stalwart members of the Commons Minyan, as they move from the Commons to a house! We wish them much hatzlacha in their new home and look forward to seeing them back at the minyan any time!"
    ],
    '2026-11-20': [
      "Men's tish tonight hosted by Uri Strauss at 26 Langan Ct. Homemade kugel and cholent! Come prepared to participate — bring a dvar Torah, a song, food or drink!"
    ],
    '2026-12-04': [
      "We regret to announce the passing of Don Weiss, beloved brother of Jason Weiss. Jason will be sitting shiva at his home: 46 Kingland Ct. Building 4<br>" +
      "<strong>Shiva Hours:</strong><br>" +
      "• Motzei Shabbos: 7–9 PM<br>" +
      "• Sunday: 1–5 PM and 7–9 PM<br>" +
      "• Monday: 7–9 PM",
      "We bid a fond farewell to Adam and Rebecca Blank as they're shipping up to Boston. We wish them much hatzlacha in their new home!"
    ]
  };

  // Format Friday and Shabbat dates as YYYY-MM-DD
  function formatDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  const fridayKey = formatDateKey(friday);
  const shabbatKey = formatDateKey(shabbat);

  // Prefer Friday, then Shabbat, else blank
  const generalAnnouncements: string[] = announcementsByDate[fridayKey] || announcementsByDate[shabbatKey] || [];

  // Repeating Friday-night reminder: leave chairs as-is
  generalAnnouncements.push(
    'On Friday nights, please leave the chairs as they are — do not fold them. Thank you!'
  );

  return {
    friday: {
      ...fridayZmanim,
      parsha: weeklyParsha,
      specialParsha,
      englishDate: fridayEnglishDate,
      mincha: fridayMincha || "No data available for this date",
      minchaNotices: fridayMinchaNotices,
      maarivNotices: fridayMaarivNotices
    },
    shabbat: {
      ...shabbatZmanim,
      parsha: weeklyParsha,
      specialParsha,
      englishDate: shabbatEnglishDate,
      mincha: shabbatMincha || "No data available for this date",
      minchaNotices: shabbatMinchaNotices,
      maarivNotices: shabbatMaarivNotices,
      shouldSayTzidkatcha: !shabbatTzidkatchaStatus.isSpecial,
      tzidkatchaReason: shabbatTzidkatchaStatus.reason,
      minchaParsha: nextWeekParsha,
      mevorchimInfo: shabbatZmanim.mevorchimInfo,
      shabbatShacharis: shabbatShacharis
    },
    maariv: shabbatMaariv || "No data available for this date",
    weekOffset,
    generalAnnouncements,
    kiddushLevanaInfo,
    elMalehRachamimInfo,
    sefiraInfo,
    aseretYemeiTeshuvaActive: false, // TODO: Implement if needed
    minyanAlert,
  };
}
