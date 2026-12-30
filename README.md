# Personal Portfolio Web App

A modern, bilingual personal portfolio web app built with **Angular 21** for a **Software Engineer**.

The hero and the tech keyboard are three.js scenes that load on demand. The objects on the cards are images rendered from `tools/render-objects`: a project, package or service with the id `my-id` shows `src/assets/images/objects/my-id.webp`.

This project showcases:
- a polished SaaS-style portfolio UI
- reusable standalone Angular components
- light and dark theme support
- Arabic and English localization with RTL/LTR switching
- featured projects and services sections
- a contact form integrated with **Google Apps Script** and **Google Sheets**
- email notifications on new submissions

---

## Features

- **Angular 21** with standalone components
- **Signals** for lightweight state management
- **Reactive Forms** for the contact form
- **SCSS** with reusable design tokens and theme variables
- **Responsive design** with mobile-first layout
- **Light / Dark mode** with persistence
- **Arabic / English support** with dynamic direction switching
- **Projects section** powered by structured config data
- **Services section** powered by reusable data models
- **Google Apps Script integration** for saving contact requests to Google Sheets
- **Email notification** on every new contact form submission
- **UX polish** including:
  - reveal on scroll
  - active navbar section tracking
  - scroll progress indicator
  - focus-visible support
  - reduced motion support
  - accessibility improvements

---

## Tech Stack

- **Angular 21**
- **TypeScript**
- **SCSS**
- **Signals**
- **Reactive Forms**
- **HttpClient**
- **Google Apps Script**
- **Google Sheets**

---

## Project Structure

```bash
src/
├── app/
│   ├── core/
│   │   ├── config/
│   │   ├── models/
│   │   └── services/
│   ├── features/
│   │   └── home/
│   │       ├── components/
│   │       └── pages/
│   ├── layout/
│   │   ├── app-shell/
│   │   └── components/
│   └── shared/
│       ├── components/
│       ├── directives/
│       └── pipes/
├── assets/
│   ├── i18n/
│   └── images/
├── environments/
├── styles/
└── ...
```

---

## Main Sections

- Hero Section
- About Me
- Tech Stack
- Projects
- Services
- Contact Form

---

## Theme Support

The app supports:
- **Light Mode**
- **Dark Mode**

Theme state is stored locally using `localStorage` and managed with Angular **Signals**.

---

## Localization

The app supports:
- **English (LTR)**
- **Arabic (RTL)**

Localization is handled using JSON translation files in:

```bash
src/assets/i18n/
```

Direction and language are switched dynamically at runtime.

---

## Featured Projects

This portfolio includes the following featured repositories:

- [Platzi Dashboard](https://github.com/mostafasaqly/platzi-dashboard-saqly.git)
- [Angular21 Saqly](https://github.com/mostafasaqly/Angular21-saqly.git)

---

## Services

- Angular Development
- SaaS MVP Development
- One-to-One Mentoring
- Technical Consultation

---

## Contact Form Integration

The contact form collects:
- Name
- Email
- Phone
- Service
- Message

### Submission flow

1. User fills in the form
2. Angular validates the data using Reactive Forms
3. Form data is sent to a **Google Apps Script Web App**
4. Google Apps Script:
   - appends the submission to **Google Sheets**
   - sends an **email notification**
5. Angular displays success or error state to the user

---

## Google Apps Script Setup

Create a Google Sheet with a sheet named:

```text
Submissions
```

Recommended header row:

```text
Created At | Name | Email | Phone | Service ID | Service Label | Message | Locale | Source | Submitted At
```

### Example Apps Script

```javascript
const SHEET_NAME = 'Submissions';
const NOTIFICATION_EMAIL = 'your-email@example.com';

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || '{}');

    validatePayload(payload);

    const sheet = getSheet_();
    const serviceLabel = mapServiceLabel_(payload.service);

    sheet.appendRow([
      new Date(),
      payload.name,
      payload.email,
      payload.phone,
      payload.service,
      serviceLabel,
      payload.message,
      payload.locale,
      payload.source,
      payload.submittedAt
    ]);

    sendNotificationEmail_(payload, serviceLabel);

    return jsonResponse_({
      success: true,
      message: 'Saved successfully.'
    });
  } catch (error) {
    return jsonResponse_({
      success: false,
      message: error && error.message ? error.message : 'Unexpected server error.'
    });
  }
}

function validatePayload(payload) {
  if (!payload) throw new Error('Missing payload.');
  if (!payload.name || String(payload.name).trim().length < 2) throw new Error('Invalid name.');
  if (!payload.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(payload.email))) throw new Error('Invalid email.');
  if (!payload.phone || String(payload.phone).trim().length < 6) throw new Error('Invalid phone.');
  if (!payload.service || String(payload.service).trim().length === 0) throw new Error('Invalid service.');
  if (!payload.message || String(payload.message).trim().length < 10) throw new Error('Invalid message.');
}

function getSheet_() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName(SHEET_NAME);

  if (!sheet) {
    throw new Error('Sheet not found.');
  }

  return sheet;
}

function mapServiceLabel_(serviceId) {
  const serviceMap = {
    'angular-development': 'Angular Development',
    'saas-mvp': 'SaaS MVP Development',
    'mentoring': 'One-to-One Mentoring',
    'technical-consultation': 'Technical Consultation'
  };

  return serviceMap[serviceId] || serviceId;
}

function sendNotificationEmail_(payload, serviceLabel) {
  const subject = 'New Portfolio Contact Submission';

  const body =
    'You received a new contact submission.\n\n' +
    'Name: ' + payload.name + '\n' +
    'Email: ' + payload.email + '\n' +
    'Phone: ' + payload.phone + '\n' +
    'Service: ' + serviceLabel + '\n' +
    'Locale: ' + payload.locale + '\n' +
    'Source: ' + payload.source + '\n' +
    'Submitted At: ' + payload.submittedAt + '\n\n' +
    'Message:\n' + payload.message;

  MailApp.sendEmail({
    to: NOTIFICATION_EMAIL,
    subject: subject,
    body: body,
    replyTo: payload.email,
    name: 'Portfolio Contact Form'
  });
}

function jsonResponse_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
```

### Deploy Apps Script

1. Open **Apps Script**
2. Click **Deploy**
3. Choose **New deployment**
4. Select **Web app**
5. Set:
   - **Execute as:** Me
   - **Who has access:** Anyone
6. Copy the generated Web App URL

---

## Environment Configuration

Update your environment files:

### `src/environments/environment.ts`
```ts
export const environment = {
  production: true,
  contactApiUrl: 'YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL',
};
```

### `src/environments/environment.development.ts`
```ts
export const environment = {
  production: false,
  contactApiUrl: 'YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL',
};
```

---

## Getting Started

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd <your-project-folder>
```

### 2. Install dependencies

```bash
npm install
```

### 3. Run the development server

```bash
ng serve
```

Then open:

```text
http://localhost:4200
```

---

## Production Build

```bash
ng build
```

Build output will be generated inside the Angular dist folder.

---

## Deployment

This project can be deployed to:
- **Netlify**
- **Vercel**

### Notes for SPA deployment

Make sure your hosting provider supports Angular SPA routing fallback.

For Netlify, add a redirect file:

```text
/*    /index.html   200
```

---

## UX Enhancements Included

- Sticky responsive navbar
- Active section tracking
- Scroll progress bar
- Reveal on scroll animation
- Reduced motion support
- Improved focus styles
- Skip link support
- Better section anchor scrolling under sticky navbar

---

## Accessibility Basics

This project includes:
- semantic structure
- keyboard-focus support
- `aria-live` feedback for form submission states
- improved form validation messaging
- reduced-motion support

---

## Future Improvements

Possible next enhancements:
- add project screenshots
- add GitHub API integration for dynamic repo stats
- add blog section
- add downloadable resume
- add server-side anti-spam protection
- add analytics
- add unit and component tests

---

## Author

**Mostafa Saqly**

Software engineer working across web, mobile, desktop, UI/UX and DevOps.

---

## License

This project is for personal portfolio use unless you decide to add a custom license.
