# TOOLS.md - Local Notes

Skills define _how_ tools work. This file is for _your_ specifics — the stuff that's unique to your setup.

## Telegram

- **Бот:** @ClawdEugenBot
- **Имя:** Гришка 🦔

## Google Workspace (gog)

- **Account:** dmitriypolisadov@gmail.com
- **Keyring password:** gog123 (set GOG_KEYRING_PASSWORD)
- **Календари для уведомлений:** dmitriypolisadov@gmail.com, Семья
- **Исключён:** dmitry@affilyads.com (рабочий)

### Calendar Reminder Callbacks

Когда приходит callback от кнопок календарных уведомлений:

- `cal_done:EVENT_ID` → добавить EVENT_ID в memory/calendar-notified.json["notified"], ответить "✅ Отмечено"
- `cal_snooze:EVENT_ID` → создать cron job "at" через 10 минут с напоминанием об этом событии, ответить "🔁 Напомню через 10 минут"

## What Goes Here

Things like:

- Camera names and locations
- SSH hosts and aliases
- Preferred voices for TTS
- Speaker/room names
- Device nicknames
- Anything environment-specific

## Examples

```markdown
### Cameras

- living-room → Main area, 180° wide angle
- front-door → Entrance, motion-triggered

### SSH

- home-server → 192.168.1.100, user: admin

### TTS

- Preferred voice: "Nova" (warm, slightly British)
- Default speaker: Kitchen HomePod
```

## Why Separate?

Skills are shared. Your setup is yours. Keeping them apart means you can update skills without losing your notes, and share skills without leaking your infrastructure.

---

Add whatever helps you do your job. This is your cheat sheet.
