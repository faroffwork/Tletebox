import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { Telegraf, Markup } from 'telegraf';
import sqlite3 from 'sqlite3';
import { open, Database } from 'sqlite';

const appLogs: string[] = [];
function addLog(msg: string) {
  const timestamp = new Date().toLocaleTimeString();
  appLogs.unshift(`[${timestamp}] ${msg}`);
  if (appLogs.length > 50) appLogs.pop();
  console.log(msg);
}

let db: Database;

function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getExcludeWords(): Promise<string[]> {
  if (!db) return [];
  const rows = await db.all('SELECT word FROM exclude_words');
  return rows.map((r: any) => r.word);
}

async function addExcludeWord(word: string): Promise<boolean> {
  if (!db) return false;
  try {
    await db.run('INSERT INTO exclude_words (word) VALUES (?)', word);
    return true;
  } catch (err: any) {
    if (err.code === 'SQLITE_CONSTRAINT') {
      return false;
    }
    throw err;
  }
}

async function removeExcludeWord(word: string): Promise<boolean> {
  if (!db) return false;
  const result = await db.run('DELETE FROM exclude_words WHERE word = ?', word);
  return (result.changes ?? 0) > 0;
}

async function removeExcludedWords(text: string): Promise<string> {
  const words = await getExcludeWords();
  let result = text;
  const sortedWords = words.sort((a, b) => b.length - a.length);
  for (const word of sortedWords) {
    const regex = new RegExp(escapeRegExp(word), 'gi');
    result = result.replace(regex, '');
  }
  return result.trim();
}

async function telegramCallWithRetry(fn: () => Promise<any>) {
    let retries = 3;
    while(retries > 0) {
        try {
            return await fn();
        } catch (err: any) {
            if (err.code === 429 && err.parameters?.retry_after) {
                const waitMs = err.parameters.retry_after * 1000;
                addLog(`Telegram API rate limit (429). Waiting ${waitMs}ms...`);
                await new Promise(resolve => setTimeout(resolve, waitMs + 200));
                retries--;
            } else if (err.code === 429) {
                addLog(`Telegram API rate limit (429). Waiting 2s...`);
                await new Promise(resolve => setTimeout(resolve, 2000));
                retries--;
            } else {
                throw err;
            }
        }
    }
    throw new Error('Max retries exceeded for Telegram API call');
}

async function translateToEnglish(text: string) {
  if (!text) return null;
  let retries = 3;
  while (retries > 0) {
      try {
        addLog(`Translating text of length ${text.length}...`);
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(text)}`;
        const response = await fetch(url);
        
        if (response.status === 429) {
            addLog("Google Translate rate limit. Waiting 2s...");
            await new Promise(r => setTimeout(r, 2000));
            retries--;
            continue;
        }

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        let translatedText = '';
        if (data && data[0]) {
          for (let i = 0; i < data[0].length; i++) {
            if (data[0][i][0]) translatedText += data[0][i][0];
          }
        }
        const detectedLanguage = data[2];

        if (detectedLanguage === 'en') {
          addLog("Translation skipped: Already English");
          return null;
        }

        if (translatedText && translatedText.toLowerCase() !== text.toLowerCase()) {
          addLog(`Translation successful! (${translatedText.length} chars)`);
          return translatedText.trim();
        }
        
        addLog("Translation skipped: No result or same as original");
        return null;
      } catch (error: any) {
        if (retries > 1) {
             addLog(`Translation error: ${error.message}. Retrying...`);
             await new Promise(r => setTimeout(r, 2000));
             retries--;
             continue;
        }
        console.error("Translation error:", error);
        addLog(`Translation error: ${error.message || "Unknown error"}`);
        return null;
      }
  }
  return null;
}

async function startServer() {
  db = await open({
    filename: './database.sqlite',
    driver: sqlite3.Database
  });
  await db.exec(`CREATE TABLE IF NOT EXISTS exclude_words (id INTEGER PRIMARY KEY AUTOINCREMENT, word TEXT UNIQUE)`);

  const app = express();
  const PORT = 3000;

  app.get('/api/health', (req, res) => {
    res.json({ 
      status: 'ok', 
      botActive: !!process.env.TELEGRAM_BOT_TOKEN
    });
  });

  app.get('/api/logs', (req, res) => {
    res.json(appLogs);
  });

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (botToken) {
    const bot = new Telegraf(botToken);
    
    const mainMenu = Markup.inlineKeyboard([
        [Markup.button.callback('⚙️ Settings & Exclusions', 'category_settings')],
        [Markup.button.callback('ℹ️ About / Usage', 'category_about')]
    ]);

    bot.start((ctx) => {
        addLog("Received /start command");
        return telegramCallWithRetry(() => ctx.reply(
            "Hello! Send me any text or media with a caption, and I will translate it to English.\n\nChoose an option below:",
            mainMenu
        ));
    });
    
    bot.help((ctx) => {
        addLog("Received /help command");
        return telegramCallWithRetry(() => ctx.reply(
            "Here are the command categories. Choose an option below:",
            mainMenu
        ));
    });

    bot.command('menu', (ctx) => {
        addLog("Received /menu command");
        return telegramCallWithRetry(() => ctx.reply(
            "Here are the command categories. Choose an option below:",
            mainMenu
        ));
    });

    // Menus
    bot.action('category_settings', (ctx) => {
        return telegramCallWithRetry(() => {
           ctx.answerCbQuery().catch(() => {});
           return ctx.editMessageText(
               "⚙️ *Settings & Exclusions*\n\nManage the words you want to exclude from translations.",
               {
                   parse_mode: 'Markdown',
                   ...Markup.inlineKeyboard([
                       [Markup.button.callback('📝 List Excluded Words', 'action_list_exclude')],
                       [Markup.button.callback('➕ Add Exclude Word', 'action_add_exclude')],
                       [Markup.button.callback('➖ Remove Exclude Word', 'action_remove_exclude')],
                       [Markup.button.callback('⬅️ Back to Menu', 'menu_main')]
                   ])
               }
           );
        });
    });

    bot.action('category_about', (ctx) => {
        return telegramCallWithRetry(() => {
           ctx.answerCbQuery().catch(() => {});
           return ctx.editMessageText(
               "ℹ️ *About / Usage*\n\nJust send me a message or forward one, and I will reply with the English translation.\n\nYou can also add me to a channel as an admin to automatically translate all posts!",
               {
                   parse_mode: 'Markdown',
                   ...Markup.inlineKeyboard([
                       [Markup.button.callback('⬅️ Back to Menu', 'menu_main')]
                   ])
               }
           );
        });
    });

    bot.action('menu_main', (ctx) => {
        return telegramCallWithRetry(() => {
           ctx.answerCbQuery().catch(() => {});
           return ctx.editMessageText(
               "Here are the command categories. Choose an option below:",
               mainMenu
           );
        });
    });

    bot.action('action_list_exclude', async (ctx) => {
         await telegramCallWithRetry(() => ctx.answerCbQuery().catch(() => {}));
         addLog("Received action_list_exclude callback");
         const words = await getExcludeWords();
         if (words.length === 0) {
             return telegramCallWithRetry(() => ctx.reply('The exclude list is currently empty.'));
         }
         return telegramCallWithRetry(() => ctx.reply(`Exclude list:\n${words.map(w => `- ${w}`).join('\n')}`));
    });

    bot.action('action_add_exclude', (ctx) => {
         return telegramCallWithRetry(() => {
             ctx.answerCbQuery().catch(() => {});
             return ctx.reply('To add an exclude word, send a message like this:\n\n`/add_exclude <word>`', { parse_mode: 'Markdown' });
         });
    });

    bot.action('action_remove_exclude', (ctx) => {
         return telegramCallWithRetry(() => {
             ctx.answerCbQuery().catch(() => {});
             return ctx.reply('To remove an exclude word, send a message like this:\n\n`/remove_exclude <word>`', { parse_mode: 'Markdown' });
         });
    });

    bot.command('add_exclude', async (ctx) => {
        addLog("Received /add_exclude command");
        const text = ctx.message.text;
        const word = text.split(' ').slice(1).join(' ').trim();
        if (!word) {
            return telegramCallWithRetry(() => ctx.reply('Please specify a word to exclude. Usage: /add_exclude <word>'));
        }
        const added = await addExcludeWord(word);
        if (added) {
            return telegramCallWithRetry(() => ctx.reply(`"${word}" added to exclude list.`));
        } else {
            return telegramCallWithRetry(() => ctx.reply(`"${word}" is already in the exclude list.`));
        }
    });

    bot.command('remove_exclude', async (ctx) => {
        addLog("Received /remove_exclude command");
        const text = ctx.message.text;
        const word = text.split(' ').slice(1).join(' ').trim();
        if (!word) {
            return telegramCallWithRetry(() => ctx.reply('Please specify a word to remove. Usage: /remove_exclude <word>'));
        }
        const removed = await removeExcludeWord(word);
        if (removed) {
            return telegramCallWithRetry(() => ctx.reply(`"${word}" removed from exclude list.`));
        } else {
            return telegramCallWithRetry(() => ctx.reply(`"${word}" was not found in the exclude list.`));
        }
    });

    bot.command('list_exclude', async (ctx) => {
        addLog("Received /list_exclude command");
        const words = await getExcludeWords();
        if (words.length === 0) {
            return telegramCallWithRetry(() => ctx.reply('The exclude list is currently empty.'));
        }
        return telegramCallWithRetry(() => ctx.reply(`Exclude list:\n${words.map(w => `- ${w}`).join('\n')}`));
    });

    bot.use((ctx, next) => {
      addLog(`Received update type: ${ctx.updateType}`);
      return next();
    });

    const handleTranslation = async (ctx: any) => {
      try {
        const message = ctx.message || ctx.channelPost;
        if (!message) {
          addLog("Update skipped: no message or channelPost found");
          return;
        }
        
        const text = message.text || message.caption;
        if (!text) {
          addLog("Update skipped: no text or caption");
          return;
        }

        if (text.startsWith('/')) {
          addLog("Update skipped: is command");
          return;
        }
        
        const cleanText = await removeExcludedWords(text);
        if (!cleanText) {
          addLog("Update skipped: no text left after excluding words");
          return;
        }
        
        const translation = await translateToEnglish(cleanText);
        
        if (translation) {
           const finalTranslation = await removeExcludedWords(translation);
           
           if (!finalTranslation) {
               addLog("Update skipped: no text left after excluding words");
               return;
           }

           if (ctx.chat?.type === 'channel') {
               try {
                   await telegramCallWithRetry(async () => {
                       if (message.caption !== undefined) {
                           await ctx.telegram.editMessageCaption(
                               ctx.chat.id,
                               message.message_id,
                               undefined,
                               finalTranslation
                           );
                       } else {
                           await ctx.telegram.editMessageText(
                               ctx.chat.id,
                               message.message_id,
                               undefined,
                               finalTranslation
                           );
                       }
                   });
                   addLog("Edited channel post successfully");
               } catch (editErr: any) {
                   addLog(`Failed to edit message: ${editErr.message}. Falling back to reply.`);
                   await telegramCallWithRetry(async () => {
                       await ctx.reply(`🇬🇧 ${finalTranslation}`, { 
                         reply_to_message_id: message.message_id 
                       });
                   });
               }
           } else {
               // In Private Messages or Groups
               try {
                   await telegramCallWithRetry(async () => {
                       // If the user sent media with a caption, copy the media back with the new caption
                       if (message.caption !== undefined) {
                           await ctx.copyMessage(ctx.chat.id, {
                               caption: `🇬🇧 ${finalTranslation}`,
                               reply_parameters: { message_id: message.message_id }
                           });
                       } else {
                           // Standard text message
                           await ctx.reply(`🇬🇧 ${finalTranslation}`, { 
                             reply_parameters: { message_id: message.message_id }
                           });
                       }
                   });
                   addLog("Replied with translation successfully");
               } catch (err: any) {
                   addLog(`Failed to reply: ${err.message}`);
               }
           }
        }
      } catch (err: any) {
        console.error("Error in handler:", err);
        addLog(`Handler error: ${err.message || 'Unknown'}`);
      }
    };

    bot.on('message', handleTranslation);
    bot.on('channel_post', handleTranslation);

    bot.telegram.deleteWebhook({ drop_pending_updates: true })
      .then(() => {
        bot.launch();
        addLog("Bot successfully authenticated and started polling");
      })
      .catch((err) => {
        console.error("Failed to start bot:", err);
        addLog(`Failed to start bot: ${err.message || "Unknown error"}`);
      });

    process.once('SIGINT', () => bot.stop('SIGINT'));
    process.once('SIGTERM', () => bot.stop('SIGTERM'));
  } else {
    // Keep warning in log if missing
    console.warn("TELEGRAM_BOT_TOKEN not found! Bot will not start.");
    addLog("Warning: TELEGRAM_BOT_TOKEN missing. Bot is inactive.");
  }

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use((req, res, next) => {
      if (req.url.startsWith('/api') || req.url.startsWith('/telegraf')) {
        return next();
      }
      vite.middlewares(req, res, next);
    });
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
    addLog(`Server initialized on port ${PORT}`);
  });
}

startServer();
