# Cashly (Expo Go & Dev Build — Offline Personal Finance App)

Cashly is a complete, offline-first personal finance mobile application built with **Expo SDK 58**, **React Native**, **TypeScript**, **Expo Router**, **Expo SQLite**, **React Native Reanimated**, and **Zustand**.

It is engineered for **one-click mobile testing on Android via Expo Go** — scan the QR code and start using every feature immediately without an internet connection or native build tools.

---

## Quick Start (Android via Expo Go)

### Prerequisites
1. Install **Expo Go** from the Google Play Store on your Android phone (compatible with Expo SDK 58).
2. Connect your computer and Android phone to the **same Wi-Fi network** (or use `--tunnel` if on separate networks / restricted corporate Wi-Fi).

### Run Locally (Same Wi-Fi)
```bash
cd MyFinance
npm install
npx expo start
```
Scan the QR code printed in your terminal using the **Expo Go** app on Android.

### Run With Tunnel (Different Networks / Firewall)
```bash
npx expo start --tunnel
```
Scan the QR code in Expo Go. (`@expo/ngrok` may be prompted for installation once if not already present.)

---

## Implemented Features (100% Offline)

- **Dashboard**: Net worth hero card, monthly income/expense/net-flow summary, today's spend, quick-add actions, account cards, budget health bars, offline insight preview, and recent transactions.
- **Daily Expense & Income Tracking**: Expense, Income, and Account-to-Account Transfer entries with receipt photo attachments (Camera & Gallery via `expo-image-picker` persisted to `expo-file-system`).
- **Transaction History**: Search by title/note/category/account, filter by transaction type and month (or All Dates), tap any item to edit or delete with atomic balance updates.
- **Monthly Budgets**: Per-category monthly limits, real-time progress bars, 80% warning & 100% overrun alerts.
- **Savings Goals**: Target amount, deadline, progress bars, and fund contributions (optionally deducting from an account).
- **Recurring Bills & Income**: Daily, weekly, monthly, or yearly rules with auto-post on startup, manual "Post Now", pause/resume, and local due-date reminders.
- **Expense Calendar**: Interactive month grid showing daily income/expense dots and totals; tap any date to inspect or add entries for that day.
- **Financial Analytics**: Interactive SVG charts (`react-native-svg`) including tap-to-inspect Expense Donut Chart, 6-Month Income vs Expense Bar Chart, and Daily Spending Trend Line Chart.
- **Loan & EMI Tracking**: Reducing-balance EMI calculator, principal/interest split, one-tap "Pay EMI" (auto-logs transaction & reduces principal), and full amortization schedule.
- **Multiple Accounts**: Cash, Bank, Credit Card, Wallet/UPI, and Investment/Vault accounts with default account support.
- **Offline Financial Assistant**: Deterministic local financial health score (0–100), proactive insight cards, and interactive Q&A chat over your SQLite records + optional TTS readback (`expo-speech`).
- **PDF & CSV Export**: Generate formatted PDF statements (`expo-print` + `expo-sharing`) and RFC-4180 CSV spreadsheets (`expo-file-system` + `expo-sharing`).
- **Backup & Restore**: Full JSON backup export and file-picker restore (`expo-document-picker`) into SQLite inside an atomic transaction.
- **Dark, Light & System Themes**: Instant theme switching plus multi-currency symbol selection.
- **PIN & Biometric Security**: 4-digit PIN (SHA-256 salted hash via `expo-crypto` + `expo-secure-store`) with automatic device biometric detection (`expo-local-authentication`).

---

## Expo Go Compatibility & Development Build Notes

MyFinance detects runtime capabilities automatically and never crashes on unsupported native features:

| Feature | Expo Go Support | Behavior / Fallback in Expo Go |
|---|---|---|
| SQLite Persistence (`expo-sqlite`) | Full | Runs locally offline (`myfinance.db`) |
| Charts (`react-native-svg`) | Full | Interactive Donut, Bar & Line charts |
| PDF / CSV / Backup (`expo-print`, `expo-file-system`, `expo-sharing`, `expo-document-picker`) | Full | Exports and shares locally via Android share sheet |
| Camera & Gallery Receipts (`expo-image-picker`) | Full | Persists receipt copies in app document storage |
| PIN & Biometric Lock (`expo-local-authentication`, `expo-secure-store`) | Full | Uses device Fingerprint/Face Unlock when enrolled; falls back to 4-digit PIN |
| Local Scheduled Notifications (`expo-notifications`) | Full | Daily check-in, recurring bill, and EMI local reminders work in Expo Go |
| **Remote Push Notifications** | Requires Dev Build / APK | Remote push tokens are disabled in Expo Go Android SDK 53+. Local reminders remain fully operational. |
| **Hands-Free Continuous Voice STT** | Requires Dev Build / APK | Native Android `SpeechRecognizer` modules are not bundled in Expo Go. Smart/Voice Quick Entry provides an **offline natural-language parser** + **Android keyboard microphone dictation** directly inside the Smart Entry input, plus `expo-speech` readback. |

---

## Verification Commands

```bash
npx expo install --check
npx tsc --noEmit
npx expo-doctor
npx expo start
```
