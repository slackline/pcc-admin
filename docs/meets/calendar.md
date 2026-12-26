# Events Calendar

The Meets Secretary organises a schedule of evening and weekend meets and helps coordinate trips away.

For the convenience of members these are added to a Google Calendar and shared so that people have a simple way of
looking up on their mobile devices where they are going.

This page details how to administer and add new events to the calendar. An overview of the steps required is shown in
the flowchart below.

```mermaid
flowchart TD
    A(Decide Schedule) --> B(Share with Club Secretary & Newsletter Author)
    B --> |Evening/Weekend events| C(Add to schedule worksheet)
    B -->|Trips| D(Add to trips worksheet)
    B -->|Training| E(Add to training worksheet)
    B -->|Social| F(Add to Social worksheet)
    C --> G(Run PCC script)
    D --> G
    E --> G
    F --> G

```

## Ownership

For this to work someone needs a Google account under which to store the data, calendars and run scripts. For the time
being these reside with Neil Shephard who has a disposable Gmail account to do things associated with climbing. The
relevant calendars, sheets and scripts have been shared with the PCC Secretary account which should have permission to
edit everything should it be require.

## Google Sheets

In order to work the schedule needs to be saved as a [Google Sheets][google_sheets] with columns in a specific
order. The current spreadsheet to which events can be added to [Peak Climbing Club Schedule][pcc_schedule]. There are
five worksheets that hold data...

- `schedule` - for evening and weekend days out.
- `trips` - for weekend meets away and longer trips.
- `training` - for training events.
- `social` - for social events (AGM, pub crawls, meals, presidents walk, bouldering/beer/pizza).
- `peak_crag_notes` - notes on Peak District crags, walk-in time, parking details and the pub to visit afterwards, used
  to automatically fill fields in `schedule` worksheet.

The following tables show the "Schema" (columns, type and description) of the worksheets.

<!-- markdownlint-disable MD046 -->

=== "Schedule"

    The original structure used by the Meets Secretary with additional columns used to combine date and times and event details.

    | Column           | Type    | Description                                                              |
    | :--------------- | ------- | ------------------------------------------------------------------------ |
    | `CalendarID`     | str     | Calendar to which the event should be added.                             |
    | `Date`           | date    | Date in [ISODATE][isodate] `YYYY-MM-DD` format.                          |
    | `Start Time`     | time    | Time in `HH:MM` format.                                                  |
    | `End Time`       | time    | Time in `HH:MM` format. This can be set to Civil Twilight.               |
    | `Primary Venue`  | str     | Venue for the event, typically a crag or indoor wall.                    |
    | `Backup`         | str     | Backup venue.                                                            |
    | `Pub`            | str     | Pub for post-climbing refreshments, uses a `=VLOOKUP()` to find the content from `peak_crag_notes`.               |
    | `Notes`          | str     | Notes, typically around parking at the proposed venue, uses  a `=VLOOKUP()` to find the content from `peak_crag_notes`.  |
    | `EventStart`     | formula | `Date` + `Start Time` combined to a single field (used in calendar)      |
    | `EventEnd`       | formula | `Date` + `End Time` combined to a single field (used in calendar)        |
    | `EventName`      | formula | `Primary Venue` + `Backup` combined to a single field (used in calendar) |
    | `EventDetails`   | formula | `Pub` + `Notes` combined to a single field (used in calendar)            |
    | `Civil Twilight` | time    | Sunset time, not currently used.                                         |

=== "Trips/Training/Social"

    Each of these worksheets has the following columns.

    | Column         | Type | Description                                                   |
    | -------------- | ---- | ------------------------------------------------------------- |
    | `EventStart`   | date | Date in [ISO8610][isodate] format (`YYYY-MM-DD [HH:mm]`).     |
    | `EventEnd`     | date | Date in [ISO8610][isodate] format (`YYYY-MM-DD [HH:mm]`).     |
    | `EventName`    | str  | Short description of event, either training or venue of trip. |
    | `EventDetails` | str  | Typically the co-ordinator of the event.                      |

=== "Peak Crag Notes"

    This table is used to lookup values to automatically populate those in the `schedule` sheet.

    | Column         | Type | Description                                               |
    | -------------- | ---- | --------------------------------------------------------- |
    | `Location`     | str  | Venue/location.                                           |
    | `Pub`          | str  | Pub for refreshments post climbing.                       |
    | `Walk in Time` | str  | Estimated approach time.                                  |
    | `Notes`        | str  | Notes about the venue, often includes details of parking. |

!!! warning "Event Names"

    When adding events to the Training or Social worksheets prefix them with `PCC - ` so that it is clear that they are
    Peak Climbing Club events.

<!-- markdownlint-enable MD046 -->

## Google Calendar

[Google Calendar][google_calendar] is used to provide a publicly available calendar which others can subscribe to if
they have a Google account or other Calendar service which allows subscriptions, or a snapshot can be downloaded in
[iCal][ical] and imported to their calendar.

The two calendars are

- [**PCC - Local Meets**][pcc_calendar_local] - for Tuesday/Thursday and venues at the weekend local to Sheffield.
- [**PCC - Trips**][pcc_calendar_trips] - for weekends away, training events and longer jaunts away climbing.
- [**PCC - Training and Socials**][pcc_calendar_other] - for AGM, social events (pub crawl, meals) and training events.
- [**PCC - Test**][pcc_calendar_test] which was used when developing the workflow and code but is essentially redundant
  now.

Club members can add these calendars to their own using the [iCal][ical] links under the [Using the
calendar](#using-the-calendar) section.

## Google Scripts

[Google Scripts][google_scripts] is the glue the sticks the information on meets stored in the [Peak Climbing Club
Schedule][pcc_schedule] Google Sheet into the Peak Climbing Club Calendars (both [Local Meets][pcc_calendar_local] and
[Trips][pcc_calendar_trips]). It is similar in structure to [JavaScript][js]. As with both the sheets and calendar this
has to reside under an individuals Google account but a copy of the script is version controlled as part of this
repository (see [PCC Calendar Script][gs_pcc_script]).

Four "dictionaries" are defined, one for each worksheet. It contains the key values such as the `calendarID`, `sheetID`
(spreadsheet now worksheet), `sheetName` (the worksheet within the spreadsheet) and the columns that hold the
information, `targetCalendar` and whether the event should be added to the calendar as an `allDay` entry. The
`tripEndIsLastDay` is a redundant variable and was used in old versions where the scheduling finished at midnight on the
following day.

<!-- markdownlint-disable MD046 -->

=== "`local`"

    The evening meets detailed in the `schedule` worksheet of the spreadsheet.

    ```js
    // Local meets (column indexes starting from 9)
    let local = {
        "calendarID": calendarID.local,
        "sheetID": sheetID,
        "sheetName": "schedule",
        "eventStart": 9,
        "eventEnd": 10,
        "eventName": 11,
        "eventDetails": 12,
        "targetCalendar": "local",
        "allDay": false,
        "tripEndIsLastDay": true};
    ```

=== "`trip`"

    Weekend and longer trips away detailed in the `trip` worksheet of the spreadsheet.

    ```js
    // Trips (column indexes starting from 1)
    let trip = {
        "calendarID": calendarID.trips,
        "sheetID": sheetID,
        "sheetName": "trips",
        "eventStart": 1,
        "eventEnd": 2,
        "eventName": 3,
        "eventDetails": 4,
        "targetCalendar": "trips",
        "allDay": true,
        "tripEndIsLastDay": true};
    ```

=== "`training`"

    Training events detailed in the `training` worksheet of the spreadsheet.

    ```js
    // Training (column indexes starting from 1)
    let training = {
        "calendarID": calendarID.other,
        "sheetID": sheetID,
        "sheetName": "training",
        "eventStart": 1,
        "eventEnd": 2,
        "eventName": 3,
        "eventDetails": 4,
        "targetCalendar": "other",
        "allDay": false,
        "tripEndIsLastDay": true};
    ```

=== "`social`"

    Social events detailed in the `training` worksheet of the spreadsheet.

    ```js
    // Social  (column indexes starting from 1)
    let social = {
        "calendarID": calendarID.other,
        "sheetID": sheetID,
        "sheetName": "social",
        "eventStart": 1,
        "eventEnd": 2,
        "eventName": 3,
        "eventDetails": 4,
        "targetCalendar": "local",
        "allDay": false,
        "tripEndIsLastDay": true};
    ```

<!-- markdownlint-enable MD046 -->

## Updating Calendar

Updating the calendar is a two stage process, firstly update the spreadsheets with new events in the appropriate
tab. You then have to run the script which reads the spreadsheet and pulls out data to create calendar events. There are
two methods of updating calendar once you have updated the spreadsheet with new events.

### From the Spreadsheet

The script is linked to the Spreadsheet and includes a function which adds a _Sync to Calendar_ menu. This has two
entries.

- _Preview Changes_ - will run the script without updating the calendar, reports errors but doesn't show any details.
- _Update Calendar_ - runs the script adding new entries to the respective calendars.

Neither report what has been added or changed, although they will report fatal errors.

### From the Script

In the [script][pcc_calendar_script] there is a bar across the top with a **Run** button, to the right is **Debug** and
then a pull-down menu where you can select which function to run and then an **Execution log** button. Click on the
**Execution log** button and at the bottom of the screen commands that are executed are logged and you can see what has
been updated and what hasn't. Then selecting one of the following functions from the pull-down menu between **Debug** and
**Execution log**

- **previewSchedule** - Will run the script without updating the calendar. This allows you to see in the _Execution log_
  pane output showing what will be updated and what isn't. You can then correct entries in the Spreadsheet if needed.
- **schedule** - this will run the script and update the calendar. As with the preview events are logged in the
  _Execution log_ pane.

Once you've selected which function click on the **Run** button to run the function. Output will be shown in the
_Execution log_.

Each event that would be added is listed and a summary for each of the spreadsheets shows.

```shell
...
11:25:43 AM Info [schedule] Would add : Stanage Popular, Thu 2025-09-25 18:00 to Thu 2025-09-25 23:00
11:25:43 AM Info [schedule] New : 58, converted to all day : 0, already in the local calendar : 80
11:25:44 AM Info [trips] Skipped row 1, it needs a start, an end that is not before it and a name
11:25:44 AM Info [trips] Would add : Pembroke, Fri 2027-03-26 to Mon 2027-03-29
...
[trips] Would add : Beudy Mawr, Fri 2027-09-10 to Sun 2027-09-12
11:25:44 AM
Info
[trips] New : 15, converted to all day : 0, already in the trips calendar : 32
```

Look for log messages that include `Skipped row XX` as these are often indicative of erroneous data points in the
Spreadsheet that need correcting although note that `Skipped row 1` is to be expected, its the header row of each sheet.

## Using the Calendar

Members who wish to subscribe to the calendar on their own account, whether that is Google or others such as
[Proton][proton] (a privacy respecting email/calendar/password manager service that has a free tier available) can do so
by importing the [iCal][ical] links to their account. The links are...

- [PCC Local Meets iCal][pcc_calendar_ical_local]
- [PCC Trips iCal][pcc_calendar_ical_trips]
- [PCC Social and Training iCal][pcc_calendar_ical_other]

These files can be saved (_Right Click > Save Link_) and then imported to a calendar. There are instructions for
importing to [Google calendars][google_desktop_impport] and [Proton calendars][proton_desktop_import]. On mobile
downloading the above links should allow you to import them to your calendar.

After importing users may want to disable notifications for the imported calendar. How to do this will depend on the
calendar system used.

[google_calendar]: https://support.google.com/calendar/?hl=en#topic=10509740
[google_desktop_impport]: https://support.google.com/calendar/answer/37118?hl=en&co=GENIE.Platform%3DDesktop
[google_scripts]: https://developers.google.com/apps-script/support
[google_sheets]: https://support.google.com/a/users/answer/9282959?hl=en
[gs_pcc_script]: https://codeberg.org/slackline/pcc-admin/src/branch/main/scripts/populate_calendar.js
[ical]: https://en.wikipedia.org/wiki/ICalendar
[isodate]: https://en.wikipedia.org/wiki/ISO_8601
[js]: https://en.wikipedia.org/wiki/JavaScript
[pcc_calendar_script]: https://script.google.com/u/1/home/projects/1vUmFzjKxNtL1PfeqA20rlxDVZu23Va6NleDN1pZoJMpdIBoE-Ozm502j/edit
[pcc_calendar_local]: https://calendar.google.com/calendar/embed?src=3412ff22d718172b3eccf2e345bb09be43f8c46771e10dc29f9f8d085fa2a053%40group.calendar.google.com&ctz=Europe%2FLondon
[pcc_calendar_other]: https://calendar.google.com/calendar/embed?src=a639b091bc97c15861c83ab49d3a94ac2c2bbd54c8988ad2c1eaf0caaafe4046%40group.calendar.google.com&ctz=Europe%2FLondon
[pcc_calendar_trips]: https://calendar.google.com/calendar/embed?src=2f51a5bcf421937822c08f6fcbbde00ab453f958e1df1fdc277cac9256235034%40group.calendar.google.com&ctz=Europe%2FLondon
[pcc_calendar_test]: https://calendar.google.com/calendar/embed?src=b8b90ae541e42bab2fd4b3ec1aecfb46a0589a43b413f2483b5591e6491f175b%40group.calendar.google.com&ctz=Europe%2FLondon
[pcc_schedule]: https://docs.google.com/spreadsheets/d/14bFheHdIk8RrWQsDYKMBgmciu9zmjT80zzLd8skBSug/
[pcc_calendar_ical_local]: https://calendar.google.com/calendar/ical/3412ff22d718172b3eccf2e345bb09be43f8c46771e10dc29f9f8d085fa2a053%40group.calendar.google.com/public/basic.ics
[pcc_calendar_ical_trips]: https://calendar.google.com/calendar/ical/2f51a5bcf421937822c08f6fcbbde00ab453f958e1df1fdc277cac9256235034%40group.calendar.google.com/public/basic.ics
[pcc_calendar_ical_other]: https://calendar.google.com/calendar/ical/a639b091bc97c15861c83ab49d3a94ac2c2bbd54c8988ad2c1eaf0caaafe4046%40group.calendar.google.com/public/basic.ics
[proton]: https://proton.me/
[proton_desktop_import]: https://proton.me/support/how-to-import-calendar-to-proton-calendar
