# Setup Guide

This guide walks you through configuring and deploying the Co-Teach Monthly Report automation from scratch.

## Prerequisites

- A Google Workspace account with access to Gmail, Google Drive, and Google Sheets
- Access to Cognos for scheduling report subscriptions
- A Google Drive folder where monthly reports will be saved

## 1. Schedule Cognos Reports

Create a subscription job for each campus so that Cognos emails you a monthly CSV report with that campus's student data.

### Create a report for the first campus

1. From Cognos, click on the three horizontal lines at the top left.
2. Select **Content**, click on the **Team content** tab, then navigate to **Student Center > Current Year Lists > Special Education** and look for **SE Students CY List - Active SE Students**.
3. Add the information to the prompts (campus name, all students, all grades, 01) and click **Finish**.
4. The report will default to run as a PDF. Click on **PDF** at the top left and select **CSV** in the dropdown menu. The report will run again and download to your computer.
5. Click on the three dots icon at the top right (next to the Search content field) and click **Subscribe**.
6. Make the following selections:
   - Choose the day of the week and time you want the report to run
   - Change the format to **CSV**, then click **Done**
   - For the **Delivery** option, click on the default **Save** setting and change it to **Send report by email**, then select **Attach the report**, then click **Done**
   - Click **Create**
7. Rename the report:
   - Click on the blue silhouette icon at the top right, then **My schedules and subscriptions**
   - From the My schedules and subscriptions screen, click on the dropdown at the top left (it defaults to *Current*), change it to **Schedule**
   - Find the report you just created (it should be at the top of the list — if not, look for it using the date under the *Modified* heading)
   - Click on the three dots at the far right of the row, then **Properties**
   - Hover over the name of the report at the top of the sidebar that opens and a pencil icon will appear — click on it
   - Add the campus name at the beginning of the default name. For example, change `My SE Student CY List - Active SE Students` to `Cable - My SE Student CY List - Active SE Students`
8. Repeat the steps above for each of your campuses.

> **Note:** When the reports are emailed, the subject line will read "A new version of My SE Student CY List - Active SE Students is available", but the attached CSV filename will include the campus name because of the rename in step 7.

## 2. Create Gmail Labels and Filters

The script finds Cognos emails by searching for a specific Gmail label. You need to create the label and a filter that automatically applies it to incoming Cognos emails.

### Create the label

1. From Gmail, click on the gear icon at the top right, then **See all settings**.
2. Click on the **Labels** tab. Scroll down to the Labels heading and click **Create new label**.
3. Give the label a name (e.g., `my se student cy list - active se students`) and click the blue **Create** button.

### Create the filter

1. Click on the **Filters and Blocked Addresses** tab. Scroll down and click **Create a new filter**.
2. Fill in the filter criteria:
   - **From:** your email address
   - **To:** your email address
   - **Subject:** `A new version of My SE Student CY List - Active SE Students is available`
   - Check **Has attachment**
3. Click **Create filter**.
4. On the next screen, select the options you want (skip inbox, mark as read, etc. are helpful for reducing clutter). The option you **must** select is **Apply the label** — choose the label you created above.
5. Click **Create filter**.

## 3. Create the Apps Script Project

1. Go to [script.google.com](https://script.google.com) and click **New project**.
2. Delete the default `Code.gs` content and paste the contents of `Code.js` from this repository.
3. Rename the project to something descriptive (e.g., "Co-Teach Monthly Report").

> The script runs as an unbound (standalone) project — it is not attached to any specific spreadsheet.

## 4. Update Configuration Constants

At the top of `Code.js`, update the following constants to match your environment:

### `DRIVE_FOLDER_ID`

The ID of the Google Drive folder where monthly report spreadsheets will be created. You can find this in the folder's URL:

```
https://drive.google.com/drive/folders/YOUR_FOLDER_ID_HERE
```

```js
const DRIVE_FOLDER_ID = "YOUR_FOLDER_ID_HERE";
```

### `GMAIL_LABEL`

The Gmail label you created in step 2. This must match exactly, including any trailing spaces. To see the exact name, click on the label in Gmail and look at how it renders in the search field at the top. For example for my label named, "my se student cy list - active se students" the label looks like this in the search field, "label:my-se-student-cy-list---active-se-students". The name of your label is everything after "label:"

```js
const GMAIL_LABEL = "my-se-student-cy-list---active-se-students";
```

### `RECIPIENT_EMAIL`

The email address that receives the completion notification after the report is generated. The email includes a link to the new spreadsheet and a list of any campuses that were missing data.

```js
const RECIPIENT_EMAIL = "[email]";
```

### `CAMPUS_LIST`

An array of campus identifiers in the format `"CampusName Number"`. These are used as sheet tab names, lookup keys when matching CSV filenames to campuses, and the reference list for determining which campuses are missing.

The leading word (before the space) is matched case-insensitively against the portion of the CSV filename before the first hyphen. For example, a file named `Cable - My SE Student CY List - Active SE Students.csv` matches `"Cable 101"` because `"Cable"` matches the leading word.

```js
const CAMPUS_LIST = [
  "CampusA 100",
  "CampusB 200",
  // ...
];
```

### `CAMPUS_CONFIG`

An array of objects that controls the "Updated Target Ratios" summary sheet. Each entry maps a campus to its display name, sheet name, and row position in the summary.

- `displayName` — the label shown in column A of the summary (append `*` to flag campuses if needed)
- `sheetName` — must exactly match the corresponding entry in `CAMPUS_LIST`
- `row` — the 1-based row number in the summary sheet (starts at 5)

```js
const CAMPUS_CONFIG = [
  { displayName: "CampusA",  sheetName: "CampusA 100", row: 5  },
  { displayName: "CampusB*", sheetName: "CampusB 200", row: 6  },
  // ...
];
```

> Keep `CAMPUS_LIST` and `CAMPUS_CONFIG` in sync. Every `sheetName` in `CAMPUS_CONFIG` should have a matching entry in `CAMPUS_LIST`.

## 5. Authorize the Script

1. In the Apps Script editor, click **Run** and select `generateCoTeachReport`.
2. Google will prompt you to review and authorize the required permissions:
   - Read Gmail messages and attachments
   - Create and edit Google Sheets
   - Create and move files in Google Drive
   - Send email notifications
3. Accept the permissions. You only need to do this once.

> The first run will likely not produce a report (unless Cognos emails happen to exist for today). This step is just to complete the OAuth authorization flow.

## 6. Set Up the Trigger

1. In the Apps Script editor, click the clock icon (Triggers) in the left sidebar, or go to **Edit > Current project's triggers**.
2. Click **Add Trigger** and configure:
   - **Function:** `generateCoTeachReport`
   - **Event source:** Time-driven
   - **Type:** Choose a schedule that aligns with when your Cognos emails arrive (e.g., Month timer on a specific day, or Day timer if you want it to check daily)
   - **Time of day:** Set this to run after all Cognos emails have arrived for the day
3. Click **Save**.

The script searches for emails that arrived on the trigger date, so the trigger should fire after all campus reports have been delivered to Gmail.

## 7. Verify

After the first real run (when Cognos emails are present):

1. Check the Google Drive folder for a new spreadsheet named `{Month} CoTeach Numbers`
2. Open it and confirm each campus has its own tab with filtered student data
3. Check the "Updated Target Ratios" tab at the front for the staffing ratio summary
4. Confirm you received the completion email with the report link

If any campuses were missing, they will be listed in the completion email and their tabs will be empty in the spreadsheet.
