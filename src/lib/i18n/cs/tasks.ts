import type { Dictionary } from "..";

/** Tasks (src/components/tasks, src/lib/tasks, src/server/tasks.ts). */
export const tasks: Dictionary = {
  // Mail | Calendar | Tasks
  Tasks: "Úkoly",
  "Create task from email": "Vytvořit úkol z e-mailu",
  "Text not saved": "Text se neuložil",
  "The saved text has changed.": "Uložený text se mezitím změnil.",
  "Save as new task": "Uložit zvlášť",
  "Discard unsaved text?": "Zahodit neuložený text?",
  "Task created": "Úkol vytvořen",
  "Task not saved": "Úkol se neuložil",
  "The task will link back to this conversation.": "V úkolu bude odkaz zpět na konverzaci.",
  "Search tasks": "Hledat v úkolech",
  "Search tasks, mail or commands…": "Hledat úkoly, poštu nebo příkazy…",
  "No matching tasks.": "Žádné úkoly neodpovídají hledání.",
  "Show more tasks": "Zobrazit další úkoly",
  "Search older completed tasks": "Prohledat starší dokončené úkoly",
  "Mail, calendar or tasks": "Pošta, kalendář nebo úkoly",
  "Mail: {n} unread": { one: "Pošta: {n} nepřečtený", few: "Pošta: {n} nepřečtené", other: "Pošta: {n} nepřečtených" },
  "Calendar: {n} events left today": { one: "Kalendář: dnes ještě {n} událost", few: "Kalendář: dnes ještě {n} události", other: "Kalendář: dnes ještě {n} událostí" },
  "Tasks: {n} for today": { one: "Úkoly: {n} na dnešek", few: "Úkoly: {n} na dnešek", other: "Úkoly: {n} na dnešek" },
  "Views and categories": "Pohledy a kategorie",

  // Views and sections
  "Next 7 days": "Příštích 7 dní",
  "Inbox@@tasks": "Příchozí",
  Completed: "Dokončeno",
  Overdue: "Po termínu",
  Later: "Později",
  "No date": "Bez data",

  "Couldn't load tasks.": "Úkoly se nepodařilo načíst.",
  "Discard this unsaved task?": "Zahodit neuložený úkol?",
  "Shorten the description before saving.": "Před uložením zkrať popis.",
  "Move text to description": "Přesunout text do popisu",
  "Edit unsaved task": "Upravit neuložený úkol",
  "A different version was saved.": "Na serveru je jiná verze úkolu.",
  "Shorten the title to {limit} characters.": "Zkrať název na {limit} znaků.",
  Discard: "Zahodit",
  Saved: "Uloženo",
  "Not saved": "Neuloženo",
  "Open task": "Otevřít úkol",
  // A task
  "New task": "Nový úkol",
  "Continue writing task": "Pokračovat v rozepsaném úkolu",
  "Tap + below to add a task.": "Nový úkol přidáš klepnutím na + dole.",
  "Tap + below to add a task, or change the category filter.": "Klepni dole na + a přidej úkol nebo změň filtr kategorií.",
  "Add task": "Přidat úkol",
  "Add a task to the Inbox": "Přidej úkol do Příchozích",
  "Add a task for today": "Přidej úkol na dnešek",
  "Mark as done": "Označit jako hotové",
  "Mark as not done": "Označit jako nehotové",
  "Task completed": "Úkol je hotový",
  "{n} tasks completed": {
    one: "{n} úkol je hotový",
    few: "{n} úkoly jsou hotové",
    other: "{n} úkolů je hotových",
  },
  "{n} tasks moved to Trash": {
    one: "{n} úkol přesunut do koše",
    few: "{n} úkoly přesunuty do koše",
    other: "{n} úkolů přesunuto do koše",
  },
  "Not done": "Nehotové",
  "Has a description": "Má popis",
  "Change the date: {date}": "Změnit datum: {date}",
  "What needs doing?": "Co je potřeba udělat?",
  "Add a description, or press / for blocks…": "Přidej popis, nebo stiskni / pro bloky…",
  "Click a task to see its details and write a description.": "Klikni na úkol a uvidíš jeho detail a můžeš mu napsat popis.",
  "Created on {date}": "Vytvořeno {date}",
  "Completed on {date}": "Dokončeno {date}",
  "In Trash. It's deleted for good on {date}.": "V koši. Natrvalo se smaže {date}.",

  // Priority
  Priority: "Priorita",
  "High priority": "Vysoká priorita",
  "Medium priority": "Střední priorita",
  "Low priority": "Nízká priorita",
  "No priority": "Žádná priorita",

  // Date
  "Next month@@due": "Příští měsíc",
  "This month": "Tento měsíc",
  Time: "Čas",
  "Add time": "Přidat čas",
  "Keep in title": "Ponechat v názvu",
  "Use suggestion": "Použít návrh",
  "No time": "Bez času",
  OK: "OK",

  // Sorting and the menus
  Sort: "Řazení",
  "By date": "Podle data",
  "By priority": "Podle priority",
  "By title": "Podle názvu",
  "Custom order": "Vlastní pořadí",
  "Drag tasks to put them in order.": "Úkoly seřadíš přetažením.",
  "Show completed": "Zobrazit dokončené",
  "Hide completed": "Skrýt dokončené",
  "Permanently delete {n} tasks?": { one: "Natrvalo smazat {n} úkol?", few: "Natrvalo smazat {n} úkoly?", other: "Natrvalo smazat {n} úkolů?" },
  "Tasks in Trash are deleted for good after {days} days.": "Úkoly v koši se po {days} dnech natrvalo smažou.",

  // Nothing here
  "Nothing left for today": "Na dnešek nic nezbývá",
  "Add a task above, or enjoy the day.": "Přidej úkol nahoře, nebo si užij den.",
  "Nothing in the next 7 days": "Příštích 7 dní nic",
  "Tasks with a day this week show up here.": "Tady se ukážou úkoly s datem v příštích sedmi dnech.",
  "No tasks yet": "Zatím žádné úkoly",
  "Type one above and press Enter. Words like “tomorrow” or “!high” at its end set its day and priority.":
    "Napiš ho nahoru a stiskni Enter. Slova jako „zítra“ nebo „!vysoká“ na konci mu nastaví datum a prioritu.",
  "Nothing completed yet": "Zatím nic hotového",
  "Tasks you tick off wait here.": "Tady čekají úkoly, které odškrtneš.",
  "Trash is empty": "Koš je prázdný",
  "Deleted tasks wait here for {days} days.": "Smazané úkoly tu {days} dní počkají.",

  // Shortcuts
  "Next / previous task": "Další / předchozí úkol",
  "Tick off or back": "Odškrtnout nebo vrátit",
  "Move to Trash": "Přesunout do koše",
  "Close the task": "Zavřít úkol",

  // Admin: what's used
  "Opening the tasks": "Otevření úkolů",
  "A day or priority typed with the task": "Datum nebo priorita napsaná k úkolu",
  "Ticking a task off": "Odškrtnutí úkolu",
  "Giving a task a day": "Nastavení data úkolu",
  "Giving a task a priority": "Nastavení priority úkolu",
  "Writing a task's description": "Psaní popisu úkolu",
  "Moving a task by dragging": "Přesunutí úkolu tažením",

  // Categories
  "Filter by category": "Filtr podle kategorie",
  "Showing only": "Jen vybrané",
  "New category": "Nová kategorie",
  "Category name": "Název kategorie",
  Category: "Kategorie",
  "Choose a category": "Vyber kategorii",
  "Reset to subject": "Vrátit původní zadání",
  "No category": "Bez kategorie",
  "Move up": "Posunout nahoru",
  "Move down": "Posunout dolů",
  "Delete category": "Smazat kategorii",
  "Its tasks go to Trash, where you can restore them for 30 days.": "Její úkoly půjdou do koše, odkud je 30 dní můžeš obnovit.",
  "Move to category": "Přesunout do kategorie",
  "Add a task to {list}": "Přidej úkol do kategorie {list}",
  "Add a task to {list} for today": "Přidej úkol na dnešek do kategorie {list}",
  "In {list}": "Kategorie {list}",
  "Remove {list} from the filter": "Odebrat z filtru kategorii {list}",
  "Task description": "Popis úkolu",
  "Nothing here from the picked categories": "Z vybraných kategorií tu nic není",
  "Add a task above, or pick other categories in the sidebar.": "Přidej úkol nahoře, nebo v postranním panelu vyber jiné kategorie.",

  // Several tasks at once
  "Changing the day keeps each task’s time and repeat schedule. Clearing the date removes both.":
    "Při změně dne zůstane každému úkolu čas i opakování. Vymazáním data zrušíš obojí.",
  "Set a date for {title}": "Nastavit datum pro úkol {title}",
  "Task date · {date}": "Termín · {date}",
  "{n} tasks": {
    one: "{n} úkol",
    few: "{n} úkoly",
    other: "{n} úkolů",
  },
  "Changed {n} tasks": {
    one: "Změněn {n} úkol",
    few: "Změněny {n} úkoly",
    other: "Změněno {n} úkolů",
  },
  "Moved {n} tasks to {list}": {
    one: "{n} úkol přesunut do kategorie {list}",
    few: "{n} úkoly přesunuty do kategorie {list}",
    other: "{n} úkolů přesunuto do kategorie {list}",
  },
  "Took {n} tasks out of their category": {
    one: "{n} úkol je teď bez kategorie",
    few: "{n} úkoly jsou teď bez kategorie",
    other: "{n} úkolů je teď bez kategorie",
  },

  // A list's icon
  "Change icon": "Změnit ikonu",
  "Or type any emoji": "Nebo napiš jakýkoli emoji",
  Use: "Použít",
  "Upload a picture": "Nahrát obrázek",
  "Another picture": "Jiný obrázek",
  "Plain icon": "Bez ikony",
  "A logo or a photo works. You cut it to a square next.": "Hodí se logo nebo fotka. Pak ji ořízneš na čtverec.",
  "That's a lot of lists. Delete some first.": "To je hodně seznamů. Nejdřív nějaké smaž.",

  // Repeating
  Repeat: "Opakovat",
  "Done. Next time: {when}": "Hotovo. Příště: {when}",
  Daily: "Každý den",
  "Every {n} days": { one: "Každý {n}. den", few: "Každé {n} dny", other: "Každých {n} dní" },
  "Weekly on {days}": "Každý týden: {days}",
  "Every {n} weeks on {days}": { one: "Každý {n}. týden: {days}", few: "Každé {n} týdny: {days}", other: "Každých {n} týdnů: {days}" },
  "Monthly on day {day}": "Každý měsíc {day}.",
  "Every {n} months on day {day}": { one: "Každý {n}. měsíc {day}.", few: "Každé {n} měsíce {day}.", other: "Každých {n} měsíců {day}." },
  "Yearly on {date}": "Každý rok {date}",
  "Every {n} years on {date}": { one: "Každý {n}. rok {date}", few: "Každé {n} roky {date}", other: "Každých {n} let {date}" },

  // Import from TickTick
  "Import from TickTick": "Importovat z TickTicku",
  "In TickTick on the web, open Settings → Account → Backup and click Generate backup. A CSV file downloads.":
    "V TickTicku na webu otevři Nastavení → Účet → Záloha a klikni na Vygenerovat zálohu. Stáhne se soubor CSV.",
  "Pick that file here. Your lists, folders, tasks done or not, days, priorities, descriptions and repeating tasks come over.":
    "Ten soubor vyber tady. Přenesou se seznamy, složky, hotové i nehotové úkoly, data, priority, popisy i opakované úkoly.",
  "Reminders, tags and kanban columns stay behind. Importing the same backup again adds only what's new.":
    "Připomínky, štítky a sloupce kanbanu se nepřenesou. Když stejnou zálohu naimportuješ znovu, přidá se jen to nové.",
  "Choose the backup file": "Vybrat soubor se zálohou",
  "Importing…": "Importuju…",
  "{n} tasks came over": { one: "Přenesl se {n} úkol", few: "Přenesly se {n} úkoly", other: "Přeneslo se {n} úkolů" },
  "into {n} new lists": { one: "do {n} nového seznamu", few: "do {n} nových seznamů", other: "do {n} nových seznamů" },
  "{n} were here already.": { one: "{n} tu už byl.", few: "{n} tu už byly.", other: "{n} tu už bylo." },
  "That isn't a TickTick backup. In TickTick, open Settings → Account → Backup and generate one.":
    "Tohle není záloha z TickTicku. V TickTicku otevři Nastavení → Účet → Záloha a vygeneruj ji.",
  "The prototype can't import. Sign in to Kolbaba first.": "Prototyp importovat neumí. Nejdřív se přihlas do Kolbaby.",
  "Making a task list": "Vytvoření seznamu úkolů",
  "Filtering tasks by list": "Filtrování úkolů podle seznamu",
  "Giving a list an icon": "Ikona seznamu",
  "Making a task repeat": "Nastavení opakování úkolu",
  "Importing from TickTick": "Import z TickTicku",

  // Agents (MCP)
  "See your tasks and lists.": "Vidí tvoje úkoly a seznamy.",
  "See, add, change, tick off and delete your tasks.": "Vidí, přidává, mění, odškrtává a maže tvoje úkoly.",
  "Calendar and tasks": "Kalendář a úkoly",
  "Your tasks": "Tvoje úkoly",
  "Looked up **task lists**": "Prohlédl **seznamy úkolů**",
  "Looked at **tasks**": "Prohlédl **úkoly**",
  "Added the task **{title}**": "Přidal úkol **{title}**",
  "Ticked off the task **{title}**": "Odškrtl úkol **{title}**",
  "Changed the task **{title}**": "Změnil úkol **{title}**",
  "Moved the task **{title}** to Trash": "Přesunul úkol **{title}** do koše",
  "That task is gone": "Ten úkol už neexistuje",

  // The server
  "That title is a little long": "Ten název je trochu dlouhý",
  "A time needs a day": "Čas potřebuje datum",
  "That's a lot of tasks. Tick some off or empty Trash first.": "To je hodně úkolů. Nejdřív nějaké odškrtni nebo vysyp koš.",
};
