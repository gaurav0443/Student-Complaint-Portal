# Student Complaint Portal — Frontend Prototype

## Overview
This is a frontend-only prototype of a Student Complaint Portal.
It implements login/register (simulated), student complaint submission (including anonymous option), complaint tracking/timeline, and an admin dashboard mock. Data is stored locally in `localStorage`.

## How to run
1. Unzip or place the folder on your machine.
2. Open `index.html` in a modern browser (Chrome, Edge, Firefox).
   - No server required for the prototype.
3. Demo accounts included:
   - Student: `student@uni.edu` / `student`
   - Admin: `admin@uni.edu` / `admin`

## Files
- `index.html` — main single-page app.
- `css/style.css` — styling for the prototype.
- `js/app.js` — logic (storage, SPA, simulated backend).
- `assets/` — placeholder images & logo.

## Extensions (suggested)
- Hook to real backend (Node/Express + MongoDB or Firebase).
- Replace localStorage with REST API calls.
- Add real authentication (Firebase Auth/JWT).
- Implement email/SMS notifications (Twilio / SendGrid).
- Create React + Vite version for componentization and easier state management.
- Add multi-language support and accessibility improvements (WCAG).

## Notes
- Prototype is intentionally simple to be easy to review and test.
- Anonymous complaints store `author: null`. In a real system, you must carefully handle anonymity while preserving abuse prevention.
