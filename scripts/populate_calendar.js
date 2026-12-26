// Description
//
// Major refactor which breaks tasks into smaller functions
//
// - Handles four different types of events 'local', 'trip', 'training' or 'social'
// - Adds events to either 'local', 'trips' or 'other' (training and social)
//
// Documentation
// https://developers.google.com/apps-script/reference/spreadsheet/sheet
// https://developers.google.com/apps-script/reference/calendar
// Based on : https://github.com/ryanrwatkins/Google-Sheet-to-Calendar/blob/master/script
// Useful : https://opengist.nshephard.dev/nshephard/a3a260ed0f1d4be78eea18df261532f0
// Settings
var commiteeEmails = ["nsh####@protonmail.com", "sec####@gmail.com"];

// Settings for how events appear in the calendar...
//
// allDay           : false - use the start and end times from the worksheet
//                    true  - disregard the times and create an "All day" event
// tripEndIsLastDay : only used if allDay is true, how to read an end which is a date with no time (i.e. midnight)
//                    true  - the end is the LAST day of the trip        (Fri 1st to Sun 3rd = Fri, Sat, Sun)
//                    false - the end is the day AFTER the trip finishes (Fri 1st to Mon 4th = Fri, Sat, Sun)
//                    An end with a time (e.g. 17:00) always counts that day as part of the trip

// Calendars
let calendarID = {
  local: "####",
  trips: "####",
  other: "####",
  test: "####",
};

// Original spreadsheet with manually created columns
var sheetID = "####";

// Local meets (column indexes starting from 9)
let local = {
  calendarID: calendarID.local,
  sheetID: sheetID,
  sheetName: "schedule",
  eventStart: 9,
  eventEnd: 10,
  eventName: 11,
  eventDetails: 12,
  targetCalendar: "local",
  allDay: false,
  tripEndIsLastDay: true,
};

// Trips (column indexes starting from 1)
let trip = {
  calendarID: calendarID.trips,
  sheetID: sheetID,
  sheetName: "trips",
  eventStart: 1,
  eventEnd: 2,
  eventName: 3,
  eventDetails: 4,
  targetCalendar: "trips",
  allDay: true,
  tripEndIsLastDay: true,
};

// Training (column indexes starting from 1)
let training = {
  calendarID: calendarID.other,
  sheetID: sheetID,
  sheetName: "training",
  eventStart: 1,
  eventEnd: 2,
  eventName: 3,
  eventDetails: 4,
  targetCalendar: "other",
  allDay: false,
  tripEndIsLastDay: true,
};

// Social  (column indexes starting from 1)
let social = {
  calendarID: calendarID.other,
  sheetID: sheetID,
  sheetName: "social",
  eventStart: 1,
  eventEnd: 2,
  eventName: 3,
  eventDetails: 4,
  targetCalendar: "local",
  allDay: false,
  tripEndIsLastDay: true,
};

// The worksheets that schedule() syncs
let worksheets = [local, trip, training, social];

// Pause in milliseconds after each change to a calendar, as the process is rate limited
let pause = 30;

// This creates a new menu in the menu bar of the Spreadsheet, and then inserts menu item for running the script.
function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu("Sync to Calendar")
    .addItem("Preview changes", "previewSchedule")
    .addItem("Update Calendar", "schedule")
    .addToUi();
}

/**
 * schedule Add new events from every worksheet listed in worksheets, run from the menu or a time trigger
 *
 * Events which are already in the calendar are left alone and nothing is ever deleted.
 */
function schedule() {
  syncWorksheets(worksheets, false);
}

/**
 * previewSchedule Log what schedule() would do without changing any calendar
 */
function previewSchedule() {
  syncWorksheets(worksheets, true);
}

/**
 * syncWorksheets Sync several worksheets, a problem with one does not stop the others
 * @param {Array} configs Settings of the worksheets, see the top of this file
 * @param {boolean} previewOnly Log what would be done without changing the calendars
 */
function syncWorksheets(configs, previewOnly) {
  let problems = [];
  configs.forEach(function (config) {
    try {
      syncWorksheet(config, previewOnly);
    } catch (error) {
      logMessage(config, "STOPPED : " + error.message);
      problems.push(config.sheetName + " (" + error.message + ")");
    }
  });
  if (problems.length > 0)
    throw new Error("Could not sync : " + problems.join(", "));
  console.log(
    previewOnly
      ? "Preview only, no calendars have been changed."
      : "All calendars have been updated. Enjoy the climbing!",
  );
}

/**
 * syncWorksheet Add the new events of one worksheet to its calendar
 * @param {object} config Settings of the worksheet
 * @param {boolean} previewOnly Log what would be done without changing the calendar
 */
function syncWorksheet(config, previewOnly) {
  let calendar = openCalendar(config);
  let events = readEvents(config);
  let existing = findExistingEvents(calendar, events);
  let counts = { add: 0, convert: 0, unchanged: 0 };

  events.forEach(function (ev) {
    let action = chooseAction(ev, existing);
    counts[action]++;
    if (action === "unchanged") return;

    logMessage(
      config,
      (previewOnly ? "Would " : "") + action + " : " + describeEvent(ev),
    );
    if (!previewOnly) {
      applyAction(action, calendar, ev, existing);
      Utilities.sleep(pause);
    }
    rememberEvent(ev, existing);
  });
  logMessage(
    config,
    "New : " +
      counts.add +
      "; converted to all day : " +
      counts.convert +
      "; already in the " +
      config.targetCalendar +
      " calendar : " +
      counts.unchanged,
  );
}

/**
 * chooseAction Decide what to do with an event from the worksheet
 * @returns {str} One of...
 *   unchanged : it is already in the calendar
 *   convert   : it is an all-day event that an earlier version of this script added with a start and end time
 *   add       : it is not in the calendar
 */
function chooseAction(ev, existing) {
  if (existing[eventKey(ev)]) return "unchanged";
  if (ev.days && existing[timedKey(ev.name, ev.start, ev.end)])
    return "convert";
  return "add";
}

/**
 * applyAction Make the change to the calendar
 */
function applyAction(action, calendar, ev, existing) {
  if (action === "convert") {
    convertToAllDay(existing[timedKey(ev.name, ev.start, ev.end)], ev);
  } else {
    addEvent(calendar, ev);
  }
}

/**
 * rememberEvent Note that an event is now in the calendar, so a row that is repeated is only added once
 */
function rememberEvent(ev, existing) {
  if (ev.days) delete existing[timedKey(ev.name, ev.start, ev.end)];
  existing[eventKey(ev)] = true;
}

/**
 * findExistingEvents Get the events already in the calendar, over the dates that are in the worksheet
 * @returns {object} Calendar events indexed by their key
 */
function findExistingEvents(calendar, events) {
  let existing = {};
  if (events.length === 0) return existing;
  let range = dateRange(events);
  calendar.getEvents(range.start, range.end).forEach(function (calendarEvent) {
    existing[calendarEventKey(calendarEvent)] = calendarEvent;
  });
  return existing;
}

/**
 * dateRange Get the first and last date of a list of events, with two days to spare at each end
 */
function dateRange(events) {
  let first = events.reduce(function (date, ev) {
    return ev.start < date ? ev.start : date;
  }, events[0].start);
  let last = events.reduce(function (date, ev) {
    return ev.end > date ? ev.end : date;
  }, events[0].end);
  return { start: addDays(first, -2), end: addDays(last, 2) };
}

/**
 * allDayKey Text that identifies an all-day event by its name and days
 */
function allDayKey(name, start, end) {
  return [
    "all-day",
    name.trim(),
    start.toDateString(),
    end.toDateString(),
  ].join("|");
}

/**
 * timedKey Text that identifies an event by its name, start and end time (to the nearest minute)
 */
function timedKey(name, start, end) {
  let minutes = function (date) {
    return Math.round(date.getTime() / 60000);
  };
  return ["timed", name.trim(), minutes(start), minutes(end)].join("|");
}

/**
 * eventKey Get the key of an event from the worksheet
 */
function eventKey(ev) {
  return ev.days
    ? allDayKey(ev.name, ev.days.start, ev.days.end)
    : timedKey(ev.name, ev.start, ev.end);
}

/**
 * calendarEventKey Get the key of an event from the calendar
 */
function calendarEventKey(calendarEvent) {
  return calendarEvent.isAllDayEvent()
    ? allDayKey(
        calendarEvent.getTitle(),
        calendarEvent.getAllDayStartDate(),
        calendarEvent.getAllDayEndDate(),
      )
    : timedKey(
        calendarEvent.getTitle(),
        calendarEvent.getStartTime(),
        calendarEvent.getEndTime(),
      );
}

/**
 * describeEvent Name and dates of an event for the log, showing the last day of an all-day event
 */
function describeEvent(ev) {
  let format = ev.days ? "EEE yyyy-MM-dd" : "EEE yyyy-MM-dd HH:mm";
  let start = ev.days ? ev.days.start : ev.start;
  let end = ev.days ? addDays(ev.days.end, -1) : ev.end;
  let timeZone = Session.getScriptTimeZone();
  return (
    ev.name +
    ", " +
    Utilities.formatDate(start, timeZone, format) +
    " to " +
    Utilities.formatDate(end, timeZone, format)
  );
}

/**
 * logMessage Log a message prefixed by the name of the worksheet
 */
function logMessage(config, message) {
  console.log("[" + config.sheetName + "] " + message);
}

/**
 * openCalendar Get the calendar that a worksheet is copied to
 */
function openCalendar(config) {
  let calendar = CalendarApp.getCalendarById(config.calendarID);
  if (!calendar)
    throw new Error(
      "can not open the " +
        config.targetCalendar +
        " calendar, check calendarID",
    );
  return calendar;
}

/**
 * openWorksheet Get the worksheet/tab from the spreadsheet
 */
function openWorksheet(config) {
  let sheet = SpreadsheetApp.openById(config.sheetID).getSheetByName(
    config.sheetName,
  );
  if (!sheet)
    throw new Error("there is no worksheet called " + config.sheetName);
  return sheet;
}

/**
 * readRows Read every row of a worksheet, up to the last column that is used for events
 */
function readRows(config, sheet) {
  if (sheet.getLastRow() === 0) return [];
  let lastColumn = Math.max(
    config.eventStart,
    config.eventEnd,
    config.eventName,
    config.eventDetails,
  );
  return sheet.getRange(1, 1, sheet.getLastRow(), lastColumn).getValues();
}

/**
 * readEvents Get the valid events from a worksheet, logging the rows that are skipped
 */
function readEvents(config) {
  let sheet = openWorksheet(config);
  let timeZone = sheet.getParent().getSpreadsheetTimeZone();
  let events = [];
  readRows(config, sheet).forEach(function (row, index) {
    let ev = rowToEvent(config, row);
    if (isValidEvent(ev)) {
      if (config.allDay)
        ev.days = allDayRange(
          ev.start,
          ev.end,
          timeZone,
          config.tripEndIsLastDay,
        );
      events.push(ev);
    } else if (!isEmptyRow(config, row)) {
      logMessage(
        config,
        "Skipped row " +
          (index + 1) +
          ", it needs a start, an end that is not before it and a name",
      );
    }
  });
  return events;
}

/**
 * rowToEvent Convert a row to an event (columns in the settings start at 1, those in row at 0)
 */
function rowToEvent(config, row) {
  return {
    name: String(row[config.eventName - 1]).trim(),
    details: String(row[config.eventDetails - 1]),
    start: new Date(row[config.eventStart - 1]),
    end: new Date(row[config.eventEnd - 1]),
  };
}

/**
 * isValidEvent Header rows, blank rows and incomplete rows are not valid events
 */
function isValidEvent(ev) {
  return (
    ev.name !== "" &&
    !isNaN(ev.start.getTime()) &&
    !isNaN(ev.end.getTime()) &&
    ev.end >= ev.start
  );
}

/**
 * isEmptyRow Is there nothing in the start, end and name columns
 */
function isEmptyRow(config, row) {
  return [config.eventStart, config.eventEnd, config.eventName].every(
    function (column) {
      return row[column - 1] === "";
    },
  );
}

/**
 * sheetDay Get noon on the day that a date has in the spreadsheet
 *
 * Reading the day in the spreadsheet's time zone and using noon means a different script or calendar time zone, or the
 * clocks changing, can not move an event to a neighbouring day.
 */
function sheetDay(date, timeZone) {
  let ymd = Utilities.formatDate(date, timeZone, "yyyy-MM-dd").split("-");
  return new Date(Number(ymd[0]), Number(ymd[1]) - 1, Number(ymd[2]), 12);
}

/**
 * hasTime Does a date from the spreadsheet have a time other than midnight
 */
function hasTime(date, timeZone) {
  return Utilities.formatDate(date, timeZone, "HH:mm") !== "00:00";
}

/**
 * addDays Get a new date a number of days later (or earlier if negative)
 */
function addDays(date, days) {
  let moved = new Date(date);
  moved.setDate(moved.getDate() + days);
  return moved;
}

/**
 * allDayRange Work out the days of an all-day event
 *
 * Google treats the end of an all-day event as exclusive so the end returned is always the day after the last day.
 */
function allDayRange(start, end, timeZone, tripEndIsLastDay) {
  let firstDay = sheetDay(start, timeZone);
  let endDay = sheetDay(end, timeZone);
  let endIsIncluded =
    tripEndIsLastDay || hasTime(end, timeZone) || endDay <= firstDay;
  return { start: firstDay, end: endIsIncluded ? addDays(endDay, 1) : endDay };
}

/**
 * addEvent Add an event to the calendar, ev.days is only set for all-day events
 */
function addEvent(calendar, ev) {
  let added = ev.days
    ? calendar.createAllDayEvent(ev.name, ev.days.start, ev.days.end)
    : calendar.createEvent(ev.name, ev.start, ev.end);
  added.addPopupReminder(30).setDescription(ev.details);
}

/**
 * convertToAllDay Change a timed event that is already in the calendar to an all-day event
 */
function convertToAllDay(calendarEvent, ev) {
  calendarEvent.setAllDayDates(ev.days.start, ev.days.end);
  if (calendarEventKey(calendarEvent) !== eventKey(ev)) {
    throw new Error(
      "wrong dates after converting to an all-day event : " + ev.name,
    );
  }
}

// You can also set a back-up time trigger in Edit -> Triggers just in case you forget to hit sync after making edits
// (choose the function "schedule")

function myFunction() {}
