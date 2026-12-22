import { tk } from "./i18n";

/**
 * What's new (newest first) and tips for what someone hasn't tried yet. Texts are English keys with
 * Czech in src/lib/i18n/cs/news.ts. A new release note goes on top with a new id: an unread note gets a dot on the app icon.
 */

export interface ReleaseNote {
  id: string;
  /** ISO date. */
  date: string;
  title: string;
  body: string;
  /** What "Try it" does (see `ACTIONS` in src/components/news.tsx). */
  action?: NewsAction;
  /** Its picture in the window (see `ICONS` in src/components/news.tsx). */
  icon: NewsIcon;
}

/** Pictures for notes and tips: a few drawn ones (postmark, postcard, stamps), the rest icons in a colour. */
export type NewsIcon =
  | "postmark"
  | "postcard"
  | "stamps"
  | "contacts"
  | "drafts"
  | "settings"
  | "folders"
  | "sidebar"
  | "history"
  | "pins"
  | "agents"
  | "attachments"
  | "palette"
  | "keyboard"
  | "swipe"
  | "snooze"
  | "template"
  | "schedule"
  | "summary"
  | "smart"
  | "screener"
  | "bell"
  | "newsletters"
  | "search"
  | "mailboxes"
  | "calendar"
  | "tasks";

export type NewsAction =
  | "folders"
  | "sidebar"
  | "history"
  | "agents"
  | "palette"
  | "mailbox-settings"
  | "mail-settings"
  | "smart-settings"
  | "notification-settings"
  | "contacts"
  | "files"
  | "lists"
  | "calendar"
  | "tasks";

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    id: "2026-12-22-task-actions",
    date: "2026-12-22",
    icon: "tasks",
    action: "tasks",
    title: tk("Reschedule several tasks on your phone"),
    body: tk("Hold a task, select others and tap Date to pick any day. Each task keeps its time and repeat schedule. Undo the whole change in one tap. In task details, the date, priority and Done button are now at the bottom."),
  },
  {
    id: "2026-12-22-task-title",
    date: "2026-12-22",
    icon: "tasks",
    action: "tasks",
    title: tk("Keep words like “tomorrow” in a task title"),
    body: tk("When Kolbaba recognizes a date, time or priority at the end of a new task, tap “Keep in title” to save those words as written. Tap “Use suggestion” to apply them again."),
  },
  {
    id: "2026-12-22-task-description",
    date: "2026-12-22",
    icon: "tasks",
    action: "tasks",
    title: tk("Add a description as you create a task"),
    body: tk("On your phone, tap the lines above the keyboard to add details. If the title is too long, move the text to the description and edit the suggested title. If a task fails to save, you can edit it before trying again."),
  },
  {
    id: "2026-12-22-task-sheet",
    date: "2026-12-22",
    icon: "tasks",
    action: "tasks",
    title: tk("Add tasks just above your keyboard"),
    body: tk("On your phone, tap + in Tasks and start typing. Tap the arrow or press Enter to add the task and keep typing the next one. Tap outside to close the panel. A dot on + means you have a draft."),
  },
  {
    id: "2026-12-22-calendar-save",
    date: "2026-12-22",
    icon: "calendar",
    action: "calendar",
    title: tk("Recover a new event after a reload"),
    body: tk("Start a new event in the same tab to resume your draft with its guests. If the calendar can’t confirm a save, the form stays open so you can check before sending another invitation."),
  },
  {
    id: "2026-12-22-task-drafts",
    date: "2026-12-22",
    icon: "tasks",
    action: "tasks",
    title: tk("Keep writing a task after a reload"),
    body: tk("Reopen Tasks or choose Create task from email again in the same conversation. This tab remembers your draft, date, category and priority. On your phone, going back from a task also returns you to your search results."),
  },
  {
    id: "2026-12-22-email-task",
    date: "2026-12-22",
    icon: "tasks",
    title: tk("Create a task from an email"),
    body: tk("Open a conversation and choose Create task from email in the More menu. Edit the subject, choose a date and save without leaving your email. The task includes a link back to the conversation."),
  },
  {
    id: "2026-12-22-task-text",
    date: "2026-12-22",
    icon: "tasks",
    action: "tasks",
    title: tk("Retry unsaved changes to task titles and descriptions"),
    body: tk("If saving fails, your text stays in this tab. Try again when you’re online. If the same text changed elsewhere, you can save your version as a separate task."),
  },
  {
    id: "2026-12-22-quick-tasks",
    date: "2026-12-22",
    icon: "tasks",
    action: "tasks",
    title: tk("Add a task and pick its category in one place"),
    body: tk("On your phone, write the title and set the date, category and priority below it. You can switch to mail and come back to finish typing. If saving fails, the task stays available to retry. Tips and news now wait for you in the menu."),
  },
  {
    id: "2026-12-22-task-search",
    date: "2026-12-22",
    icon: "tasks",
    action: "tasks",
    title: tk("Find a task by its title or description"),
    body: tk("In Tasks, tap the magnifying glass on your phone or press ⌘K or Ctrl+K on your computer. Search includes completed tasks and looks across categories. In Trash, it only searches deleted tasks."),
  },
  {
    id: "2026-12-22-calendar-drafts",
    date: "2026-12-22",
    icon: "calendar",
    action: "calendar",
    title: tk("Resume an event after closing it by accident"),
    body: tk("Reopen the event form and choose Resume draft. When you paste a guest list, duplicate addresses are removed and incomplete ones stay in the field for you to fix."),
  },
  {
    id: "2026-12-11-open-from-notification",
    date: "2026-12-11",
    icon: "bell",
    title: tk("A notification opens its email straight away"),
    body: tk(
      "Tapping a notification now opens the email right away, not the list first. Emails with big attachments open faster too: their text no longer waits for the attachments to download, and new ones are ready as soon as they arrive.",
    ),
  },
  {
    id: "2026-12-11-android-back",
    date: "2026-12-11",
    icon: "swipe",
    title: tk("Back on Android takes you back to the list"),
    body: tk(
      "The back button and the back gesture on Android now close what you opened, such as an email, a sheet or the menu, and take you back to the list. They no longer close the app.",
    ),
  },
  {
    id: "2026-12-11-loading",
    date: "2026-12-11",
    icon: "history",
    title: tk("You can see when something is still loading"),
    body: tk(
      "While the mail list, contacts, tasks or a week in the calendar are still on their way, grey rows or a spinning circle now show in their place instead of an empty screen, and the search box shows while it searches. An email's text no longer waits for the pictures in it.",
    ),
  },
  {
    id: "2026-12-11-pick-several-tasks",
    date: "2026-12-11",
    icon: "tasks",
    title: tk("Pick several tasks and change them all at once"),
    body: tk(
      "On a computer, ⌘-click tasks (Ctrl-click on Windows) to pick them one by one, or Shift-click to pick every task between two. ⌘A picks all the tasks on screen. The bar at the bottom then gives them a date, a priority or a category, marks them done or deletes them. A right-click on one of them does the same, and you can drag them onto a category in the sidebar. A link in a task's description now opens with a click, too.",
    ),
    action: "tasks",
  },
  {
    id: "2026-12-11-agent-big-attachments",
    date: "2026-12-11",
    icon: "agents",
    title: tk("Your AI agent can download attachments of any size"),
    body: tk(
      "Before, an AI agent could only get attachments up to 4 MB. Now it gets a bigger file through a download link that works for 15 minutes. From a big PDF or text file it still reads the text straight away.",
    ),
  },
  {
    id: "2026-12-10-task-list-filter",
    date: "2026-12-10",
    icon: "tasks",
    title: tk("Filter tasks by category, and give a category your own picture"),
    body: tk(
      "Lists of tasks are now categories, all on one level. Click one in the sidebar and Today, the next 7 days or the Inbox show only its tasks; click more to see several, or Show all to see everything again. Each task shows its category's icon at the end of its row. In a category's menu, Change icon picks an emoji or uploads a picture of your own, such as a logo.",
    ),
    action: "tasks",
  },
  {
    id: "2026-12-06-calendar-places",
    date: "2026-12-06",
    icon: "calendar",
    title: tk("Events find the address of their place"),
    body: tk(
      "Start typing a place for an event and Kolbaba suggests real places and addresses. Pick one and the event gets its full address. Anything else you write stays as you wrote it. In the event, tap the place to open it in Google Maps.",
    ),
  },
  {
    id: "2026-11-27-seznam-faster",
    date: "2026-11-27",
    icon: "mailboxes",
    title: tk("Mail from Seznam arrives faster"),
    body: tk(
      "New mail in Seznam and other mailboxes that can't announce it on their own now shows up in Kolbaba within half a minute, not after two.",
    ),
  },
  {
    id: "2026-11-26-attachment-viewer-strip",
    date: "2026-11-26",
    icon: "attachments",
    title: tk("See all of an email's files in a row, and zoom into photos and PDFs"),
    body: tk(
      "Open an attachment and the email's other files show in a row under it: click one to switch, or use the arrow keys. Zoom into a photo or a PDF with a pinch, the mouse wheel or a double tap. On the phone, swipe a photo sideways for the next file and down to close it. PDFs open on every device with all their pages, and you can select and copy their text. Videos and voice recordings play right there. Escape closes the file.",
    ),
    action: "files",
  },
  {
    id: "2026-11-26-office-attachments",
    date: "2026-11-26",
    icon: "attachments",
    title: tk("Excel spreadsheets and Word documents open right in Kolbaba"),
    body: tk(
      "Tap an Excel, CSV or OpenDocument spreadsheet and it opens as a table, with a tab for each sheet. Word documents (.docx) open as a page you can read. No download, on the phone too.",
    ),
    action: "files",
  },
  {
    id: "2026-11-26-agent-feedback",
    date: "2026-11-26",
    icon: "agents",
    title: tk("Your AI agent tells us what it couldn't do for you"),
    body: tk(
      "When a connected agent like Claude or ChatGPT can't do something you asked because Kolbaba is missing a tool or an option, it reports it to us, so we know what to build next. It describes the problem without the content of your mail. You see each report in AI activity, like the agent's other steps.",
    ),
    action: "agents",
  },
  {
    id: "2026-11-24-calendar-new-event-preview",
    date: "2026-11-24",
    icon: "calendar",
    title: tk("See a new event in the calendar while you write it"),
    body: tk(
      "On the computer, the event shows in its place in the calendar as you fill it in: first just the time, then its name, and it moves when you change the time. Right-click an empty time to add an event there, or right-click an event to open, change or delete it.",
    ),
  },
  {
    id: "2026-11-24-attachment-viewer",
    date: "2026-11-24",
    icon: "attachments",
    title: tk("Attachments open right in Kolbaba"),
    body: tk(
      "Photos, PDFs and text files open in Kolbaba, and the cross or Back closes them. The arrows go to the next file. On your phone, Share opens other files in another app or saves them to Files. In Files, tapping a file opens it.",
    ),
    action: "files",
  },
  {
    id: "2026-11-23-phone-swipes",
    date: "2026-11-23",
    icon: "swipe",
    title: tk("Swipe to go back and to close things on your phone"),
    body: tk("On the phone, swipe right anywhere on an email, a task or a page of Settings to go back, not just from the edge. Swipe down to close a sheet: Settings, an event, the mailbox picker and more. Swipe in from the left edge to open the side menu. Swipe a task right to tick it off, or left to delete it. Adding a task now has a tick next to the field, and the keyboard goes down once it's added."),
  },
  {
    id: "2026-11-22-phone-tab-bar",
    date: "2026-11-22",
    icon: "sidebar",
    title: tk("Mail, calendar and tasks have their own bar: at the bottom of your phone, on the left of your computer"),
    body: tk("On the phone, Mail, Calendar and Tasks now sit in a bar at the bottom, right under your thumb. The round button next to it writes a new message, adds an event or adds a task, depending on where you are. Search in the mail moved to the top: tap the magnifying glass. Tap the open tab again to go back to the top of the list, or to today in the calendar. On the computer they have their own column on the far left, with names and numbers, and Settings at its bottom."),
  },
  {
    id: "2026-11-18-task-drag-order",
    date: "2026-11-18",
    icon: "tasks",
    title: tk("Drag tasks into the order you want, on the phone too"),
    body: tk("Drag a task up or down in the list to move it. On the phone, hold a finger on it until it lifts, then move it; let go without moving and it's picked, as before. Sorted by date, a task moves among those of the same day and priority. Choose Custom order to put any task anywhere."),
    action: "tasks",
  },
  {
    id: "2026-11-16-task-title-inline",
    date: "2026-11-16",
    icon: "tasks",
    title: tk("Rename a task right in the list"),
    body: tk("On the computer, click a task's name in the list and rewrite it there. Enter saves it, Escape keeps the old name. The task opens on the side as before."),
    action: "tasks",
  },
  {
    id: "2026-11-14-tasks-pick",
    date: "2026-11-14",
    icon: "tasks",
    title: tk("Change several tasks at once on the phone"),
    body: tk("Hold a finger on a task to pick it, tap others to add them, and change their day, priority or list, tick them off or delete them in one go, from the bar at the bottom. Today now opens at today's tasks, with the overdue ones a scroll up."),
    action: "tasks",
  },
  {
    id: "2026-11-14-calendar-week",
    date: "2026-11-14",
    icon: "calendar",
    title: tk("The whole week in the calendar on your phone"),
    body: tk("The calendar on the phone now shows a day, three days, the whole week or the month. Three days are on the computer too, next to Day, Week and Month."),
    action: "calendar",
  },
  {
    id: "2026-11-13-phone-switch",
    date: "2026-11-13",
    icon: "tasks",
    title: tk("Mail, calendar and tasks one tap apart on the phone"),
    body: tk("On the phone, the Mail | Calendar | Tasks switch now sits at the top of the screen, next to the mailbox picker, with how much waits in each. In the task list, tap a task's date to change it right there, without opening the task."),
    action: "tasks",
  },
  {
    id: "2026-11-13-agent-tasks",
    date: "2026-11-13",
    icon: "agents",
    title: tk("Your AI agent can work with your tasks"),
    body: tk("Share your tasks with an agent like Claude or ChatGPT, and it can read your lists, add a task from an email, change its day or priority, tick it off or move it to Trash. Turn it on when you connect the agent, or later in AI activity → Manage. Read only lets it look without changing anything, and every step can be undone in AI activity."),
    action: "agents",
  },
  {
    id: "2026-11-13-task-lists",
    date: "2026-11-13",
    icon: "tasks",
    title: tk("Task lists, folders and repeating tasks"),
    body: tk("Sort tasks into your own lists, put lists into folders, and start a name with an emoji to use it as the icon. A task can repeat every day, week, weekday, month or year: tick it off and it moves to its next day. Coming from TickTick? Import its backup and your lists and tasks come over. The switch next to Kolbaba's name now shows how much waits in each: unread mail, events left today and tasks for today."),
    action: "tasks",
  },
  {
    id: "2026-11-13-tasks",
    date: "2026-11-13",
    icon: "tasks",
    title: tk("Kolbaba has tasks"),
    body: tk("Next to mail and calendar there's now a to-do list. Add a task in one line and press Enter: “tomorrow”, “9:00” or “!high” at its end set its day, time and priority. Today, Next 7 days and the Inbox show what's left to do, with what's late in red. Give a task a day and a priority, and write a description with headings, lists and to-dos. Drag tasks to another day, onto Today or into Trash."),
    action: "tasks",
  },
  {
    id: "2026-11-11-calendar",
    date: "2026-11-11",
    icon: "calendar",
    title: tk("Kolbaba has a calendar"),
    body: tk("Switch between mail and calendar next to Kolbaba's name. Add the calendars of your mailboxes (Google, Outlook, Seznam, iCloud), follow one by link or import an .ics file, and tick which ones you see. Events you make or change here are saved to the calendar they belong to, guests get an invitation, and a notification reminds you before an event starts. Drag an event to move it, and search to find one. An AI agent can read your calendar and add events once you let it."),
    action: "calendar",
  },
  {
    id: "2026-11-10-open-source",
    date: "2026-11-10",
    icon: "postmark",
    title: tk("Kolbaba is open source"),
    body: tk("All of Kolbaba's code is now public on GitHub under the AGPL-3.0 licence. You can read how your mail is handled, run Kolbaba on your own server for free, or help make it better. The link is at the foot of Settings → Account."),
  },
  {
    id: "2026-11-04-phone-keyboard",
    date: "2026-11-04",
    icon: "keyboard",
    title: tk("On your phone, the keyboard no longer covers the email"),
    body: tk("A new email shows the recipient, the subject and the text, and you start in To. Send sits right on top of the keyboard, in a reply too, and so does the search field."),
  },
  {
    id: "2026-11-02-invitations",
    date: "2026-11-02",
    icon: "calendar",
    title: tk("Invitations show when the meeting is, and Join opens the call"),
    body: tk("The date and time of a calendar invitation show right in the list, so you don't have to open the email. In the email, Join opens the Teams, Google Meet or Zoom call."),
  },
  {
    id: "2026-10-31-search",
    date: "2026-10-31",
    icon: "search",
    title: tk("Search finds more"),
    body: tk("Search finds a Czech word in its other forms (Praha finds v Praze), part of an address, and words typed without diacritics. From Inbox it now looks in every folder except Trash, Spam and the screener."),
  },
  {
    id: "2026-10-31-more-mailboxes",
    date: "2026-10-31",
    icon: "mailboxes",
    title: tk("Add Outlook, Hotmail and mailboxes on shared hosting"),
    body: tk("Sign in with Microsoft to add an Outlook.com or Hotmail mailbox. Kolbaba also finds the mail servers of more hosting companies on its own, such as Webglobe."),
    action: "mailbox-settings",
  },
  {
    id: "2026-10-31-open-mailbox",
    date: "2026-10-31",
    icon: "settings",
    title: tk("Choose which mailbox Kolbaba opens in"),
    body: tk("With more than one mailbox, pick the one you see first in Settings → Mailboxes. It applies on all your devices."),
    action: "mailbox-settings",
  },
  {
    id: "2026-10-31-pins",
    date: "2026-10-31",
    icon: "pins",
    title: tk("Many pinned conversations no longer hide new mail"),
    body: tk("With five or more pinned conversations, Inbox shows the three with the newest activity and one row for the rest. Tap the row to see them all."),
  },
  {
    id: "2026-10-31-agent-attachments",
    date: "2026-10-31",
    icon: "attachments",
    title: tk("Agents read PDFs and save attachments"),
    body: tk("Connected agents now read the text of a PDF attachment and get a link to save any attachment. The link works for 15 minutes and stops as soon as you turn the agent off or take that mailbox away from it."),
    action: "agents",
  },
  {
    id: "2026-10-19-notifications",
    date: "2026-10-19",
    icon: "bell",
    title: tk("Only what's worth a buzz"),
    body: tk("Choose for each mailbox what may notify you: everything, only people, only VIPs or nothing. Quiet hours keep your phone silent at night, VIPs always get through, and Notify me of replies in a conversation's … menu tells you the moment someone answers."),
    action: "notification-settings",
  },
  {
    id: "2026-10-19-newsletters",
    date: "2026-10-19",
    icon: "newsletters",
    title: tk("Newsletters: who sends what, and out in one go"),
    body: tk("Newsletters in the sidebar shows who sends what and how much of it you read: pick the ones you never open and leave them all at once. And if you like, newsletters and notifications from shops, banks and apps can wait in one row each in your Inbox (Settings → Mail)."),
    action: "lists",
  },
  {
    id: "2026-10-19-rules",
    date: "2026-10-19",
    icon: "folders",
    title: tk("Rules, and a reply while you're away"),
    body: tk("Move mail from the same sender into a folder for the third time and Kolbaba offers to always do it. Write and change rules in Settings → Mail, and keep replies for when you're away, ready to turn on in Gmail, Seznam or any other mailbox."),
    action: "mail-settings",
  },
  {
    id: "2026-10-19-sending",
    date: "2026-10-19",
    icon: "attachments",
    title: tk("Safer reading, calmer sending"),
    body: tk("A sender you've never written with shows their full address, and Kolbaba warns you when a name pretends to be someone else's address. A forgotten attachment gets asked about, @ adds a person to the email, and an email written without a signal goes out on its own once there is one."),
  },
  {
    id: "2026-10-19-agent-mailboxes",
    date: "2026-10-19",
    icon: "agents",
    title: tk("Each agent with its own mailboxes"),
    body: tk("Choose which mailboxes each connected agent may use: Claude your work mail, ChatGPT only your personal one. Recipes for what to ask them are on kolbaba.app/agents."),
    action: "agents",
  },
  {
    id: "2026-10-19-no-reply",
    date: "2026-10-19",
    icon: "snooze",
    title: tk("No reply yet: who still owes you an answer"),
    body: tk("Emails you sent with a question that nobody has answered for three working days now gather in No reply yet in the sidebar. Set a reminder in one click, or tell Kolbaba you're not waiting anymore."),
  },
  {
    id: "2026-10-19-quiet",
    date: "2026-10-19",
    icon: "screener",
    title: tk("Mute a conversation, block a sender"),
    body: tk("A reply-all storm? Mute it with M and new replies skip your Inbox. Someone you never want to hear from? Block sends what they, or their whole company, write straight to Trash. And unsubscribing now offers to clean up what's already here."),
    action: "mail-settings",
  },
  {
    id: "2026-10-19-basics",
    date: "2026-10-19",
    icon: "keyboard",
    title: tk("Notes, signatures, search and print"),
    body: tk("Keep a private note on any conversation (N). Write your signature in Settings or bring it over from Gmail. Search with from:, has:attachment or in:all, print with ⌘P, pick a light or dark look, take longer to undo a send, and press ? for every shortcut. Links lose their tracking codes, and each email says what was blocked."),
  },
  {
    id: "2026-10-19-agents",
    date: "2026-10-19",
    icon: "agents",
    title: tk("More your agents can do"),
    body: tk("Connected agents can now move mail to Trash, set reminders, write notes, answer the screener, open attachments and, with Full access, unsubscribe. Settings → Agents has a few prompts to try, and an agent can be removed for good."),
    action: "agents",
  },
  {
    id: "2026-10-13-collection",
    date: "2026-10-13",
    icon: "postcard",
    title: tk("Postcards to collect, gestures where you click"),
    body: tk("Every postcard Kolbaba brings goes into your Collection: sixteen villages, each once per season. An action now plays its gesture right where you clicked, the sidebar's icons come alive, and your folders open while you're in them."),
  },
  {
    id: "2026-10-13-stamps",
    icon: "stamps",
    date: "2026-10-13",
    title: tk("Kolbaba's stamp album"),
    body: tk("Small milestones are now collected as postage stamps, each drawn just for Kolbaba: your first letter, a clean desk, ten newsletters snipped, and a few surprises. They're in the Collection at the foot of the sidebar."),
  },
  {
    id: "2026-10-13-postcard",
    icon: "postcard",
    date: "2026-10-13",
    title: tk("A postcard for an empty Inbox"),
    body: tk("Clear your Inbox and Kolbaba tips his cap and leaves a postcard: a different landscape every day, with the sky of the hour and the season. Turn it over for his note and how many emails he didn't let see when you open them."),
  },
  {
    id: "2026-10-13-feel",
    icon: "postmark",
    date: "2026-10-13",
    title: tk("A postmark on everything you send"),
    body: tk("Every action has its own small gesture: a postmark when you send, scissors when you unsubscribe, a letter dropping into the archive. Buttons give under your finger, swipes click into place, and mail from people you write with carries a small heart."),
  },
  {
    id: "2026-10-12-contacts",
    icon: "contacts",
    date: "2026-10-12",
    title: tk("Contacts and Files"),
    body: tk("Everyone you write to is in Contacts, with what their signatures say and your conversations with them. Files has every attachment in one place, and newsletters now have Unsubscribe."),
    action: "contacts",
  },
  {
    id: "2026-10-12-drafts",
    icon: "drafts",
    date: "2026-10-12",
    title: tk("Drafts from your phone, folders you drag to"),
    body: tk("Drafts started in other mail apps show up here. Drag mail onto a folder in the sidebar, invitations go into your calendar with one tap, and Gmail shows what you snoozed."),
    action: "files",
  },
  {
    id: "2026-10-12-settings",
    icon: "settings",
    date: "2026-10-12",
    title: tk("Tidier settings"),
    body: tk("Smart categories, summaries and the screener have their own Smart features section, and on the phone each section of Settings opens on its own screen."),
    action: "smart-settings",
  },
  {
    id: "2026-10-12-folders",
    icon: "folders",
    date: "2026-10-12",
    title: tk("Your own folders"),
    body: tk("Make folders under My folders and move mail there from its menu. In Gmail they're labels, elsewhere real folders, and the ones you already have come along."),
    action: "folders",
  },
  {
    id: "2026-10-12-sidebar",
    icon: "sidebar",
    date: "2026-10-12",
    title: tk("A sidebar you arrange"),
    body: tk("Drag folders and whole sections into your order and put away what you rarely use. Empty Drafts, Snoozed and Scheduled step aside into More on their own."),
    action: "sidebar",
  },
  {
    id: "2026-10-12-history",
    icon: "history",
    date: "2026-10-12",
    title: tk("My history"),
    body: tk("Everything you archived, deleted, moved, snoozed or pinned in the last 30 days, with Undo, next to what AI agents did."),
    action: "history",
  },
  {
    id: "2026-10-12-pins",
    icon: "pins",
    date: "2026-10-12",
    title: tk("Pinned mail stands out"),
    body: tk("Pinned conversations sit on an amber card at the top of Inbox, and in All mailboxes each row shows its mailbox's own picture."),
  },
  {
    id: "2026-10-12-agents",
    icon: "agents",
    date: "2026-10-12",
    title: tk("Agents in Settings"),
    body: tk("The MCP address, connected agents and which mailboxes they see are now in Settings → Agents too."),
    action: "agents",
  },
  {
    id: "2026-10-11-batch",
    icon: "attachments",
    date: "2026-10-11",
    title: tk("Attachments, templates and invitations"),
    body: tk("Attach files by pasting or dropping them, insert templates with /, answer calendar invitations from the email, and summarize long threads with one tap."),
  },
];

export const LATEST_NOTE = RELEASE_NOTES[0].id;

/** The app's own state that tells which tips are done without anyone pressing anything. */
export interface TipContext {
  tried: string[];
  folders: number;
  snippets: number;
  agents: number;
  screener: boolean;
  smartCategories: boolean;
  summaries: boolean;
  sidebarArranged: boolean;
  mobile: boolean;
}

export interface Tip {
  id: string;
  title: string;
  body: string;
  icon: NewsIcon;
  action?: NewsAction;
  /** Only on the phone / only with a keyboard. */
  only?: "mobile" | "desktop";
  done: (c: TipContext) => boolean;
}

const tried = (id: string) => (c: TipContext) => c.tried.includes(id);

export const TIPS: Tip[] = [
  { id: "palette", icon: "palette", title: tk("Search and commands with ⌘K"), body: tk("Find any email, jump to a folder or run an action without the mouse."), action: "palette", only: "desktop", done: tried("palette") },
  { id: "shortcuts", icon: "keyboard", title: tk("Keyboard shortcuts"), body: tk("J and K move through the list, E archives, # deletes, R replies and H snoozes."), only: "desktop", done: tried("shortcuts") },
  { id: "swipe", icon: "swipe", title: tk("Swipe a row"), body: tk("Swipe left or right in the list. What each side does is up to you in Settings."), only: "mobile", done: tried("swipe") },
  { id: "snooze", icon: "snooze", title: tk("Snooze until later"), body: tk("An email you can't deal with now comes back at the time you pick, on top of Inbox."), done: tried("snooze") },
  { id: "folder", icon: "folders", title: tk("Your own folders"), body: tk("Make one with + under My folders, then move mail there from its menu."), action: "folders", done: (c) => c.folders > 0 },
  { id: "template", icon: "template", title: tk("Templates with /"), body: tk("Save text you write often as a template and insert it by typing / in an email."), action: "mail-settings", done: (c) => c.snippets > 0 },
  { id: "schedule", icon: "schedule", title: tk("Send later"), body: tk("The arrow next to Send schedules the email for a time that suits them."), done: tried("schedule") },
  { id: "summary", icon: "summary", title: tk("Summaries of long threads"), body: tk("In a conversation of three or more emails, Summarize gives you where it stands in a few lines."), done: (c) => !c.summaries || c.tried.includes("summary") },
  { id: "smart", icon: "smart", title: tk("Smart categories"), body: tk("Orders, trips, invoices and subscriptions sorted on their own, with what matters on a card."), action: "smart-settings", done: (c) => c.smartCategories },
  { id: "screener", icon: "screener", title: tk("Screener for new senders"), body: tk("The first email from someone new waits for your yes or no, without a notification."), action: "smart-settings", done: (c) => c.screener },
  { id: "sidebar", icon: "sidebar", title: tk("Arrange the sidebar"), body: tk("Drag folders into your order and put away what you don't use."), action: "sidebar", done: (c) => c.sidebarArranged || c.tried.includes("sidebar") },
  { id: "history", icon: "history", title: tk("Undo from My history"), body: tk("Archived something by mistake yesterday? My history keeps 30 days, with Undo."), action: "history", done: tried("history") },
  { id: "agents", icon: "agents", title: tk("Connect an AI agent"), body: tk("Let Claude, ChatGPT or Cursor read, sort and draft your mail, with the access you choose."), action: "agents", done: (c) => c.agents > 0 },
];

/** Tips that make sense on this device and aren't done yet, in order. */
export function openTips(c: TipContext): Tip[] {
  return TIPS.filter((tip) => (!tip.only || (tip.only === "mobile") === c.mobile) && !tip.done(c));
}
