# Auto Translate Bot

A Telegram bot that automatically translates captions and text messages in Private Messages (PMs) and channels to English. It includes a built-in exclude word feature to prevent specific words, phrases, or links from being translated or modified.

## Features

- **Automatic Translation**: Send any message or forward media with a caption, and the bot will reply with an English translation.
- **Channel Support**: Add the bot as an Administrator to a channel with the 'Edit Messages' permission. It will silently update and translate all new posts by editing their captions.
- **Exclusion List**: Exclude specific words, links, handles, or phrases from being translated or stripped from the original message.
- **Interactive Menus**: Use the `/menu` or `/start` commands for interactive inline keyboard categories for easy management.

## Setup

1. **Obtain API Keys**:
   - Get a Gemini API Key from Google AI Studio.
   - Set up a Telegram Bot via [BotFather](https://core.telegram.org/bots#botfather) and get your bot token.

2. **Environment Variables**:
   Setup the following in your `.env` or AI Studio secrets:
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   TELEGRAM_BOT_TOKEN="YOUR_TELEGRAM_BOT_TOKEN"
   ```

3. **Running the App**:
   The app uses Express + Vite (full-stack).
   ```bash
   npm install
   npm run dev
   ```

## Usage (Telegram Commands)

- `/start` - Start the bot and see the main interactive menu.
- `/menu` - Fast access to settings and about categories.
- `/help` - View usage instructions.
- `/add_exclude <word>` - Add a specific word/phrase to the exclusion list.
- `/remove_exclude <word>` - Remove a word from the exclusion list.
- `/list_exclude` - List all active word exclusions.

## Architecture & Tech Stack

- **Server Backend**: Node.js and Express
- **Frontend Dashboard**: React + Vite + Tailwind CSS
- **Telegram Client**: `telegraf`
- **Database**: SQLite (via `sqlite3` and `sqlite` wrapper) - stores the exclude word list.
- **AI Integration**: Gemini API (`@google/genai`)

## Deployment

Simply deploy using `npm run build` and `npm start` to run the production Node.js `server.cjs` bundle. Ensure your environment has access to read/write in the working directory for the SQLite database (`database.sqlite`).
