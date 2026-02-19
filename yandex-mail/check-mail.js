#!/usr/bin/env node
require('dotenv').config({ path: __dirname + '/.env' });
/**
 * Yandex Mail Checker via IMAP
 * Checks for new emails and outputs alerts for matching criteria
 * 
 * Usage: node check-mail.js [--since HOURS] [--mark-read]
 * 
 * Environment:
 *   YANDEX_EMAIL - your email (e.g. user@yandex.ru)
 *   YANDEX_APP_PASSWORD - app password (not main password!)
 * 
 * Filters are defined in filters.json
 */

const Imap = require('imap');
const { simpleParser } = require('mailparser');
const fs = require('fs');
const path = require('path');

// Config
const EMAIL = process.env.YANDEX_EMAIL;
const PASSWORD = process.env.YANDEX_APP_PASSWORD;
const SEEN_FILE = path.join(__dirname, '.seen-uids.json');
const FILTERS_FILE = path.join(__dirname, 'filters.json');

// Parse args
const args = process.argv.slice(2);
const sinceHours = args.includes('--since') 
  ? parseInt(args[args.indexOf('--since') + 1]) || 24 
  : 24;
const markRead = args.includes('--mark-read');

if (!EMAIL || !PASSWORD) {
  console.error('❌ Set YANDEX_EMAIL and YANDEX_APP_PASSWORD in .env');
  process.exit(1);
}

// Load seen UIDs
function loadSeen() {
  try {
    return new Set(JSON.parse(fs.readFileSync(SEEN_FILE, 'utf8')));
  } catch {
    return new Set();
  }
}

function saveSeen(seen) {
  // Keep only last 1000 UIDs
  const arr = [...seen].slice(-1000);
  fs.writeFileSync(SEEN_FILE, JSON.stringify(arr));
}

// Load filters
function loadFilters() {
  try {
    return JSON.parse(fs.readFileSync(FILTERS_FILE, 'utf8'));
  } catch {
    // Default filters
    return {
      alerts: [
        { name: "Важное", match: { from: ["*"], subject: ["срочно", "urgent", "важно"] } },
        { name: "Банки", match: { from: ["@tinkoff", "@sberbank", "@alfabank", "@vtb"] } },
        { name: "Сервисы", match: { from: ["@github.com", "@google.com", "@telegram.org"] } }
      ],
      ignore: [
        { from: ["noreply@", "no-reply@", "newsletter@", "promo@"] },
        { subject: ["подписка", "рассылка", "скидка"] }
      ]
    };
  }
}

// Check if email matches filter
function matchesFilter(email, filter) {
  const fromLower = (email.from || '').toLowerCase();
  const subjectLower = (email.subject || '').toLowerCase();
  
  // "any" mode: check patterns in both from AND subject (OR logic)
  if (filter.any) {
    return filter.any.some(pattern => {
      const p = pattern.toLowerCase();
      return fromLower.includes(p) || subjectLower.includes(p);
    });
  }
  
  if (filter.from) {
    const fromMatch = filter.from.some(f => {
      if (f === '*') return true;
      return fromLower.includes(f.toLowerCase());
    });
    if (filter.subject) {
      // Both must match
      const subjMatch = filter.subject.some(s => subjectLower.includes(s.toLowerCase()));
      return fromMatch && subjMatch;
    }
    return fromMatch;
  }
  
  if (filter.subject) {
    return filter.subject.some(s => subjectLower.includes(s.toLowerCase()));
  }
  
  return false;
}

// Main
async function checkMail() {
  const filters = loadFilters();
  const seen = loadSeen();
  const alerts = [];
  
  const imap = new Imap({
    user: EMAIL,
    password: PASSWORD,
    host: 'imap.yandex.ru',
    port: 993,
    tls: true,
    tlsOptions: { rejectUnauthorized: false }
  });

  return new Promise((resolve, reject) => {
    imap.once('ready', () => {
      imap.openBox('INBOX', !markRead, (err, box) => {
        if (err) {
          imap.end();
          return reject(err);
        }

        // Search for recent unseen emails
        const since = new Date();
        since.setHours(since.getHours() - sinceHours);
        const sinceStr = since.toISOString().split('T')[0];
        
        imap.search(['UNSEEN', ['SINCE', sinceStr]], (err, uids) => {
          if (err) {
            imap.end();
            return reject(err);
          }

          if (!uids || uids.length === 0) {
            imap.end();
            return resolve([]);
          }

          // Filter out already seen
          const newUids = uids.filter(uid => !seen.has(uid));
          if (newUids.length === 0) {
            imap.end();
            return resolve([]);
          }

          const fetch = imap.fetch(newUids, { bodies: '', struct: true });
          const emails = [];
          let pending = newUids.length;

          fetch.on('message', (msg, seqno) => {
            let uid;
            
            msg.on('attributes', (attrs) => {
              uid = attrs.uid;
            });

            msg.on('body', (stream) => {
              simpleParser(stream, (err, parsed) => {
                if (err) {
                  pending--;
                  if (pending === 0) processEmails();
                  return;
                }

                const email = {
                  uid,
                  from: parsed.from?.text || '',
                  subject: parsed.subject || '(без темы)',
                  date: parsed.date,
                  snippet: (parsed.text || '').substring(0, 200).replace(/\n/g, ' ')
                };
                
                emails.push(email);
                pending--;
                if (pending === 0) processEmails();
              });
            });
          });

          fetch.once('error', (err) => {
            imap.end();
            reject(err);
          });

          function processEmails() {
            for (const email of emails) {
              // Check ignore filters first
              const ignored = filters.ignore?.some(f => matchesFilter(email, f));
              if (ignored) {
                seen.add(email.uid);
                continue;
              }

              // Check alert filters
              for (const alertFilter of filters.alerts || []) {
                if (matchesFilter(email, alertFilter.match)) {
                  alerts.push({
                    category: alertFilter.name,
                    from: email.from,
                    subject: email.subject,
                    date: email.date,
                    snippet: email.snippet
                  });
                  seen.add(email.uid);
                  break;
                }
              }
            }

            saveSeen(seen);
            imap.end();
            resolve(alerts);
          }
        });
      });
    });

    imap.once('error', reject);
    imap.connect();
  });
}

// Run
checkMail()
  .then(alerts => {
    if (alerts.length === 0) {
      console.log('📭 Нет новых важных писем');
    } else {
      console.log(`📬 Новых писем: ${alerts.length}\n`);
      for (const a of alerts) {
        console.log(`**[${a.category}]** ${a.subject}`);
        console.log(`От: ${a.from}`);
        console.log(`${a.snippet}...`);
        console.log('---');
      }
    }
  })
  .catch(err => {
    console.error('❌ Ошибка:', err.message);
    process.exit(1);
  });
