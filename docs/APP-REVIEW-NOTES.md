# App Review notes (App Store Connect → App Review Information → Notes)

Answers Apple's Guideline 2.1 "Information Needed" request (Dec 2026). Fill in the [brackets] before pasting.

---

**1. Screen recording**
A screen recording from an iPhone running iOS [version] is attached / available here: [link to video].
It starts at app launch and shows: signing in, Home, Tasks (a project's task list, opening a task, adding a task and a comment), Time (starting and stopping a timer, adding a time entry), Money (invoices, adding an expense with a receipt photo), search, notifications, asking Mani (the in-app assistant) a question, and signing out.

Accounts: the app has no account registration. A business creates its Manila workspace on our website (yourmanila.app) and its administrator invites team members there; the app is only for signing in to an existing workspace. Because accounts cannot be created in the app, there is no in-app account deletion; workspace administrators remove users on the web, and anyone can ask us to delete their account at [support email].

User-generated content: tasks, comments and notes are private to the team members of a single business workspace. Nothing is published publicly, and people cannot contact or see users outside their own workspace.

Paid content: none. The app has no purchases, subscriptions or paid features, and it does not link to buying anything. A business's Manila subscription is handled outside the app.

**2. Purpose and audience**
Manila is back-office software for small businesses and service teams (agencies, consultants, property and field service businesses). It brings their work into one place: projects and tasks, time tracking, invoices and expenses, client accounts, forms and a shared inbox. The iPhone app is the mobile companion to the Manila web app. It lets team members check what is due today, update and comment on tasks, track time with a timer, snap receipts for expenses, see what clients owe, get notified when they are assigned work or mentioned, and ask Mani, a built-in assistant, questions about their own business data. It solves the problem of small teams juggling separate apps for tasks, time and billing, and lets them keep work moving away from a desk.

Any business can sign up for Manila at yourmanila.app; it is not built for one specific company.

**3. How to access the app**
Sign in with this demo account (email and password, on the sign-in screen):
- Email: [demo email]
- Password: [demo password]

The demo workspace contains sample clients, projects, tasks, time entries, invoices and expenses so every screen has content. Main features:
- Home: today's tasks, money and time at a glance, quick add buttons.
- Tasks tab: overdue tasks and projects. Tap a project to see its task list; tap a task to open it, comment, change the due date or assignee.
- Time tab: tap "New time entry" or a play button to track time.
- Money tab: invoices and expenses; "Expense" on Home adds one with a receipt photo.
- Search (magnifier, top right) and Notifications (bell).
- Mani (round button at the right end of the tab bar): type a question about your data.
No sample files are needed.

**4. External services**
- Amazon Web Services: Amazon Cognito (sign-in), our API and database hosting, Amazon S3 (file and receipt storage), Amazon SES (email), Amazon SNS with Apple Push Notification service (push notifications).
- Google Sign-In (optional "Continue with Google", through Amazon Cognito).
- AI for the Mani assistant: Anthropic Claude [and/or OpenAI or Google Gemini, depending on the workspace's setting]. Mani only runs when the user asks it something.
- Open-Meteo (weather shown on Home).
- Stripe processes payments that a business's clients make on invoices; this happens on the web, not in the app.

**5. Regional differences**
The app works the same in every region. It is in English, and amounts are shown in US dollars.

**6. Regulated industries / third-party material**
Not applicable. Manila is not in a regulated industry and does not include protected third-party content.
